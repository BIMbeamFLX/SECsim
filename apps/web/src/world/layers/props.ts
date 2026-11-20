import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Frustum,
  Group,
  LinearFilter,
  Matrix4,
  MeshStandardMaterial,
  PointLight,
  Points,
  PointsMaterial,
  RGBAFormat,
  type IUniform,
} from 'three';
import { CONFIG, type Quality } from '../../config';
import { extendMaterial, insertAfter, replaceChunk } from '../../render/shader';
import { toSeed } from '../../util/random';
import type { Layer, WorldContext } from '../context';
import { buildPropModels, type PropModel } from './props/models';
import { nearestLamps, placeProps, type LampHead } from './props/placement';
import { occupancyOf } from './vegetation/occupancy';
import { Scatter } from './vegetation/scatter';

/** Props budget per quality tier. */
const PROP_SETTINGS: Record<
  Quality,
  { residentialLamps: boolean; spacingScale: number; lights: number; capacity: [number, number] }
> = {
  low: { residentialLamps: false, spacingScale: 1.4, lights: 2, capacity: [150, 1200] },
  medium: { residentialLamps: true, spacingScale: 1, lights: 4, capacity: [400, 3000] },
  high: { residentialLamps: true, spacingScale: 0.85, lights: 6, capacity: [800, 6000] },
};

/** Luminous intensity of one real lamp light at night, candela. */
const LAMP_INTENSITY_CD = 320;

/** Emissive strength of lamp glass at night. */
const GLOW_STRENGTH = 4;

/** Real lights are only assigned to lamps this close to the player, metres. */
const LIGHT_RANGE_M = 70;

const VERTEX_PARS = 'attribute vec2 aWind;\nvarying float vSecGlow;';

/** Round soft dot for the far lamp glow. */
function createGlowTexture(): DataTexture {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const a = Math.max(0, 1 - d) ** 2;
      pixels.set([255, 255, 255, Math.round(a * 255)], (y * size + x) * 4);
    }
  }
  const texture = new DataTexture(pixels, size, size, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Lit material for props: vertex colours, authored normals, glow weight in aWind.y. */
function createPropMaterial(glow: IUniform<number>): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.05,
    side: DoubleSide,
  });
  material.name = 'props';
  return extendMaterial(material, {
    key: 'sec-props',
    uniforms: { uSecGlow: glow },
    edit(shader) {
      shader.vertexShader = insertAfter(
        insertAfter(shader.vertexShader, 'common', VERTEX_PARS),
        'begin_vertex',
        'vSecGlow = aWind.y;',
      );
      let fragment = insertAfter(
        shader.fragmentShader,
        'common',
        'uniform float uSecGlow;\nvarying float vSecGlow;',
      );
      fragment = replaceChunk(
        fragment,
        'normal_fragment_begin',
        'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\n' +
          'vec3 nonPerturbedNormal = normal;',
      );
      shader.fragmentShader = insertAfter(
        fragment,
        'emissivemap_fragment',
        'totalEmissiveRadiance += diffuseColor.rgb * (vSecGlow * uSecGlow);',
      );
    },
  });
}

/**
 * Street furniture: lamps along roads (historic type in the centre), bollards and benches on
 * the promenade, benches at viewpoints and in parks, parasols at cafes. Lamps glow at night;
 * a few real lights follow the player.
 */
