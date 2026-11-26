/**
 * Low-poly models of the ground clumps on the distant island: laurel, eucalyptus, maritime
 * pine and tree heath with trunks, plus the trunkless shrub and the boulder. Each model has a
 * near and a far mesh. Built in a unit frame: x and z in crown widths, y in total heights, foot
 * at the origin, so one instance scale (width, height, width) sizes a tree. Pure geometry.
 */
import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLUMP, CLUMP_LOOK } from './scatter';

type V3 = readonly [number, number, number];

/**
 * One crown lobe: centre and radii in the unit frame. Lobes marked near are left out far away.
 * A tuft is a hanging cluster of foliage (rounded top, ragged skirt) instead of a round lump.
 */
interface Lobe {
  at: V3;
  r: V3;
  near?: boolean;
  tuft?: boolean;
}

/** A trunk or limb: points with a radius each (in crown widths). */
interface Stem {
  path: readonly V3[];
  radius: readonly number[];
  near?: boolean;
}

interface ModelSpec {
  lobes: readonly Lobe[];
  stems: readonly Stem[];
  /** Linear bark colour. */
  bark: V3;
  /** Bark colour at the foot, where old rough bark stays on; the trunk above is bark. */
  barkFoot?: V3;
  /** Share by which the bark darkens up into the shade of the crown. */
  barkShade?: number;
  /** 0..1: how much sky shows through the foliage (holes cut by the shader). */
  open?: number;
  /** 0..1: how much the bark peels in long strips (drawn by the shader). */
  peel?: number;
  /** The far mesh draws every stem as one straight taper. */
  farStraight?: boolean;
  /**
   * 0..1: how much sky light comes through the foliage of a tuft: leans its shading normal up
   * and lifts the shade of its underside.
   */
  sky?: number;
  /** Tufts of the far mesh grow by this factor, to make up for the ones it leaves out. */
  farGrow?: number;
  /** Lobe vertices move in and out by this share of the radius. */
  rough: number;
  /** Share of the smooth outward normal in a lobe's shading normal; rock keeps its facets. */
  soft: number;
  /** Lobes never reach below this height (the ground cuts a shrub flat). */
  floor: number;
  /** 1 for foliage, 0 for rock: picks the surface pattern in the shader. */
  leafy: 0 | 1;
}

const BARK = {
  laurel: [0.05, 0.042, 0.033],
  eucalyptus: [0.2, 0.188, 0.165],
  eucalyptusFoot: [0.075, 0.058, 0.042],
  pine: [0.07, 0.04, 0.027],
  heath: [0.04, 0.03, 0.022],
} as const;

const TREE = { rough: 0.2, soft: 0.65, floor: -1, leafy: 1 } as const;

/**
 * Blue gum (Eucalyptus globulus): pale smooth trunk with a dark rough foot, a high open crown
 * of separate hanging clusters, each shaded on its own so the crown is no single ball.
 */
const EUCALYPT = {
  ...TREE, rough: 0.22, soft: 0.45, open: 1, peel: 1, farStraight: true, farGrow: 1.3, sky: 1,
  bark: BARK.eucalyptus, barkFoot: BARK.eucalyptusFoot, barkShade: 0.2,
} as const;

/** The three lobes of a trunkless lump (shrub, boulder), foot at the origin. */
const LUMP_LOBES: readonly Lobe[] = [
  { at: [0, 0.2, 0], r: [0.5, 0.5, 0.5] },
  { at: [0.2, 0.34, 0.13], r: [0.34, 0.34, 0.34] },
  { at: [-0.18, 0.3, -0.16], r: [0.36, 0.36, 0.36] },
];

/**
 * Models by clump kind, then variant. Proportions after the trees of Madeira's slopes: a broad
 * laurel dome on a short trunk, a tall pale eucalyptus with a loose narrow crown, a maritime
 * pine with a bare trunk and a flat crown (or the young cone), a many-stemmed tree heath.
 */
