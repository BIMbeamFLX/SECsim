import { beforeAll, describe, expect, it } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { heightAt } from '../src/world/heightfield';
import { planPiers, quaySiteOf } from '../src/world/mesh/piers';
import {
  buildQuayMeshes,
  buildQuays,
  planQuayCaps,
  QUAY,
  quayCollider,
  quayTopFor,
  triangleAt,
  triangleCorners,
  triangleNeighbours,
} from '../src/world/mesh/quay';
import { makeGrid } from './helpers';

/** Flat land at the quay level north of z = -8, a slope down to the sea floor at z = 0. */
const grid = makeGrid(41, 41, 8, 8, (_x, z) => (z <= -8 ? QUAY.harbourTopM : -1.5 - z * 0.02));
const PONTOON = { kind: 'pier', line: [[0, -6], [0, 60]] as [number, number][], width_m: 3 };
const plans = planPiers([PONTOON], grid);
const site = quaySiteOf(plans, grid);

describe('terrain triangles', () => {
  it('finds neighbours that share an edge with the same corners', () => {
    for (const id of [0, 1, 2 * 40 * 7 + 13, 2 * 40 * 7 + 14]) {
      const corners = triangleCorners(grid, id);
      triangleNeighbours(grid, id).forEach((other, edge) => {
        if (other < 0) return;
        const shared = triangleCorners(grid, other).map(([x, z]) => `${x}:${z}`);
        expect(shared).toContain(`${corners[edge][0]}:${corners[edge][1]}`);
        expect(shared).toContain(`${corners[(edge + 1) % 3][0]}:${corners[(edge + 1) % 3][1]}`);
      });
    }
  });

  it('locates a point in the triangle heightAt interpolates on', () => {
    for (const [x, z] of [
      [3, -5],
      [-13.5, 22.1],
      [0.5, 0.5],
    ]) {
      const corners = triangleCorners(grid, triangleAt(grid, x, z));
      const [[ax, az, ah], [bx, bz, bh], [cx, cz, ch]] = corners;
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det;
      const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
      expect(u).toBeGreaterThanOrEqual(-1e-9);
      expect(v).toBeGreaterThanOrEqual(-1e-9);
      expect(u + v).toBeLessThanOrEqual(1 + 1e-9);
      expect(ah + (bh - ah) * u + (ch - ah) * v).toBeCloseTo(heightAt(grid, x, z), 6);
    }
  });
});

describe('quay plan', () => {
  it('gives the marina quay near pontoons and nothing on a natural shore', () => {
    const segment = { ax: -4, az: -3, bx: 4, bz: -3, landX: 0, landZ: -1 };
    expect(quayTopFor(site, segment)).toBe(QUAY.harbourTopM);
    expect(quayTopFor({ ...site, berths: [] }, segment)).toBeNull();
    expect(quayTopFor({ ...site, covered: () => true }, segment)).toBeNull();
  });

  it('caps the slope between the waterline and the quay level, not the land or the sea', () => {
    const caps = planQuayCaps(site);
    expect(caps.capAt(20, -5)).toBeCloseTo(QUAY.harbourTopM, 6);
    expect(caps.capAt(20, -40)).toBeNull();
    expect(caps.capAt(20, 20)).toBeNull();
  });
});

describe('quay solid', () => {
  const solid = buildQuays(site);

  it('lays the caps at the marina level near the pontoon, the sea wall level further off', () => {
    expect(solid.capIndices.length).toBeGreaterThan(0);
    for (let i = 0; i < solid.vertices.length; i += 3) {
      const near = Math.abs(solid.vertices[i]) < QUAY.harbourReachM - 15;
      const far = Math.abs(solid.vertices[i]) > QUAY.harbourReachM + 30;
      const y = solid.vertices[i + 1];
      if (near) expect(y).toBeCloseTo(QUAY.harbourTopM, 5);
      if (far) expect(y).toBeCloseTo(QUAY.townTopM, 5);
    }
  });

  it('stands the face on the waterline, facing the sea', () => {
    const sea = solid.faces.filter((face) => face.sea);
    expect(sea.length).toBeGreaterThan(10);
    for (const face of sea) {
      expect(face.nz).toBeGreaterThan(0.99);
      expect(heightAt(grid, face.ax, face.az)).toBeCloseTo(QUAY.waterlineM, 3);
      expect([QUAY.harbourTopM, QUAY.townTopM]).toContain(face.topY);
      expect(face.lowA).toBeLessThan(-1);
    }
  });

  it('builds render meshes with valid indices and normals', () => {
    const meshes = buildQuayMeshes(solid, 0, { cap: 2, wall: 3 });
    for (const arrays of [meshes.cap, meshes.wall]) {
      const count = arrays.positions.length / 3;
      expect(arrays.indices.length % 3).toBe(0);
      expect(arrays.indices.every((i) => i < count)).toBe(true);
      expect(arrays.normals.every((v) => Number.isFinite(v))).toBe(true);
    }
  });

  describe('as a collider', () => {
    beforeAll(async () => {
      await initRapier();
    });

    it('carries walkers on the cap and stops rays at the face', () => {
      const physics = createPhysicsWorld(grid, [], [{ key: 'quay', ...quayCollider(solid) }]);
      physics.step(1 / 60);
      expect(physics.groundBelow(20, -5)).toBeCloseTo(QUAY.harbourTopM, 2);
      expect(physics.groundBelow(20, -40)).toBeCloseTo(QUAY.harbourTopM, 2);
      const shore = -8 + (8 * (QUAY.harbourTopM - QUAY.waterlineM)) / (QUAY.harbourTopM + 1.5);
      const hit = physics.castRay({ x: 20, y: 1, z: 10 }, { x: 0, y: 0, z: -1 }, 50);
      expect(hit?.distance ?? 0).toBeCloseTo(10 - shore, 1);
      physics.dispose();
    });
  });
});
