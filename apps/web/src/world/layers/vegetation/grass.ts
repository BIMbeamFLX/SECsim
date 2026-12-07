/**
 * Ground cover streamed around the player: grass tufts made of single blades, ferns on the
 * forest floor and blossoms in parks. Everything sits on a fixed lattice, so a tuft is always
 * at the same spot no matter from where the player arrives.
 */
import { channelFootprint } from '../../channel-cut';
import {
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  type BufferGeometry,
  type Material,
} from 'three';
import { createRng, hash2i, hashInt } from '../../../util/random';
import { Landcover } from '../../format';
import { heightAt, isInside, landcoverAt, type HeightGrid } from '../../heightfield';
import { Tile, tileRect } from './atlas';
import { MeshBuilder, add, cross, mul, rgb, unit, type Rgb, type V3 } from './builder';
import { Occ, type Occupancy } from './occupancy';
import { groundClass, type Ground } from './placement';
import { markChanged } from './scatter';

/** What grows at a lattice point. */
export type CoverKind = 'grass' | 'fern' | 'flower';

/**
 * Grass tuft of single blades, origin at the foot. Blades lean outwards, get lighter towards
 * the tip and keep a nearly upright normal so that they take the light of the ground below.
 */
export function buildTuftGeometry(blades = 12, seed = 'vegetation:tuft'): BufferGeometry {
  const rng = createRng(`${seed}:${blades}`);
  const b = new MeshBuilder();
  const rect = tileRect(Tile.Solid, 0.3);
  const u = (rect[0] + rect[2]) / 2;
  const v = (rect[1] + rect[3]) / 2;
  const distant = blades < 10;
  // A single triangle needs a broader base to cover the area of a bent blade.
  const wide = distant ? 3.1 : 1;
  for (let i = 0; i < blades; i += 1) {
    const azimuth = (i / blades) * Math.PI * 2 + rng.range(-0.4, 0.4);
    const out: V3 = [Math.cos(azimuth), 0, Math.sin(azimuth)];
    const spin = azimuth + Math.PI / 2 + rng.range(-0.7, 0.7);
    const side: V3 = [Math.cos(spin), 0, Math.sin(spin)];
    const height = rng.range(0.11, 0.27) * (i % 4 === 0 ? 1.3 : 1);
    const lean = rng.range(0.1, 0.5);
    const start = rng.range(0.0, 0.13);
    const width = rng.range(0.006, 0.011) * wide;
    const foot = mul(out, start);
    const tip = add(foot, add(mul(out, lean * height), [0, height, 0]));
    const dry = rng.chance(0.18);
    const tone = rng.range(0.82, 1.12);
    const hue: Rgb = dry ? [1.12, 1.02, 0.72] : [1, 1, 0.92];
    const tint = (level: number): Rgb => mul(hue, tone * level);
    const normal = unit(add([0, 1, 0], add(mul(out, 0.28), mul(cross(side, [0, 1, 0]), 0.1))));
    const a = b.vertex(add(foot, mul(side, -width)), normal, u, v, tint(0.55), 0);
    const c = b.vertex(add(foot, mul(side, width)), normal, u, v, tint(0.55), 0);
    const f = b.vertex(tip, normal, u, v, tint(0.98), 0.05);
    if (distant) {
      b.tri(a, c, f);
      continue;
    }
    const mid = add(foot, add(mul(out, lean * height * 0.35), [0, height * 0.55, 0]));
    const d = b.vertex(add(mid, mul(side, width * 0.8)), normal, u, v, tint(0.8), 0.015);
    const e = b.vertex(add(mid, mul(side, -width * 0.8)), normal, u, v, tint(0.8), 0.015);
    b.quad(a, c, d, e);
    b.tri(e, d, f);
  }
  return b.build();
}

