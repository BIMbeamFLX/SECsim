/**
 * Ground clumps near the camera on the distant island: one instanced low-poly lump of three
 * lobes (crowns, shrubs and boulders by colour, size and a leafy or rocky surface), re-placed
 * around the camera as it moves and shrunk away towards the edge of its radius, so it never
 * pops; gone once the camera rises clear of the ground.
 */
import {
  type BufferGeometry,
  Color,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { extendMaterial, insertAfter, replaceChunk } from '../../../render/shader';
import { farFogFragment } from './haze';
import {
  CLUMP,
  CLUMP_STRIDE,
  type ClumpCache,
  placeClumps,
  type ScatterInput,
  warmClumps,
} from './scatter';

/**
 * Linear colour ranges per clump kind (see CLUMP): dark, light. Crowns sit a little lighter
 * than the canopy shading of the ground under them; heath and broom a dark olive that still
 * reads as a lit shrub on the yellow upland grass, not as a hole in it.
 */
const CLUMP_COLOURS: readonly (readonly [readonly number[], readonly number[]])[] = [
  [[0.016, 0.04, 0.012], [0.045, 0.1, 0.025]],
  [[0.018, 0.034, 0.014], [0.045, 0.07, 0.03]],
  [[0.05, 0.062, 0.02], [0.12, 0.12, 0.04]],
  [[0.075, 0.07, 0.06], [0.17, 0.16, 0.14]],
];

/** Lobes of the lump: centre and radius, in a unit box (the clump's width and height). */
const LOBES = [
  { at: [0, 0, 0], r: 0.5 },
  { at: [0.2, 0.14, 0.13], r: 0.34 },
  { at: [-0.18, 0.1, -0.16], r: 0.36 },
] as const;

/** Re-place the clumps once the camera has moved this share of the radius. */
const REPLACE_SHARE = 0.12;
/**
 * Cells sampled per frame ahead of a new placement (scatter.ts warmClumps). All cells of a
 * fresh radius at once (some 6000 on high, five height samples each) held a frame for 30 to
 * 110 ms on a fast ride.
 */
const FILL_CELLS = 300;
/**
 * Height of the camera above the ground under it over which the clumps shrink away, metres:
 * seen from the air the disc of clumps around the camera would show as a patch; the ground
 * shading carries the cover there. Measured at the camera, not at each clump, so a slope
 * rising next to the camera does not keep its clumps.
 */
export const FADE_ABOVE_M = { start: 30, end: 70 } as const;
/** Lifted this high above the ground the camera places no clumps at all, metres. */
const HIGH_ABOVE_M = FADE_ABOVE_M.end + 20;

/**
 * Clumps nearer than this at placement get the detailed lump, metres; the camera moves at most
 * REPLACE_SHARE of the radius before the next placement, so the near ones stay detailed.
 */
const DETAIL_M = 90;
/** At most this many detailed lumps. */
const DETAIL_MAX = 320;

/**
 * Low-poly lump: three icosahedron lobes with their vertices pushed in and out a little, so the
 * outline is a lumpy crown or bush rather than one cut gem. The normals lean out from the
 * centre of the whole lump, so it shades like one soft mass of foliage instead of facets.
 * 60 triangles at detail 0, 240 at detail 1 (the near ones, whose outline shows).
 */
function lumpGeometry(detail: 0 | 1): BufferGeometry {
  const lobes = LOBES.map((lobe, k) => {
    const geometry = mergeVertices(new IcosahedronGeometry(lobe.r, detail)
      .deleteAttribute('normal').deleteAttribute('uv'));
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      const hash = Math.abs((Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + k * 3.1) *
        43758.5453) % 1);
      const s = 0.8 + 0.4 * hash;
      position.setXYZ(i, lobe.at[0] + x * s, Math.max(lobe.at[1] + y * s, -0.4),
        lobe.at[2] + z * s);
    }
    geometry.computeVertexNormals();
    return geometry;
  });
  const geometry = mergeGeometries(lobes, false);
  for (const lobe of lobes) lobe.dispose();
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i) - 0.05;
    const z = position.getZ(i);
    const r = Math.hypot(x, y, z) || 1;
    const nx = normal.getX(i) * 0.35 + (x / r) * 0.65;
    const ny = normal.getY(i) * 0.35 + (y / r) * 0.65;
    const nz = normal.getZ(i) * 0.35 + (z / r) * 0.65;
    const n = Math.hypot(nx, ny, nz) || 1;
    normal.setXYZ(i, nx / n, ny / n, nz / n);
  }
  return geometry;
}

