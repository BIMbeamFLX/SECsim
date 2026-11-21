import { describe, expect, it } from 'vitest';
import type { Road, Vec2 } from '../src/world/format';
import { MeshBuilder } from '../src/world/layers/roads/builder';
import { planRoads, type GroundAt } from '../src/world/layers/roads/network';
import {
  buildWallColliders,
  buildWalls,
  KERB_STEP_M,
  WALL_SETBACK_M,
  wallRuns,
} from '../src/world/layers/roads/walls';

function road(kind: string, points: Vec2[], extra: Partial<Road> = {}): Road {
  return { id: kind, kind, width_m: 4, bridge: false, tunnel: false, points, ...extra };
}

/** Highest up-facing mesh triangle or the ground at (x, z): where a walker stands. */
function standHeight(
  positions: Float32Array,
  indices: Uint32Array,
  groundAt: GroundAt,
  x: number,
  z: number,
): number {
  let top = groundAt(x, z);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    const [ax, ay, az] = [positions[a], positions[a + 1], positions[a + 2]];
    const [bx, by, bz] = [positions[b], positions[b + 1], positions[b + 2]];
    const [cx, cy, cz] = [positions[c], positions[c + 1], positions[c + 2]];
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-9) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det;
    const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    top = Math.max(top, u * ay + v * by + (1 - u - v) * cy);
  }
  return top;
}

describe('valley-side retaining walls', () => {
  // A 4 m service road at 12 m whose valley-side edge sags on the coarse terrain: level up to
  // 1 m from the centre line, then 2.4 m down per metre, as at w448655191.
  const sagging: GroundAt = (_x, z) => (z <= 1 ? 12 : Math.max(12 - 2.4 * (z - 1), 0));
  const service = road('service', [[-40, 0], [40, 0]]);

  it('stands the parapet on the kerb height, not on the ground below it', () => {
    const [plan] = planRoads([service], sagging);
    const runs = wallRuns(plan, -1, sagging);
    expect(runs).toHaveLength(1);
    for (const station of runs[0]) {
      expect(station.rise).toBeLessThan(0);
      expect(station.base).toBeCloseTo(12, 5);
      expect(station.base - sagging(station.x, station.z)).toBeGreaterThan(2.5);
      const start = station.z - station.nz * station.back;
      expect(start).toBeGreaterThanOrEqual(1 - 1e-9);
      expect(sagging(station.x, start)).toBeGreaterThanOrEqual(station.base - KERB_STEP_M);
    }
    expect(wallRuns(plan, 1, sagging)).toHaveLength(0);
  });

  it('keeps the walking surface at kerb height up to the parapet', () => {
    const [plan] = planRoads([service], sagging);
    const builder = new MeshBuilder();
    expect(buildWalls(plan, sagging, builder)).toBeGreaterThan(10);
    const { positions, indices } = builder.toArrays();
    const station = wallRuns(plan, -1, sagging)[0][5];
    const parapetInner = station.z + 0.6;
    for (let z = 0; z < parapetInner - 0.05; z += 0.1) {
      expect(standHeight(positions, indices, sagging, station.x, z)).toBeGreaterThan(
        12 - KERB_STEP_M,
      );
    }
    const parapet = standHeight(positions, indices, sagging, station.x, station.z + 0.75);
    expect(parapet).toBeCloseTo(12 + 0.85, 5);
    const [collider] = buildWallColliders([service], sagging);
    expect(collider.vertices).toEqual(positions);
  });

  it('leaves a wall on level ground beside the road where it was', () => {
    const terrace: GroundAt = (_x, z) => (z <= 5 ? 12 : Math.max(12 - 2 * (z - 5), 0));
    const [plan] = planRoads([service], terrace);
    const [run] = wallRuns(plan, -1, terrace);
    for (const station of run) {
      expect(station.back).toBe(WALL_SETBACK_M);
      expect(station.base - terrace(station.x, station.z)).toBeLessThan(KERB_STEP_M);
    }
  });
});
