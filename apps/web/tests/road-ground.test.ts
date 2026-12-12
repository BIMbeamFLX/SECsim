import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../src/physics/world';
import type { Road } from '../src/world/format';
import { heightAt } from '../src/world/heightfield';
import { createDrapeGrid } from '../src/world/layers/roads/drape';
import { planRoads } from '../src/world/layers/roads/network';
import { buildTileSurfaces } from '../src/world/layers/roads/surface';
import { SURFACES } from '../src/world/layers/roads/style';
import { buildTerrainTileArrays } from '../src/world/mesh/terrain';
import { makeGrid } from './helpers';

/**
 * A steep street graded into the fine grid as the bake does it: the nodes of one row under the
 * road sit a metre lower than the slope around them. A ground drawn from every second node skips
 * that row and lies a metre above the collider; walkers sink into the paving.
 */
const grid = makeGrid(41, 41, 8, 8, (x, z, _col, row) =>
  30 + 0.18 * x + 0.1 * z + 2 * Math.sin(x / 17) - (row === 21 ? 1 : 0),
);
/** Row 21 lies at z = 8 m. */
const STREET: Road = {
  id: 'street',
  kind: 'residential',
  width_m: 6.4,
  bridge: false,
  tunnel: false,
  points: [
    [-120, 8],
    [120, 8],
  ],
};
const groundAt = (x: number, z: number): number => heightAt(grid, x, z);

/** Drawn height minus collider height at every vertex of the road surfaces on a drape stride. */
function roadOffsets(physics: PhysicsWorld, stride: number): number[] {
  const drape = createDrapeGrid(grid, stride);
  const plans = planRoads([STREET], groundAt);
  const range = { c0: 0, c1: drape.nx - 1, r0: 0, r1: drape.nz - 1 };
  const surfaces = buildTileSurfaces(plans, [0], drape, range, groundAt);
  const offsets: number[] = [];
  for (const id of SURFACES) {
    const positions = surfaces[id]?.positions;
    if (!positions) continue;
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
      offsets.push(y - physics.groundBelow(x, z, y + 5));
    }
  }
  return offsets;
}

describe('road surface and walking collider', () => {
  let physics: PhysicsWorld;
  beforeAll(async () => {
    await initRapier();
    physics = createPhysicsWorld(grid, []);
  });
  afterAll(() => physics.dispose());

  it('lays the road on the collider with only its small lift, cut row included', () => {
    const offsets = roadOffsets(physics, 1);
    expect(offsets.length).toBeGreaterThan(100);
    expect(Math.min(...offsets)).toBeGreaterThanOrEqual(-0.01);
    expect(Math.max(...offsets)).toBeLessThanOrEqual(0.08);
  });

  it('would sink walkers into a road draped on every second node', () => {
    // Why the bay's road drape and nearest terrain level are the full grid on every tier.
    expect(Math.max(...roadOffsets(physics, 2))).toBeGreaterThan(0.5);
  });

  it('draws the nearest terrain level on the collider', () => {
    const rect = { col0: 8, row0: 8, cols: 24, rows: 24 };
    const { positions } = buildTerrainTileArrays(grid, rect, 1, 0);
    let worst = 0;
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
      worst = Math.max(worst, Math.abs(y - physics.groundBelow(x, z, y + 5)));
    }
    expect(worst).toBeLessThan(0.01);
  });
});
