import { describe, expect, it } from 'vitest';
import {
  heightAt,
  heightBilinearAt,
  isInside,
  isSea,
  isWalkable,
  landcoverAt,
  normalAt,
  slopeAt,
} from '../src/world/heightfield';
import { createRandom, makeGrid } from './helpers';

describe('heightfield', () => {
  const plane = makeGrid(11, 21, 8, 5, (x, z) => 10 + 0.5 * x - 0.25 * z);

  it('returns node heights exactly at nodes', () => {
    const grid = makeGrid(5, 4, 8, 6, (_x, _z, col, row) => col * 10 + row);
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        const x = -grid.sizeX / 2 + col * 8;
        const z = -grid.sizeZ / 2 + row * 6;
        expect(heightAt(grid, x, z)).toBeCloseTo(col * 10 + row, 5);
        expect(heightBilinearAt(grid, x, z)).toBeCloseTo(col * 10 + row, 5);
      }
    }
  });

  it('puts row 0 at the north edge and column 0 at the west edge', () => {
    const grid = makeGrid(3, 3, 10, 10, (_x, _z, col, row) => col * 100 + row * 10);
    expect(heightAt(grid, -10, -10)).toBeCloseTo(0, 5);
    expect(heightAt(grid, 10, -10)).toBeCloseTo(200, 5);
    expect(heightAt(grid, -10, 10)).toBeCloseTo(20, 5);
  });

  it('reproduces a plane with both interpolations', () => {
    const random = createRandom(1);
    for (let i = 0; i < 100; i += 1) {
      const x = (random() - 0.5) * plane.sizeX;
      const z = (random() - 0.5) * plane.sizeZ;
      const expected = 10 + 0.5 * x - 0.25 * z;
      expect(heightAt(plane, x, z)).toBeCloseTo(expected, 3);
      expect(heightBilinearAt(plane, x, z)).toBeCloseTo(expected, 3);
    }
  });

  it('interpolates bilinearly inside a cell', () => {
    const grid = makeGrid(2, 2, 10, 10, (_x, _z, col, row) => (col === 1 && row === 1 ? 8 : 0));
    expect(heightBilinearAt(grid, 0, 0)).toBeCloseTo(2, 5);
    expect(heightBilinearAt(grid, 2.5, 2.5)).toBeCloseTo(8 * 0.75 * 0.75, 5);
  });

  it('splits cells along the north-east to south-west diagonal', () => {
    const grid = makeGrid(2, 2, 10, 10, (_x, _z, col, row) => (col === 1 && row === 1 ? 8 : 0));
    expect(heightAt(grid, 0, 0)).toBeCloseTo(0, 5);
    expect(heightAt(grid, -2, -2)).toBeCloseTo(0, 5);
    expect(heightAt(grid, 2.5, 2.5)).toBeCloseTo(4, 5);
  });

  it('clamps outside the grid and never returns NaN', () => {
    expect(heightAt(plane, 1e6, -1e6)).toBeCloseTo(heightAt(plane, 40, -50), 5);
    expect(Number.isFinite(heightAt(plane, -1e9, 1e9))).toBe(true);
  });

  it('computes normal and slope of a plane', () => {
    const normal = normalAt(plane, 3, -7);
    const length = Math.hypot(0.5, 1, 0.25);
    expect(normal.x).toBeCloseTo(-0.5 / length, 4);
    expect(normal.y).toBeCloseTo(1 / length, 4);
    expect(normal.z).toBeCloseTo(0.25 / length, 4);
    expect(slopeAt(plane, 3, -7)).toBeCloseTo(Math.atan(Math.hypot(0.5, 0.25)), 4);
    const flat = makeGrid(4, 4, 8, 8, () => 3);
    expect(slopeAt(flat, 1, 1)).toBeCloseTo(0, 6);
  });

  it('reads land cover from the nearest node', () => {
    const grid = makeGrid(3, 3, 10, 10, () => 5);
    grid.landcover[1 * 3 + 2] = 7;
    expect(landcoverAt(grid, 10, 0)).toBe(7);
    expect(landcoverAt(grid, 5.1, 4.9)).toBe(7);
    expect(landcoverAt(grid, 4.9, 0)).toBe(5);
    expect(landcoverAt(grid, 999, 0)).toBe(7);
  });

  it('detects sea by land cover and by height', () => {
    const grid = makeGrid(21, 21, 8, 8, (_x, z) => (z > 0 ? -2 : 4));
    expect(isSea(grid, 0, 40)).toBe(true);
    expect(isSea(grid, 0, -40)).toBe(false);
    grid.landcover.fill(5);
    expect(isSea(grid, 0, 40)).toBe(true);
    expect(isSea(grid, 0, -40)).toBe(false);
  });

  it('treats the world edge as not walkable', () => {
    const grid = makeGrid(21, 21, 8, 8, () => 4);
    expect(isInside(grid, 80, 80)).toBe(true);
    expect(isInside(grid, 80.1, 0)).toBe(false);
    expect(isWalkable(grid, 0, 0)).toBe(true);
    expect(isWalkable(grid, 79, 0)).toBe(false);
    expect(isWalkable(grid, 0, -200)).toBe(false);
  });
});
