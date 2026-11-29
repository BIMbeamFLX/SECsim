import { chunkKey } from '../../chunks';
import type { HeightGrid } from '../../heightfield';
import { QUAY } from '../../mesh/quay';
import { tileCrossesHeight, type TileRect } from '../../mesh/terrain';
import { BAY_TILE_CELLS } from './lod';

export function beachTileKeys(grid: HeightGrid): Set<string> {
  return new Set(grid.beaches?.flatMap(area => area.ring.map(([x, z]) =>
    chunkKey(Math.floor((x + grid.sizeX / 2) / grid.cellX / BAY_TILE_CELLS),
      Math.floor((z + grid.sizeZ / 2) / grid.cellZ / BAY_TILE_CELLS)))));
}

/** The ground and its road ribbons share every original height sample along the shore. */
export function terrainTileStride(grid: HeightGrid, rect: TileRect, stride: number, beach: boolean): number {
  return beach || (stride > 1 && tileCrossesHeight(grid, rect, grid.seaLevel + QUAY.waterlineM)) ? 1 : stride;
}
