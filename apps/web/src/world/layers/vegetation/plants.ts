/**
 * Procedural plant species of Madeira's south coast. Every species has three variants, each
 * with a detailed and a simplified mesh that share one skeleton. Pure geometry, runs in Node.
 */
import type { BufferGeometry } from 'three';
import { createRng, type Rng } from '../../../util/random';
import type { RealPlant } from './assets';
import { Tile, tileRect, type TileId } from './atlas';
import {
  MeshBuilder,
  add,
  cross,
  mix,
  mixRgb,
  mul,
  rgb,
  shade,
  sub,
  unit,
  type Rgb,
  type V3,
} from './builder';

/** Species in model order. */
export const SPECIES = [
  'palm',
  'banana',
  'laurel',
  'jacaranda',
  'eucalyptus',
  'pine',
  'dragon',
  'agave',
  'bush',
  'bougainvillea',
  'strelitzia',
  'hydrangea',
  'vine',
  'cypress',
] as const;

/** Name of a plant species. */
export type Species = (typeof SPECIES)[number];

/** Variants per species. */
export const VARIANTS = 3;

/** Detail level of a plant mesh: 0 = near, 1 = simplified. */
export type PlantLod = 0 | 1;

/** One variant of a species, ready for instancing. Origin at the foot, y up, metres. */
export interface PlantModel {
  species: Species;
  variant: number;
  /** Detail levels, near first; empty when another variant draws the same real set. */
  lods: BufferGeometry[];
  /** Height above the foot at instance scale 1, metres. */
  height: number;
  /** Largest horizontal distance from the stem, metres. */
  radius: number;
  /** Set when a real plant set replaced the procedural mesh. */
  real?: RealPlant;
}

/** Index of a species variant in the list returned by buildPlantModels. */
export function modelIndex(species: Species, variant: number): number {
  return SPECIES.indexOf(species) * VARIANTS + (((variant % VARIANTS) + VARIANTS) % VARIANTS);
}

const UP: V3 = [0, 1, 0];
const WHITE: Rgb = [1, 1, 1];
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function randomUnit(rng: Rng): V3 {
  const y = rng.range(-1, 1);
  const a = rng.range(0, Math.PI * 2);
  const r = Math.sqrt(1 - y * y);
  return [r * Math.cos(a), y, r * Math.sin(a)];
}

