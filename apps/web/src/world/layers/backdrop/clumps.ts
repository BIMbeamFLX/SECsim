/**
 * Ground clumps near the camera on the distant island: instanced low-poly trees with trunks
 * (laurel, eucalyptus, pine, tree heath), shrubs and boulders, one draw call per model variant
 * and tier (near, far). Only eucalyptus pays for cut foliage: the other kinds keep a shader
 * without discard. Re-placed around the camera as it moves and shrunk away towards the
 * edge of the radius, so they never pop; gone once the camera rises clear of the ground.
 */
import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { extendMaterial, insertAfter, replaceChunk } from '../../../render/shader';
import { farFogFragment } from './haze';
import {
  CLUMP,
  CLUMP_LOOK,
  CLUMP_STRIDE,
  type ClumpCache,
  placeClumps,
  type ScatterInput,
  warmClumps,
} from './scatter';
import { clumpGeometry, clumpIsOpen } from './trees';

/**
 * Linear colour ranges per clump kind (see CLUMP): dark, light. Crowns sit a little lighter
 * than the canopy shading of the ground under them: glossy dark laurel, blue-grey-green
 * eucalyptus, blue-dark pine, olive tree heath; broom and low heath a dark olive that still
 * reads as a lit shrub on the yellow upland grass, not as a hole in it.
 */
const CLUMP_COLOURS: readonly (readonly [readonly number[], readonly number[]])[] = [
  [[0.016, 0.04, 0.012], [0.045, 0.1, 0.025]],
  [[0.026, 0.052, 0.038], [0.058, 0.1, 0.072]],
  [[0.05, 0.062, 0.02], [0.12, 0.12, 0.04]],
  [[0.075, 0.07, 0.06], [0.17, 0.16, 0.14]],
  [[0.014, 0.036, 0.018], [0.036, 0.075, 0.032]],
  [[0.028, 0.042, 0.016], [0.065, 0.08, 0.03]],
];

/**
 * Open foliage: the share of the leaf noise that is cut away, and the size of a pixel on the
 * crown (metres) over which the holes close again, so a far crown does not sparkle.
 */
const HOLES = 0.64;
const HOLES_FADE_M = [0.1, 0.3] as const;
/**
 * Frequency of the gaps (1/m) across and along the hanging leaves: long vertical streaks,
 * which also tone the foliage light and dark. Likewise of the strips of peeling bark.
 */
const STREAK = ['3.2', '0.6'] as const;
const PEEL = ['4.5', '0.55'] as const;
/**
 * Single leaves, close by only: frequency (1/m) across and along, how far they move the cut
 * (share of the gap noise; at 1 they fray every gap and open the closed parts into leaves too)
 * and the size of a pixel on the crown (metres) over which they fade, so the extra noise sample
 * is paid for the nearest trees only.
 */
const LEAVES = ['17.0', '4.5'] as const;
const LEAVES_DEPTH = 1.0;
const LEAVES_FADE_M = [0.05, 0.12] as const;
/** Strips of old bark: linear colour, and the range of the strip noise over which they end. */
const PEEL_COLOUR = ['0.11', '0.07', '0.045'] as const;
const PEEL_EDGE = [0.3, 0.36] as const;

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
/** At most this many detailed clumps, all models together. */
const DETAIL_MAX = 320;

/** Horizontal view of the camera: unit direction on the ground plane and half its angle. */
export interface ClumpView {
  dirX: number;
  dirZ: number;
  /** Half the horizontal field of view, radians. */
  halfAngle: number;
}

/**
 * The clumps are instanced and not culled one by one, so those behind the camera would be
 * drawn like the rest. They are drawn only inside a wedge WEDGE_MARGIN wider than the view
 * on either side, and the wedge is laid out again once the camera has turned WEDGE_TURN:
 * a clump always enters the wedge before it enters the picture.
 */
export const WEDGE_MARGIN = (22 * Math.PI) / 180;
export const WEDGE_TURN = (10 * Math.PI) / 180;
/** Clumps this near the camera are always drawn: they are wide and may stand beside it. */
export const WEDGE_NEAR_M = 30;

/** Whether a clump at (dx, dz) from the camera lies in the wedge of a view. */
export function inWedge(dx: number, dz: number, view: ClumpView, margin = WEDGE_MARGIN): boolean {
  const distance = Math.hypot(dx, dz);
  if (distance < WEDGE_NEAR_M) return true;
  const limit = view.halfAngle + margin;
  if (limit >= Math.PI) return true;
  return (dx * view.dirX + dz * view.dirZ) / distance >= Math.cos(limit);
}

