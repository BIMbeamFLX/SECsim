/**
 * Sheltered harbour water: the basins around jetties and pontoons, where the water is calm,
 * darker and hardly foams. One share per height node, 1 inside a marina, 0 in the open sea.
 */
import type { HeightGrid } from '../../heightfield';
import { distanceToRing, type PierPlan } from '../../mesh/piers';

/** Fade-out distances from the berths (metres) and the share of swell calm water loses. */
export const SHELTER = { fullM: 30, noneM: 75, swellCut: 0.7 } as const;

/** Shelter share per height node, row-major like grid.heights; land nodes are 0. */
export function buildShelter(grid: HeightGrid, plans: readonly PierPlan[]): Float32Array {
  const shelter = new Float32Array(grid.cols * grid.rows);
  const x0 = -grid.sizeX / 2;
  const z0 = -grid.sizeZ / 2;
  const span = SHELTER.noneM - SHELTER.fullM;
  for (const plan of plans) {
    if (!plan.line || plan.kind === 'breakwater' || plan.kind === 'groyne') continue;
    const c0 = Math.max(Math.floor((plan.minX - SHELTER.noneM - x0) / grid.cellX), 0);
    const c1 = Math.min(Math.ceil((plan.maxX + SHELTER.noneM - x0) / grid.cellX), grid.cols - 1);
    const r0 = Math.max(Math.floor((plan.minZ - SHELTER.noneM - z0) / grid.cellZ), 0);
    const r1 = Math.min(Math.ceil((plan.maxZ + SHELTER.noneM - z0) / grid.cellZ), grid.rows - 1);
    for (let row = r0; row <= r1; row += 1) {
      for (let col = c0; col <= c1; col += 1) {
        const i = row * grid.cols + col;
        if (grid.heights[i] >= grid.seaLevel) continue;
        const d = distanceToRing(plan.ring, x0 + col * grid.cellX, z0 + row * grid.cellZ);
        const t = Math.min(Math.max((d - SHELTER.fullM) / span, 0), 1);
        shelter[i] = Math.max(shelter[i], 1 - t * t * (3 - 2 * t));
      }
    }
  }
  return shelter;
}

/** Shelter at (x, z), bilinear between the nodes; 0 outside the grid. */
export function shelterAt(grid: HeightGrid, shelter: Float32Array, x: number, z: number): number {
  const u = (x + grid.sizeX / 2) / grid.cellX;
  const v = (z + grid.sizeZ / 2) / grid.cellZ;
  if (u < 0 || v < 0 || u > grid.cols - 1 || v > grid.rows - 1) return 0;
  const col = Math.min(Math.floor(u), grid.cols - 2);
  const row = Math.min(Math.floor(v), grid.rows - 2);
  const fx = u - col;
  const fz = v - row;
  const i = row * grid.cols + col;
  const north = shelter[i] + (shelter[i + 1] - shelter[i]) * fx;
  const south = shelter[i + grid.cols] + (shelter[i + grid.cols + 1] - shelter[i + grid.cols]) * fx;
  return north + (south - north) * fz;
}
