/** Level-of-detail policy of the terrain tiles. Pure functions, no three. */
import type { Quality } from '../../../config';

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

/** Triangles of terrain allowed in view; the tier budget from the config caps it further. */
export const TERRAIN_TRIANGLES: Record<Quality, number> = {
  low: 230000,
  medium: 450000,
  high: 880000,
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

/**
 * Next LOD distance scale for a triangle count in view: shrinks while over budget, recovers
 * slowly once there is clear headroom, stays within [minScale, 1].
 */
export function adjustLodScale(
  scale: number,
  triangles: number,
  budget: number,
  minScale = 0.1,
): number {
  if (triangles > budget) return Math.max(scale * 0.9, minScale);
  if (triangles < budget * 0.7 && scale < 1) return Math.min(scale * 1.02, 1);
  return scale;
}