/** Whether the wedge laid out for `filled` still covers the view `now`. */
export function wedgeHolds(filled: ClumpView, now: ClumpView): boolean {
  const cos = Math.min(1, Math.max(-1, filled.dirX * now.dirX + filled.dirZ * now.dirZ));
  return Math.acos(cos) + Math.max(0, now.halfAngle - filled.halfAngle) <= WEDGE_TURN;
}

/** The clump layer of one island: per model a detailed near mesh and a far one. */
export interface NearClumps {
  readonly meshes: readonly InstancedMesh[];
  /**
   * Re-place around the camera if it moved far enough; hide high above the ground. With a
   * view, only the clumps inside its wedge (and those right around the camera) are drawn.
   */
  update(x: number, y: number, z: number, view?: ClumpView): void;
  dispose(): void;
}

/**
 * Looks of the clump material. Solid: closed foliage, plain bark, no discard (laurel, pine, tree
 * heath, shrub, boulder). Open: foliage cut into hanging streaks and peeling bark (eucalyptus),
 * the same in both tiers. Back faces stay culled: drawing the inside of the crowns as a second
 * layer of leaves cost about a third more GPU time on a stand that fills the view.
 */
type ClumpLook = 'solid' | 'open';

/**
 * Tone of solid foliage and rock: leaf clusters (or rock grain) from 3D noise. Defines
 * clumpNear, clumpA, clumpB, clumpLeaf and vClumpLeafy for the tilt of the normal.
 */
const TONE_GLSL = `float clumpFw = length(fwidth(vClumpWorld));
float clumpNear = 1.0 - smoothstep(0.05, 0.3, clumpFw);
float vClumpLeafy = vClumpPart.y;
float clumpScale = mix(0.5, 0.38, vClumpLeafy);
float clumpA = secNoise3(vClumpWorld / clumpScale + 2.3);
float clumpB = secNoise3(vClumpWorld / (clumpScale * 2.6) + 7.1);
float clumpLeaf = clumpA * 0.55 + clumpB * 0.45;`;

const SOLID_GLSL = `${TONE_GLSL}
diffuseColor.rgb *= mix(1.0, mix(0.75 + 0.5 * clumpLeaf,
  0.5 + 1.0 * smoothstep(0.2, 0.8, clumpLeaf), vClumpLeafy), clumpNear);`;

/**
 * Open foliage (aClumpPart.z on a leafy vertex) is cut into hanging streaks, most at the skirt
 * of a cluster, so the sky, the limbs and the clusters behind show through. Close by every gap
 * frays into single leaves and the closed parts open into leaves too. The gaps close as a
 * pixel grows coarse; the tone of thin foliage (lit through, so it varies less than a dense
 * crown) does not depend on the distance, so a crown keeps its brightness all the way out.
 * Peeling bark (aClumpPart.z on bark) wears long strips of old brown bark on the pale new one.
 */
const OPEN_GLSL = `${TONE_GLSL}
float clumpOpen = vClumpPart.z * vClumpLeafy * (1.0 - smoothstep(
  ${HOLES_FADE_M[0].toFixed(2)}, ${HOLES_FADE_M[1].toFixed(2)}, clumpFw));
float clumpLong = secNoise3(vClumpWorld * mix(
  vec3(${PEEL[0]}, ${PEEL[1]}, ${PEEL[0]}), vec3(${STREAK[0]}, ${STREAK[1]}, ${STREAK[0]}),
  vClumpLeafy) + 3.7);
float clumpCut = clumpLong * 0.62 + clumpA * 0.38;
float clumpFine = (1.0 - smoothstep(${LEAVES_FADE_M[0].toFixed(3)},
  ${LEAVES_FADE_M[1].toFixed(3)}, clumpFw)) * vClumpLeafy;
if (clumpFine > 0.0) {
  clumpCut += (secNoise3(vClumpWorld * vec3(${LEAVES[0]}, ${LEAVES[1]}, ${LEAVES[0]}) + 5.9) -
    0.5) * ${LEAVES_DEPTH.toFixed(2)} * clumpFine;
}
float clumpStreak = smoothstep(0.3, 0.7, clumpCut);
if (clumpStreak < ${HOLES.toFixed(2)} * clumpOpen) discard;
float clumpThin = min(vClumpPart.z * 8.0, 1.0) * vClumpLeafy;
diffuseColor.rgb *= mix(1.0, 0.8 + 0.4 * clumpStreak, clumpThin * clumpNear);
float clumpBark = vClumpPart.z * (1.0 - vClumpLeafy) * clumpNear;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${PEEL_COLOUR.join(', ')}) *
  (0.8 + 0.4 * clumpA), clumpBark * (1.0 - smoothstep(${PEEL_EDGE[0].toFixed(2)},
  ${PEEL_EDGE[1].toFixed(2)}, clumpLong)));
diffuseColor.rgb *= mix(1.0, mix(mix(0.75 + 0.5 * clumpLeaf, 0.9 + 0.2 * clumpLeaf, vClumpPart.z),
  mix(0.5, 0.78, clumpThin) + mix(1.0, 0.44, clumpThin) * smoothstep(0.2, 0.8, clumpLeaf),
  vClumpLeafy), clumpNear);`;