/** A few blossom cards just above the grass; the instance colour is the petal colour. */
export function buildFlowerGeometry(): BufferGeometry {
  const rng = createRng('vegetation:flower');
  const b = new MeshBuilder();
  const rect = tileRect(Tile.Flowers);
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + rng.range(-0.5, 0.5);
    const out = rng.range(0.03, 0.2);
    const height = rng.range(0.14, 0.34);
    const half = rng.range(0.07, 0.11);
    const tilt = rng.range(0.25, 0.7);
    const right: V3 = [-Math.sin(a) * half, 0, Math.cos(a) * half];
    const up: V3 = [
      Math.cos(a) * half * Math.sin(tilt),
      half * Math.cos(tilt),
      Math.sin(a) * half * Math.sin(tilt),
    ];
    b.card([Math.cos(a) * out, height, Math.sin(a) * out], right, up, rect, [1, 1, 1], 0.03);
  }
  const geometry = b.build();
  const normals = geometry.getAttribute('normal');
  for (let i = 0; i < normals.count; i += 1) normals.setXYZ(i, 0, 1, 0);
  return geometry;
}

/** In built-up land tufts keep this distance to roads, paths and buildings, metres. */
export const URBAN_TUFT_CLEARANCE_M = 3;
/**
 * Built-up share (terrain/maps.ts) from which the terrain shader paves town ground in patches
 * the scatter code cannot see: from here on nothing grows outside mapped green.
 */
export const URBAN_TUFT_BUILT_UP_MAX = 0.25;

/**
 * Verge share from which the verge of a graded road is paved even on mapped green: the
 * terrain maps hand grass, farmland and scrub next to a road over to the town ground
 * (terrain/maps.ts, VERGE_TAKES) and the shader snaps that to paving at about 0.55.
 */
export const VERGE_TUFT_BUILT_UP_MAX = 0.45;
/** Height above the sea below which open town ground is quay or promenade paving, metres. */
export const QUAY_TUFT_MAX_M = { urban: 7.5, scrub: 11 } as const;

/**
 * Whether the terrain shader paves this ground, whatever a mapped park or flowerbed says: town
 * ground among buildings, the verges of graded roads, and low land at the waterfront that the
 * raster knows as town or as unmapped scrub (quays, the promenade). Nothing grows out of
 * paving. builtUp counts buildings and verges and paves town ground only; mapped green is
 * paved by its road verge alone, so a lawn between large buildings keeps its tufts.
 */
export function isPavedGround(cover: number, heightM: number, builtUp: number,
  verge: number): boolean {
  if (cover === Landcover.Urban) {
    return builtUp >= URBAN_TUFT_BUILT_UP_MAX || heightM < QUAY_TUFT_MAX_M.urban;
  }
  if (cover === Landcover.Scrub || cover === Landcover.Unknown) {
    return heightM < QUAY_TUFT_MAX_M.scrub || verge >= VERGE_TUFT_BUILT_UP_MAX;
  }
  if (cover === Landcover.Grass || cover === Landcover.Farmland) {
    return verge >= VERGE_TUFT_BUILT_UP_MAX;
  }
  return false;
}

/** Ground cover of one ground class. */
export interface CoverRule {
  /** Chance of anything growing at a lattice point. */
  chance: number;
  /** Grass colour. */
  colour: Rgb;
  /** Share of ferns and of blossoms among what grows. */
  fern: number;
  flower: number;
}

/**
 * Chance and mix of the ground cover by ground class. The grass colours sit a little above
 * the mean colours of the terrain layers (lawn, grass, sparse, moss) because the blades darken
 * towards the foot.
 */
export const TUFT_GROUND: Record<Ground, CoverRule> = {
  none: { chance: 0, colour: [0, 0, 0], fern: 0, flower: 0 },
  grass: { chance: 0.85, colour: rgb(0x62783a), fern: 0, flower: 0.05 },
  park: { chance: 0.8, colour: rgb(0x567a34), fern: 0.01, flower: 0.1 },
  cemetery: { chance: 0.45, colour: rgb(0x5a7636), fern: 0, flower: 0.06 },
  scrub: { chance: 0.5, colour: rgb(0x7c7a42), fern: 0.02, flower: 0.03 },
  forest: { chance: 0.5, colour: rgb(0x566e34), fern: 0.24, flower: 0.01 },
  farm: { chance: 0.4, colour: rgb(0x60763a), fern: 0.02, flower: 0.03 },
  vineyard: { chance: 0.4, colour: rgb(0x6a7a3c), fern: 0, flower: 0.04 },
  urban: { chance: 0.6, colour: rgb(0x5a7636), fern: 0, flower: 0.05 },
  flowerbed: { chance: 0.55, colour: rgb(0x567a34), fern: 0, flower: 0.6 },
  rock: { chance: 0.12, colour: rgb(0x78764a), fern: 0.05, flower: 0 },
};