const SPECS: Record<number, readonly ModelSpec[]> = {
  [CLUMP.laurel]: [
    {
      ...TREE,
      bark: BARK.laurel,
      lobes: [
        { at: [0, 0.63, 0], r: [0.4, 0.3, 0.4] },
        { at: [0.24, 0.52, 0.1], r: [0.26, 0.2, 0.26] },
        { at: [-0.22, 0.5, -0.14], r: [0.28, 0.21, 0.28] },
        { at: [0.02, 0.8, -0.05], r: [0.25, 0.19, 0.25] },
        { at: [-0.08, 0.5, 0.25], r: [0.24, 0.18, 0.24], near: true },
      ],
      stems: [
        { path: [[0, -0.14, 0], [0.01, 0.2, 0], [0.02, 0.5, 0.01]], radius: [0.042, 0.03, 0.02] },
        { path: [[0.01, 0.24, 0], [0.16, 0.44, 0.07]], radius: [0.018, 0.01], near: true },
        { path: [[0.01, 0.27, 0], [-0.15, 0.42, -0.09]], radius: [0.018, 0.01], near: true },
      ],
    },
    {
      ...TREE,
      bark: BARK.laurel,
      lobes: [
        { at: [0.19, 0.6, 0.04], r: [0.31, 0.27, 0.31] },
        { at: [-0.2, 0.56, -0.03], r: [0.3, 0.25, 0.32] },
        { at: [0, 0.74, 0.06], r: [0.27, 0.2, 0.27] },
        { at: [0.03, 0.5, -0.24], r: [0.24, 0.18, 0.24] },
        { at: [-0.02, 0.48, 0.26], r: [0.23, 0.17, 0.23], near: true },
      ],
      stems: [
        { path: [[0, -0.14, 0], [0, 0.12, 0]], radius: [0.046, 0.036] },
        { path: [[0, 0.1, 0], [0.08, 0.28, 0.02], [0.17, 0.5, 0.04]],
          radius: [0.03, 0.024, 0.014] },
        { path: [[0, 0.1, 0], [-0.09, 0.27, -0.02], [-0.18, 0.47, -0.03]],
          radius: [0.03, 0.024, 0.014] },
      ],
    },
  ],
  [CLUMP.eucalyptus]: [
    {
      // Straight plantation tree: bare trunk to half height, clusters at the ends of limbs.
      ...EUCALYPT,
      lobes: [
        { at: [0.025, 0.9, 0], r: [0.201, 0.073, 0.201], tuft: true },
        { at: [-0.17, 0.83, 0.093], r: [0.224, 0.083, 0.224], tuft: true, near: true },
        { at: [0.212, 0.79, -0.085], r: [0.236, 0.087, 0.236], tuft: true },
        { at: [0.034, 0.73, 0.238], r: [0.212, 0.078, 0.212], tuft: true, near: true },
        { at: [-0.119, 0.7, -0.23], r: [0.236, 0.083, 0.236], tuft: true, near: true },
        { at: [-0.289, 0.66, 0.025], r: [0.224, 0.083, 0.212], tuft: true },
        { at: [0.306, 0.6, 0.111], r: [0.224, 0.083, 0.224], tuft: true, near: true },
        { at: [0.034, 0.56, -0.119], r: [0.189, 0.071, 0.189], tuft: true },
      ],
      stems: [
        { path: [[0, -0.08, 0], [0.009, 0.3, 0], [0.025, 0.62, 0.009], [0.017, 0.92, 0]],
          radius: [0.036, 0.027, 0.017, 0.005] },
        { path: [[0.017, 0.5, 0], [-0.264, 0.66, 0.025]], radius: [0.013, 0.006], near: true },
        { path: [[0.017, 0.46, 0.009], [0.281, 0.6, 0.102]], radius: [0.013, 0.006], near: true },
        { path: [[0.025, 0.6, 0], [0.187, 0.79, -0.076]], radius: [0.011, 0.005], near: true },
        { path: [[0.017, 0.56, 0], [-0.102, 0.7, -0.204]], radius: [0.011, 0.005], near: true },
        { path: [[0.017, 0.58, 0.009], [0.034, 0.73, 0.212]], radius: [0.01, 0.005], near: true },
      ],
    },
    {
      // Forked at mid height into two leaders: a broader, uneven crown.
      ...EUCALYPT,
      lobes: [
        { at: [-0.178, 0.91, 0.051], r: [0.212, 0.073, 0.212], tuft: true },
        { at: [0.204, 0.84, -0.076], r: [0.224, 0.078, 0.224], tuft: true },
        { at: [-0.323, 0.78, -0.068], r: [0.224, 0.083, 0.224], tuft: true, near: true },
        { at: [-0.051, 0.76, 0.212], r: [0.236, 0.083, 0.236], tuft: true, near: true },
        { at: [0.357, 0.7, 0.068], r: [0.224, 0.083, 0.224], tuft: true },
        { at: [0.085, 0.68, -0.264], r: [0.236, 0.083, 0.236], tuft: true, near: true },
        { at: [-0.264, 0.62, 0.17], r: [0.201, 0.078, 0.201], tuft: true },
        { at: [0.17, 0.57, 0.187], r: [0.189, 0.071, 0.189], tuft: true, near: true },
      ],
      stems: [
        { path: [[0, -0.08, 0], [-0.009, 0.24, 0], [-0.017, 0.47, 0]],
          radius: [0.038, 0.03, 0.024] },
        { path: [[-0.017, 0.45, 0], [-0.17, 0.9, 0.051]], radius: [0.02, 0.005] },
        { path: [[-0.017, 0.45, 0], [0.196, 0.83, -0.076]], radius: [0.019, 0.005] },
        { path: [[0.085, 0.62, -0.034], [0.34, 0.7, 0.068]], radius: [0.01, 0.005], near: true },
        { path: [[-0.093, 0.62, 0.025], [-0.246, 0.63, 0.162]], radius: [0.01, 0.005], near: true },
        { path: [[0.102, 0.66, -0.043], [0.085, 0.68, -0.238]], radius: [0.009, 0.005],
          near: true },
      ],
    },
    {
      // Slender and leaning, drawn up to the light: a small high crown and one low straggler.
      ...EUCALYPT,
      lobes: [
        { at: [0.119, 0.92, 0.025], r: [0.189, 0.068, 0.189], tuft: true },
        { at: [0.272, 0.84, -0.051], r: [0.212, 0.076, 0.212], tuft: true, near: true },
        { at: [-0.06, 0.81, 0.128], r: [0.212, 0.078, 0.212], tuft: true },
        { at: [0.178, 0.75, 0.212], r: [0.201, 0.076, 0.201], tuft: true, near: true },
        { at: [0.009, 0.72, -0.162], r: [0.212, 0.078, 0.212], tuft: true, near: true },
        { at: [0.332, 0.68, 0.06], r: [0.189, 0.071, 0.189], tuft: true },
        { at: [-0.204, 0.52, -0.043], r: [0.189, 0.068, 0.189], tuft: true },
      ],
      stems: [
        { path: [[0, -0.08, 0], [0.034, 0.3, 0.009], [0.085, 0.62, 0.017], [0.111, 0.93, 0.025]],
          radius: [0.031, 0.024, 0.015, 0.005] },
        { path: [[0.051, 0.41, 0.009], [-0.187, 0.53, -0.043]], radius: [0.011, 0.005] },
        { path: [[0.093, 0.66, 0.017], [0.306, 0.7, 0.051]], radius: [0.011, 0.005], near: true },
        { path: [[0.085, 0.62, 0.017], [0.017, 0.74, -0.145]], radius: [0.01, 0.005], near: true },
        { path: [[0.093, 0.68, 0.017], [0.17, 0.77, 0.187]], radius: [0.01, 0.005], near: true },
      ],
    },
  ],
  [CLUMP.pine]: [
    {
      ...TREE,
      rough: 0.16,
      bark: BARK.pine,
      lobes: [
        { at: [0, 0.84, 0], r: [0.4, 0.15, 0.4] },
        { at: [0.22, 0.75, 0.12], r: [0.27, 0.11, 0.27] },
        { at: [-0.22, 0.78, -0.1], r: [0.29, 0.12, 0.29] },
        { at: [0.03, 0.93, -0.03], r: [0.25, 0.08, 0.25], near: true },
        { at: [-0.06, 0.66, 0.2], r: [0.17, 0.07, 0.17], near: true },
      ],
      stems: [
        { path: [[0, -0.1, 0], [0.03, 0.4, 0.01], [0.01, 0.82, 0]],
          radius: [0.032, 0.024, 0.014] },
        { path: [[0.02, 0.66, 0.01], [0.19, 0.77, 0.11]], radius: [0.014, 0.007], near: true },
        { path: [[0.02, 0.7, 0.01], [-0.2, 0.79, -0.09]], radius: [0.014, 0.007], near: true },
      ],
    },
    {
      ...TREE,
      rough: 0.16,
      bark: BARK.pine,
      // The young tree: a cone of drooping whorls, each a skirt of boughs.
      lobes: [
        { at: [0, 0.47, 0], r: [0.46, 0.09, 0.46], tuft: true },
        { at: [0.01, 0.62, 0.01], r: [0.37, 0.085, 0.37], tuft: true },
        { at: [-0.01, 0.76, 0], r: [0.27, 0.08, 0.27], tuft: true },
        { at: [0, 0.88, 0], r: [0.17, 0.075, 0.17], tuft: true },
        { at: [0, 0.97, 0], r: [0.08, 0.055, 0.08], tuft: true, near: true },
      ],
      stems: [
        { path: [[0, -0.1, 0], [0.01, 0.45, 0], [0, 0.92, 0]], radius: [0.032, 0.024, 0.007] },
      ],
    },
  ],
  [CLUMP.heath]: [
    {
      ...TREE,
      rough: 0.24,
      bark: BARK.heath,
      lobes: [
        { at: [0.2, 0.63, 0.05], r: [0.25, 0.3, 0.25] },
        { at: [-0.18, 0.57, 0.13], r: [0.25, 0.29, 0.25] },
        { at: [0, 0.7, -0.2], r: [0.24, 0.27, 0.24] },
        { at: [0, 0.48, 0.02], r: [0.21, 0.22, 0.21], near: true },
      ],
      stems: [
        { path: [[0.02, -0.14, 0], [0.19, 0.55, 0.05]], radius: [0.028, 0.014] },
        { path: [[-0.02, -0.14, 0.01], [-0.17, 0.48, 0.12]], radius: [0.026, 0.014] },
        { path: [[0, -0.14, -0.02], [0, 0.6, -0.19]], radius: [0.026, 0.014] },
      ],
    },
    {
      ...TREE,
      rough: 0.24,
      bark: BARK.heath,
      lobes: [
        { at: [0.05, 0.6, 0], r: [0.31, 0.34, 0.31] },
        { at: [-0.21, 0.47, -0.1], r: [0.23, 0.23, 0.23] },
        { at: [0.22, 0.46, 0.14], r: [0.21, 0.22, 0.21] },
      ],
      stems: [
        { path: [[0, -0.14, 0], [0.04, 0.5, 0]], radius: [0.034, 0.018] },
        { path: [[-0.02, -0.14, 0], [-0.2, 0.4, -0.1]], radius: [0.024, 0.012] },
        { path: [[0.02, -0.14, 0.01], [0.21, 0.36, 0.13]], radius: [0.022, 0.012], near: true },
      ],
    },
  ],
  [CLUMP.shrub]: [
    { lobes: LUMP_LOBES, stems: [], bark: BARK.heath, rough: 0.2, soft: 0.65, floor: -0.2,
      leafy: 1 },
  ],
  [CLUMP.boulder]: [
    { lobes: LUMP_LOBES, stems: [], bark: BARK.heath, rough: 0.3, soft: 0.15, floor: -0.2,
      leafy: 0 },
  ],
};

