import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier, toRapierHeights } from '../src/physics/world';
import { createPlayerController } from '../src/player/controller';
import type { Building } from '../src/world/format';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { loadWorld } from '../src/world/load';
import { createRandom, FIXTURE_BASE, fixtureFetch, makeGrid } from './helpers';

beforeAll(async () => {
  await initRapier();
});

it('reconciles tear-created parts only while the world contains soft bodies', () => {
  const physics = createPhysicsWorld(makeGrid(9, 9, 4, 4, () => 0), []);
  const { world, rapier } = physics;
  const map = vi.spyOn(world, 'mapNewSoftBodies');
  try {
    const box = world.createRigidBody(rapier.RigidBodyDesc.dynamic().setTranslation(0, 8, 0));
    world.createCollider(rapier.ColliderDesc.ball(0.5), box);
    physics.step(1 / 60);
    expect(box.translation().y).toBeLessThan(8);
    expect(map).not.toHaveBeenCalled();
    const rope = world.createSoftBody(rapier.SoftBodyDesc.rope(
      { x: 2, y: 3, z: 0 }, { x: 2, y: 5, z: 0 }, 5,
    ));
    map.mockClear();
    physics.step(1 / 60);
    expect(map).toHaveBeenCalledOnce();
    world.removeSoftBody(rope);
    map.mockClear();
    physics.step(1 / 60);
    expect(map).not.toHaveBeenCalled();
  } finally {
    physics.dispose();
  }
});

describe('terrain heightfield collider', () => {
  it('stores heights column-major', () => {
    const grid = makeGrid(3, 2, 8, 8, (_x, _z, col, row) => col * 10 + row);
    expect([...toRapierHeights(grid)]).toEqual([0, 1, 10, 11, 20, 21]);
  });

  it('matches heightAt at 200 random points on a rough, non-square grid', () => {
    const grid = makeGrid(37, 53, 8, 6.5, (x, z, col, row) =>
      40 + 0.3 * x - 0.2 * z + 9 * Math.sin(x / 11) * Math.cos(z / 7) + ((col * 7 + row * 13) % 5),
    );
    const physics = createPhysicsWorld(grid, []);
    const random = createRandom(42);
    let worst = 0;
    for (let i = 0; i < 200; i += 1) {
      const x = (random() - 0.5) * (grid.sizeX - 0.2);
      const z = (random() - 0.5) * (grid.sizeZ - 0.2);
      const hit = physics.groundBelow(x, z);
      expect(hit).not.toBeNull();
      worst = Math.max(worst, Math.abs((hit ?? NaN) - heightAt(grid, x, z)));
    }
    expect(worst).toBeLessThan(0.05);
    physics.dispose();
  });

  it('matches heightAt at 100 random points of the fixture world', async () => {
    const world = await loadWorld(FIXTURE_BASE, fixtureFetch);
    const grid = gridFromWorld(world);
    const physics = createPhysicsWorld(grid, []);
    const random = createRandom(7);
    for (let i = 0; i < 100; i += 1) {
      const x = (random() - 0.5) * (grid.sizeX - 0.2);
      const z = (random() - 0.5) * (grid.sizeZ - 0.2);
      const hit = physics.groundBelow(x, z);
      expect(hit).not.toBeNull();
      expect(Math.abs((hit ?? NaN) - heightAt(grid, x, z))).toBeLessThan(0.05);
    }
    physics.dispose();
  });
});

describe('building colliders', () => {
  const house: Building = {
    id: 1,
    ring: [
      [-5, 25],
      [5, 25],
      [5, 15],
      [-5, 15],
    ],
    height_m: 9,
    kind: 'yes',
  };

  it('groups buildings into one collider per tile', () => {
    const grid = makeGrid(101, 101, 8, 8, () => 5);
    const far: Building = { ...house, id: 2, ring: house.ring.map(([x, z]) => [x + 300, z]) };
    const near: Building = { ...house, id: 3, ring: house.ring.map(([x, z]) => [x + 20, z]) };
    const physics = createPhysicsWorld(grid, [house, near, far]);
    expect(physics.buildingColliders).toHaveLength(2);
    physics.dispose();
  });

  it('stops the player at a wall', () => {
    const grid = makeGrid(41, 41, 8, 8, () => 5);
    const physics = createPhysicsWorld(grid, [house]);
    const player = createPlayerController(physics, grid, 0, 0);
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 10; i += 1) {
      player.update(dt, { x: 0, z: 1, sprint: true });
      physics.step(dt);
    }
    expect(player.state.z).toBeGreaterThan(13.5);
    expect(player.state.z).toBeLessThan(15);
    expect(player.state.y).toBeCloseTo(5, 0);
    physics.dispose();
  });

  it('hits walls with rays from outside', () => {
    const grid = makeGrid(41, 41, 8, 8, () => 5);
    const physics = createPhysicsWorld(grid, [house]);
    const hit = physics.castRay({ x: 0, y: 7, z: 0 }, { x: 0, y: 0, z: 1 }, 100);
    expect(hit?.distance).toBeCloseTo(15, 3);
    physics.dispose();
  });
});