/** Petal colours of the blossoms; neighbours mostly share one. */
export const FLOWER_COLOURS: readonly Rgb[] = [
  rgb(0xf4f1e4),
  rgb(0xf2cf3a),
  rgb(0xb98be0),
  rgb(0xee8fb4),
  rgb(0xf08a3c),
];

/** One piece of ground cover: position, size and colour. */
export interface Tuft {
  x: number;
  y: number;
  z: number;
  scale: number;
  rot: number;
  colour: Rgb;
  kind: CoverKind;
  /** Free choice between meshes of the same kind. */
  variant: number;
}

/**
 * Ground cover on the world lattice within radius of (cx, cz); deterministic per point.
 * Without ferns their spots grow grass.
 */
export function tuftsAround(
  grid: HeightGrid,
  occupancy: Occupancy,
  cx: number,
  cz: number,
  radius: number,
  spacing: number,
  seed: number,
  limit: number,
  withFerns = true,
  builtUp?: (x: number, z: number) => number,
  verge?: (x: number, z: number) => number,
): Tuft[] {
  return createTuftSampler(grid, occupancy, spacing, seed, withFerns, builtUp, verge)(
    cx, cz, radius, limit,
  );
}

/** Cache short rows of the fixed lattice while they overlap the moving field. */
function createTuftSampler(
  grid: HeightGrid,
  occupancy: Occupancy,
  spacing: number,
  seed: number,
  withFerns: boolean,
  builtUp?: (x: number, z: number) => number,
  verge?: (x: number, z: number) => number,
) {
  const channels = channelFootprint(grid.channelCuts);
  const spanSize = 32;
  let previous = new Map<string, Tuft[]>();

  function plantRow(first: number, j: number): Tuft[] {
    const out: Tuft[] = [];
    for (let i = first; i < first + spanSize; i += 1) {
      const h = hash2i(i, j, seed);
      const x = (i + (h & 1023) / 1023) * spacing;
      const z = (j + ((h >>> 10) & 1023) / 1023) * spacing;
      // Outside the bay grid heights clamp to its edge: tufts there float in the sky as strips.
      if (!isInside(grid, x, z)) continue;
      const cover = landcoverAt(grid, x, z);
      if (cover === Landcover.Sea || cover === Landcover.Sand) continue;
      const kind = groundClass(occupancy.zoneAt(x, z), cover);
      const ground = TUFT_GROUND[kind];
      if (((h >>> 20) & 1023) / 1023 >= ground.chance) continue;
      const clearance = kind === 'urban' ? URBAN_TUFT_CLEARANCE_M : 0;
      if (occupancy.blocked(x, z, Occ.Road | Occ.Path | Occ.Building, clearance)) continue;
      if (channels?.contains(x, z)) continue;
      const y = heightAt(grid, x, z);
      if (y < grid.seaLevel + 0.4) continue;
      if (isPavedGround(cover, y - grid.seaLevel, builtUp ? builtUp(x, z) : 0,
        verge ? verge(x, z) : 0)) continue;
      const g = hashInt(h ^ 0x7f4a7c15);
      const k = hashInt(h ^ 0x3c6ef372);
      const light = 0.82 + 0.36 * ((g & 255) / 255);
      const size = (((g >>> 8) & 255) / 255) ** 2;
      const rot = (((g >>> 16) & 255) / 255) * Math.PI * 2;
      const roll = (k & 0xffff) / 65536;
      const variant = (k >>> 16) & 255;
      if (withFerns && roll < ground.fern) {
        const tone = 0.8 + 0.3 * ((g & 255) / 255);
        out.push({
          x,
          y: y - 0.02,
          z,
          scale: 0.7 + 0.75 * size,
          rot,
          colour: [tone, tone * 1.02, tone * 0.94],
          kind: 'fern',
          variant,
        });
      } else if (roll >= ground.fern && roll < ground.fern + ground.flower) {
        const patch = hash2i(Math.floor(x / 7), Math.floor(z / 7), seed ^ 0x51);
        const pick = variant < 200 ? patch : k >>> 24;
        const petal = FLOWER_COLOURS[pick % FLOWER_COLOURS.length];
        out.push({
          x,
          y: y - 0.02,
          z,
          scale: 0.7 + 0.7 * size,
          rot,
          colour: [petal[0] * light, petal[1] * light, petal[2] * light],
          kind: 'flower',
          variant,
        });
      } else {
        // Neighbouring tufts share the same growth and dryness at meadow scale.
        const meadow = kind === 'grass' || kind === 'park';
        const patch = meadow ? Math.sin(x * 0.34 + Math.sin(z * 0.21)) * Math.cos(z * 0.41) : 0;
        const meadowHeight = meadow ? 1.23 + 0.38 * patch : 1;
        const warm = (((k >>> 16) & 255) / 255 - 0.5) * 0.16;
        out.push({
          x,
          y: y - 0.03,
          z,
          scale: (0.7 + 0.9 * size) * meadowHeight,
          rot,
          colour: [
            ground.colour[0] * light * (1 + warm + 0.13 * patch),
            ground.colour[1] * light,
            ground.colour[2] * light * (1 - warm - 0.08 * patch),
          ],
          kind: 'grass',
          variant,
        });
      }
    }
    return out;
  }

  return (cx: number, cz: number, radius: number, limit: number): Tuft[] => {
    const out: Tuft[] = [];
    const current = new Map<string, Tuft[]>();
    const spanM = spacing * spanSize;
    const firstCell = Math.floor((cx - radius) / spacing);
    const first = Math.floor(firstCell / spanSize);
    const last = Math.floor((cx + radius) / spanM);
    const lastRow = Math.ceil((cz + radius) / spacing);
    for (let j = Math.floor((cz - radius) / spacing); j <= lastRow && out.length < limit; j++) {
      for (let col = first; col <= last && out.length < limit; col++) {
        const key = `${j}:${col}`;
        const row = previous.get(key) ?? plantRow(col * spanSize, j);
        current.set(key, row);
        for (const tuft of row) {
          if (Math.hypot(tuft.x - cx, tuft.z - cz) > radius) continue;
          out.push(tuft);
          if (out.length >= limit) break;
        }
      }
    }
    previous = current;
    return out;
  };
}