/** Variants of a clump kind. */
export function clumpVariants(kind: number): number {
  return SPECS[kind]?.length ?? 0;
}

function hash3(x: number, y: number, z: number, salt: number): number {
  return Math.abs((Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + salt * 3.1) * 43758.5453) % 1);
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

/** Growing vertex lists of one model. */
class Soup {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly colour: number[] = [];
  /**
   * x: 1 where the instance colour tints the vertex, y: 1 foliage, 0 bark or rock, z: 0..1 how
   * open the foliage is there, or on bark how much it peels.
   */
  readonly part: number[] = [];
  readonly index: number[] = [];

  get count(): number {
    return this.position.length / 3;
  }
}

/**
 * One lobe: an icosahedron with its vertices pushed in and out, so the outline is a lumpy mass
 * of foliage rather than a cut gem. The shading normal leans out from the axis of the whole
 * crown, so the lobes shade like one soft crown; aspect (height over width of the tree in
 * metres) keeps that normal right under the instance scale.
 */
function addLobe(
  soup: Soup,
  lobe: Lobe,
  spec: ModelSpec,
  detail: 0 | 1,
  salt: number,
  crown: { x: number; z: number; y0: number; y1: number },
  aspect: number,
): void {
  const unit = mergeVertices(new IcosahedronGeometry(1, detail)
    .deleteAttribute('normal').deleteAttribute('uv'));
  const p = unit.getAttribute('position');
  for (let i = 0; i < p.count; i += 1) {
    const s = 1 - spec.rough + 2 * spec.rough * hash3(p.getX(i), p.getY(i), p.getZ(i), salt);
    p.setXYZ(i, lobe.at[0] + p.getX(i) * s * lobe.r[0],
      Math.max(lobe.at[1] + p.getY(i) * s * lobe.r[1], spec.floor),
      lobe.at[2] + p.getZ(i) * s * lobe.r[2]);
  }
  unit.computeVertexNormals();
  const n = unit.getAttribute('normal');
  const base = soup.count;
  const span = Math.max(crown.y1 - crown.y0, 1e-3);
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    // Outward from the crown's axis, in metres' proportions, then back into the unit frame.
    const cy = Math.min(Math.max(y, crown.y0 + span * 0.35), crown.y1 - span * 0.35);
    let ox = x - crown.x;
    let oy = (y - cy) * aspect;
    let oz = z - crown.z;
    const ol = Math.hypot(ox, oy, oz) || 1;
    ox /= ol;
    oy = (oy / ol) * aspect;
    oz /= ol;
    const ol2 = Math.hypot(ox, oy, oz) || 1;
    const nx = n.getX(i) * (1 - spec.soft) + (ox / ol2) * spec.soft;
    const ny = n.getY(i) * (1 - spec.soft) + (oy / ol2) * spec.soft;
    const nz = n.getZ(i) * (1 - spec.soft) + (oz / ol2) * spec.soft;
    const nl = Math.hypot(nx, ny, nz) || 1;
    soup.position.push(x, y, z);
    soup.normal.push(nx / nl, ny / nl, nz / nl);
    // Darker towards the underside and the inside of the crown: the canopy shades itself.
    const out = Math.min(Math.hypot(x - crown.x, z - crown.z) / 0.5, 1);
    const shade = (0.5 + 0.6 * smooth(0, 1, (y - crown.y0) / span)) * (0.82 + 0.18 * out);
    soup.colour.push(shade, shade, shade);
    soup.part.push(1, spec.leafy, spec.open ?? 0);
  }
  const index = unit.getIndex();
  if (index) for (let i = 0; i < index.count; i += 1) soup.index.push(base + index.getX(i));
  unit.dispose();
}

