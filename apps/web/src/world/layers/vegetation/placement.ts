/**
 * Deterministic plant placement: mapped trees first, then scatter by land cover, mapped areas
 * and elevation. Nothing lands on roads, in buildings or in the sea. Pure, no three.
 */
import { channelFootprint } from '../../channel-cut';
import { fbm2, hash2i, hashInt } from '../../../util/random';
import { Landcover, type Vec2 } from '../../format';
import {
  heightAt,
  isInside,
  isSea,
  landcoverAt,
  slopeAt,
  type HeightGrid,
} from '../../heightfield';
import { runToEnd } from '../../../render/slices';
import { Occ, Zone, type Occupancy } from './occupancy';
import { SPECIES, VARIANTS, modelIndex, type Species } from './plants';

/** Placed plants as parallel arrays. */
export interface PlantSet {
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** Index into the model list, see modelIndex. */
  model: Uint16Array;
  /** Horizontal scale factor. */
  scale: Float32Array;
  /** Vertical scale factor. */
  scaleY: Float32Array;
  /** Rotation about the vertical axis, radians. */
  rot: Float32Array;
  /** Colour multiplier, 3 floats per plant. */
  tint: Float32Array;
}

/** Input of placePlants. */
export interface PlacementInput {
  grid: HeightGrid;
  /** Mapped tree positions. */
  trees: readonly Vec2[];
  occupancy: Occupancy;
  /** Plants per area relative to the medium tier (1 = medium). */
  density: number;
  /** Upper bound for the number of plants; scattered plants are thinned to fit. */
  maxPlants: number;
  seed: number;
  /**
   * Circles kept free of scattered and wall plants (mapped trees stay), e.g. the places where
   * the story frames figures in front of a door.
   */
  clearings?: readonly PlantClearing[];
  /** The two gardens flanking the fictional south gate, on the full playable map. */
  coworkGarden?: boolean;
}

/** A circle on the ground without scattered plants, metres. */
export interface PlantClearing {
  x: number;
  z: number;
  radiusM: number;
}

/** Channel of mapped trees in placePlants; they ignore clearings. */
const MAPPED_CHANNEL = 10;

type Weights = Partial<Record<Species, number>>;

/** Ground class used for scattering. */
export type Ground =
  | 'none'
  | 'forest'
  | 'scrub'
  | 'grass'
  | 'park'
  | 'cemetery'
  | 'urban'
  | 'farm'
  | 'vineyard'
  | 'flowerbed'
  | 'rock';

/** Ground class from a mapped area (wins) or the land cover raster. */
export function groundClass(zone: number, landcover: number): Ground {
  switch (zone) {
    case Zone.Bare:
    case Zone.Seating:
      return 'none';
    case Zone.Flowerbed:
      return 'flowerbed';
    case Zone.Park:
      return 'park';
    case Zone.Cemetery:
      return 'cemetery';
    case Zone.Orchard:
      return 'farm';
    case Zone.Vineyard:
      return 'vineyard';
    case Zone.Forest:
      return 'forest';
    case Zone.Scrub:
      return 'scrub';
    case Zone.Grass:
      return 'grass';
    default:
      break;
  }
  switch (landcover) {
    case Landcover.Forest:
      return 'forest';
    case Landcover.Farmland:
      return 'farm';
    case Landcover.Grass:
      return 'grass';
    case Landcover.Scrub:
      return 'scrub';
    case Landcover.Urban:
      return 'urban';
    case Landcover.Rock:
      return 'rock';
    default:
      return 'none';
  }
}

/** Elevation up to which bananas grow on the south coast, metres. */
export const BANANA_LINE_M = 300;

