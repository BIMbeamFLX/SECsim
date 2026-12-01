import { describe, expect, it } from 'vitest';
import { heightAt } from '../src/world/heightfield';
import { terrainSurfaceSampler } from '../src/world/layers/terrain/sampling';
import { makeGrid } from './helpers';

describe('terrain surface of the drawn stride', () => {
  // A curved street high above the sea: stride 2 drops the bend of every second node.
  const grid = makeGrid(97, 97, 8, 8, (_x, _z, col, row) => 20 + 0.05 * col * col + 0.3 * row);
  const nodeX = (col: number) => -grid.sizeX / 2 + col * grid.cellX;
  const nodeZ = (row: number) => -grid.sizeZ / 2 + row * grid.cellZ;

  it('is heightAt at stride 1', () => {
    const surface = terrainSurfaceSampler(grid, 1);
    for (const [x, z] of [[0, 0], [13.7, -91.2], [-200, 301.5]])
      expect(surface(x, z)).toBe(heightAt(grid, x, z));
  });

  it('follows the stride-2 lattice of each tile, as the low tier draws it', () => {
    const surface = terrainSurfaceSampler(grid, 2);
    // On a lattice node both agree.
    expect(surface(nodeX(40), nodeZ(10))).toBeCloseTo(heightAt(grid, nodeX(40), nodeZ(10)), 5);
    // Between two lattice nodes the drawn ground is their straight line, above the bend.
    const mid = surface(nodeX(41), nodeZ(10));
    const line = (heightAt(grid, nodeX(40), nodeZ(10)) + heightAt(grid, nodeX(42), nodeZ(10))) / 2;
    expect(mid).toBeCloseTo(line, 5);
    expect(mid - heightAt(grid, nodeX(41), nodeZ(10))).toBeCloseTo(0.05, 5);
    // Tile edges (every 32 cells) are lattice nodes too.
    expect(surface(nodeX(64), nodeZ(33))).toBeCloseTo(heightAt(grid, nodeX(64), nodeZ(33)), 5);
  });

  it('keeps stride 1 where a tile reaches the waterline', () => {
    const shore = makeGrid(65, 65, 8, 8, (_x, _z, col) => 0.2 * col * col - 3);
    const surface = terrainSurfaceSampler(shore, 2);
    const x = -shore.sizeX / 2 + 3 * shore.cellX;
    expect(surface(x, 0)).toBeCloseTo(heightAt(shore, x, 0), 5);
  });
});
