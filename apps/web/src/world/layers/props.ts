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
  Points,
  PointsMaterial,
  RGBAFormat,
  SpotLight,
  type IUniform,
} from 'three';
import { CONFIG, type Quality } from '../../config';
import { extendMaterial, insertAfter, replaceChunk } from '../../render/shader';
import { toSeed } from '../../util/random';
import type { PhysicsWorld } from '../../physics/world';
import type { Layer, WorldContext } from '../context';
import { pointInRing } from '../footprints';
import type { Building } from '../format';
import { LANDMARK_KIND } from './landmarks/sites';
import { loadPropAssets, type PropAsset, type PropName } from './props/library';
import { createMonteMercado, type MonteMercado } from './props/montemercado';
import { cityFurnitureClearance, createCityStory } from './props/cityStory';
import {
  buildPropModels,
  hiddenGeometry,
  lampProxy,
  TABLE_TENNIS,
  type PropModel,
} from './props/models';
import {
  chairSeats,
  nearestLamps,
  placeProps,
  type LampHead,
  type LampHeads,
  type PropPlacement,
} from './props/placement';
import {
  addLampGlow,
  lampHeadsOf,
  REAL_DISTANCE_SCALE,
  REAL_PROPS,
  selectItems,
} from './props/real';
import { createBoxColliders, createPostColliders, lampPosts } from './props/posts';
import {
  placeStreetProps,
  STREET_DIR,
  STREET_DRAW,
  STREET_MODELS,
  streetModelsFor,
} from './props/street';
import { lampsOn } from './sky/lighting';
import { occupancyOf } from './vegetation/occupancy';
import { Scatter, type ScatterModel } from './vegetation/scatter';
import { worldZones } from '../zones';

/** Props budget per quality tier. */
const PROP_SETTINGS: Record<
  Quality,
  {
    residentialLamps: boolean;
    spacingScale: number;
    lights: number;
    capacity: [number, number];
    /** Instances per street furniture model and level. */
    streetCapacity: [number, number];
  }
> = {
  low: {
    residentialLamps: false,
    spacingScale: 1.4,
    lights: 2,
    capacity: [150, 1200],
    streetCapacity: [48, 160],
  },
  medium: {
    residentialLamps: true,
    spacingScale: 1,
    lights: 4,
    capacity: [400, 3000],
    streetCapacity: [96, 320],
  },
  high: {
    residentialLamps: true,
    spacingScale: 0.85,
    lights: 6,
    capacity: [800, 6000],
    streetCapacity: [160, 640],
  },
};

/** Street lamp spot lights per tier; the warm-up compiles early programs for this count. */
export function propLampLights(quality: Quality): number {
  return PROP_SETTINGS[quality].lights;
}

/** True inside the footprint of a landmark building: it brings its own cafe furniture. */
function landmarkTest(buildings: readonly Building[]): (x: number, z: number) => boolean {
  const rings = buildings.filter((b) => b.kind === LANDMARK_KIND).map((b) => b.ring);
  return (x, z) => rings.some((ring) => pointInRing(ring, x, z));
}

type World = PhysicsWorld['world'];

/** Luminous intensity of one modern lamp at night along its axis, candela. */
export const LAMP_INTENSITY_CD = 30;
/** Historic lanterns give less light than the modern lamps. */
export const HISTORIC_LAMP_SHARE = 0.5;
/** Reach of a lamp light, metres; it fades out smoothly before. */
export const LAMP_RANGE_M = 18;
/** Half angle of the light cone below a lamp head, radians; the facades above stay dark. */
export const LAMP_CONE_RAD = 1.15;
/** Soft edge of the cone, share of its angle. */
const LAMP_PENUMBRA = 0.5;
/** Height of the light below the lamp head, metres. */
const LAMP_LIGHT_DROP_M = 0.25;

/** Emissive strength of lamp glass at night. */
const GLOW_STRENGTH = 4;

/** The far halo fades in between these distances from the camera, metres. */
const GLOW_FADE_M: readonly [number, number] = [10, 30];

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