function pickWeighted<T extends { share: number }>(rng: Rng, items: readonly T[]): T {
  let total = 0;
  for (const item of items) total += item.share;
  let roll = rng.next() * total;
  for (const item of items) {
    roll -= item.share;
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

interface Foliage {
  tile: TileId;
  colour: Rgb;
  share: number;
  /** Only on the outer, upper part of the crown (blossom). */
  outer?: boolean;
}

interface CrownSpec {
  centre: V3;
  radius: V3;
  clusters: number;
  cards: number;
  cardSize: number;
  foliage: Foliage[];
  /** Radial range of cluster centres, fraction of the radius. */
  shell: [number, number];
  /** Lowest direction.y of a cluster, -1 = full sphere. */
  bottomCut: number;
  mode: 'random' | 'upright' | 'flat';
  flutter: number;
  /** Opaque inner volume that hides see-through gaps. */
  core?: { colour: Rgb; scale: number };
}

/** Leaf cards on an ellipsoid shell, shaded darker towards the inside and the underside. */
function crown(b: MeshBuilder, rng: Rng, spec: CrownSpec): void {
  const { centre, radius } = spec;
  b.setPuff(centre, 0.8);
  if (spec.core) {
    const core = spec.core;
    const scaled: V3 = [radius[0] * core.scale, radius[1] * core.scale, radius[2] * core.scale];
    const seed = rng.range(0, 10);
    b.blob(
      centre,
      scaled,
      7,
      5,
      tileRect(Tile.Solid),
      (d) => shade(core.colour, 0.6 + 0.4 * Math.max(d[1], 0)),
      (d) => 0.86 + 0.14 * Math.sin(d[0] * 5 + seed) * Math.cos(d[2] * 4 + seed * 2),
    );
  }
  for (let i = 0; i < spec.clusters; i += 1) {
    const y = 1 - ((i + 0.5) / spec.clusters) * (1 - spec.bottomCut);
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const angle = i * GOLDEN + rng.range(-0.3, 0.3);
    const d: V3 = [ring * Math.cos(angle), y, ring * Math.sin(angle)];
    const radial = rng.range(spec.shell[0], spec.shell[1]);
    const clusterCentre: V3 = [
      centre[0] + d[0] * radius[0] * radial,
      centre[1] + d[1] * radius[1] * radial,
      centre[2] + d[2] * radius[2] * radial,
    ];
    const occlusion = (0.66 + 0.34 * radial) * (0.8 + 0.2 * (0.5 + 0.5 * d[1]));
    const options = spec.foliage.filter((f) => !f.outer || (radial > 0.75 && d[1] > -0.25));
    for (let k = 0; k < spec.cards; k += 1) {
      const foliage = pickWeighted(rng, options);
      const rect = tileRect(foliage.tile);
      const half = (spec.cardSize * rng.range(0.8, 1.2)) / 2;
      const offset = mul(randomUnit(rng), spec.cardSize * 0.3);
      const at = add(clusterCentre, offset);
      const colour = shade(foliage.colour, occlusion * rng.range(0.85, 1.12));
      let right: V3;
      let up: V3;
      if (spec.mode === 'upright') {
        const a = rng.range(0, Math.PI * 2);
        right = [Math.cos(a), 0, Math.sin(a)];
        up = UP;
      } else {
        const tilt = spec.mode === 'flat' ? 0.35 : k === 0 ? 0.35 : 1.4;
        const base: V3 = spec.mode === 'flat' ? UP : d;
        const normal = unit(add(base, mul(randomUnit(rng), tilt)));
        right = unit(cross(Math.abs(normal[1]) > 0.9 ? [1, 0, 0] : UP, normal));
        up = cross(normal, right);
        const roll = rng.range(0, Math.PI * 2);
        const cos = Math.cos(roll);
        const sin = Math.sin(roll);
        const r2 = add(mul(right, cos), mul(up, sin));
        up = sub(mul(up, cos), mul(right, sin));
        right = r2;
      }
      b.card(at, mul(right, half), mul(up, half), rect, colour, spec.flutter, rng.chance(0.5));
    }
  }
  b.setPuff(null);
}

interface RosetteSpec {
  origin: V3;
  count: number;
  /** Elevation angle of leaf k of n at the base, radians. */
  elevation: (k: number) => number;
  length: (k: number) => number;
  width: (t: number, k: number) => number;
  /** Total downward turn along the leaf, radians. */
  droop: (k: number) => number;
  segments: number;
  tile: TileId;
  colour: (t: number, k: number) => Rgb;
  fold: number;
  flutter: number;
  /** Azimuth step between leaves; default golden angle. */
  twist?: number;
}

/** Leaves radiating from one point, each a ribbon that arcs outwards and down. */
function rosette(b: MeshBuilder, rng: Rng, spec: RosetteSpec): number {
  let reach = 0;
  const rect = tileRect(spec.tile);
  for (let i = 0; i < spec.count; i += 1) {
    const k = spec.count > 1 ? i / (spec.count - 1) : 0;
    const azimuth = i * (spec.twist ?? GOLDEN) + rng.range(-0.15, 0.15);
    const dir: V3 = [Math.cos(azimuth), 0, Math.sin(azimuth)];
    const side: V3 = [-Math.sin(azimuth), 0, Math.cos(azimuth)];
    const length = spec.length(k) * rng.range(0.92, 1.08);
    const start = spec.elevation(k) + rng.range(-0.06, 0.06);
    const droop = spec.droop(k);
    const spine: V3[] = [spec.origin];
    let p = spec.origin;
    for (let s = 1; s <= spec.segments; s += 1) {
      const t = (s - 0.5) / spec.segments;
      const angle = start - droop * t ** 1.3;
      const step = length / spec.segments;
      p = add(p, add(mul(dir, Math.cos(angle) * step), [0, Math.sin(angle) * step, 0]));
      spine.push(p);
    }
    reach = Math.max(reach, Math.hypot(p[0] - spec.origin[0], p[2] - spec.origin[2]));
    b.ribbon({
      spine,
      side,
      width: (t) => spec.width(t, k),
      fold: spec.fold,
      rect,
      colour: (t) => spec.colour(t, k),
      flutter: (t) => spec.flutter * t * t,
    });
  }
  return reach;
}

interface Built {
  builder: MeshBuilder;
  height: number;
  radius: number;
}

function trunkPath(rng: Rng, height: number, lean: number, steps: number): V3[] {
  const a = rng.range(0, Math.PI * 2);
  const points: V3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const bend = lean * t * t;
    points.push([Math.cos(a) * bend, -0.3 + (height + 0.3) * t, Math.sin(a) * bend]);
  }
  return points;
}

function palm(variant: number, lod: PlantLod): Built {
  const rng = createRng(`vegetation:palm:${variant}`);
  const trunkHeight = [7.5, 5.2, 2.4][variant];
  const frondLength = [4.7, 4.3, 3.7][variant];
  const lean = rng.range(0.1, 0.5);
  const b = new MeshBuilder();
  b.setSway(trunkHeight + 2, 0.22);
  const path = trunkPath(rng, trunkHeight, lean, 5);
  const top = path[path.length - 1];
  const radii = [0.52, 0.4, 0.36, 0.36, 0.5, 0.44];
  const bark = rgb(0x84705a);
  b.tube(
    path,
    radii,
    lod === 0 ? 8 : 5,
    tileRect(Tile.PalmTrunk),
    (t) => mixRgb(bark, rgb(0x9a6a3c), Math.max(0, t - 0.75) * 3),
    false,
    0,
    true,
  );
  const count = lod === 0 ? [56, 50, 42][variant] : 16;
  const green = rgb(0x5c9038);
  const old = rgb(0x8f8c44);
  const reach = rosette(b, rng, {
    origin: add(top, [0, 0.1, 0]),
    count,
    elevation: (k) => 1.42 - 1.85 * k ** 0.85,
    length: (k) => frondLength * (0.82 + 0.18 * Math.sin(Math.PI * Math.min(1, k + 0.25))),
    width: () => (lod === 0 ? 1.45 : 2.2),
    droop: (k) => 0.75 + 0.75 * k,
    segments: lod === 0 ? 5 : 2,
    tile: Tile.PalmFrond,
    colour: (t, k) => shade(mixRgb(green, old, k ** 3 * 0.8), 0.72 + 0.3 * t + 0.12 * (1 - k)),
    fold: lod === 0 ? 0.25 : 0,
    flutter: 0.22,
  });
  if (lod === 0 && variant !== 2) {
    const dates = rgb(0xd9862a);
    for (let i = 0; i < 5; i += 1) {
      const a = rng.range(0, Math.PI * 2);
      const at = add(top, [Math.cos(a) * 0.7, -0.45, Math.sin(a) * 0.7]);
      const right: V3 = [-Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45];
      b.card(at, right, [0, 0.45, 0], tileRect(Tile.Flowers), dates, 0.03);
    }
  }
  return { builder: b, height: trunkHeight + frondLength * 0.75, radius: reach + lean };
}

function banana(variant: number, lod: PlantLod): Built {
  const rng = createRng(`vegetation:banana:${variant}`);
  const b = new MeshBuilder();
  const stems: { at: V3; scale: number }[] = [{ at: [0, 0, 0], scale: [1, 0.9, 1.15][variant] }];
  if (variant === 1) stems.push({ at: [0.8, 0, 0.5], scale: 0.6 });
  if (variant === 2) stems.push({ at: [-0.7, 0, -0.6], scale: 0.5 });
  let height = 0;
  let radius = 0;
  const leaf = rgb(0x6fae3a);
  const deep = rgb(0x4a8a30);
  for (const stem of stems) {
    const h = 2.5 * stem.scale;
    b.setSway(h + 1.5, 0.12);
    const top = add(stem.at, [rng.range(-0.1, 0.1), h, rng.range(-0.1, 0.1)]);
    b.tube(
      [add(stem.at, [0, -0.3, 0]), add(stem.at, [0, h * 0.5, 0]), top],
      [0.17 * stem.scale, 0.13 * stem.scale, 0.08 * stem.scale],
      lod === 0 ? 6 : 4,
      tileRect(Tile.Bark),
      (t) => mixRgb(rgb(0x6b5a3a), rgb(0x8a9a4a), t),
    );
    const reach = rosette(b, rng, {
      origin: top,
      count: lod === 0 ? 9 : 5,
      elevation: (k) => 1.45 - 1.15 * k,
      length: (k) => (2.3 - 0.4 * k) * stem.scale,
      width: () => 0.7 * stem.scale * (lod === 0 ? 1 : 1.25),
      droop: (k) => 0.8 + 0.9 * k,
      segments: lod === 0 ? 4 : 2,
      tile: Tile.BananaLeaf,
      colour: (t, k) => shade(mixRgb(leaf, deep, 0.2 + 0.6 * k), 0.8 + 0.25 * t),
      fold: lod === 0 ? 0.18 : 0,
      flutter: 0.16,
    });
    height = Math.max(height, h + 1.6 * stem.scale);
    radius = Math.max(radius, reach + Math.hypot(stem.at[0], stem.at[2]));
    if (variant === 2 && stem.scale > 1 && lod === 0) {
      const hang = add(top, [0.45, -0.75, 0.2]);
      const stalk: V3[] = [top, add(top, [0.4, -0.1, 0.15]), hang];
      b.tube(stalk, [0.03, 0.03, 0.03], 3, tileRect(Tile.Solid), [0.2, 0.3, 0.08]);
      b.blob(hang, [0.2, 0.34, 0.2], 6, 4, tileRect(Tile.Solid), () => rgb(0xb5c04a));
    }
  }
  return { builder: b, height, radius };
}

interface TreeSpec {
  seed: string;
  height: number;
  trunkRadius: number;
  /** Height of the crown centre and its radii. */
  crownCentreY: number;
  crownRadius: V3;
  /** Height where the trunk ends and limbs start. */
  forkY: number;
  limbs: number;
  bark: Rgb;
  barkTile?: TileId;
  lean: number;
  crown: Omit<CrownSpec, 'centre' | 'radius'>;
  /** Crown of the simplified mesh. */
  crownFar: Pick<CrownSpec, 'clusters' | 'cards' | 'cardSize'>;
  sway: number;
}

function tree(spec: TreeSpec, lod: PlantLod): Built {
  const rng = createRng(spec.seed);
  const b = new MeshBuilder();
  b.setSway(spec.height, spec.sway);
  const path = trunkPath(rng, spec.forkY, spec.lean, 3);
  const fork = path[path.length - 1];
  const r = spec.trunkRadius;
  const rect = tileRect(spec.barkTile ?? Tile.Bark);
  const girth = [r * 1.45, r * 1.05, r * 0.95, r * 0.85];
  b.tube(path, girth, lod === 0 ? 7 : 4, rect, spec.bark, false, 0, true);
  const centre: V3 = [fork[0], spec.crownCentreY, fork[2]];
  for (let i = 0; i < spec.limbs; i += 1) {
    const a = (i / spec.limbs) * Math.PI * 2 + rng.range(-0.4, 0.4);
    const out = rng.range(0.45, 0.7);
    const end: V3 = [
      centre[0] + Math.cos(a) * spec.crownRadius[0] * out,
      centre[1] + spec.crownRadius[1] * rng.range(-0.25, 0.35),
      centre[2] + Math.sin(a) * spec.crownRadius[2] * out,
    ];
    const mid: V3 = [
      (fork[0] + end[0]) / 2 + rng.range(-0.2, 0.2),
      fork[1] + (end[1] - fork[1]) * 0.62,
      (fork[2] + end[2]) / 2 + rng.range(-0.2, 0.2),
    ];
    if (lod === 0 || i < 2) {
      b.tube([fork, mid, end], [r * 0.6, r * 0.38, r * 0.12], lod === 0 ? 5 : 3, rect, spec.bark);
    }
  }
  const crownSpec: CrownSpec = { ...spec.crown, centre, radius: spec.crownRadius };
  if (lod === 1) Object.assign(crownSpec, spec.crownFar);
  crown(b, rng.fork('crown'), crownSpec);
  return {
    builder: b,
    height: spec.crownCentreY + spec.crownRadius[1],
    radius: Math.max(spec.crownRadius[0], spec.crownRadius[2]) + spec.lean,
  };
}

function laurel(variant: number, lod: PlantLod): Built {
  const size = [1, 1.3, 0.72][variant];
  const wide = [1, 1.25, 0.95][variant];
  const leaf = [rgb(0x427837), rgb(0x4c843a), rgb(0x5a8c3c)][variant];
  const radius: V3 = [3.6 * size * wide, 3.1 * size, 3.6 * size * wide];
  return tree(
    {
      seed: `vegetation:laurel:${variant}`,
      height: 9.5 * size,
      trunkRadius: 0.26 * size,
      crownCentreY: 6.2 * size,
      crownRadius: radius,
      forkY: 3 * size,
      limbs: 4,
      bark: rgb(0x5d5348),
      lean: 0.25,
      sway: 0.16,
      crown: {
        clusters: Math.round(30 * wide) + 6,
        cards: 4,
        cardSize: 1.9 * size,
        foliage: [
          { tile: Tile.Broadleaf, colour: leaf, share: 3 },
          { tile: Tile.Dense, colour: shade(leaf, 0.9), share: 2 },
          { tile: Tile.Broadleaf, colour: mixRgb(leaf, rgb(0x7a9a3a), 0.5), share: 1, outer: true },
        ],
        shell: [0.40, 1],
        bottomCut: -0.78,
        mode: 'random',
        flutter: 0.05,
      },
      crownFar: { clusters: 13, cards: 3, cardSize: 3.6 * size },
    },
    lod,
  );
}

function jacaranda(variant: number, lod: PlantLod): Built {
  const size = [1, 1.2, 0.8][variant];
  const bloom = [0.62, 0.5, 0.75][variant];
  const violet = [rgb(0xad8be2), rgb(0x9772d2), rgb(0xbfa7ee)][variant];
  const leaf = rgb(0x54834b);
  return tree(
    {
      seed: `vegetation:jacaranda:${variant}`,
      height: 9 * size,
      trunkRadius: 0.2 * size,
      crownCentreY: 6.4 * size,
      crownRadius: [4.4 * size, 2.5 * size, 4.4 * size],
      forkY: 2.8 * size,
      limbs: 5,
      bark: rgb(0x6a5f55),
      lean: 0.5,
      sway: 0.2,
      crown: {
        clusters: 35,
        cards: 3,
        cardSize: 2 * size,
        foliage: [
          { tile: Tile.Fine, colour: leaf, share: 1 - bloom },
          { tile: Tile.Dense, colour: shade(leaf, 0.78), share: 0.16 },
          { tile: Tile.Flowers, colour: violet, share: bloom * 0.7 },
          { tile: Tile.Flowers, colour: mixRgb(violet, WHITE, 0.25), share: bloom, outer: true },
        ],
        shell: [0.41, 1],
        bottomCut: -0.48,
        mode: 'random',
        flutter: 0.07,
        // An open crown shows branches and patches of sky from the pavement.
      },
      crownFar: { clusters: 12, cards: 3, cardSize: 3.4 * size },
    },
    lod,
  );
}

function cypress(variant: number, lod: PlantLod): Built {
  const size = [1, 1.25, 0.8][variant];
  const leaf = rgb(0x3a6a40);
  return tree(
    {
      seed: `vegetation:cypress:${variant}`,
      height: 11 * size,
      trunkRadius: 0.18 * size,
      crownCentreY: 6 * size,
      crownRadius: [1.05 * size, 5.3 * size, 1.05 * size],
      forkY: 1.2 * size,
      limbs: 0,
      bark: rgb(0x5a4a3c),
      lean: 0.05,
      sway: 0.3,
      crown: {
        clusters: 44,
        cards: 2,
        cardSize: 1.7 * size,
        foliage: [{ tile: Tile.Dense, colour: leaf, share: 1 }],
        shell: [0.72, 0.98],
        bottomCut: -0.95,
        mode: 'random',
        flutter: 0.04,
        core: { colour: shade(leaf, 0.75), scale: 0.72 },
      },
      crownFar: { clusters: 14, cards: 2, cardSize: 2.6 * size },
    },
    lod,
  );
}

function eucalyptus(variant: number, lod: PlantLod): Built {
  const rng = createRng(`vegetation:eucalyptus:${variant}`);
  const height = [21, 25, 16][variant];
  const b = new MeshBuilder();
  b.setSway(height, 0.5);
  const path = trunkPath(rng, height * 0.92, rng.range(0.5, 1.4), 5);
  const r = 0.34 * (height / 21);
  const bark = rgb(0xb5a890);
  b.tube(
    path,
    [r * 1.3, r, r * 0.8, r * 0.6, r * 0.38, r * 0.12],
    lod === 0 ? 7 : 4,
    tileRect(Tile.Bark),
    (t) => mixRgb(rgb(0x8a7862), bark, Math.min(1, t * 3)),
    false,
    0,
    true,
  );
  const leaf = [rgb(0x6f927a), rgb(0x66896e), rgb(0x7c9c7c)][variant];
  const clumps = 9;
  let radius = 0;
  for (let i = 0; i < clumps; i += 1) {
    const t = 0.42 + 0.58 * (i / (clumps - 1));
    const at = path[Math.min(path.length - 1, Math.round(t * (path.length - 1)))];
    const base: V3 = [at[0], -0.3 + (height * 0.92 + 0.3) * t, at[2]];
    const a = i * GOLDEN + rng.range(-0.3, 0.3);
    const out = (1 - 0.6 * (t - 0.42)) * rng.range(2.2, 3.6);
    const end: V3 = [
      base[0] + Math.cos(a) * out,
      base[1] + out * 0.75,
      base[2] + Math.sin(a) * out,
    ];
    radius = Math.max(radius, Math.hypot(end[0], end[2]) + 1.6);
    if (lod === 0) {
      b.tube([base, end], [r * 0.3, 0.04], 4, tileRect(Tile.Bark), bark);
    }
    crown(b, rng.fork(i), {
      centre: end,
      radius: [2, 1.7, 2],
      clusters: lod === 0 ? 6 : 2,
      cards: lod === 0 ? 3 : 2,
      cardSize: lod === 0 ? 2.5 : 4.2,
      foliage: [
        { tile: Tile.Eucalypt, colour: leaf, share: 3 },
        { tile: Tile.Broadleaf, colour: shade(leaf, 0.85), share: 1 },
      ],
      shell: [0.3, 0.9],
      bottomCut: -0.6,
      mode: 'upright',
      flutter: 0.12,
    });
  }
  return { builder: b, height: height + 1.5, radius };
}

function pine(variant: number, lod: PlantLod): Built {
  const size = [1, 1.2, 0.75][variant];
  const leaf = [rgb(0x44703f), rgb(0x3c683a), rgb(0x4f7a44)][variant];
  const height = 15 * size;
  return tree(
    {
      seed: `vegetation:pine:${variant}`,
      height,
      trunkRadius: 0.27 * size,
      crownCentreY: height * 0.78,
      crownRadius: [4.3 * size, 3.1 * size, 4.3 * size],
      forkY: height * 0.6,
      limbs: 5,
      bark: rgb(0x7a5440),
      lean: 0.9,
      sway: 0.3,
      crown: {
        clusters: 30,
        cards: 3,
        cardSize: 2.5 * size,
        foliage: [
          { tile: Tile.Needles, colour: leaf, share: 3 },
          { tile: Tile.Needles, colour: mixRgb(leaf, rgb(0x8aa050), 0.4), share: 1, outer: true },
        ],
        shell: [0.6, 1],
        bottomCut: -0.35,
        mode: 'random',
        flutter: 0.05,
        core: { colour: shade(leaf, 0.65), scale: 0.55 },
      },
      crownFar: { clusters: 9, cards: 2, cardSize: 4.4 * size },
    },
    lod,
  );
}

function dragon(variant: number, lod: PlantLod): Built {
  const rng = createRng(`vegetation:dragon:${variant}`);
  const height = [5.5, 7.5, 3.8][variant];
  const b = new MeshBuilder();
  b.setSway(height, 0.04);
  const bark = rgb(0x9a9184);
  const r = 0.38 * (height / 5.5);
  const forkY = height * 0.45;
  const barkRect = tileRect(Tile.Bark);
  b.tube(
    [
      [0, -0.3, 0],
      [0, forkY * 0.5, 0],
      [0, forkY, 0],
    ],
    [r * 1.35, r, r * 1.05],
    lod === 0 ? 7 : 4,
    barkRect,
    bark,
  );
  const leaf = [rgb(0x5f8558), rgb(0x587e52), rgb(0x6a8f5e)][variant];
  const rect = tileRect(Tile.Rosette);
  const spread = height * 0.52;
  const limbs = variant === 2 ? 4 : 6;
  const perLimb = variant === 2 ? 2 : 3;
  const fork: V3 = [0, forkY, 0];
  for (let i = 0; i < limbs; i += 1) {
    const a = (i / limbs) * Math.PI * 2 + rng.range(-0.25, 0.25);
    const out = spread * rng.range(0.45, 0.6);
    const knee: V3 = [Math.cos(a) * out, forkY + height * 0.2, Math.sin(a) * out];
    if (lod === 0 || i % 2 === 0) {
      b.tube([fork, knee], [r * 0.6, r * 0.42], lod === 0 ? 5 : 3, barkRect, bark);
    }
    for (let k = 0; k < perLimb; k += 1) {
      const ta = a + (k - (perLimb - 1) / 2) * 0.62 + rng.range(-0.15, 0.15);
      const reach = spread * rng.range(0.78, 1) * (k === 1 ? 0.62 : 1);
      const lift = height * (k === 1 ? 0.5 : 0.4) * rng.range(0.9, 1.08);
      const tip: V3 = [Math.cos(ta) * reach, forkY + lift, Math.sin(ta) * reach];
      if (lod === 0) b.tube([knee, tip], [r * 0.4, r * 0.24], 4, barkRect, bark);
      const size = 2.5 * (height / 5.5) * (lod === 0 ? 1 : 1.2);
      const up = unit([tip[0] * 0.25, spread, tip[2] * 0.25]);
      const cards = lod === 0 ? 3 : 2;
      const start = rng.range(0, Math.PI);
      for (let c = 0; c < cards; c += 1) {
        const ca = start + (c / cards) * Math.PI;
        const right = unit(cross(up, cross([Math.cos(ca), 0, Math.sin(ca)], up)));
        const tone = shade(leaf, rng.range(0.85, 1.12));
        const at = add(tip, mul(up, size * 0.4));
        b.card(at, mul(right, size / 2), mul(up, size * 0.5), rect, tone);
      }
    }
  }
  return { builder: b, height: forkY + height * 0.5 + 1.6, radius: spread + 1 };
}

function agave(variant: number, lod: PlantLod): Built {
  const rng = createRng(`vegetation:agave:${variant}`);
  const size = [0.85, 1.25, 0.7][variant];
  const b = new MeshBuilder();
  const base = [rgb(0x7f9a84), rgb(0x6f8f8a), rgb(0x86a070)][variant];
  const reach = rosette(b, rng, {
    origin: [0, 0.05, 0],
    count: lod === 0 ? 20 : 9,
    elevation: (k) => 1.45 - 1.2 * k ** 0.8,
    length: (k) => size * (0.8 + 0.35 * Math.sin(Math.PI * Math.min(1, k + 0.3))),
    width: (t) => size * 0.24 * (lod === 0 ? 1 : 1.5) * Math.min(1, 0.55 + t * 2) * (1 - t) ** 0.75,
    droop: (k) => 0.15 + 0.5 * k,
    segments: lod === 0 ? 3 : 2,
    tile: Tile.Solid,
    colour: (t, k) => shade(base, (0.62 + 0.4 * t) * (1.05 - 0.3 * k)),
    fold: 0.4,
    flutter: 0,
  });
  let height = size * 1.05;
  if (variant === 2 && lod === 0) {
    b.tube(
      [
        [0, 0.2, 0],
        [0.05, 1.0, 0],
        [0.08, 1.5, 0.02],
      ],
      [0.03, 0.025, 0.02],
      4,
      tileRect(Tile.Solid),
      rgb(0x6a7a4a),
    );
    b.blob([0.08, 1.62, 0.02], [0.09, 0.26, 0.09], 5, 4, tileRect(Tile.Solid), (d) =>
      mixRgb(rgb(0xd9482a), rgb(0xf08a3a), 0.5 - 0.5 * d[1]),
    );
    height = 1.9;
  }
  return { builder: b, height, radius: reach };
}

function mound(
  seed: string,
  lod: PlantLod,
  radius: V3,
  foliage: Foliage[],
  core: Rgb,
  clusters: number,
  cardSize: number,
): Built {
  const rng = createRng(seed);
  const b = new MeshBuilder();
  b.setSway(radius[1] * 2, 0.03);
  crown(b, rng, {
    centre: [0, radius[1] * 0.55, 0],
    radius,
    clusters: lod === 0 ? clusters : Math.max(6, Math.round(clusters / 3)),
    cards: lod === 0 ? 3 : 2,
    cardSize: lod === 0 ? cardSize : cardSize * 1.8,
    foliage,
    shell: [0.62, 0.95],
    bottomCut: -0.3,
    mode: 'random',
    flutter: 0.03,
    core: { colour: core, scale: 0.6 },
  });
  return {
    builder: b,
    height: radius[1] * 1.6,
    radius: Math.max(radius[0], radius[2]),
  };
}

function bush(variant: number, lod: PlantLod): Built {
  const leaf = [rgb(0x548440), rgb(0x5e8c42), rgb(0x48783c)][variant];
  const radius: V3[] = [
    [0.95, 0.9, 0.95],
    [1.5, 0.75, 1.3],
    [1.3, 0.62, 0.55],
  ];
  const foliage: Foliage[] = [
    { tile: Tile.Dense, colour: leaf, share: 3 },
    { tile: Tile.Broadleaf, colour: mixRgb(leaf, rgb(0x7a9a3a), 0.35), share: 2 },
  ];
  if (variant === 1) {
    foliage.push({ tile: Tile.Flowers, colour: rgb(0xe07a9a), share: 1.6, outer: true });
  }
  const core = shade(leaf, 0.62);
  return mound(`vegetation:bush:${variant}`, lod, radius[variant], foliage, core, 24, 1.15);
}

/**
 * Four flowering canes trained along a wall. Placement points local +z towards the street,
 * so the roots and taller fan sit behind the anchor. Both levels share the same bends and
 * hanging tips. Their 216 / 96 triangles fit the old mound's 236 / 96 budget.
 */
function bougainvillea(variant: number, lod: PlantLod): Built {
  const rng = createRng(`vegetation:bougainvillea:${variant}`);
  const b = new MeshBuilder();
  const petal = [rgb(0xec367d), rgb(0xbe4acd), rgb(0xf76749)][variant];
  const sunlit = mixRgb(petal, WHITE, 0.16);
  const leaf = rgb(0x488440);
  const bark = rgb(0x76523b);
  const flowers = tileRect(Tile.Flowers);
  const leaves = tileRect(Tile.Dense);
  const steps = lod === 0 ? 7 : 3;
  b.setSway(2.72, 0.025);
  b.setPuff([0, 1.45, -0.6], 0.45);
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -1 : 1;
    const outside = i === 0 || i === 3;
    const x = side * (outside ? 1.46 : 0.54);
    const top = (outside ? 1.55 : 1.88) + rng.range(-0.09, 0.09);
    const root: V3 = [side * 0.1, -0.15, -0.38];
    const bend: V3 = [x * 0.66, top, -0.36];
    const tip: V3 = [x, top - rng.range(0.4, 0.97), 0.04];
    b.tube([root, bend, tip], [0.048, 0.027, 0.009], 3, tileRect(Tile.Bark), bark);
    for (let j = 0; j < steps; j++) {
      // Climb to the elbow, then drape the brightest bracts over the front of the leaves.
      const t = j / (steps - 1);
      const at = t < 0.5 ? mix(root, bend, 0.28 + t * 1.44) : mix(bend, tip, 2 * t - 1);
      const half = (lod === 0 ? 0.54 : 0.78) * (1 - 0.35 * t ** 4);
      const tilt = Math.sin((i + t) * 7) * 0.12;
      const rise = half * 0.75;
      const right: V3 = [half, tilt, 0.1 * side];
      const up: V3 = [-tilt, rise, -0.14];
      b.card(at, right, up, leaves, shade(leaf, 0.65 + t * 0.35), 0.025);
      if (lod === 0) {
        b.card(at, [0.3, -tilt, -0.31 * side], up, leaves, shade(leaf, 0.82), 0.03);
      }
      const spray = add(at, [0.06 * side, 0.04, 0.14]);
      const tint = t < 0.4 ? shade(petal, 0.56) : mixRgb(petal, sunlit, 2 * (1 - t) * t);
      b.card(spray, [half, -tilt, -0.09 * side], [tilt, rise, 0.08], flowers, tint, 0.04);
    }
  }
  return { builder: b, height: 2.72, radius: 2.5 };
}