export function createPropsLayer(): Layer {
  let root: Group | null = null;
  let scatter: Scatter | null = null;
  let models: PropModel[] = [];
  let material: MeshStandardMaterial | null = null;
  let glowPoints: Points | null = null;
  let glowTexture: DataTexture | null = null;
  let lights: PointLight[] = [];
  let lamps: LampHead[] = [];
  const glow: IUniform<number> = { value: 0 };
  const frustum = new Frustum();
  const projection = new Matrix4();

  return {
    name: 'props',
    async init(ctx: WorldContext): Promise<void> {
      const settings = PROP_SETTINGS[ctx.quality];
      const placement = placeProps({
        grid: ctx.grid,
        roads: ctx.data.roads,
        pois: ctx.data.features.pois,
        areas: ctx.data.features.areas,
        locations: ctx.data.locations,
        occupancy: occupancyOf(ctx.data),
        residentialLamps: settings.residentialLamps,
        spacingScale: settings.spacingScale,
        seed: toSeed(`${CONFIG.world.seed}:props`),
      });
      lamps = placement.lamps;
      models = buildPropModels();
      material = createPropMaterial(glow);
      root = new Group();
      root.name = 'props';
      scatter = new Scatter(placement.items, models, material, {
        name: 'props-items',
        cellSize: 64,
        capacity: settings.capacity,
        castShadow: ctx.quality !== 'low',
        marginM: 9,
      });
      root.add(scatter.object);

      const positions = new Float32Array(lamps.length * 3);
      const colours = new Float32Array(lamps.length * 3);
      const warm = new Color(0xffc98a);
      const cool = new Color(0xfff0d8);
      lamps.forEach((lamp, i) => {
        positions.set([lamp.x, lamp.y, lamp.z], i * 3);
        (lamp.historic ? warm : cool).toArray(colours, i * 3);
      });
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
      glowTexture = createGlowTexture();
      glowPoints = new Points(
        geometry,
        new PointsMaterial({
          size: 3.2,
          sizeAttenuation: true,
          map: glowTexture,
          vertexColors: true,
          transparent: true,
          opacity: 0,
          blending: AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      glowPoints.name = 'props-lamp-glow';
      glowPoints.frustumCulled = false;
      glowPoints.visible = false;
      root.add(glowPoints);

      lights = [];
      for (let i = 0; i < settings.lights; i += 1) {
        const light = new PointLight(0xffd6a0, 0, 32, 2);
        light.name = `props-lamp-light-${i}`;
        lights.push(light);
        root.add(light);
      }
      root.userData.counts = placement.counts;
      root.userData.lamps = lamps.length;
      ctx.scene.add(root);
    },
    update(_dt: number, ctx: WorldContext): void {
      if (!scatter || !glowPoints) return;
      ctx.camera.updateMatrixWorld();
      projection.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      scatter.update({
        camera: ctx.camera.position,
        frustum,
        focus: ctx.focus,
        shadowRadiusM: Math.min(ctx.settings.shadowRangeM, 60),
        lodScale: 1,
      });

      const night = 1 - Math.min(1, Math.max(0, (ctx.env.daylight - 0.08) / 0.5));
      glow.value = night * GLOW_STRENGTH;
      const points = glowPoints.material as PointsMaterial;
      points.opacity = night * 0.9;
      glowPoints.visible = night > 0.02;
      const nearest =
        night > 0.02
          ? nearestLamps(lamps, ctx.focus.x, ctx.focus.z, lights.length, LIGHT_RANGE_M)
          : [];
      lights.forEach((light, i) => {
        const lamp = nearest[i];
        if (!lamp) {
          light.intensity = 0;
          return;
        }
        light.position.set(lamp.x, lamp.y - 0.25, lamp.z);
        light.color.setHex(lamp.historic ? 0xffc98a : 0xfff0d8);
        light.intensity = night * LAMP_INTENSITY_CD * (lamp.historic ? 0.45 : 1);
      });
    },
    dispose(): void {
      scatter?.dispose();
      for (const model of models) for (const geometry of model.lods) geometry.dispose();
      material?.dispose();
      if (glowPoints) {
        glowPoints.geometry.dispose();
        (glowPoints.material as PointsMaterial).dispose();
      }
      glowTexture?.dispose();
      root?.removeFromParent();
      root = null;
      scatter = null;
      models = [];
      material = null;
      glowPoints = null;
      glowTexture = null;
      lights = [];
      lamps = [];
    },
  };
}
