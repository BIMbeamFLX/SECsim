/** Level-of-detail policy of the terrain tiles. Pure functions, no three. */
import type { Quality } from '../../../config';
import { pixelsPerMetreAt1m, REFERENCE_VIEW } from '../../../render/screenLod';
import { selectLevel } from '../../chunks';

/** Edge length of one terrain tile of the airport scene in height cells. */
export const TILE_CELLS = 64;
/**
 * Edge length of one terrain tile of the bay in height cells. A tile switches as a whole and
 * by its worst node, so one quay edge or cliff holds everything around it at full detail:
 * with tiles of 32 cells the same error bound costs a third fewer triangles than with 64.
 */
export const BAY_TILE_CELLS = 32;
/** Node strides of the detail levels, finest first. */
export const LOD_STRIDES = [1, 2, 4, 8] as const;
/**
 * Error targets of the simplified levels of a bay tile, metres, finest first (level 0 is the
 * regular grid). The last one is what the error bound allows at about 7 km.
 */
export const LOD_TARGET_ERRORS_M = [0.4, 1.2, 3.5, 9, 22] as const;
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

/**
 * Allowed surface error on screen, pixels: the worst node of a tile may sit this far from
 * where the full grid has it. Lighting comes from the relief texture and is equal on all
 * levels, so the error shows only on silhouettes and where buildings meet the ground.
 */
export const LOD_ERROR_PX: Record<Quality, number> = {
  low: 3.5,
  medium: 3,
  high: 1.5,
};

/**
 * Pixels a level may cover a road or bare a building foundation by. Roads and building
 * bases stand on the true ground, so where a level rises over a road (a graded cut bridged by
 * a long triangle) it hides the road, and where it sinks under a building the building
 * floats. Those two one-sided errors get a tighter bound than the surface as a whole.
 */
export const LOD_COVER_PX = 2;

/**
 * Error a level switches by, metres: its surface error, or its road cover and foundation gap
 * scaled up so that they reach only LOD_COVER_PX where the surface error reaches errorPx.
 */
export function switchErrorM(
  level: { errorM: number; coverM?: number; bareM?: number },
  errorPx: number,
): number {
  const scale = errorPx / LOD_COVER_PX;
  return Math.max(level.errorM, (level.coverM ?? 0) * scale, (level.bareM ?? 0) * scale);
}

/** Surface error per metre of distance that covers errorPx pixels in the reference view. */
export function lodTolerancePx(errorPx: number): number {
  return errorPx / pixelsPerMetreAt1m(REFERENCE_VIEW.heightPx, REFERENCE_VIEW.fovDeg);
}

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

/** Deepest skirt of a simplified bay tile, metres. */
export const SEAM_SKIRT_MAX_M = 160;

/**
 * Skirt depth of one simplified level of a bay tile, metres. Neighbouring tiles simplify
 * their shared edge on their own, so along it this level may lie its own error above the true
 * ground and the neighbour, at whatever level it shows, its error below: the skirt hangs deeper
 * than the two together (worldErrorM is the largest error of any level of any tile), and no
 * pair of levels can open a gap.
 */
export function seamSkirtDepth(levelErrorM: number, worldErrorM: number): number {
  return Math.min(0.5 + levelErrorM + worldErrorM, SEAM_SKIRT_MAX_M);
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

/** Level a tile shows at a distance scale, exactly as ChunkGroup picks it next. */
export function levelAt(tile: LodTile, scale: number, hysteresis = LOD_HYSTERESIS): number {
  const level = selectLevel(tile.distance, tile.maxDistances, tile.active, hysteresis, scale);
  return level < 0 ? tile.maxDistances.length - 1 : level;
}

/** Triangles drawn at a distance scale; budget probes can stop as soon as they overflow. */
export function lodTriangles(
  tiles: readonly LodTile[],
  scale: number,
  hysteresis = LOD_HYSTERESIS,
  stopAbove = Infinity,
): number {
  let triangles = 0;
  for (const tile of tiles) {
    triangles += tile.triangles[levelAt(tile, scale, hysteresis)];
    if (triangles > stopAbove) break;
  }
  return triangles;
}

/**
 * Largest distance scale in [minScale, maxScale] at which the tiles stay within the budget,
 * minScale if none does. Triangles never shrink as the scale grows, so bisection finds it.
 * maxScale is what the view asks for (1 in the reference view, see render/screenLod).
 */
export function solveLodScale(
  tiles: readonly LodTile[],
  budget: number,
  minScale = 0.1,
  hysteresis = LOD_HYSTERESIS,
  steps = 14,
  maxScale = 1,
): number {
  const fits = (scale: number): boolean => lodTriangles(tiles, scale, hysteresis, budget) <= budget;
  if (maxScale <= minScale) return maxScale;
  if (fits(maxScale)) return maxScale;
  if (!fits(minScale)) return minScale;
  let low = minScale;
  let high = maxScale;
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
