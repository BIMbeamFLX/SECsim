/** Ground heights outside the bay for the arrival sets: bilinear on the 80 m backdrop grid. */
import { type BackdropGrid, loadBackdrop } from '../../../world/layers/backdrop/format';

/** Height in metres at local (x, z); sea level outside the grid. */
export type GroundAt = (x: number, z: number) => number;

/** Bilinear sampler of a backdrop grid. */
export function backdropGround(grid: BackdropGrid): GroundAt {
  const { cols, rows, cellM, x0, z0, heights, seaLevel } = grid;
  return (x: number, z: number): number => {
    const fx = (x - x0) / cellM;
    const fz = (z - z0) / cellM;
    if (!(fx >= 0 && fz >= 0 && fx <= cols - 1 && fz <= rows - 1)) return seaLevel;
    const c = Math.min(Math.floor(fx), cols - 2);
    const r = Math.min(Math.floor(fz), rows - 2);
    const u = fx - c;
    const v = fz - r;
    const i = r * cols + c;
    const top = heights[i] * (1 - u) + heights[i + 1] * u;
    const bottom = heights[i + cols] * (1 - u) + heights[i + cols + 1] * u;
    return top * (1 - v) + bottom * v;
  };
}

/** Load backdrop.json from worldBaseUrl; null if the world has no backdrop. */
export async function loadBackdropGround(worldBaseUrl: string): Promise<GroundAt | null> {
  const loaded = await loadBackdrop(worldBaseUrl);
  return loaded ? backdropGround(loaded.grid) : null;
}
