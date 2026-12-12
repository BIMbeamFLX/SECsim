/**
 * Placement of the ground clumps around the camera on the distant island: laurel, eucalyptus,
 * pine and tree heath by cover and altitude, broom and heath tufts, loose boulders.
 * World-anchored cells with a hash, so the same clump stands in the same spot whenever the
 * camera comes back. No DOM, no three.
 */
import type { Rect } from '../../heightfield';
import { COVER, type CollageRoads, SECTION } from './collage';
import type { BackdropGrid, TownGrid } from './format';
import { sampleBackdrop } from './surface';
import { nearFocus, TILE_FOCI } from './tiles';

/** Clump kinds; each has its own models, colour range and size (see CLUMP_LOOK). */
export const CLUMP = {
  laurel: 0, eucalyptus: 1, shrub: 2, boulder: 3, pine: 4, heath: 5,
} as const;

/** Floats per placed clump: x, ground y, z, width, height, yaw, kind, shade (0..1), variant. */
export const CLUMP_STRIDE = 9;

/**
 * Per kind: crown width range (metres), total height as a share of the width, share of the
 * cells that grow one, model variants, and whether it stands on a trunk. Broad laurel domes of
 * 7 to 11 m, eucalyptus of 15 to 24 m, maritime pine of 10 to 16 m, tree heath of 3 to 6 m,
 * knee- to head-high broom and heath that stand up out of the grass, low loose boulders.
 */
export const CLUMP_LOOK = [
  { width: [6.5, 10], height: 1.05, share: 0.9, variants: 2, trunk: true },
  { width: [4.6, 7.2], height: 3.3, share: 0.85, variants: 2, trunk: true },
  { width: [1.4, 3.2], height: 0.85, share: 0.75, variants: 1, trunk: false },
  { width: [0.5, 1.6], height: 0.6, share: 0.25, variants: 1, trunk: false },
  { width: [5.2, 8.4], height: 1.9, share: 0.8, variants: 2, trunk: true },
  { width: [2.4, 4.6], height: 1.3, share: 0.8, variants: 2, trunk: true },
] as const;

/**
 * Altitude bands, metres above the sea: planted eucalyptus gives way to pine between the two
 * forest heights, laurel forest to tree heath between the two laurel heights; open ground
 * above the heath height carries stands of tree heath. Where in a band a stand changes over
 * is a matter of the patch (see patchNoise), so the line is ragged.
 */
export const CLUMP_BAND_M = {
  forest: [800, 1150], laurel: [1300, 1500], heath: 1200,
} as const;

/** Inputs of placeClumps. */
export interface ScatterInput {
  /** Spacing of the placement cells, metres. */
  cellM: number;
  /** Radius around the centre in which clumps stand, metres. */
  radiusM: number;
  /** At most this many clumps; the nearest are kept. */
  max: number;
  /** Rendered ground height at (x, z). */
  heightAt(x: number, z: number): number;
  /** Clump kind at (x, z), or -1 where nothing grows (sea, town, bay, roads, sand). */
  kindAt(x: number, z: number): number;
}