/**
 * Rings of a tuft from the top down: height and radius in lobe radii, how far single vertices
 * of the ring hang below it, and how open the foliage is there (the shader cuts a closed cap
 * less than the hanging skirt). Near: a rounded cap over a long ragged skirt, closed below by
 * an open underside. Far: a cap, one ragged ring and a hanging tip; a model that leaves tufts
 * out far away grows the rest (farGrow), so the crown keeps its mass and its outline.
 */
const TUFT_RINGS = {
  near: {
    sides: 6, end: -1.3, endOpen: 1,
    rings: [[0.55, 0.68, 0, 0.15], [-0.15, 1, 0.25, 0.55], [-1.05, 0.8, 0.85, 1]],
  },
  far: {
    sides: 5, end: -1.5, endOpen: 0,
    rings: [[0.45, 0.72, 0, 0], [-0.55, 0.95, 0.6, 0]],
  },
} as const;

/** A tuft reaches this many lobe radii below its centre at most. */
const TUFT_DEPTH = 1.9;

/** Upward lean of a tuft's shading normal at full sky light (see addTuft). */
const TUFT_SKY_LEAN = 0.8;
/** Share of the sky light a tuft of the far mesh keeps. */
const TUFT_SKY_FAR = 0.75;

/**
 * One hanging cluster of foliage: rounded on top, widest below the middle, with a skirt whose
 * tips hang to different depths and lean away from the trunk, as the leaves of a eucalyptus
 * hang from the ends of its limbs; flattened and stacked it is a whorl of a young pine. The
 * shading normal is the smooth one of the cluster, leant out from the crown's axis by spec.soft
 * and up by spec.sky: no hard faces.
 */
