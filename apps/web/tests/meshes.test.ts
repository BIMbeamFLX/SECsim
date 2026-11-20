import { describe, expect, it } from 'vitest';
import type { Building, Road, Vec2 } from '../src/world/format';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { loadWorld } from '../src/world/load';
import {
  buildBuildingArrays,
  buildWallTiles,
  cleanRing,
  ringAreaFromAbove,
} from '../src/world/mesh/buildings';
import { buildRoadArrays, resampleLine } from '../src/world/mesh/roads';
import { buildTerrainArrays, type MeshArrays } from '../src/world/mesh/terrain';
import { FIXTURE_BASE, fixtureFetch, makeGrid } from './helpers';

type Vec3 = [number, number, number];

function vertex(mesh: MeshArrays, index: number): Vec3 {
  return [mesh.positions[index * 3], mesh.positions[index * 3 + 1], mesh.positions[index * 3 + 2]];
}

/** Geometric normal (unnormalised) of triangle t. */
function faceNormal(mesh: MeshArrays, t: number): Vec3 {
  const a = vertex(mesh, mesh.indices[t * 3]);
  const b = vertex(mesh, mesh.indices[t * 3 + 1]);
  const c = vertex(mesh, mesh.indices[t * 3 + 2]);
  const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

function expectFinite(mesh: MeshArrays): void {
  for (const array of [mesh.positions, mesh.normals, mesh.colors]) {
    expect(array.every((value) => Number.isFinite(value))).toBe(true);
  }
  expect(mesh.positions.length % 3).toBe(0);
  expect(mesh.normals).toHaveLength(mesh.positions.length);
  expect(mesh.colors).toHaveLength(mesh.positions.length);
  const count = mesh.positions.length / 3;
  expect(mesh.indices.every((index) => index < count)).toBe(true);
}

/** Checks that stored normals are unit length and agree with the triangle winding. */
function expectConsistentNormals(mesh: MeshArrays): void {
  for (let t = 0; t < mesh.indices.length / 3; t += 1) {
    const face = faceNormal(mesh, t);
    const area = Math.hypot(...face);
    expect(area).toBeGreaterThan(1e-9);
    for (let k = 0; k < 3; k += 1) {
      const i = mesh.indices[t * 3 + k] * 3;
      const n: Vec3 = [mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2]];
      expect(Math.hypot(...n)).toBeCloseTo(1, 4);
      expect((n[0] * face[0] + n[1] * face[1] + n[2] * face[2]) / area).toBeGreaterThan(0.2);
    }
  }
}

const square: Vec2[] = [
  [-5, 5],
  [5, 5],
  [5, -5],
  [-5, -5],
];
const flatGround = (): number => 10;

describe('building mesh', () => {
  it('knows ring orientation seen from above', () => {
    expect(ringAreaFromAbove(square)).toBeCloseTo(100, 6);
    expect(ringAreaFromAbove([...square].reverse())).toBeCloseTo(-100, 6);
    const closed: Vec2[] = [...square, square[0]];
    expect(cleanRing(closed, true)).toHaveLength(4);
    expect(cleanRing([[0, 0], [1, 0], [2, 0]], true)).toBeNull();
  });

  it.each([
    ['counter-clockwise input', square],
    ['clockwise input', [...square].reverse()],
  ])('has outward wall normals and an upward roof for %s', (_name, ring) => {
    const building: Building = { id: 'a', ring, height_m: 6, kind: 'yes' };
    const mesh = buildBuildingArrays([building], flatGround, 1.5);
    expectFinite(mesh);
    expectConsistentNormals(mesh);
    expect(mesh.indices.length / 3).toBe(2 + 4 * 2);
    for (let i = 0; i < mesh.positions.length / 3; i += 1) {
      const [x, y, z] = vertex(mesh, i);
      const n: Vec3 = [mesh.normals[i * 3], mesh.normals[i * 3 + 1], mesh.normals[i * 3 + 2]];
      if (n[1] > 0.5) {
        expect(y).toBeCloseTo(16, 5);
      } else {
        expect(n[1]).toBeCloseTo(0, 6);
        expect(n[0] * x + n[2] * z).toBeGreaterThan(0);
        expect(y === 16 || Math.abs(y - 8.5) < 1e-5).toBe(true);
      }
    }
  });

  it('turns hole walls towards the courtyard', () => {
    const hole: Vec2[] = [
      [-2, 2],
      [2, 2],
      [2, -2],
      [-2, -2],
    ];
    const building: Building = { id: 'b', ring: square, holes: [hole], height_m: 6, kind: 'yes' };
    const mesh = buildBuildingArrays([building], flatGround, 1.5);
    expectFinite(mesh);
    expectConsistentNormals(mesh);
    let inward = 0;
    let roofArea = 0;
    for (let t = 0; t < mesh.indices.length / 3; t += 1) {
      const face = faceNormal(mesh, t);
      if (face[1] > 1e-6) roofArea += face[1] / 2;
    }
    for (let i = 0; i < mesh.positions.length / 3; i += 1) {
      const [x, , z] = vertex(mesh, i);
      const nx = mesh.normals[i * 3];
      const nz = mesh.normals[i * 3 + 2];
      if (mesh.normals[i * 3 + 1] < 0.5 && Math.abs(x) < 2.1 && Math.abs(z) < 2.1) {
        expect(nx * x + nz * z).toBeLessThan(0);
        inward += 1;
      }
    }
    expect(inward).toBe(16);
    expect(roofArea).toBeCloseTo(100 - 16, 4);
  });

  it('stands on sloped ground without gaps and skips broken footprints', () => {
    const slope = (x: number): number => 20 + x;
    const good: Building = { id: 1, ring: square, height_m: 6, kind: 'yes' };
    const broken: Building = { id: 2, ring: [[0, 0], [1, 1], [2, 2]], height_m: 6, kind: 'yes' };
    const mesh = buildBuildingArrays([good, broken], slope, 1.5);
    expectFinite(mesh);
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < mesh.positions.length / 3; i += 1) {
      minY = Math.min(minY, mesh.positions[i * 3 + 1]);
      maxY = Math.max(maxY, mesh.positions[i * 3 + 1]);
    }
    expect(minY).toBeCloseTo(15 - 1.5, 5);
    expect(maxY).toBeGreaterThanOrEqual(25 + 2);
    expect(mesh.indices.length / 3).toBe(10);
  });

  it('builds the fixture buildings with valid normals', async () => {
    const world = await loadWorld(FIXTURE_BASE, fixtureFetch);
    const grid = gridFromWorld(world);
    const ground = (x: number, z: number): number => heightAt(grid, x, z);
    const mesh = buildBuildingArrays(world.buildings, ground, 1.5);
    expectFinite(mesh);
    expectConsistentNormals(mesh);
    expect(mesh.indices.length / 3).toBeGreaterThan(30 * 10 - 1);
    const tiles = buildWallTiles(world.buildings, ground, 1.5, 256);
    const wallTriangles = tiles.reduce((sum, tile) => sum + tile.indices.length / 3, 0);
    expect(wallTriangles).toBe((28 * 4 + 8 + 6) * 2);
    expect(tiles.every((tile) => tile.vertices.every((v) => Number.isFinite(v)))).toBe(true);
  });
});