/** Integer hash of a cell and a salt, 0..1. */
export function cellHash(cx: number, cz: number, salt: number): number {
  let h = Math.imul(cx | 0, 0x27d4eb2d) ^ Math.imul(cz | 0, 0x165667b1) ^
    Math.imul(salt, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * What stands in one placement cell, CLUMP_STRIDE floats, or null: a clump never moves, so a
 * cache keyed by the cell (cellKey) holds it while the camera stays near.
 */
export type ClumpCache = Map<number, Float32Array | null>;

/** Key of a placement cell in a ClumpCache. */
export function cellKey(cx: number, cz: number): number {
  return (cx + 0x8000) * 0x10000 + (cz + 0x8000);
}

/** The clump of cell (cx, cz), or null where nothing stands. */
function cellClump(cx: number, cz: number,
  input: Omit<ScatterInput, 'max'>): Float32Array | null {
  const { cellM } = input;
  const px = (cx + 0.15 + 0.7 * cellHash(cx, cz, 1)) * cellM;
  const pz = (cz + 0.15 + 0.7 * cellHash(cx, cz, 2)) * cellM;
  const kind = input.kindAt(px, pz);
  if (kind < 0) return null;
  const look = CLUMP_LOOK[kind];
  if (cellHash(cx, cz, 3) > look.share) return null;
  const t = cellHash(cx, cz, 4);
  const width = look.width[0] + (look.width[1] - look.width[0]) * t * t;
  const height = width * look.height * (0.8 + 0.4 * cellHash(cx, cz, 5));
  let y = input.heightAt(px, pz);
  if (!look.trunk) {
    // On a slope a lump rides up so its uphill side is not buried; a tree stands on its foot.
    const r = width * 0.35;
    const up = Math.max(input.heightAt(px + r, pz), input.heightAt(px - r, pz),
      input.heightAt(px, pz + r), input.heightAt(px, pz - r));
    y = Math.max(y, up - height * 0.4);
  }
  return Float32Array.of(px, y, pz, width, height, cellHash(cx, cz, 6) * Math.PI * 2, kind,
    cellHash(cx, cz, 7), Math.floor(cellHash(cx, cz, 8) * look.variants));
}

/**
 * Clumps around (x, z), nearest first, CLUMP_STRIDE floats each. With a cache, cells seen
 * before are not sampled again, and cells beyond the radius are dropped from it.
 */
export function placeClumps(x: number, z: number, input: ScatterInput,
  cache?: ClumpCache): Float32Array {
  const { cellM, radiusM } = input;
  const found: { d: number; v: Float32Array }[] = [];
  const c0x = Math.floor((x - radiusM) / cellM);
  const c1x = Math.floor((x + radiusM) / cellM);
  const c0z = Math.floor((z - radiusM) / cellM);
  const c1z = Math.floor((z + radiusM) / cellM);
  for (let cz = c0z; cz <= c1z; cz += 1) {
    for (let cx = c0x; cx <= c1x; cx += 1) {
      const px = (cx + 0.15 + 0.7 * cellHash(cx, cz, 1)) * cellM;
      const pz = (cz + 0.15 + 0.7 * cellHash(cx, cz, 2)) * cellM;
      const d = Math.hypot(px - x, pz - z);
      if (d > radiusM) continue;
      const key = cellKey(cx, cz);
      let v = cache?.get(key);
      if (v === undefined) {
        v = cellClump(cx, cz, input);
        cache?.set(key, v);
      }
      if (v) found.push({ d, v });
    }
  }
  if (cache) {
    for (const key of cache.keys()) {
      const cx = Math.floor(key / 0x10000) - 0x8000;
      const cz = (key % 0x10000) - 0x8000;
      if (cx < c0x || cx > c1x || cz < c0z || cz > c1z) cache.delete(key);
    }
  }
  found.sort((a, b) => a.d - b.d);
  const count = Math.min(found.length, input.max);
  const out = new Float32Array(count * CLUMP_STRIDE);
  for (let i = 0; i < count; i += 1) out.set(found[i].v, i * CLUMP_STRIDE);
  return out;
}

/**
 * Sample up to maxNew cells around (x, z) that the cache does not hold yet, nearest rows
 * first as placeClumps walks them. Returns how many are still missing: with 0, placeClumps
 * at (x, z) samples nothing and only sorts. Spreads the first placement in new surroundings
 * over several frames.
 */
export function warmClumps(x: number, z: number, input: Omit<ScatterInput, 'max'>,
  cache: ClumpCache, maxNew: number): number {
  const { cellM, radiusM } = input;
  const c0x = Math.floor((x - radiusM) / cellM);
  const c1x = Math.floor((x + radiusM) / cellM);
  const c0z = Math.floor((z - radiusM) / cellM);
  const c1z = Math.floor((z + radiusM) / cellM);
  let sampled = 0;
  let missing = 0;
  for (let cz = c0z; cz <= c1z; cz += 1) {
    for (let cx = c0x; cx <= c1x; cx += 1) {
      const key = cellKey(cx, cz);
      if (cache.has(key)) continue;
      const px = (cx + 0.15 + 0.7 * cellHash(cx, cz, 1)) * cellM;
      const pz = (cz + 0.15 + 0.7 * cellHash(cx, cz, 2)) * cellM;
      if (Math.hypot(px - x, pz - z) > radiusM) continue;
      if (sampled < maxNew) {
        cache.set(key, cellClump(cx, cz, input));
        sampled += 1;
      } else missing += 1;
    }
  }
  return missing;
}

/**
 * Clump kind of a landcover class on ground of the given slope (1 - normal.y) and height above
 * the sea. patch (0..1) says where within an altitude band this stand changes over.
 */
export function clumpKind(cover: number, slope: number, height: number, patch = 0.5): number {

  if (height < 3 || cover === COVER.sea || cover === COVER.urban || cover === COVER.sand) {
    return -1;
  }
  if (cover === COVER.rock || slope > 0.55) return CLUMP.boulder;
  const line = (band: readonly [number, number]): number => band[0] + (band[1] - band[0]) * patch;
  if (cover === COVER.laurel) {
    return height > line(CLUMP_BAND_M.laurel) ? CLUMP.heath : CLUMP.laurel;
  }
  if (cover === COVER.forest) {
    return height > line(CLUMP_BAND_M.forest) ? CLUMP.pine : CLUMP.eucalyptus;
  }
  // Above the forests tree heath stands in stands among the broom and the grass.
  if (height > CLUMP_BAND_M.heath && patch > 0.55) return CLUMP.heath;
  return CLUMP.shrub;
}

/** Smooth value noise over patches of patchM metres, 0..1: one stand of trees per patch. */
export function patchNoise(x: number, z: number, patchM = 140): number {
  const u = x / patchM;
  const v = z / patchM;
  const cx = Math.floor(u);
  const cz = Math.floor(v);
  const fx = u - cx;
  const fz = v - cz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = cellHash(cx, cz, 11);
  const b = cellHash(cx + 1, cz, 11);
  const c = cellHash(cx, cz + 1, 11);
  const d = cellHash(cx + 1, cz + 1, 11);
  return a + (b - a) * sx + (c + (d - c) * sx - a - (b - a) * sx) * sz;
}

/**
 * Test whether (x, z) lies within clearM of an open road of the network (tunnels excluded):
 * a grid of segments, built once.
 */
export function roadClearance(
  roads: CollageRoads,
  localRank: number,
  widths: { link(kind: string): number; local(rank: number): number },
  clearM: number,
): (x: number, z: number) => boolean {
  const cell = 64;
  const grid = new Map<number, number[]>();
  const key = (cx: number, cz: number): number => cx * 100003 + cz;
  const add = (ax: number, az: number, bx: number, bz: number, reach: number): void => {
    const x0 = Math.floor((Math.min(ax, bx) - reach) / cell);
    const x1 = Math.floor((Math.max(ax, bx) + reach) / cell);
    const z0 = Math.floor((Math.min(az, bz) - reach) / cell);
    const z1 = Math.floor((Math.max(az, bz) + reach) / cell);
    for (let cz = z0; cz <= z1; cz += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        const k = key(cx, cz);
        let list = grid.get(k);
        if (!list) grid.set(k, (list = []));
        list.push(ax, az, bx, bz, reach);
      }
    }
  };
  for (const link of roads.links) {
    const reach = widths.link(link.kind) / 2 + clearM;
    const p = link.points;
    for (let i = 0; i + 1 < link.section.length; i += 1) {
      if (link.section[i] === SECTION.tunnel && link.section[i + 1] === SECTION.tunnel) continue;
      add(p[i * 3], p[i * 3 + 1], p[i * 3 + 3], p[i * 3 + 4], reach);
    }
  }
  for (const road of roads.local) {
    if (road.rank > localRank || road.tunnel) continue;
    const reach = widths.local(road.rank) / 2 + clearM;
    const p = road.points;
    for (let i = 0; i + 1 < p.length / 2; i += 1) {
      add(p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3], reach);
    }
  }
  return (x, z) => {
    const list = grid.get(key(Math.floor(x / cell), Math.floor(z / cell)));
    if (!list) return false;
    for (let k = 0; k < list.length; k += 5) {
      const ax = list[k];
      const az = list[k + 1];
      const dx = list[k + 2] - ax;
      const dz = list[k + 3] - az;
      const len = dx * dx + dz * dz || 1;
      const t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / len, 0), 1);
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < list[k + 4]) return true;
    }
    return false;
  };
}

