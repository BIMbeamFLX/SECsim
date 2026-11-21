/**
 * Piers and bridges in the physics world of the baked real world: the player stands on a
 * pontoon over water and on a bridge deck above the terrain. Skipped without a baked world.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../src/physics/world';
import { createPlayerController } from '../src/player/controller';
import type { WorldData } from '../src/world/format';
import { gridFromWorld, heightAt, isWalkable, type HeightGrid } from '../src/world/heightfield';
import { loadWorld } from '../src/world/load';
import {
  buildPierColliders,
  createPierIndex,
  planWorldPiers,
  type PierIndex,
} from '../src/world/mesh/piers';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const BASE = 'real:/';
const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasWorld)('walkable structures of the baked world', () => {
  let world: WorldData;
  let grid: HeightGrid;
  let physics: PhysicsWorld;
  let piers: PierIndex;

  beforeAll(async () => {
    await initRapier();
    world = await loadWorld(BASE, dirFetch(REAL_WORLD_DIR, BASE));
    grid = gridFromWorld(world);
    const pierMeshes = buildPierColliders(world, grid);
    physics = createPhysicsWorld(grid, world.buildings, pierMeshes, world.roads);
    piers = createPierIndex(planWorldPiers(world, grid), (x, z) => heightAt(grid, x, z));
  }, 60000);

  it('has one collider per pier and colliders for the bridges', () => {
    expect(physics.pierColliders).toHaveLength(piers.plans.length + 1);
    expect(physics.pierColliders.length).toBeGreaterThan(0);
    expect(physics.bridgeColliders.length).toBeGreaterThan(0);
  });

  it('lets the player stand and walk on a pier over water', () => {
    let spot: { x: number; z: number; y: number } | null = null;
    for (const plan of piers.plans) {
      const x = (plan.minX + plan.maxX) / 2;
      const z = (plan.minZ + plan.maxZ) / 2;
      const y = piers.surfaceAt(x, z);
      if (y === null || isWalkable(grid, x, z)) continue;
      if (!piers.contains(x + 0.5, z) || !piers.contains(x - 0.5, z)) continue;
      spot = { x, z, y };
      break;
    }
    expect(spot).not.toBeNull();
    if (!spot) return;
    const player = createPlayerController(physics, grid, spot.x, spot.z, undefined, piers);
    expect(player.state.x).toBeCloseTo(spot.x, 6);
    expect(player.state.y).toBeCloseTo(spot.y, 6);
    physics.step(1 / 60);
    for (let i = 0; i < 6; i += 1) {
      player.update(1 / 60, { x: 1, z: 0, sprint: false });
      physics.step(1 / 60);
    }
    expect(player.state.onGround).toBe(true);
    expect(player.state.x).toBeGreaterThan(spot.x);
    expect(Math.abs(player.state.y - spot.y)).toBeLessThan(0.3);
    player.dispose();
  });
});