/** Meshes the ground cover is drawn with. The field owns none of them. */
export interface CoverMeshes {
  /** Grass tufts: full and thinned mesh. */
  grass: [BufferGeometry, BufferGeometry];
  grassMaterial: Material;
  flower: BufferGeometry;
  flowerMaterial: Material;
  /** Fern variants with their detail levels; without them ferns show as grass. */
  ferns: { lods: BufferGeometry[]; material: Material }[];
}

/** Distances up to which the detail levels of the ground cover are used, metres. */
export const COVER_LOD_M: readonly [number, number] = [9, 19];

/** Instanced ground cover that follows a focus point. */
export interface TuftField {
  object: Group;
  /** Triangles of the instances currently filled in. */
  triangles: number;
  /** Refill around (x, z) if the focus moved far enough. */
  update(x: number, z: number): void;
  dispose(): void;
}

interface Pool {
  mesh: InstancedMesh;
  matrices: Float32Array;
  colours: Float32Array;
  capacity: number;
  triangles: number;
  used: number;
}

function trianglesOf(geometry: BufferGeometry): number {
  return (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
}

/** Create the ground cover pools; radius and spacing set how much they can hold. */
export function createTuftField(
  grid: HeightGrid,
  occupancy: Occupancy,
  meshes: CoverMeshes,
  radius: number,
  spacing: number,
  seed: number,
  builtUp?: (x: number, z: number) => number,
  verge?: (x: number, z: number) => number,
): TuftField {
  const capacity = Math.ceil((Math.PI * (radius + 4) ** 2) / (spacing * spacing));
  const object = new Group();
  object.name = 'vegetation-tufts';
  const makePool = (
    name: string,
    geometry: BufferGeometry,
    material: Material,
    share: number,
  ): Pool => {
    const size = Math.max(16, Math.ceil(capacity * share));
    const mesh = new InstancedMesh(geometry, material, size);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    const colours = new Float32Array(size * 3);
    mesh.instanceColor = new InstancedBufferAttribute(colours, 3);
    mesh.instanceColor.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.visible = false;
    object.add(mesh);
    return {
      mesh,
      matrices: mesh.instanceMatrix.array as Float32Array,
      colours,
      capacity: size,
      triangles: trianglesOf(geometry),
      used: 0,
    };
  };
  const nearShare = Math.min(1, ((COVER_LOD_M[0] + 5) / radius) ** 2);
  const grass = [
    makePool('tufts-grass-near', meshes.grass[0], meshes.grassMaterial, nearShare),
    makePool('tufts-grass-far', meshes.grass[1], meshes.grassMaterial, 1),
  ];
  const flower = makePool('tufts-flowers', meshes.flower, meshes.flowerMaterial, 0.5);
  const ferns = meshes.ferns.map((fern, n) =>
    fern.lods.map((geometry, lod) =>
      makePool(`tufts-fern-${n}-lod${lod}`, geometry, fern.material, lod === 0 ? 0.06 : 0.2),
    ),
  );
  const pools = [...grass, flower, ...ferns.flat()];
  const sample = createTuftSampler(grid, occupancy, spacing, seed, ferns.length > 0, builtUp, verge);
  let lastX = Infinity;
  let lastZ = Infinity;
  const field: TuftField = {
    object,
    triangles: 0,
    update(x, z) {
      if (Math.hypot(x - lastX, z - lastZ) < 3) return;
      lastX = x;
      lastZ = z;
      for (const pool of pools) pool.used = 0;
      const tufts = sample(x, z, radius + 3, capacity);
      for (const tuft of tufts) {
        const distance = Math.hypot(tuft.x - x, tuft.z - z);
        let pool: Pool;
        const scale = tuft.scale;
        if (tuft.kind === 'fern') {
          const lods = ferns[tuft.variant % ferns.length];
          const lod = distance < COVER_LOD_M[0] ? 0 : distance < COVER_LOD_M[1] ? 1 : 2;
          pool = lods[Math.min(lod, lods.length - 1)];
        } else if (tuft.kind === 'flower') {
          pool = flower;
        } else {
          pool = grass[distance < COVER_LOD_M[0] + 3 ? 0 : 1];
        }
        if (pool.used >= pool.capacity) continue;
        const cos = Math.cos(tuft.rot) * scale;
        const sin = Math.sin(tuft.rot) * scale;
        pool.matrices.set(
          [cos, 0, -sin, 0, 0, scale, 0, 0, sin, 0, cos, 0, tuft.x, tuft.y, tuft.z, 1],
          pool.used * 16,
        );
        pool.colours.set(tuft.colour, pool.used * 3);
        pool.used += 1;
      }
      field.triangles = 0;
      for (const pool of pools) {
        pool.mesh.count = pool.used;
        pool.mesh.visible = pool.used > 0;
        if (pool.used === 0) continue;
        markChanged(pool.mesh.instanceMatrix, 0, pool.used - 1);
        if (pool.mesh.instanceColor) markChanged(pool.mesh.instanceColor, 0, pool.used - 1);
        field.triangles += pool.used * pool.triangles;
      }
    },
    dispose() {
      for (const pool of pools) pool.mesh.dispose();
      object.removeFromParent();
      object.clear();
    },
  };
  return field;
}