/** Clumps keep this far off a staged set (TILE_FOCI): nothing grows on or through it, metres. */
export const CLUMP_FOCUS_CLEAR_M = 3;

/**
 * Clump kind at (x, z) on the island: -1 in the bay (widened by clearBayM), on a staged set
 * (foci), in built-up town cells, off the raster and next to roads; otherwise by the landcover
 * node and the slope.
 */
export function clumpKindAt(
  grid: BackdropGrid,
  cover: Uint8Array,
  town: TownGrid | null,
  bay: { halfX: number; halfZ: number },
  clearBayM: number,
  nearRoad: (x: number, z: number) => boolean,
  foci: readonly Rect[] = TILE_FOCI,
): (x: number, z: number) => number {
  const raster = (x: number, z: number): number => sampleBackdrop(grid, x, z);
  return (x, z) => {
    if (Math.abs(x) < bay.halfX + clearBayM && Math.abs(z) < bay.halfZ + clearBayM) return -1;
    if (nearFocus(x, z, CLUMP_FOCUS_CLEAR_M, foci)) return -1;
    const col = Math.round((x - grid.x0) / grid.cellM);
    const row = Math.round((z - grid.z0) / grid.cellM);
    if (col < 1 || row < 1 || col >= grid.cols - 1 || row >= grid.rows - 1) return -1;
    if (town) {
      const tc = Math.floor((x - town.x0) / town.cellM);
      const tr = Math.floor((z - town.z0) / town.cellM);
      if (tc >= 0 && tr >= 0 && tc < town.cols && tr < town.rows
        && town.counts[tr * town.cols + tc] > 0) return -1;
    }
    const e = grid.cellM;
    const gx = (raster(x + e, z) - raster(x - e, z)) / (2 * e);
    const gz = (raster(x, z + e) - raster(x, z - e)) / (2 * e);
    const slope = 1 - 1 / Math.sqrt(1 + gx * gx + gz * gz);
    const kind = clumpKind(cover[row * grid.cols + col], slope, raster(x, z), patchNoise(x, z));
    return kind >= 0 && nearRoad(x, z) ? -1 : kind;
  };
}