/** The clump layer of one island: the detailed near lumps and the rest, one draw call each. */
export interface NearClumps {
  readonly meshes: readonly InstancedMesh[];
  /** Re-place around the camera if it moved far enough; hide high above the ground. */
  update(x: number, y: number, z: number): void;
  dispose(): void;
}

/** Shared material of both clump meshes. */
function clumpMaterial(reach: { value: number }, above: { value: number }): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  const fog = farFogFragment();
  return extendMaterial(material, {
    key: 'backdrop-clumps',
    uniforms: { uClumpReach: reach, uClumpAbove: above },
    edit(shader) {
      // Darker towards the foot of the lump: the ground shades its underside.
      shader.vertexShader = insertAfter(
        shader.vertexShader,
        'color_vertex',
        'vColor.rgb *= mix(0.5, 1.1, smoothstep(-0.4, 0.5, position.y));',
      );
      // Shrink towards the edge of the radius, and away as the camera rises off the ground.
      shader.vertexShader = insertAfter(
        `uniform float uClumpReach;
uniform float uClumpAbove;
attribute float aClumpLeafy;
varying vec3 vClumpWorld;
varying float vClumpLeafy;
${shader.vertexShader}`,
        'begin_vertex',
        `{
  vec3 centre = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float d = distance(centre.xz, cameraPosition.xz);
  transformed *= (1.0 - smoothstep(uClumpReach * 0.6, uClumpReach * 0.97, d)) *
    (1.0 - smoothstep(${FADE_ABOVE_M.start.toFixed(1)}, ${FADE_ABOVE_M.end.toFixed(1)},
    uClumpAbove));
  vClumpWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  vClumpLeafy = aClumpLeafy;
}`,
      );
      // Leaf clusters (or rock grain): tone and a tilt of the normal from 3D noise, so a crown
      // reads as foliage rather than a smooth polyhedron. Fades out where a pixel is coarse.
      shader.fragmentShader = insertAfter(
        insertAfter(
          `varying vec3 vClumpWorld;
varying float vClumpLeafy;
${NOISE_GLSL}
${shader.fragmentShader}`,
          'color_fragment',
          `float clumpFw = length(fwidth(vClumpWorld));
float clumpNear = 1.0 - smoothstep(0.05, 0.3, clumpFw);
float clumpScale = mix(0.5, 0.38, vClumpLeafy);
float clumpA = secNoise3(vClumpWorld / clumpScale + 2.3);
float clumpB = secNoise3(vClumpWorld / (clumpScale * 2.6) + 7.1);
float clumpLeaf = clumpA * 0.55 + clumpB * 0.45;
diffuseColor.rgb *= mix(1.0, mix(0.75 + 0.5 * clumpLeaf,
  0.5 + 1.0 * smoothstep(0.2, 0.8, clumpLeaf), vClumpLeafy), clumpNear);
vec3 clumpTilt = (vec3(clumpA, clumpB, 1.0 - clumpA) - 0.5) * mix(0.5, 0.9, vClumpLeafy) *
  clumpNear;`,
        ),
        'normal_fragment_maps',
        'normal = normalize(normal + (viewMatrix * vec4(clumpTilt, 0.0)).xyz);',
      );
      shader.fragmentShader = replaceChunk(shader.fragmentShader, 'fog_fragment', fog);
    },
  });
}

