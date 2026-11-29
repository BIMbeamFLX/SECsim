import { describe, expect, it } from 'vitest';
import { heightAt } from '../src/world/heightfield';
import {
  LOD_STRIDES,
  levelAt,
  lodMaxDistances,
  lodStrides,
  lodTriangles,
  nextLodScale,
  skirtDepth,
  SKIRT_MAX_M,
  solveLodScale,
  type LodTile,
} from '../src/world/layers/terrain/lod';
import {
  blurBinomial,
  blurBox,
  buildTerrainMaps,
  createVergeSampler,
  noLawnShare,
} from '../src/world/layers/terrain/maps';
import type { WorldZones } from '../src/world/zones';
import {
  buildTerrainTileArrays,
  strideNodes,
  terrainTileError,
  terrainTileRects,
  tileCrossesHeight,
  type TileArrays,
} from '../src/world/mesh/terrain';
import { makeGrid } from './helpers';

const bumpy = (x: number, z: number, col: number, row: number): number =>
  20 + 0.3 * x - 0.2 * z + ((col * 7 + row * 3) % 5);

function vertex(mesh: TileArrays, index: number): [number, number, number] {
  const p = mesh.positions;
  return [p[index * 3], p[index * 3 + 1], p[index * 3 + 2]];
}

function faceNormal(mesh: TileArrays, triangle: number): [number, number, number] {
  const a = vertex(mesh, mesh.indices[triangle * 3]);
  const b = vertex(mesh, mesh.indices[triangle * 3 + 1]);
  const c = vertex(mesh, mesh.indices[triangle * 3 + 2]);
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

describe('terrain tiles', () => {
  it('interpolates the paving on either side of a road verge', () => {
    const grid = makeGrid(2, 2, 8, 8, () => 5);
    const sample = createVergeSampler({ ...grid, roadmask: new Uint8Array([0, 255, 0, 255]) });
    expect(sample(0, 0)).toBe(0.5);
    expect(sample(-2, 0)).toBe(0.25);
  });
  it('cuts the grid into tiles that cover every cell exactly once', () => {
    const grid = makeGrid(151, 75, 8, 8, bumpy);
    const rects = terrainTileRects(grid, 64);
    const covered = new Uint8Array(150 * 74);
    for (const rect of rects) {
      for (let r = rect.row0; r < rect.row0 + rect.rows; r += 1) {
        for (let c = rect.col0; c < rect.col0 + rect.cols; c += 1) covered[r * 150 + c] += 1;
      }
    }
    expect(covered.every((n) => n === 1)).toBe(true);
    // 150 cells: 64 + 86 (remainder 22 merged); 74 cells: one tile.
    expect(rects.map((r) => r.cols)).toEqual([64, 86]);
    expect(rects.map((r) => r.rows)).toEqual([74, 74]);
  });

  it('detects a narrow shoreline that lies between the coarse samples', () => {
    const grid = makeGrid(5, 5, 2, 2, (_x, _z, col) => col === 3 ? -1 : 2);
    expect(tileCrossesHeight(grid, { col0: 2, row0: 0, cols: 2, rows: 4 }, 0.02)).toBe(true);
    expect(tileCrossesHeight(grid, { col0: 0, row0: 0, cols: 2, rows: 4 }, 0.02)).toBe(false);
  });

  it('keeps the end node for every stride', () => {
    expect(strideNodes(4, 10, 4)).toEqual([4, 8, 12, 14]);
    expect(strideNodes(0, 8, 8)).toEqual([0, 8]);
  });

  it('matches heightAt at stride 1', () => {
    const grid = makeGrid(21, 17, 8, 8, bumpy);
    const mesh = buildTerrainTileArrays(grid, { col0: 4, row0: 2, cols: 12, rows: 10 });
    expect(mesh.indices).toHaveLength(12 * 10 * 6);
    expect(mesh.surfaceIndexCount).toBe(mesh.indices.length);
    for (let t = 0; t < mesh.indices.length / 3; t += 1) {
      expect(faceNormal(mesh, t)[1]).toBeGreaterThan(0);
      const a = vertex(mesh, mesh.indices[t * 3]);
      const b = vertex(mesh, mesh.indices[t * 3 + 1]);
      const c = vertex(mesh, mesh.indices[t * 3 + 2]);
      const centre = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
      expect(heightAt(grid, centre[0], centre[2])).toBeCloseTo(centre[1], 3);
    }
  });

  it('shares rim vertices between neighbours of the same stride', () => {
    const grid = makeGrid(33, 17, 8, 8, bumpy);
    const west = buildTerrainTileArrays(grid, { col0: 0, row0: 0, cols: 16, rows: 16 }, 2);
    const east = buildTerrainTileArrays(grid, { col0: 16, row0: 0, cols: 16, rows: 16 }, 2);
    const edge = (mesh: TileArrays, x: number): string[] => {
      const out: string[] = [];
      for (let i = 0; i < mesh.positions.length / 3; i += 1) {
        const [px, py, pz] = vertex(mesh, i);
        if (Math.abs(px - x) < 1e-3) out.push(`${pz.toFixed(2)}:${py.toFixed(3)}`);
      }
      return out.sort();
    };
    expect(edge(west, 0)).toEqual(edge(east, 0));
    expect(edge(west, 0)).toHaveLength(9);
  });

  it('hangs an outward facing skirt from the rim', () => {
    const grid = makeGrid(17, 17, 8, 8, bumpy);
    const rect = { col0: 4, row0: 4, cols: 8, rows: 8 };
    const mesh = buildTerrainTileArrays(grid, rect, 2, 5);
    const rim = 2 * 4 + 2 * 4;
    expect(mesh.positions).toHaveLength((5 * 5 + rim) * 3);
    expect(mesh.indices).toHaveLength(mesh.surfaceIndexCount + rim * 6);
    for (let t = mesh.surfaceIndexCount / 3; t < mesh.indices.length / 3; t += 1) {
      const normal = faceNormal(mesh, t);
      const a = vertex(mesh, mesh.indices[t * 3]);
      const b = vertex(mesh, mesh.indices[t * 3 + 1]);
      const c = vertex(mesh, mesh.indices[t * 3 + 2]);
      const cx = (a[0] + b[0] + c[0]) / 3;
      const cz = (a[2] + b[2] + c[2]) / 3;
      expect(normal[1]).toBeCloseTo(0, 6);
      // The tile centre is the origin of this grid.
      expect(normal[0] * cx + normal[2] * cz).toBeGreaterThan(0);
    }
    let lowest = Infinity;
    for (let i = 25; i < 25 + rim; i += 1) lowest = Math.min(lowest, vertex(mesh, i)[1]);
    expect(lowest).toBeCloseTo(mesh.minY - 5, 3);
  });

  it('measures the error of a coarse tile against the full grid', () => {
    const plane = makeGrid(17, 17, 8, 8, (x, z) => 3 + 0.5 * x - 0.25 * z);
    const rect = { col0: 0, row0: 0, cols: 16, rows: 16 };
    expect(terrainTileError(plane, rect, 1)).toBe(0);
    expect(terrainTileError(plane, rect, 4)).toBeLessThan(1e-3);
    const spike = makeGrid(17, 17, 8, 8, (_x, _z, col, row) => (col === 5 && row === 6 ? 9 : 0));
    expect(terrainTileError(spike, rect, 2)).toBeCloseTo(9, 5);
    expect(terrainTileError(spike, rect, 1)).toBe(0);
    const partial = { col0: 0, row0: 0, cols: 10, rows: 10 };
    expect(terrainTileError(plane, partial, 8)).toBeLessThan(1e-3);
  });
});

describe('terrain lod policy', () => {
  it('offers only strides at or above the minimum', () => {
    expect(lodStrides(1)).toEqual([...LOD_STRIDES]);
    expect(lodStrides(2)).toEqual([2, 4, 8]);
    expect(lodStrides(64)).toEqual([8]);
  });

  it('turns errors into non-decreasing switch distances', () => {
    expect(lodMaxDistances([0, 1, 4, 2], 0.001)).toEqual([1000, 4000, 4000, Infinity]);
    expect(lodMaxDistances([0, 0, 0, 0], 0.001)).toEqual([0, 0, 0, Infinity]);
    expect(lodMaxDistances([0], 0.001)).toEqual([Infinity]);
  });

  it('caps the skirt depth', () => {
    expect(skirtDepth(0)).toBe(0.5);
    expect(skirtDepth(1000)).toBe(SKIRT_MAX_M);
  });

  /** A ring of tiles: level 0 within 100 m, 1 within 400 m, then 2; 4^level fewer triangles. */
  const ring = (distances: readonly number[]): LodTile[] =>
    distances.map((distance) => ({
      distance,
      maxDistances: [100, 400, Infinity],
      triangles: [1600, 400, 100],
      active: -1,
    }));

  it('picks levels as the chunks switch them, hysteresis included', () => {
    const tile = ring([105])[0];
    expect(levelAt(tile, 1)).toBe(1);
    expect(levelAt({ ...tile, active: 0 }, 1)).toBe(0);
    expect(levelAt(tile, 1.1)).toBe(0);
    expect(levelAt({ ...tile, distance: 5000 }, 1)).toBe(2);
  });

  it('solves the largest scale that fits the budget', () => {
    const tiles = ring([50, 150, 250, 600, 900]);
    expect(lodTriangles(tiles, 1)).toBe(1600 + 400 + 400 + 100 + 100);
    expect(solveLodScale(tiles, 10000)).toBe(1);
    const scale = solveLodScale(tiles, 1200);
    expect(lodTriangles(tiles, scale)).toBeLessThanOrEqual(1200);
    expect(lodTriangles(tiles, scale * 1.01)).toBeGreaterThan(1200);
    expect(solveLodScale(tiles, 10, 0.2)).toBe(0.2);
  });

  it('drops at once over budget and rises only past the band', () => {
    // A turn towards more tiles: straight down to the scale the view ahead allows.
    expect(nextLodScale(1, 0.6, 0.5)).toBe(0.5);
    // Within the band the scale holds, so turning back does not switch tiles again.
    expect(nextLodScale(0.5, 0.9, 0.55)).toBe(0.5);
    expect(nextLodScale(0.5, 0.9, 0.7)).toBe(0.7);
    // The view ahead never lifts the scale past what the view allows now.
    expect(nextLodScale(0.5, 0.6, 0.9)).toBe(0.6);
  });

  it('never overshoots while the camera turns through a ring of tiles', () => {
    // 72 directions; the tiles in view change with the heading, the view ahead is wider.
    const tiles = Array.from({ length: 360 }, (_, i): LodTile & { heading: number } => ({
      heading: (i * 7) % 360,
      distance: 20 + ((i * 37) % 900),
      maxDistances: [100, 400, Infinity],
      triangles: [1600, 400, 100],
      active: -1,
    }));
    const within = (heading: number, half: number) =>
      tiles.filter((t) => Math.abs(((t.heading - heading + 540) % 360) - 180) <= half);
    const budget = 20000;
    let scale = 1;
    let switches = 0;
    for (let step = 0; step < 144; step += 1) {
      const heading = (step % 2 === 0 ? 0 : 135) + step * 5;
      const now = solveLodScale(within(heading, 35), budget);
      const ahead = solveLodScale(within(heading, 75), budget);
      const next = nextLodScale(scale, now, ahead);
      if (next !== scale) switches += 1;
      scale = next;
      for (const tile of tiles) tile.active = levelAt(tile, scale);
      expect(lodTriangles(within(heading, 35), scale)).toBeLessThanOrEqual(budget);
    }
    expect(switches).toBeLessThan(144 / 4);
  });
});

describe('terrain maps', () => {
  it('keeps the sum of a plane when blurring', () => {
    const plane = new Float32Array(9 * 7);
    plane[3 * 9 + 4] = 16;
    const box = blurBox(plane, 9, 7, 1);
    blurBinomial(plane, 9, 7);
    const sum = (a: Float32Array): number => a.reduce((s, v) => s + v, 0);
    expect(sum(plane)).toBeCloseTo(16, 4);
    expect(sum(box)).toBeCloseTo(16, 4);
    expect(plane[3 * 9 + 4]).toBeCloseTo(4, 5);
    expect(box[3 * 9 + 4]).toBeCloseTo(16 / 9, 5);
  });

  it('writes class weights, density and relief per node', () => {
    const grid = makeGrid(24, 20, 8, 8, (x) => 0.5 * x);
    const ring: [number, number][] = [
      [40, -8],
      [56, -8],
      [56, 8],
      [40, 8],
    ];
    const maps = buildTerrainMaps(grid, [{ ring }]);
    expect(maps.splatA).toHaveLength(24 * 20 * 4);
    const land = 10 * 24 + 16;
    const sea = 10 * 24 + 2;
    // makeGrid marks land as grass (channel A of splatA) and negative heights as sea.
    expect(maps.splatA[land * 4 + 3]).toBe(255);
    expect(maps.splatA[sea * 4 + 3]).toBe(0);
    expect(maps.relief[sea * 4 + 3]).toBe(0);
    expect(maps.relief[land * 4 + 3]).toBeCloseTo(1, 5);
    // Slope 0.5 towards east: the normal leans west.
    expect(maps.relief[land * 4]).toBeCloseTo(-0.5 / Math.hypot(0.5, 1), 5);
    expect(maps.relief[land * 4 + 1]).toBeCloseTo(0, 5);
    expect(Math.abs(maps.relief[land * 4 + 2])).toBeLessThan(1e-3);
    const near = 10 * 24 + 18;
    const far = 2 * 24 + 13;
    expect(maps.splatB[near * 4 + 3]).toBeGreaterThan(0);
    expect(maps.splatB[far * 4 + 3]).toBe(0);
  });

  it('turns road verges into lawn-free urban ground', () => {
    const grid = makeGrid(24, 20, 8, 8, () => 10);
    const roadmask = new Uint8Array(24 * 20);
    for (let row = 0; row < 20; row += 1) {
      for (let col = 9; col <= 14; col += 1) roadmask[row * 24 + col] = 255;
    }
    const maps = buildTerrainMaps({ ...grid, roadmask });
    const verge = 10 * 24 + 11;
    const field = 10 * 24 + 2;
    expect(maps.splatA[verge * 4 + 3]).toBe(0);
    expect(maps.splatA[verge * 4]).toBe(255);
    expect(maps.splatC[verge * 4 + 1]).toBe(255);
    expect(maps.splatA[field * 4 + 3]).toBe(255);
    expect(maps.splatA[field * 4]).toBe(0);
    expect(maps.splatC[field * 4 + 1]).toBe(0);
  });

  it('takes the lawn from urban ground among buildings only', () => {
    const grid = makeGrid(24, 20, 8, 8, () => 10);
    grid.landcover.fill(2);
    const ring: [number, number][] = [
      [40, -8],
      [56, -8],
      [56, 8],
      [40, 8],
    ];
    const maps = buildTerrainMaps(grid, [{ ring }]);
    const yard = 10 * 24 + 18;
    const outskirts = 1 * 24 + 1;
    expect(maps.splatC[yard * 4 + 1]).toBe(255);
    expect(maps.splatC[outskirts * 4 + 1]).toBe(0);
    expect(noLawnShare(1, 0.5, 0)).toBe(1);
    expect(noLawnShare(0, 0.5, 0)).toBe(0);
    expect(noLawnShare(0, 0, 1)).toBe(1);
    expect(noLawnShare(1, 0, 0)).toBe(0);
  });

  it('marks the old town for calçada, and nothing without zones', () => {
    const grid = makeGrid(24, 20, 8, 8, () => 10);
    const zones: WorldZones = {
      oldTown: [{ x: 0, z: 0, radius: 90 }],
      centre: { x: 0, z: 0, radius: 100 },
      harbour: { x: 500, z: 0, radius: 50 },
    };
    const centre = 10 * 24 + 12;
    const outside = 10 * 24;
    const maps = buildTerrainMaps(grid, [], zones);
    expect(maps.splatC[centre * 4]).toBe(255);
    expect(maps.splatC[outside * 4]).toBe(0);
    expect(buildTerrainMaps(grid).splatC[centre * 4]).toBe(0);
    const high = makeGrid(24, 20, 8, 8, () => 80);
    expect(buildTerrainMaps(high, [], zones).splatC[centre * 4]).toBe(0);
  });

  it('marks hollows as positive and ridges as negative cavity', () => {
    const valley = makeGrid(31, 31, 8, 8, (x) => 50 + Math.abs(x));
    const ridge = makeGrid(31, 31, 8, 8, (x) => 500 - Math.abs(x));
    const centre = 15 * 31 + 15;
    expect(buildTerrainMaps(valley).relief[centre * 4 + 2]).toBeGreaterThan(0.5);
    expect(buildTerrainMaps(ridge).relief[centre * 4 + 2]).toBeLessThan(-0.5);
  });
});