/** Material of the clump meshes of one look. */
function clumpMaterial(reach: { value: number }, above: { value: number },
  look: ClumpLook): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  const fog = farFogFragment();
  return extendMaterial(material, {
    key: look === 'solid' ? 'backdrop-clumps' : 'backdrop-clumps-open',
    uniforms: { uClumpReach: reach, uClumpAbove: above },
    edit(shader) {
      // Bark keeps its own colour; the instance colour tints foliage and rock only.
      shader.vertexShader = insertAfter(
        shader.vertexShader,
        'color_vertex',
        'vColor.rgb = mix(color.rgb, vColor.rgb, aClumpPart.x);',
      );
      // Shrink towards the edge of the radius, and away as the camera rises off the ground.
      shader.vertexShader = insertAfter(
        `uniform float uClumpReach;
uniform float uClumpAbove;
attribute vec3 aClumpPart;
varying vec3 vClumpWorld;
varying vec3 vClumpPart;
${shader.vertexShader}`,
        'begin_vertex',
        `{
  vec3 centre = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float d = distance(centre.xz, cameraPosition.xz);
  transformed *= (1.0 - smoothstep(uClumpReach * 0.6, uClumpReach * 0.97, d)) *
    (1.0 - smoothstep(${FADE_ABOVE_M.start.toFixed(1)}, ${FADE_ABOVE_M.end.toFixed(1)},
    uClumpAbove));
  vClumpWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  vClumpPart = aClumpPart;
}`,
      );
      // Tone and a tilt of the normal from 3D noise, so a crown reads as foliage rather than a
      // smooth polyhedron. Fades out where a pixel is coarse.
      shader.fragmentShader = insertAfter(
        insertAfter(
          `varying vec3 vClumpWorld;
varying vec3 vClumpPart;
${NOISE_GLSL}
${shader.fragmentShader}`,
          'color_fragment',
          `${look === 'solid' ? SOLID_GLSL : OPEN_GLSL}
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

/** One model of a clump kind in one tier. */
interface ClumpBatch {
  readonly mesh: InstancedMesh;
  /** Lumps (no trunk) vary in depth; a tree keeps its round crown and trunk. */
  readonly round: boolean;
}

/** One instanced clump mesh with its per-instance colour. */
function clumpMesh(kind: number, variant: number, detail: 0 | 1, slots: number,
  material: MeshLambertMaterial): InstancedMesh {
  const size = Math.max(slots, 1);
  const mesh = new InstancedMesh(clumpGeometry(kind, variant, detail), material, size);
  mesh.name = `backdrop-clumps-${detail === 1 ? 'near' : 'far'}-${kind}-${variant}`;
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(size * 3), 3);
  return mesh;
}

/** Create the clumps; nothing is placed until the first update. */
export function createNearClumps(max: number, scatter: Omit<ScatterInput, 'max'>): NearClumps {
  const radius = scatter.radiusM;
  // Distance of the farthest placed clump: the fade ends there when max cuts the radius short.
  const reach = { value: radius };
  // Height of the camera above the ground under it.
  const above = { value: 0 };
  const materials: Record<ClumpLook, MeshLambertMaterial> = {
    solid: clumpMaterial(reach, above, 'solid'),
    open: clumpMaterial(reach, above, 'open'),
  };
  // Batches by [kind][variant][tier]: tier 0 near, 1 far.
  const batches: ClumpBatch[][][] = [];
  const meshes: InstancedMesh[] = [];
  for (const kind of Object.values(CLUMP)) {
    const look = CLUMP_LOOK[kind];
    batches[kind] = [];
    for (let variant = 0; variant < look.variants; variant += 1) {
      const open = clumpIsOpen(kind);
      const pair = ([1, 0] as const).map((detail): ClumpBatch => ({
        mesh: clumpMesh(kind, variant, detail, detail === 1 ? Math.min(DETAIL_MAX, max) : max,
          materials[open ? 'open' : 'solid']),
        round: look.trunk,
      }));
      batches[kind][variant] = pair;
      meshes.push(pair[0].mesh, pair[1].mesh);
    }
  }
  const cache: ClumpCache = new Map();
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const scale = new Vector3();
  const position = new Vector3();
  const colour = new Color();
  let centre: [number, number] | null = null;
  let placed: Float32Array | number[] = [];
  /** View the meshes were laid out for; null if all clumps are in. */
  let filled: ClumpView | null = null;
  const clear = (): void => {
    for (const mesh of meshes) {
      mesh.count = 0;
      mesh.visible = false;
    }
  };
  /**
   * Fill the meshes from the last placement (made around cx, cz): the clumps inside the wedge
   * of the view from (x, z), or all of them without a view.
   */
  const layOut = (cx: number, cz: number, x: number, z: number, view?: ClumpView): void => {
      const count = placed.length / CLUMP_STRIDE;
      clear();
      filled = view ? { ...view } : null;
      let detailed = 0;
      for (let i = 0; i < count; i += 1) {
        const o = i * CLUMP_STRIDE;
        const kind = placed[o + 6];
        // Nearest first: the detailed meshes take clumps until they are full or they are far.
        const near = detailed < DETAIL_MAX &&
          Math.hypot(placed[o] - cx, placed[o + 2] - cz) < DETAIL_M;
        if (near) detailed += 1;
        if (view && !inWedge(placed[o] - x, placed[o + 2] - z, view)) continue;
        const { mesh, round } = batches[kind][placed[o + 8]][near ? 0 : 1];
        const slot = mesh.count;
        mesh.count += 1;
        const width = placed[o + 3];
        const t = placed[o + 7];
        position.set(placed[o], placed[o + 1], placed[o + 2]);
        rotation.setFromAxisAngle(up, placed[o + 5]);
        scale.set(width, placed[o + 4], round ? width : width * (0.75 + 0.5 * t));
        mesh.setMatrixAt(slot, matrix.compose(position, rotation, scale));
        const [dark, light] = CLUMP_COLOURS[kind];
        colour.setRGB(dark[0] + (light[0] - dark[0]) * t, dark[1] + (light[1] - dark[1]) * t,
          dark[2] + (light[2] - dark[2]) * t);
        mesh.setColorAt(slot, colour);
      }
      const last = (count - 1) * CLUMP_STRIDE;
      reach.value = count < max || count === 0
        ? radius
        : Math.hypot(placed[last] - cx, placed[last + 2] - cz);
      for (const mesh of meshes) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        // Upload only the slots in use: every model reserves room for all clumps.
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) {
          mesh.instanceColor.clearUpdateRanges();
          mesh.instanceColor.addUpdateRange(0, mesh.count * 3);
          mesh.instanceColor.needsUpdate = true;
        }
      }
  };
  return {
    meshes,
    update(x, y, z, view) {
      if (max <= 0) return;
      above.value = y - scatter.heightAt(x, z);
      if (above.value > HIGH_ABOVE_M) {
        clear();
        centre = null;
        return;
      }
      const stay = centre !== null && Math.hypot(x - centre[0], z - centre[1]) < radius * REPLACE_SHARE;
      // New surroundings are sampled over a few frames; the last placement stays meanwhile.
      // Only the very first placement (and one after a view from high above) is done at once.
      const warming = !stay && centre !== null && warmClumps(x, z, scatter, cache, FILL_CELLS) > 0;
      if (stay || warming) {
        const covered = view ? filled !== null && wedgeHolds(filled, view) : filled === null;
        if (!covered && centre) layOut(centre[0], centre[1], x, z, view);
        return;
      }
      centre = [x, z];
      placed = placeClumps(x, z, { ...scatter, max }, cache);
      layOut(x, z, x, z, view);
    },
    dispose() {
      cache.clear();
      for (const material of Object.values(materials)) material.dispose();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
    },
  };
}