function addTuft(
  soup: Soup,
  lobe: Lobe,
  spec: ModelSpec,
  detail: 0 | 1,
  salt: number,
  crown: { x: number; z: number; y0: number; y1: number },
  aspect: number,
): void {
  const shape = detail === 1 ? TUFT_RINGS.near : TUFT_RINGS.far;
  const { sides } = shape;
  const [ax, ay, az] = lobe.at;
  const grow = detail === 1 ? 1 : spec.farGrow ?? 1;
  const rx = lobe.r[0] * grow;
  const ry = lobe.r[1] * grow;
  const rz = lobe.r[2] * grow;
  const open = spec.open ?? 0;
  // Far away the gaps are closed and the crowns stand against each other: less light gets in.
  const sky = (spec.sky ?? 0.3) * (detail === 1 ? 1 : TUFT_SKY_FAR);
  const away = Math.hypot(ax - crown.x, az - crown.z) || 1;
  const leanX = (ax - crown.x) / away;
  const leanZ = (az - crown.z) / away;
  const base = soup.count;
  const span = Math.max(crown.y1 - crown.y0, 1e-3);
  const low = ay - ry * TUFT_DEPTH;
  const push = (x: number, y: number, z: number, cut: number): void => {
    // Out from the middle of the cluster and out from the crown's axis, in metres' proportions.
    let lx = x - ax;
    let ly = (y - (ay - ry * 0.2)) * aspect;
    let lz = z - az;
    const ll = Math.hypot(lx, ly, lz) || 1;
    lx /= ll;
    ly /= ll;
    lz /= ll;
    const cy = Math.min(Math.max(y, crown.y0 + span * 0.35), crown.y1 - span * 0.35);
    let ox = x - crown.x;
    let oy = (y - cy) * aspect;
    let oz = z - crown.z;
    const ol = Math.hypot(ox, oy, oz) || 1;
    ox /= ol;
    oy /= ol;
    oz /= ol;
    // Thin hanging leaves let the sky light through: the normal leans up, most at the skirt,
    // so the underside of a cluster is dim, not black. Then back into the unit frame, which
    // the instance stretches by aspect along y.
    const t = smooth(0, 1, (y - low) / (ay + ry - low));
    const up = TUFT_SKY_LEAN * sky * (1.6 - t);
    const nx = lx * (1 - spec.soft) + ox * spec.soft;
    const ny = (ly * (1 - spec.soft) + oy * spec.soft + up) * aspect;
    const nz = lz * (1 - spec.soft) + oz * spec.soft;
    const nl = Math.hypot(nx, ny, nz) || 1;
    soup.position.push(x, y, z);
    soup.normal.push(nx / nl, ny / nl, nz / nl);
    // Lit on top, dark where the leaves hang in the cluster's own shade.
    const dim = 0.5 + 0.14 * sky;
    const shade = (dim + (1.12 - dim) * t) * (0.86 + 0.14 * smooth(0, 1, (y - crown.y0) / span));
    soup.colour.push(shade, shade, shade);
    soup.part.push(1, spec.leafy, open * cut);
  };
  const jitter = (k: number): number => hash3(ax + k * 0.37, ay, az - k * 0.21, salt) - 0.5;
  push(ax + jitter(1) * rx * 0.3, ay + ry, az + jitter(2) * rz * 0.3, shape.rings[0][3]);
  const turn = jitter(3) * Math.PI * 2;
  shape.rings.forEach(([h, radius, hang, cut], ring) => {
    for (let s = 0; s < sides; s += 1) {
      const a = turn + ((s + ring * 0.5) / sides) * Math.PI * 2;
      const k = 10 + ring * 16 + s;
      // The cap stays round; the skirt is ragged.
      const rough = spec.rough * (ring === 0 ? 0.5 : 1.3);
      const out = radius * (1 - rough + 2 * rough * (jitter(k) + 0.5));
      const drop = hang * (jitter(k + 100) + 0.5);
      // The lower a vertex hangs, the further it has swung away from the trunk.
      const swing = Math.max(-(h - drop), 0) * 0.22;
      push(ax + Math.cos(a) * out * rx + leanX * swing * rx,
        ay + (h - drop) * ry, az + Math.sin(a) * out * rz + leanZ * swing * rz, cut);
    }
  });
  // Near the underside is flat and open; far the cluster ends in one hanging tip, off centre.
  const tip = detail === 1 ? 0 : 1;
  push(ax + (leanX * 0.3 + jitter(4) * 0.4) * rx * tip, ay + shape.end * ry,
    az + (leanZ * 0.3 + jitter(5) * 0.4) * rz * tip, shape.endOpen);
  const rings = shape.rings.length;
  const end = base + 1 + rings * sides;
  const last = base + 1 + (rings - 1) * sides;
  for (let s = 0; s < sides; s += 1) {
    const next = (s + 1) % sides;
    soup.index.push(base + 1 + s, base, base + 1 + next);
    for (let ring = 0; ring + 1 < rings; ring += 1) {
      const up = base + 1 + ring * sides;
      const down = up + sides;
      soup.index.push(down + s, up + s, down + next, down + next, up + s, up + next);
    }
    soup.index.push(end, last + s, last + next);
  }
}

