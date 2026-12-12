import { chunkKey } from '../../chunks';
import type { HeightGrid } from '../../heightfield';
import { BAY_TILE_CELLS } from './lod';

/** Keys of the bay terrain tiles a beach reaches into. */
export function beachTileKeys(grid: HeightGrid): Set<string> {
  return new Set(grid.beaches?.flatMap(area => area.ring.map(([x, z]) =>
    chunkKey(Math.floor((x + grid.sizeX / 2) / grid.cellX / BAY_TILE_CELLS),
      Math.floor((z + grid.sizeZ / 2) / grid.cellZ / BAY_TILE_CELLS)))));
}