/** Tree mix by ground class and elevation. */
export function treeWeights(ground: Ground, elevation: number): Weights {
  switch (ground) {
    case 'forest':
      if (elevation < 300) return { laurel: 5, eucalyptus: 2.5, pine: 1.5 };
      if (elevation < 700) return { eucalyptus: 5, pine: 3, laurel: 3 };
      return { laurel: 6, pine: 2, eucalyptus: 2 };
    case 'scrub':
      return elevation < 250
        ? { pine: 4, laurel: 3, dragon: 1.2, eucalyptus: 1.5 }
        : { pine: 5, eucalyptus: 3, laurel: 2 };
    case 'grass':
      return elevation < 200
        ? { laurel: 5, jacaranda: 1.5, palm: 1.8, pine: 1.5 }
        : { laurel: 5, pine: 3, eucalyptus: 1.5, jacaranda: 0.5 };
    case 'park':
      return elevation < 350
        ? { palm: 2.5, jacaranda: 2.4, laurel: 2.5, dragon: 1, cypress: 0.6, pine: 0.8 }
        : { laurel: 3, jacaranda: 1.2, pine: 2, cypress: 1, eucalyptus: 1, palm: 0.6 };
    case 'cemetery':
      return { cypress: 8, palm: 1.5 };
    case 'urban':
      if (elevation < 150) {
        return {
          palm: 2.8,
          laurel: 2.7,
          jacaranda: 1.5,
          banana: 1.2,
          cypress: 0.6,
          dragon: 0.5,
          pine: 0.7,
        };
      }
      if (elevation < 450) {
        return {
          laurel: 3,
          banana: 2,
          jacaranda: 1.2,
          palm: 1.2,
          pine: 1,
          cypress: 0.8,
          eucalyptus: 0.8,
        };
      }
      return { laurel: 3.5, pine: 2.5, eucalyptus: 2.5, cypress: 1, jacaranda: 0.5 };
    case 'farm':
    case 'vineyard':
      return { laurel: 2, palm: elevation < 200 ? 1 : 0, pine: 1 };
    default:
      return {};
  }
}

/** Shrub and flower mix by ground class and elevation. */
export function shrubWeights(ground: Ground, elevation: number): Weights {
  const high = elevation > 300;
  switch (ground) {
    case 'forest':
      return { bush: 1 };
    case 'scrub':
      return elevation > 500 ? { bush: 9, agave: 1 } : { bush: 5.5, agave: 3.5 };
    case 'grass':
      return { bush: 7, agave: 1.5, hydrangea: high ? 3 : 1 };
    case 'park':
      return { hydrangea: high ? 5 : 2.5, strelitzia: high ? 1 : 3, bush: 3, agave: 1.5 };
    case 'cemetery':
      return { bush: 3, hydrangea: 1 };
    case 'urban':
      return { bush: 5, hydrangea: high ? 3.5 : 1.5, strelitzia: high ? 0.5 : 1.8, agave: 1.5 };
    case 'flowerbed':
      return { hydrangea: high ? 6 : 3, strelitzia: high ? 1 : 3.5, agave: 1.5, bush: 1.5 };
    case 'rock':
      return { agave: 7, bush: 3 };
    default:
      return {};
  }
}

/** Street tree mix for a mapped tree next to a road. */
export function streetTreeWeights(elevation: number): Weights {
  if (elevation < 12) return { palm: 7, jacaranda: 1.5, laurel: 1.5 };
  if (elevation < 120) return { jacaranda: 4.5, palm: 2.5, laurel: 3 };
  return { jacaranda: 4, laurel: 5, palm: 1 };
}

/** Pick a species from weights with a uniform roll in [0, 1). */
export function pickSpecies(weights: Weights, roll: number): Species | null {
  let total = 0;
  for (const species of SPECIES) total += weights[species] ?? 0;
  if (total <= 0) return null;
  let rest = roll * total;
  for (const species of SPECIES) {
    const weight = weights[species] ?? 0;
    if (weight <= 0) continue;
    rest -= weight;
    if (rest < 0) return species;
  }
  return null;
}

const TREE_CHANCE: Record<Ground, number> = {
  none: 0,
  forest: 0.88,
  scrub: 0.05,
  grass: 0.07,
  park: 0.32,
  cemetery: 0.3,
  urban: 0.11,
  farm: 0.02,
  vineyard: 0.02,
  flowerbed: 0,
  rock: 0,
};

const SHRUB_CHANCE: Record<Ground, number> = {
  none: 0,
  forest: 0.06,
  scrub: 0.5,
  grass: 0.06,
  park: 0.2,
  cemetery: 0.1,
  urban: 0.05,
  farm: 0,
  vineyard: 0,
  flowerbed: 0,
  rock: 0.08,
};

const LARGE: ReadonlySet<Species> = new Set<Species>([
  'palm',
  'laurel',
  'jacaranda',
  'eucalyptus',
  'pine',
  'dragon',
  'cypress',
]);

interface Draft {
  x: number;
  z: number;
  species: Species;
  variant: number;
  scale: number;
  scaleY: number;
  rot: number;
  /** Mapped trees and wall plants survive thinning. */
  keep: boolean;
  key: number;
}