/** One instanced clump mesh with its per-instance colour and leafy attribute. */
function clumpMesh(detail: 0 | 1, slots: number, material: MeshLambertMaterial): InstancedMesh {
  const geometry = lumpGeometry(detail);
  geometry.setAttribute('aClumpLeafy',
    new InstancedBufferAttribute(new Float32Array(Math.max(slots, 1)), 1));
  const mesh = new InstancedMesh(geometry, material, Math.max(slots, 1));
  mesh.name = detail === 1 ? 'backdrop-clumps-near' : 'backdrop-clumps';
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(Math.max(slots, 1) * 3), 3);
  return mesh;
}

/** Create the clumps; nothing is placed until the first update. */
export function createNearClumps(max: number, scatter: Omit<ScatterInput, 'max'>): NearClumps {
  const radius = scatter.radiusM;
  // Distance of the farthest placed clump: the fade ends there when max cuts the radius short.
  const reach = { value: radius };
  // Height of the camera above the ground under it.
  const above = { value: 0 };
  const material = clumpMaterial(reach, above);
  const near = clumpMesh(1, Math.min(DETAIL_MAX, max), material);
  const far = clumpMesh(0, max, material);
  const meshes = [near, far];
  const cache: ClumpCache = new Map();
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const scale = new Vector3();
  const position = new Vector3();
  const colour = new Color();
  let centre: [number, number] | null = null;
  return {
    meshes,
    update(x, y, z) {
      if (max <= 0) return;
      above.value = y - scatter.heightAt(x, z);
      if (above.value > HIGH_ABOVE_M) {
        near.count = 0;
        far.count = 0;
        centre = null;
        return;
      }
      if (centre && Math.hypot(x - centre[0], z - centre[1]) < radius * REPLACE_SHARE) return;
      // New surroundings are sampled over a few frames; the last placement stays meanwhile.
      // Only the very first placement (and one after a view from high above) is done at once.
      if (centre && warmClumps(x, z, scatter, cache, FILL_CELLS) > 0) return;
      centre = [x, z];
      const placed = placeClumps(x, z, { ...scatter, max }, cache);
      const count = placed.length / CLUMP_STRIDE;
      near.count = 0;
      far.count = 0;
      for (let i = 0; i < count; i += 1) {
        const o = i * CLUMP_STRIDE;
        // Nearest first: the detailed mesh takes clumps until it is full or they are far.
        const detailed = near.count < DETAIL_MAX &&
          Math.hypot(placed[o] - x, placed[o + 2] - z) < DETAIL_M;
        const mesh = detailed ? near : far;
        const slot = mesh.count;
        mesh.count += 1;
        const width = placed[o + 3];
        const height = placed[o + 4];
        position.set(placed[o], placed[o + 1] + height * 0.2, placed[o + 2]);
        rotation.setFromAxisAngle(up, placed[o + 5]);
        scale.set(width, height, width * (0.75 + 0.5 * placed[o + 7]));
        mesh.setMatrixAt(slot, matrix.compose(position, rotation, scale));
        const [dark, light] = CLUMP_COLOURS[placed[o + 6]];
        const t = placed[o + 7];
        colour.setRGB(dark[0] + (light[0] - dark[0]) * t, dark[1] + (light[1] - dark[1]) * t,
          dark[2] + (light[2] - dark[2]) * t);
        mesh.setColorAt(slot, colour);
        mesh.geometry.getAttribute('aClumpLeafy').setX(slot,
          placed[o + 6] === CLUMP.boulder ? 0 : 1);
      }
      const last = (count - 1) * CLUMP_STRIDE;
      reach.value = count < max || count === 0
        ? radius
        : Math.hypot(placed[last] - x, placed[last + 2] - z);
      for (const mesh of meshes) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.geometry.getAttribute('aClumpLeafy').needsUpdate = true;
      }
    },
    dispose() {
      cache.clear();
      material.dispose();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
    },
  };
}
