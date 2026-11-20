import type { Road } from '../world/format';
import { isWalkable, type HeightGrid } from '../world/heightfield';
import { resampleLine } from '../world/mesh/roads';

/** Horizontal movement in metres. */
export interface Step {
  dx: number;
  dz: number;
}

/**
 * Restrict a horizontal step so that it never ends in the sea or outside the world.
 * Slides along the shore by keeping the axis component that stays on land.
 */
export function restrictToLand(
  grid: HeightGrid,
  x: number,
  z: number,
  dx: number,
  dz: number,
): Step {
  if (isWalkable(grid, x + dx, z + dz)) return { dx, dz };
  if (dx !== 0 && isWalkable(grid, x + dx, z)) return { dx, dz: 0 };
  if (dz !== 0 && isWalkable(grid, x, z + dz)) return { dx: 0, dz };
  return { dx: 0, dz: 0 };
}

/** Extra exclusion test for standing positions, e.g. building interiors. */
export type BlockedTest = (x: number, z: number) => boolean;

/** Nearest walkable, unblocked point to (x, z), searched on growing rings; null if none. */
export function nearestWalkable(
  grid: HeightGrid,
  x: number,
  z: number,
  maxRadiusM = 2000,
  isBlocked: BlockedTest = () => false,
): { x: number; z: number } | null {
  const free = (px: number, pz: number): boolean =>
    isWalkable(grid, px, pz) && !isBlocked(px, pz);
  if (free(x, z)) return { x, z };
  const stepM = Math.min(grid.cellX, grid.cellZ, 4) / 2;
  for (let radius = stepM; radius <= maxRadiusM; radius += stepM) {
    const samples = Math.max(8, Math.ceil((2 * Math.PI * radius) / stepM));
    for (let i = 0; i < samples; i += 1) {
      const angle = (i / samples) * Math.PI * 2;
      const px = x + Math.cos(angle) * radius;
      const pz = z + Math.sin(angle) * radius;
      if (free(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}

/** Spacing of candidate points along roads when searching an arrival point, metres. */
const ROAD_SAMPLE_M = 2;

/** Nearest free point on a road centre line within maxRadiusM; tunnels are ignored. */
export function nearestRoadPoint(
  grid: HeightGrid,
  roads: readonly Road[],
  x: number,
  z: number,
  maxRadiusM: number,
  isBlocked: BlockedTest = () => false,
): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null;
  let bestDistance = maxRadiusM;
  for (const road of roads) {
    if (road.tunnel) continue;
    for (const [px, pz] of resampleLine(road.points, ROAD_SAMPLE_M)) {
      const distance = Math.hypot(px - x, pz - z);
      if (distance > bestDistance || !isWalkable(grid, px, pz) || isBlocked(px, pz)) continue;
      best = { x: px, z: pz };
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Where a character arrives when sent to (x, z): the point itself if it is free, otherwise
 * the nearest free road point within roadRadiusM, otherwise the nearest free ground.
 */
export function resolveArrival(
  grid: HeightGrid,
  roads: readonly Road[],
  x: number,
  z: number,
  roadRadiusM: number,
  isBlocked: BlockedTest = () => false,
): { x: number; z: number } | null {
  if (isWalkable(grid, x, z) && !isBlocked(x, z)) return { x, z };
  return (
    nearestRoadPoint(grid, roads, x, z, roadRadiusM, isBlocked) ??
    nearestWalkable(grid, x, z, undefined, isBlocked)
  );
}