/**
 * A tapered tube along a path, open at both ends (the ground and the crown close it). The bark
 * darkens up into the shade of the crown by spec.barkShade and wears spec.barkFoot at the foot.
 */
function addStem(soup: Soup, stem: Stem, spec: ModelSpec, sides: number, shadeFrom: number,
  straight: boolean): void {
  const bark = spec.bark;
  const foot = spec.barkFoot ?? bark;
  const darken = spec.barkShade ?? 0.45;
  const base = soup.count;
  const last = stem.path.length - 1;
  const path = straight ? [stem.path[0], stem.path[last]] : stem.path;
  const radius = straight ? [stem.radius[0], stem.radius[last]] : stem.radius;
  const rings = path.length;
  for (let r = 0; r < rings; r += 1) {
    const [x, y, z] = path[r];
    const shade = 1 - darken * smooth(shadeFrom * 0.5, shadeFrom, y);
    const old = 1 - smooth(0.02, 0.16, y);
    for (let s = 0; s < sides; s += 1) {
      const a = (s / sides) * Math.PI * 2 + r * 0.4;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      soup.position.push(x + cx * radius[r], y, z + cz * radius[r]);
      soup.normal.push(cx, 0, cz);
      soup.colour.push((bark[0] + (foot[0] - bark[0]) * old) * shade,
        (bark[1] + (foot[1] - bark[1]) * old) * shade,
        (bark[2] + (foot[2] - bark[2]) * old) * shade);
      soup.part.push(0, 0, spec.peel ?? 0);
    }
  }
  for (let r = 0; r + 1 < rings; r += 1) {
    for (let s = 0; s < sides; s += 1) {
      const a = base + r * sides + s;
      const b = base + r * sides + ((s + 1) % sides);
      const c = a + sides;
      const d = b + sides;
      soup.index.push(a, c, b, b, c, d);
    }
  }
}