function hydrangea(variant: number, lod: PlantLod): Built {
  const flower = [rgb(0x6f8fdc), rgb(0xd98ac0), rgb(0xd6d0ee)][variant];
  const leaf = rgb(0x4f8040);
  return mound(
    `vegetation:hydrangea:${variant}`,
    lod,
    [0.85, 0.7, 0.85],
    [
      { tile: Tile.Hydrangea, colour: flower, share: 3, outer: true },
      { tile: Tile.Vine, colour: leaf, share: 2.4 },
    ],
    shade(leaf, 0.62),
    22,
    0.95,
  );
}

function strelitzia(variant: number, lod: PlantLod): Built {
  const rng = createRng(`vegetation:strelitzia:${variant}`);
  const size = [1, 1.2, 0.85][variant];
  const b = new MeshBuilder();
  b.setSway(2, 0.04);
  const leaf = rgb(0x5a8c4c);
  const reach = rosette(b, rng, {
    origin: [0, 0, 0],
    count: lod === 0 ? 11 : 6,
    elevation: (k) => 1.5 - 0.5 * k,
    length: (k) => size * (1.75 - 0.45 * k),
    width: () => size * 0.46 * (lod === 0 ? 1 : 1.3),
    droop: (k) => 0.2 + 0.45 * k,
    segments: lod === 0 ? 3 : 2,
    tile: Tile.BananaLeaf,
    colour: (t, k) => shade(leaf, 0.75 + 0.3 * t - 0.15 * k),
    fold: lod === 0 ? 0.15 : 0,
    flutter: 0.05,
  });
  const flowers = lod === 0 ? 4 : 2;
  for (let i = 0; i < flowers; i += 1) {
    const a = rng.range(0, Math.PI * 2);
    const out = rng.range(0.25, 0.5) * size;
    const top: V3 = [Math.cos(a) * out, size * rng.range(1.15, 1.5), Math.sin(a) * out];
    if (lod === 0) {
      b.tube([[0, 0, 0], top], [0.018, 0.014], 3, tileRect(Tile.Solid), rgb(0x55773a));
    }
    const right: V3 = [-Math.sin(a) * 0.28 * size, 0, Math.cos(a) * 0.28 * size];
    b.card(add(top, [0, 0.12 * size, 0]), right, [0, 0.28 * size, 0], tileRect(Tile.Strelitzia), [
      1, 1, 1,
    ]);
  }
  return { builder: b, height: size * 1.8, radius: Math.max(reach, 0.6) };
}

