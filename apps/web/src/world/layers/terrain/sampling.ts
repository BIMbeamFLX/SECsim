import { chunkKey } from '../../chunks';
import { heightAt, type HeightGrid } from '../../heightfield';
import { QUAY } from '../../mesh/quay';
import { terrainTileRects, tileCrossesHeight, type TileRect } from '../../mesh/terrain';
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

/**
 * Height of the finest drawn terrain level at (x, z) for a terrain stride: each bay tile's node
 * lattice at its own stride (terrainTileStride), split into triangles like heightAt. At stride 1
 * it is heightAt; at stride 2 (the low tier) it can lie a metre off it on steep, curved streets,
 * so things that must stand on the visible ground use this instead.
 */
export function terrainSurfaceSampler(grid: HeightGrid, stride: number): (x: number, z: number) => number {
  if (stride <= 1) return (x, z) => heightAt(grid, x, z);
  const rects = terrainTileRects(grid, BAY_TILE_CELLS);
  const beaches = beachTileKeys(grid);
  const strides = new Map<TileRect, number>();
  return (x, z) => {
    const u = Math.min(Math.max((x + grid.sizeX / 2) / grid.cellX, 0), grid.cols - 1);
    const v = Math.min(Math.max((z + grid.sizeZ / 2) / grid.cellZ, 0), grid.rows - 1);
    const rect = rects.find(r => u >= r.col0 && u <= r.col0 + r.cols && v >= r.row0 && v <= r.row0 + r.rows);
    if (!rect) return heightAt(grid, x, z);
    let s = strides.get(rect);
    if (s === undefined) {
      const beach = beaches.has(chunkKey(rect.col0 / BAY_TILE_CELLS, rect.row0 / BAY_TILE_CELLS));
      s = terrainTileStride(grid, rect, stride, beach);
      strides.set(rect, s);
    }
    // The lattice is strideNodes(col0, cols, s): every s-th node and the tile's last one.
    const span = (p: number, start: number, cells: number): [number, number] => {
      const step = s!;
      const lo = start + Math.floor((Math.min(p, start + cells - 1e-9) - start) / step) * step;
      return [lo, Math.min(lo + step, start + cells)];
    };
    const [c0, c1] = span(u, rect.col0, rect.cols);
    const [r0, r1] = span(v, rect.row0, rect.rows);
    const at = (row: number, col: number) => grid.heights[row * grid.cols + col];
    const fx = (u - c0) / (c1 - c0);
    const fz = (v - r0) / (r1 - r0);
    const h00 = at(r0, c0), h10 = at(r0, c1), h01 = at(r1, c0), h11 = at(r1, c1);
    if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  };
}