describe('line of sight for labels', () => {
  const house: Building = {
    id: 1,
    ring: [
      [-5, 25],
      [5, 25],
      [5, 15],
      [-5, 15],
    ],
    height_m: 9,
    kind: 'yes',
  };
  const eye = { x: 0, y: 7, z: 0 };

  it('is blocked by a building between the eye and the label, from any distance', () => {
    const grid = makeGrid(41, 401, 8, 8, () => 5);
    const physics = createPhysicsWorld(grid, [house]);
    expect(physics.sightBlocked(eye, { x: 0, y: 8, z: 40 })).toBe(true);
    expect(physics.sightBlocked({ x: 0, y: 7, z: -1500 }, { x: 0, y: 8, z: 40 })).toBe(true);
    expect(physics.sightBlocked({ x: 0, y: 8, z: 40 }, eye)).toBe(true);
    physics.dispose();
  });

  it('is free over the roof, past the corner and in front of the wall', () => {
    const grid = makeGrid(41, 41, 8, 8, () => 5);
    const physics = createPhysicsWorld(grid, [house]);
    expect(physics.sightBlocked(eye, { x: 0, y: 60, z: 40 })).toBe(false);
    expect(physics.sightBlocked(eye, { x: 30, y: 8, z: 40 })).toBe(false);
    expect(physics.sightBlocked(eye, { x: 0, y: 8, z: 12 })).toBe(false);
    physics.dispose();
  });

  it('is blocked by a hill', () => {
    const grid = makeGrid(41, 41, 8, 8, (_x, z) => (Math.abs(z - 40) < 12 ? 30 : 5));
    const physics = createPhysicsWorld(grid, []);
    expect(physics.sightBlocked(eye, { x: 0, y: 8, z: 90 })).toBe(true);
    expect(physics.sightBlocked(eye, { x: 0, y: 60, z: 40 })).toBe(false);
    physics.dispose();
  });

  it('ignores the figure: the player between the eye and the label hides nothing', () => {
    const grid = makeGrid(41, 41, 8, 8, () => 5);
    const physics = createPhysicsWorld(grid, []);
    createPlayerController(physics, grid, 0, 10);
    physics.step(1 / 60);
    expect(physics.castRay({ x: 0, y: 6, z: 0 }, { x: 0, y: 0, z: 1 }, 40)).not.toBeNull();
    expect(physics.sightBlocked({ x: 0, y: 6, z: 0 }, { x: 0, y: 6, z: 40 })).toBe(false);
    physics.dispose();
  });

  it('stops short of the label by the margin, so the roof it stands on never blocks', () => {
    const grid = makeGrid(41, 41, 8, 8, () => 5);
    const physics = createPhysicsWorld(grid, [house]);
    const onWall = { x: 0, y: 8, z: 15.4 };
    expect(physics.sightBlocked(eye, onWall)).toBe(true);
    expect(physics.sightBlocked(eye, onWall, 1)).toBe(false);
    expect(physics.sightBlocked(eye, eye, 1)).toBe(false);
    physics.dispose();
  });
});

describe('walking on slopes', () => {
  it('follows a 20 degree slope and refuses a 65 degree slope', () => {
    const gentle = Math.tan((20 * Math.PI) / 180);
    const steep = Math.tan((65 * Math.PI) / 180);
    const grid = makeGrid(81, 21, 4, 8, (x) => (x < 40 ? 5 + Math.max(x, 0) * gentle : 5 +
      40 * gentle + (x - 40) * steep));
    const physics = createPhysicsWorld(grid, []);
    const player = createPlayerController(physics, grid, -20, 0);
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 30; i += 1) {
      player.update(dt, { x: 1, z: 0, sprint: false });
      physics.step(dt);
      const ground = heightAt(grid, player.state.x, player.state.z);
      expect(player.state.y).toBeGreaterThan(ground - 0.05);
    }
    expect(player.state.x).toBeGreaterThan(36);
    expect(player.state.x).toBeLessThan(44);
    physics.dispose();
  });
});