/**
 * Mesh of one clump model: detail 1 for the near tier (finer lobes, limbs, round trunks),
 * detail 0 for the far tier. Attributes: position, normal, color (leaf shade or bark colour),
 * aClumpPart (tint by the instance colour, foliage, openness).
 */
export function clumpGeometry(kind: number, variant: number, detail: 0 | 1): BufferGeometry {
  const specs = SPECS[kind];
  if (!specs) throw new Error(`no clump model for kind ${kind}`);
  const spec = specs[variant % specs.length];
  const aspect = CLUMP_LOOK[kind].height;
  const lobes = spec.lobes.filter((lobe) => detail === 1 || !lobe.near);
  let y0 = Infinity;
  let y1 = -Infinity;
  let x = 0;
  let z = 0;
  for (const lobe of lobes) {
    // A tuft hangs below its radius (see TUFT_RINGS).
    y0 = Math.min(y0,
      Math.max(lobe.at[1] - lobe.r[1] * (lobe.tuft ? TUFT_DEPTH : 1), spec.floor));
    y1 = Math.max(y1, lobe.at[1] + lobe.r[1]);
    x += lobe.at[0] / lobes.length;
    z += lobe.at[2] / lobes.length;
  }
  const soup = new Soup();
  for (const stem of spec.stems) {
    // Limbs of the near mesh are thin: three sides do.
    if (detail === 1 || !stem.near) {
      addStem(soup, stem, spec, detail === 1 && !stem.near ? 6 : 3, y0,
        detail === 0 && spec.farStraight === true);
    }
  }
  lobes.forEach((lobe, k) => {
    // The small extra lobes of the near mesh stay coarse: they only break up the outline.
    const salt = kind * 7 + variant * 3 + k;
    if (lobe.tuft) addTuft(soup, lobe, spec, detail, salt, { x, z, y0, y1 }, aspect);
    else addLobe(soup, lobe, spec, lobe.near ? 0 : detail, salt, { x, z, y0, y1 }, aspect);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(soup.position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(soup.normal, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(soup.colour, 3));
  geometry.setAttribute('aClumpPart', new Float32BufferAttribute(soup.part, 3));
  geometry.setIndex(soup.index);
  return geometry;
}
