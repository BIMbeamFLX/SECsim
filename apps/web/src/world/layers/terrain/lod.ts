/** Level-of-detail policy of the terrain tiles. Pure functions, no three. */
import type { Quality } from '../../../config';
import { selectLevel } from '../../chunks';

/** Edge length of one terrain tile in height cells. */
export const TILE_CELLS = 64;
/** Node strides of the detail levels, finest first. */
export const LOD_STRIDES = [1, 2, 4, 8] as const;
/** Deepest skirt, metres. */
export const SKIRT_MAX_M = 40;

/**
 * Allowed surface error per metre of camera distance. 0.001 is about one pixel on a 1080 px
 * high screen at 50 degrees field of view.
 */
export const LOD_TOLERANCE: Record<Quality, number> = {
  low: 0.002,
  medium: 0.0005,
  high: 0.0003,
};

/** Strides offered when the finest allowed stride is minStride. */
export function lodStrides(minStride: number): number[] {
  const strides = LOD_STRIDES.filter((stride) => stride >= minStride);
  return strides.length > 0 ? strides : [LOD_STRIDES[LOD_STRIDES.length - 1]];
}

/**
 * Camera distance up to which each level is shown, from the error of each level in metres.
 * A level gives way to the next one as soon as that one's error fits the tolerance; distances
 * never decrease and the last level has no limit.
 */
export function lodMaxDistances(errors: readonly number[], tolerance: number): number[] {
  const distances: number[] = [];
  let previous = 0;
  for (let level = 0; level < errors.length; level += 1) {
    if (level === errors.length - 1) {
      distances.push(Infinity);
      break;
    }
    previous = Math.max(previous, errors[level + 1] / tolerance);
    distances.push(previous);
  }
  return distances;
}

/** Skirt depth in metres that covers cracks towards neighbours up to the coarsest level. */
export function skirtDepth(coarsestErrorM: number): number {
  return Math.min(0.5 + coarsestErrorM, SKIRT_MAX_M);
}

/** Relative band around a level distance in which a tile keeps its level (ChunkGroup). */
export const LOD_HYSTERESIS = 0.06;

/** One terrain tile as the LOD solver sees it. */
export interface LodTile {
  /** Camera distance to the tile box, metres. */
  distance: number;
  /** Unscaled distance up to which each level shows, finest first; the last is Infinity. */
  maxDistances: readonly number[];
  /** Triangles of each level. */
  triangles: readonly number[];
  /** Level shown now, -1 if none. */
  active: number;
}

const scaled: number[] = [];

/** Level a tile shows at a distance scale, exactly as ChunkGroup picks it next. */
export function levelAt(tile: LodTile, scale: number, hysteresis = LOD_HYSTERESIS): number {
  scaled.length = 0;
  for (const distance of tile.maxDistances) scaled.push(distance * scale);
  const level = selectLevel(tile.distance, scaled, tile.active, hysteresis);
  return level < 0 ? tile.maxDistances.length - 1 : level;
}

/** Triangles the tiles draw at a distance scale. */
export function lodTriangles(
  tiles: readonly LodTile[],
  scale: number,
  hysteresis = LOD_HYSTERESIS,
): number {
  let triangles = 0;
  for (const tile of tiles) triangles += tile.triangles[levelAt(tile, scale, hysteresis)];
  return triangles;
}

/**
 * Largest distance scale in [minScale, 1] at which the tiles stay within the budget, minScale
 * if none does. Triangles never shrink as the scale grows, so bisection finds it.
 */
export function solveLodScale(
  tiles: readonly LodTile[],
  budget: number,
  minScale = 0.1,
  hysteresis = LOD_HYSTERESIS,
  steps = 14,
): number {
  const fits = (scale: number): boolean => lodTriangles(tiles, scale, hysteresis) <= budget;
  if (fits(1)) return 1;
  if (!fits(minScale)) return minScale;
  let low = minScale;
  let high = 1;
  for (let step = 0; step < steps; step += 1) {
    const mid = (low + high) / 2;
    if (fits(mid)) low = mid;
    else high = mid;
  }
  return low;
}

/** A scale rises only once the view ahead allows this much more, relative. */
export const LOD_RAISE_BAND = 0.15;

/**
 * Next distance scale from the current one, the scale the view allows now and the one a wider
 * view allows (the camera turning). Over the budget it drops at once to the wider view's
 * scale, so no frame overshoots and the next turn needs no second step; it rises only to the
 * wider view's scale and only by more than the band, so turning back and forth does not
 * switch the tiles each time.
 */
export function nextLodScale(
  current: number,
  now: number,
  ahead: number,
  band = LOD_RAISE_BAND,
): number {
  const target = Math.min(ahead, now);
  if (current > now) return target;
  if (target > current * (1 + band)) return target;
  return current;
}