/** Halo of the far lamps; it fades out close by, where the lamp glass itself glows. */
function createGlowMaterial(map: DataTexture): PointsMaterial {
  const material = new PointsMaterial({
    size: 3.2,
    sizeAttenuation: true,
    map,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  return extendMaterial(material, {
    key: 'sec-lamp-glow',
    edit(shader) {
      shader.vertexShader = insertAfter(
        insertAfter(shader.vertexShader, 'common', 'varying float vSecNear;'),
        'project_vertex',
        `vSecNear = smoothstep(${GLOW_FADE_M[0].toFixed(1)}, ${GLOW_FADE_M[1].toFixed(1)}, ` +
          '-mvPosition.z);',
      );
      shader.fragmentShader = insertAfter(
        insertAfter(shader.fragmentShader, 'common', 'varying float vSecNear;'),
        'alphatest_fragment',
        'diffuseColor.a *= vSecNear;',
      );
    },
  });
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
 * the promenade, benches at viewpoints and in parks, tables with parasol and chairs at cafes,
 * the table tennis table at the coworking space. Lamps, chairs and the table are drawn from
 * real models up close when their prop sets are present. Lamps glow at night; a few real
 * lights follow the player.
 */
export function createPropsLayer(): Layer {
  let root: Group | null = null;
  let scatter: Scatter | null = null;
  let realScatters: Scatter[] = [];
  let assets = new Map<PropName, PropAsset>();
  /** Street furniture sets (assets/models/street); absent sets draw nothing. */
  let streetAssets = new Map<string, PropAsset>();
  let models: PropModel[] = [];
  let material: MeshStandardMaterial | null = null;
  let glowPoints: Points | null = null;
  let glowTexture: DataTexture | null = null;
  let lights: SpotLight[] = [];
  /** Solid box of the table tennis table, so the figure walks around it. */
  let tableCollider: { world: World; collider: ReturnType<World['createCollider']> } | null =
    null;
  /** Solid lamp posts. */
  let posts: { world: World; colliders: ReturnType<World['createCollider']>[] } | null = null;
  let lamps: LampHead[] = [];
  /** Cable car, market stalls, basket sledges and parked rideables (props/montemercado.ts). */
  let monte: MonteMercado | null = null;
  let cityStory: ReturnType<typeof createCityStory> | null = null;
  const glow: IUniform<number> = { value: 0 };
  const frustum = new Frustum();
  const projection = new Matrix4();

  return {
    name: 'props',
    async init(ctx: WorldContext): Promise<void> {
      const settings = PROP_SETTINGS[ctx.quality];
      assets = await loadPropAssets(
        REAL_PROPS.map((real) => real.prop),
        {
          baseUrl: ctx.assetBaseUrl,
          quality: ctx.quality,
          anisotropy: ctx.settings.anisotropy,
        },
      );
      const heads: LampHeads = lampHeadsOf(assets);
      const reserved = cityFurnitureClearance(ctx.data.locations);
      const placement: PropPlacement = placeProps({
        reserved,
        grid: ctx.grid,
        roads: ctx.data.roads,
        pois: ctx.data.features.pois,
        areas: ctx.data.features.areas,
        locations: ctx.data.locations,
        occupancy: occupancyOf(ctx.data),
        residentialLamps: settings.residentialLamps,
        spacingScale: settings.spacingScale,
        seed: toSeed(`${CONFIG.world.seed}:props`),
        lampHeads: heads,
        ownFurniture: landmarkTest(ctx.data.buildings),
      });
      streetAssets = await loadPropAssets(streetModelsFor(ctx.quality), {
        baseUrl: ctx.assetBaseUrl,
        quality: ctx.quality,
        anisotropy: ctx.settings.anisotropy,
        dir: STREET_DIR,
      });
      const street = placeStreetProps({
        reserved,
        grid: ctx.grid,
        roads: ctx.data.roads,
        pois: ctx.data.features.pois,
        areas: ctx.data.features.areas,
        buildings: ctx.data.buildings,
        occupancy: occupancyOf(ctx.data),
        zones: worldZones(ctx.data.meta.origin),
        quality: ctx.quality,
        seed: toSeed(`${CONFIG.world.seed}:street`),
        taken: placement.items,
        water: ctx.data.features.water,
        waterways: ctx.data.features.waterways ?? [],
      });
      lamps = [...placement.lamps, ...street.lamps.map((lamp) => ({ ...lamp, historic: true }))];
      models = buildPropModels();
      material = createPropMaterial(glow);
      root = new Group();
      root.name = 'props';
      const reach = REAL_DISTANCE_SCALE[ctx.quality];
      for (const real of REAL_PROPS) {
        const asset = assets.get(real.prop);
        if (!asset) continue;
        const own = models[real.slot];
        const farM = real.farM * reach;
        if (real.beyond === 'lamp') {
          const head = real.slot === 0 ? heads.modern : heads.historic;
          for (const geometry of own.lods) geometry.dispose();
          own.lods = [hiddenGeometry(), lampProxy(asset.manifest.sizeM.y, head)];
          own.nearM = farM;
          addLampGlow(asset.lods[0][0].material, glow);
        } else if (real.beyond === 'simple') {
          own.lods[0].dispose();
          own.lods[0] = hiddenGeometry();
          own.nearM = farM;
        } else {
          own.farM = 0;
        }
        const drawn = new Scatter(
          selectItems(placement.items, real.slot),
          [
            {
              lods: [asset.lods[0][0].geometry, asset.lods[1][0].geometry],
              nearM: real.nearM * reach,
              farM,
            },
          ],
          asset.lods[0][0].material,
          {
            name: `props-${real.prop}`,
            cellSize: 64,
            capacity: [96, settings.capacity[0]],
            castShadow: ctx.quality !== 'low',
            marginM: 9,
          },
        );
        realScatters.push(drawn);
        root.add(drawn.object);
      }
      scatter = new Scatter(placement.items, models, material, {
        name: 'props-items',
        cellSize: 64,
        capacity: settings.capacity,
        castShadow: ctx.quality !== 'low',
        marginM: 9,
      });
      root.add(scatter.object);
      const streetModels: ScatterModel[] = STREET_MODELS.map((name) => {
        const asset = streetAssets.get(name);
        if (!asset) return { lods: [], nearM: 0, farM: 0 };
        const [fine, coarse] = asset.lods;
        if (asset.manifest.light) addLampGlow(fine[0].material, glow);
        return {
          lods: [fine[0].geometry, coarse[0].geometry],
          nearM: STREET_DRAW[name].nearM * reach,
          farM: STREET_DRAW[name].farM * reach,
          material: fine[0].material,
        };
      });
      const streetScatter = new Scatter(street.items, streetModels, material, {
        name: 'props-street',
        cellSize: 64,
        capacity: settings.streetCapacity,
        castShadow: ctx.quality !== 'low',
        marginM: 4,
      });
      realScatters.push(streetScatter);
      root.add(streetScatter.object);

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
      glowPoints = new Points(geometry, createGlowMaterial(glowTexture));
      glowPoints.name = 'props-lamp-glow';
      glowPoints.frustumCulled = false;
      glowPoints.visible = false;
      root.add(glowPoints);

      lights = [];
      for (let i = 0; i < settings.lights; i += 1) {
        const light = new SpotLight(
          0xffd6a0,
          0,
          LAMP_RANGE_M,
          LAMP_CONE_RAD,
          LAMP_PENUMBRA,
          2,
        );
        light.name = `props-lamp-light-${i}`;
        lights.push(light);
        root.add(light, light.target);
      }
      const { rapier, world } = ctx.physics;
      posts = {
        world,
        colliders: [
          ...createPostColliders(rapier, world, lampPosts(placement.items)),
          ...createBoxColliders(rapier, world, street.solids),
        ],
      };
      const table = placement.tableTennis;
      if (table) {
        const halfY = TABLE_TENNIS.heightM / 2;
        const desc = rapier.ColliderDesc.cuboid(
          TABLE_TENNIS.lengthM / 2,
          halfY,
          TABLE_TENNIS.widthM / 2,
        )
          .setTranslation(table.x, table.y + halfY, table.z)
          .setRotation({ x: 0, y: Math.sin(table.rot / 2), z: 0, w: Math.cos(table.rot / 2) });
        tableCollider = { world, collider: world.createCollider(desc) };
      }
      monte = await createMonteMercado(ctx);
      if (monte) root.add(monte.object);
      root.userData.monteMercado = monte ? { counts: monte.counts, at: monte.at } : null;
      root.userData.counts = placement.counts;
      // Cafe chairs for the guests of the crowd layer.
      root.userData.seats = chairSeats(placement.items);
      root.userData.lamps = lamps.length;
      root.userData.lampPosts = posts.colliders.length;
      root.userData.tableTennis = placement.tableTennis;
      root.userData.realProps = [...assets.keys()];
      root.userData.street = street.counts;
      root.userData.streetProps = [...streetAssets.keys()];
      ctx.scene.add(root);
      // Story GLBs may finish immediately from cache. Attach after the last awaited prop load.
      cityStory = createCityStory(ctx);
      root.add(cityStory.root);
      posts.colliders.push(...createBoxColliders(rapier, world, cityStory.solids));
      posts.colliders.push(...createPostColliders(rapier, world, cityStory.steps));
    },
    update(dt: number, ctx: WorldContext): void {
      if (!scatter || !glowPoints) return;
      ctx.camera.updateMatrixWorld();
      projection.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      const view = {
        camera: ctx.camera.position,
        frustum,
        focus: ctx.focus,
        shadowRadiusM: Math.min(ctx.settings.shadowRangeM, 60),
        lodScale: 1,
      };
      scatter.update(view);
      cityStory?.update();
      for (const real of realScatters) real.update(view);
      monte?.update(dt, view, ctx);

      const night = lampsOn(ctx.env.daylight);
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
        light.position.set(lamp.x, lamp.y - LAMP_LIGHT_DROP_M, lamp.z);
        light.target.position.set(lamp.x, lamp.y - LAMP_LIGHT_DROP_M - 1, lamp.z);
        light.target.updateMatrixWorld();
        light.color.setHex(lamp.historic ? 0xffc98a : 0xfff0d8);
        light.intensity = night * LAMP_INTENSITY_CD * (lamp.historic ? HISTORIC_LAMP_SHARE : 1);
      });
    },
    dispose(): void {
      tableCollider?.world.removeCollider(tableCollider.collider, false);
      tableCollider = null;
      monte?.dispose();
      monte = null;
      cityStory?.dispose();
      cityStory = null;
      for (const collider of posts?.colliders ?? []) posts?.world.removeCollider(collider, false);
      posts = null;
      scatter?.dispose();
      for (const real of realScatters) real.dispose();
      realScatters = [];
      for (const asset of assets.values()) asset.dispose();
      assets = new Map();
      for (const asset of streetAssets.values()) asset.dispose();
      streetAssets = new Map();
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