function vine(variant: number, lod: PlantLod): Built {
  const rng = createRng(`vegetation:vine:${variant}`);
  const b = new MeshBuilder();
  const halfX = [2.1, 1.8, 2.4][variant];
  const halfZ = [1.5, 1.8, 1.3][variant];
  const top = 1.95;
  const leaf = [rgb(0x5f8a35), rgb(0x6b9438), rgb(0x55803a)][variant];
  const rect = tileRect(Tile.Vine);
  b.setSway(3, 0.02);
  if (lod === 0) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = sx * halfX * 0.92;
        const z = sz * halfZ * 0.92;
        b.tube(
          [
            [x, -0.3, z],
            [x, top, z],
          ],
          [0.05, 0.05],
          4,
          tileRect(Tile.Solid),
          rgb(0x8a8880),
        );
      }
    }
  }
  b.setPuff([0, top - 2.5, 0], 0.5);
  const nx = lod === 0 ? 3 : 2;
  const nz = lod === 0 ? 2 : 1;
  for (let ix = 0; ix < nx; ix += 1) {
    for (let iz = 0; iz < nz; iz += 1) {
      const x = (((ix + 0.5) / nx) * 2 - 1) * halfX;
      const z = (((iz + 0.5) / nz) * 2 - 1) * halfZ;
      const hx = (halfX / nx) * 1.25;
      const hz = (halfZ / nz) * 1.25;
      const tilt = rng.range(-0.12, 0.12);
      const tone = shade(leaf, rng.range(0.85, 1.1));
      const y = top + rng.range(-0.08, 0.1);
      b.card([x, y, z], [hx, tilt * hx, 0], [0, -tilt * hz, hz], rect, tone);
      if (lod === 0) {
        const a = rng.range(0, Math.PI);
        const right: V3 = [Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7];
        b.card([x, top - 0.3, z], right, [0, 0.4, 0], rect, shade(tone, 0.8), 0.04);
      }
    }
  }
  const skirts = lod === 0 ? 8 : 4;
  for (let i = 0; i < skirts; i += 1) {
    const a = (i / skirts) * Math.PI * 2 + 0.4;
    const x = Math.cos(a) * halfX * 0.95;
    const z = Math.sin(a) * halfZ * 0.95;
    const right: V3 = [-Math.sin(a) * 0.9, 0, Math.cos(a) * 0.9];
    b.card([x, top - 0.35, z], right, [0, 0.5, 0], rect, shade(leaf, rng.range(0.8, 1.05)), 0.04);
  }
  b.setPuff(null);
  return { builder: b, height: top + 0.25, radius: Math.hypot(halfX, halfZ) };
}

const BUILDERS: Record<Species, (variant: number, lod: PlantLod) => Built> = {
  palm,
  banana,
  laurel,
  jacaranda,
  eucalyptus,
  pine,
  dragon,
  agave,
  bush,
  bougainvillea,
  strelitzia,
  hydrangea,
  vine,
  cypress,
};

/** Build one species variant with both detail levels. */
export function buildPlantModel(species: Species, variant: number): PlantModel {
  const near = BUILDERS[species](variant, 0);
  const far = BUILDERS[species](variant, 1);
  return {
    species,
    variant,
    lods: [near.builder.build(), far.builder.build()],
    height: near.height,
    radius: near.radius,
  };
}

/** All species and variants, ordered so that modelIndex(species, variant) addresses them. */
export function buildPlantModels(): PlantModel[] {
  const models: PlantModel[] = [];
  for (const species of SPECIES) {
    for (let variant = 0; variant < VARIANTS; variant += 1) {
      models.push(buildPlantModel(species, variant));
    }
  }
  return models;
}
