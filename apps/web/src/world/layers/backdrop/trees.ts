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

/** One crown lobe: centre and radii in the unit frame. Lobes marked near are left out far away. */
interface Lobe {
  at: V3;
  r: V3;
  near?: boolean;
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
  eucalyptus: [0.125, 0.115, 0.098],
  pine: [0.07, 0.04, 0.027],
  heath: [0.04, 0.03, 0.022],
} as const;

const TREE = { rough: 0.2, soft: 0.65, floor: -1, leafy: 1 } as const;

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
      ...TREE,
      rough: 0.18,
      bark: BARK.eucalyptus,
      lobes: [
        { at: [0.1, 0.52, 0.04], r: [0.25, 0.1, 0.25] },
        { at: [-0.12, 0.64, -0.07], r: [0.28, 0.11, 0.27] },
        { at: [0.08, 0.76, -0.09], r: [0.28, 0.11, 0.28] },
        { at: [-0.03, 0.88, 0.05], r: [0.25, 0.1, 0.25] },
        { at: [0.02, 0.96, 0], r: [0.16, 0.06, 0.16], near: true },
      ],
      stems: [
        { path: [[0, -0.08, 0], [0.01, 0.3, 0], [0.03, 0.62, 0.01], [0.01, 0.92, 0]],
          radius: [0.036, 0.027, 0.018, 0.006] },
      ],
    },
    {
      ...TREE,
      rough: 0.18,
      bark: BARK.eucalyptus,
      lobes: [
        { at: [-0.06, 0.6, 0.08], r: [0.24, 0.1, 0.24] },
        { at: [0.16, 0.71, -0.02], r: [0.26, 0.1, 0.26] },
        { at: [0.03, 0.83, -0.06], r: [0.3, 0.12, 0.3] },
        { at: [0.11, 0.94, 0.03], r: [0.2, 0.075, 0.2] },
      ],
      stems: [
        { path: [[0, -0.08, 0], [0.02, 0.3, 0.01], [0.07, 0.64, 0], [0.1, 0.93, 0.02]],
          radius: [0.033, 0.025, 0.016, 0.006] },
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
      lobes: [
        { at: [0, 0.5, 0], r: [0.42, 0.11, 0.42] },
        { at: [0.02, 0.67, 0.02], r: [0.33, 0.11, 0.33] },
        { at: [-0.01, 0.83, 0], r: [0.22, 0.1, 0.22] },
        { at: [0, 0.95, 0], r: [0.1, 0.06, 0.1] },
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
  /** x: 1 where the instance colour tints the vertex, y: 1 foliage, 0 bark or rock. */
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
    soup.part.push(1, spec.leafy);
  }
  const index = unit.getIndex();
  if (index) for (let i = 0; i < index.count; i += 1) soup.index.push(base + index.getX(i));
  unit.dispose();
}

/** A tapered tube along a path, open at both ends (the ground and the crown close it). */
function addStem(soup: Soup, stem: Stem, bark: V3, sides: number, shadeFrom: number): void {
  const base = soup.count;
  const rings = stem.path.length;
  for (let r = 0; r < rings; r += 1) {
    const [x, y, z] = stem.path[r];
    // Bark darkens up into the shade of the crown.
    const shade = 1 - 0.45 * smooth(shadeFrom * 0.5, shadeFrom, y);
    for (let s = 0; s < sides; s += 1) {
      const a = (s / sides) * Math.PI * 2 + r * 0.4;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      soup.position.push(x + cx * stem.radius[r], y, z + cz * stem.radius[r]);
      soup.normal.push(cx, 0, cz);
      soup.colour.push(bark[0] * shade, bark[1] * shade, bark[2] * shade);
      soup.part.push(0, 0);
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
 * aClumpPart (tint by the instance colour, foliage).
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
    y0 = Math.min(y0, Math.max(lobe.at[1] - lobe.r[1], spec.floor));
    y1 = Math.max(y1, lobe.at[1] + lobe.r[1]);
    x += lobe.at[0] / lobes.length;
    z += lobe.at[2] / lobes.length;
  }
  const soup = new Soup();
  for (const stem of spec.stems) {
    if (detail === 1 || !stem.near) addStem(soup, stem, spec.bark, detail === 1 ? 6 : 3, y0);
  }
  lobes.forEach((lobe, k) => {
    // The small extra lobes of the near mesh stay coarse: they only break up the outline.
    addLobe(soup, lobe, spec, lobe.near ? 0 : detail, kind * 7 + variant * 3 + k,
      { x, z, y0, y1 }, aspect);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(soup.position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(soup.normal, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(soup.colour, 3));
  geometry.setAttribute('aClumpPart', new Float32BufferAttribute(soup.part, 2));
  geometry.setIndex(soup.index);
  return geometry;
}