describe('road mesh', () => {
  it('resamples lines to the requested spacing', () => {
    const line = resampleLine([[0, 0], [10, 0], [10, 4]], 3);
    expect(line[0]).toEqual([0, 0]);
    expect(line[line.length - 1]).toEqual([10, 4]);
    for (let i = 1; i < line.length; i += 1) {
      expect(Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
        .toBeLessThanOrEqual(3 + 1e-9);
    }
  });

  it('drapes ribbons on the ground, facing up, and skips tunnels', () => {
    const ground = (x: number, z: number): number => 30 + 0.2 * x - 0.1 * z;
    const road: Road = {
      id: 1, kind: 'residential', width_m: 6, bridge: false, tunnel: false,
      points: [[0, 0], [40, 0], [40, 30], [10, 50]],
    };
    const tunnel: Road = { ...road, id: 2, tunnel: true };
    const options = { sampleSpacingM: 3, stripWidthM: 3, liftM: 0.1 };
    const mesh = buildRoadArrays([road, tunnel], ground, options);
    expectFinite(mesh);
    expectConsistentNormals(mesh);
    const single = buildRoadArrays([road], ground, options);
    const straight: Road = { ...road, points: [[0, 0], [40, 10]] };
    const narrow = buildRoadArrays([straight], ground, options);
    const wide = buildRoadArrays([{ ...straight, width_m: 9 }], ground, options);
    expectConsistentNormals(wide);
    expect(wide.indices).toHaveLength(narrow.indices.length * 1.5);
    expect(mesh.indices).toHaveLength(single.indices.length);
    for (let i = 0; i < mesh.positions.length / 3; i += 1) {
      const [x, y, z] = vertex(mesh, i);
      const lift = y - ground(x, z);
      expect(lift).toBeGreaterThan(0.09);
      expect(lift).toBeLessThan(0.2);
    }
  });
});

describe('terrain mesh', () => {
  it('uses the same surface as heightAt, with upward normals', () => {
    const grid = makeGrid(9, 7, 8, 8, (x, _z, col, row) => 5 + 0.1 * x + ((col * 3 + row * 5) % 4));
    const mesh = buildTerrainArrays(grid);
    expectFinite(mesh);
    expect(mesh.positions).toHaveLength(9 * 7 * 3);
    expect(mesh.indices).toHaveLength(8 * 6 * 6);
    for (let t = 0; t < mesh.indices.length / 3; t += 1) {
      expect(faceNormal(mesh, t)[1]).toBeGreaterThan(0);
      const a = vertex(mesh, mesh.indices[t * 3]);
      const b = vertex(mesh, mesh.indices[t * 3 + 1]);
      const c = vertex(mesh, mesh.indices[t * 3 + 2]);
      const centre = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
      expect(heightAt(grid, centre[0], centre[2])).toBeCloseTo(centre[1], 4);
    }
  });

  it('keeps the outer edge when rendering with a stride', () => {
    const grid = makeGrid(10, 8, 8, 8, (x) => 5 + 0.1 * x);
    const mesh = buildTerrainArrays(grid, 4);
    expectFinite(mesh);
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < mesh.positions.length / 3; i += 1) {
      maxX = Math.max(maxX, mesh.positions[i * 3]);
      maxZ = Math.max(maxZ, mesh.positions[i * 3 + 2]);
    }
    expect(maxX).toBeCloseTo(grid.sizeX / 2, 5);
    expect(maxZ).toBeCloseTo(grid.sizeZ / 2, 5);
  });
});