/** Place all plants of a world. Same input, same output. */
export function placePlants(input: PlacementInput): PlantSet {
  return runToEnd(placePlantsInSteps(input));
}

/**
 * placePlants as steps: yields after every lattice row, so a caller can spread the work over
 * frames (runInSlices) while another quality tier is shown. Same input, same output.
 */
export function* placePlantsInSteps(input: PlacementInput): Generator<void, PlantSet> {
  const { grid, occupancy: occ, seed } = input;
  const drafts: Draft[] = [];
  const channels = channelFootprint(grid.channelCuts);
  const spacingScale = 1 / Math.sqrt(Math.max(input.density, 0.05));
  const halfX = grid.sizeX / 2;
  const halfZ = grid.sizeZ / 2;
  const taken = new Set<number>();
  const takenKey = (x: number, z: number): number =>
    (Math.floor((x + halfX) / 4) + 1) * 8192 + Math.floor((z + halfZ) / 4) + 1;

  const clearings = input.clearings ?? [];
  const inClearing = (x: number, z: number): boolean =>
    clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.radiusM);

  /** Uniform float in [0, 1) for a lattice point and a channel. */
  const rand = (i: number, j: number, channel: number): number =>
    hashInt(hash2i(i, j, seed) ^ Math.imul(channel + 1, 0x9e3779b1)) / 4294967296;

  function push(
    x: number,
    z: number,
    species: Species,
    i: number,
    j: number,
    channel: number,
    keep: boolean,
    rot?: number,
  ): void {
    if (channels?.contains(x, z)) return;
    if (channel !== MAPPED_CHANNEL && inClearing(x, z)) return;
    const big = LARGE.has(species);
    const spread = big ? 0.22 : 0.3;
    const size = 1 + (rand(i, j, channel + 1) + rand(i, j, channel + 2) - 1) * spread;
    drafts.push({
      x,
      z,
      species,
      variant: Math.floor(rand(i, j, channel + 3) * VARIANTS),
      scale: size,
      scaleY: size * (0.92 + 0.2 * rand(i, j, channel + 4)),
      rot: rot ?? rand(i, j, channel + 5) * Math.PI * 2,
      keep,
      key: hash2i(i, j, seed + channel),
    });
  }

  input.trees.forEach(([x, z], index) => {
    if (!isInside(grid, x, z, 2) || isSea(grid, x, z)) return;
    if (occ.at(x, z) & Occ.Building) return;
    const elevation = heightAt(grid, x, z);
    const ground = groundClass(occ.zoneAt(x, z), landcoverAt(grid, x, z));
    const road = occ.roadNear(x, z);
    let weights: Weights;
    let roll = rand(index, 7, 0);
    if (ground === 'park' || ground === 'cemetery' || ground === 'forest') {
      weights = treeWeights(ground, elevation);
    } else if (road >= 0) {
      weights = streetTreeWeights(elevation);
      roll = (hashInt(road ^ seed) / 4294967296) * 0.85 + roll * 0.15;
    } else {
      weights = { ...treeWeights('urban', elevation), banana: 0 };
    }
    const species = pickSpecies(weights, roll) ?? 'laurel';
    push(x, z, species, index, 7, MAPPED_CHANNEL, true);
    taken.add(takenKey(x, z));
  });

  if (input.coworkGarden) {
    // Leave the stunt approach (z=765.5), both downhill lanes and the cross street unobstructed.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const x = 159.25 + side * (4.25 + 0.6 * rand(i, side, 150));
        const z = 773.5 + i * 2.25;
        const shrub = i % 3 === 0 ? 'hydrangea' : 'strelitzia';
        if (!occ.blocked(x, z, Occ.Building | Occ.Path | Occ.Road, 0.9)) {
          push(x, z, shrub, i, side, 151, true);
        }
        if (i !== 1 && i !== 6) continue;
        const tx = x + side * 3.1;
        if (taken.has(takenKey(tx, z)) || occ.blocked(tx, z, Occ.Building | Occ.Path | Occ.Road, 2.1)) continue;
        push(tx, z, i === 1 ? 'palm' : 'jacaranda', i, side, 158, true);
        taken.add(takenKey(tx, z));
      }
    }
  }

  /** Visit a jittered lattice over the whole world; yields after every row. */
  function* scatter(
    spacing: number,
    jitter: number,
    channel: number,
    wanted: (ground: Ground) => boolean,
    visit: (x: number, z: number, i: number, j: number, ground: Ground, elevation: number) => void,
  ): Generator<void> {
    const cols = Math.ceil(grid.sizeX / spacing);
    const rows = Math.ceil(grid.sizeZ / spacing);
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < cols; i += 1) {
        const h = hash2i(i, j, seed + channel);
        const x = -halfX + (i + 0.5 + ((h & 0xffff) / 65536 - 0.5) * jitter) * spacing;
        const z = -halfZ + (j + 0.5 + ((h >>> 16) / 65536 - 0.5) * jitter) * spacing;
        const cover = landcoverAt(grid, x, z);
        if (cover === Landcover.Sea || cover === Landcover.Sand) continue;
        const ground = groundClass(occ.zoneAt(x, z), cover);
        if (!wanted(ground) || !isInside(grid, x, z, 6)) continue;
        const elevation = heightAt(grid, x, z);
        if (elevation < grid.seaLevel + 0.6) continue;
        visit(x, z, i, j, ground, elevation);
      }
      yield;
    }
  }

  const grows = (chances: Record<Ground, number>) => (ground: Ground) => chances[ground] > 0;

  yield* scatter(
    7.5 * spacingScale,
    0.9,
    20,
    grows(TREE_CHANCE),
    (x, z, i, j, ground, elevation) => {
      let chance = TREE_CHANCE[ground];
      // The clearing noise only ever lowers the chance: skip it where the roll fails anyway.
      if (rand(i, j, 22) >= chance) return;
      if (ground === 'forest') {
        const clearing = fbm2(x / 70, z / 70, { octaves: 3, seed: seed + 5 });
        chance *= Math.min(1, Math.max(0.15, (clearing - 0.22) * 5));
      }
      if (rand(i, j, 22) >= chance) return;
      if (taken.has(takenKey(x, z))) return;
      if (slopeAt(grid, x, z) > 1.05) return;
      const clearance = ground === 'urban' ? 2.6 : 1.6;
      if (occ.blocked(x, z, Occ.Road | Occ.Building, clearance)) return;
      if (occ.at(x, z) & Occ.Path) return;
      const patch = fbm2(x / 190, z / 190, { octaves: 2, seed: seed + 9 });
      const roll = (patch * 2.6 + rand(i, j, 23) * 0.45) % 1;
      const pick = ground === 'forest' ? roll : rand(i, j, 23);
      const species = pickSpecies(treeWeights(ground, elevation), pick);
      if (species) push(x, z, species, i, j, 30, false);
    },
  );

  yield* scatter(
    4.5 * spacingScale,
    0.95,
    40,
    grows(SHRUB_CHANCE),
    (x, z, i, j, ground, elevation) => {
      if (rand(i, j, 42) >= SHRUB_CHANCE[ground]) return;
      if (slopeAt(grid, x, z) > 1.2) return;
      if (occ.blocked(x, z, Occ.Road | Occ.Path | Occ.Building, 1.2)) return;
      const species = pickSpecies(shrubWeights(ground, elevation), rand(i, j, 43));
      if (species) push(x, z, species, i, j, 50, false);
    },
  );

  const beds = 2.2 * Math.sqrt(spacingScale);
  const zones = occ.zones;
  for (let row = 0; row < zones.rows; row += 1) {
    if (row % 64 === 0) yield;
    for (let col = 0; col < zones.cols; col += 1) {
      if (zones.data[row * zones.cols + col] !== Zone.Flowerbed) continue;
      const i0 = Math.ceil((col * zones.cell) / beds - 0.5);
      const i1 = Math.ceil(((col + 1) * zones.cell) / beds - 0.5);
      const j0 = Math.ceil((row * zones.cell) / beds - 0.5);
      const j1 = Math.ceil(((row + 1) * zones.cell) / beds - 0.5);
      for (let j = j0; j < j1; j += 1) {
        for (let i = i0; i < i1; i += 1) {
          if (rand(i, j, 62) >= 0.7) continue;
          const x = -halfX + (i + 0.5 + (rand(i, j, 60) - 0.5) * 0.8) * beds;
          const z = -halfZ + (j + 0.5 + (rand(i, j, 61) - 0.5) * 0.8) * beds;
          if (!isInside(grid, x, z, 6) || isSea(grid, x, z)) continue;
          if (occ.blocked(x, z, Occ.Road | Occ.Path | Occ.Building, 0.8)) continue;
          const weights = shrubWeights('flowerbed', heightAt(grid, x, z));
          const species = pickSpecies(weights, rand(i, j, 63));
          if (species) push(x, z, species, i, j, 70, false);
        }
      }
    }
  }

  yield* scatter(
    3.4 * spacingScale,
    0.35,
    80,
    (g) => g === 'farm',
    (x, z, i, j, _ground, elevation) => {
      if (elevation >= BANANA_LINE_M) return;
      if (rand(i, j, 82) >= 0.82) return;
      const field = fbm2(x / 45, z / 45, { octaves: 2, seed: seed + 13 });
      if (field < 0.3) return;
      if (slopeAt(grid, x, z) > 0.9) return;
      if (occ.blocked(x, z, Occ.Road | Occ.Path | Occ.Building, 1.6)) return;
      push(x, z, 'banana', i, j, 90, false);
    },
  );

  const trellis = (g: Ground): boolean => g === 'vineyard' || g === 'farm';
  yield* scatter(4.7 * spacingScale, 0.15, 100, trellis, (x, z, i, j, ground, elevation) => {
    const vines = ground === 'vineyard' || (ground === 'farm' && elevation >= BANANA_LINE_M);
    if (!vines || rand(i, j, 102) >= 0.85) return;
    if (slopeAt(grid, x, z) > 0.8) return;
    if (occ.blocked(x, z, Occ.Road | Occ.Path | Occ.Building, 2.4)) return;
    const turn = rand(Math.floor(x / 90), Math.floor(z / 90), 103) < 0.5 ? 0 : Math.PI / 2;
    push(x, z, 'vine', i, j, 110, false, turn);
  });

  yield* scatter(
    6 * spacingScale,
    0.9,
    120,
    (g) => g === 'urban',
    (x, z, i, j, _ground, elevation) => {
      if (elevation > 500 || rand(i, j, 122) >= 0.16) return;
      if (occ.at(x, z) & (Occ.Building | Occ.Road)) return;
      const wall = occ.wallNormal(x, z, 4);
      if (!wall) return;
      const px = x - wall.x * (wall.distance - 1.2);
      const pz = z - wall.z * (wall.distance - 1.2);
      if (occ.blocked(px, pz, Occ.Road | Occ.Path, 1)) return;
      if (occ.at(px, pz) & Occ.Building) return;
      push(px, pz, 'bougainvillea', i, j, 130, true, Math.atan2(wall.x, wall.z));
    },
  );

  yield;
  let kept = drafts;
  if (drafts.length > input.maxPlants) {
    const fixed = drafts.filter((d) => d.keep);
    const loose = drafts.filter((d) => !d.keep).sort((a, b) => a.key - b.key || a.x - b.x);
    kept = fixed.concat(loose.slice(0, Math.max(0, input.maxPlants - fixed.length)));
  }

  const count = kept.length;
  const set: PlantSet = {
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count),
    model: new Uint16Array(count),
    scale: new Float32Array(count),
    scaleY: new Float32Array(count),
    rot: new Float32Array(count),
    tint: new Float32Array(count * 3),
  };
  kept.forEach((d, n) => {
    const slope = slopeAt(grid, d.x, d.z);
    const sink = 0.1 + Math.min(0.5, Math.tan(Math.min(slope, 1.2)) * 0.35);
    set.x[n] = d.x;
    set.y[n] = heightAt(grid, d.x, d.z) - sink;
    set.z[n] = d.z;
    set.model[n] = modelIndex(d.species, d.variant);
    set.scale[n] = d.scale;
    set.scaleY[n] = d.scaleY;
    set.rot[n] = d.rot;
    const light = 0.86 + 0.26 * (hashInt(d.key ^ 0x51ed) / 4294967296);
    const warm = (hashInt(d.key ^ 0x2f1b) / 4294967296 - 0.5) * 0.12;
    set.tint[n * 3] = light * (1 + warm);
    set.tint[n * 3 + 1] = light;
    set.tint[n * 3 + 2] = light * (1 - warm);
  });
  return set;
}

/** Number of plants per species, for reports and tests. */
export function countBySpecies(set: PlantSet): Record<Species, number> {
  const counts = Object.fromEntries(SPECIES.map((s) => [s, 0])) as Record<Species, number>;
  for (let i = 0; i < set.count; i += 1) {
    counts[SPECIES[Math.floor(set.model[i] / VARIANTS)]] += 1;
  }
  return counts;
}
