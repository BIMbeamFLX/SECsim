import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createPlayerController } from '../src/player/controller';
import {
  nearestRoadPoint,
  nearestWalkable,
  resolveArrival,
  restrictToLand,
} from '../src/player/shore';
import type { Road } from '../src/world/format';
import { createFootprintIndex, pointInRing } from '../src/world/footprints';
import { heightAt, isSea, isWalkable } from '../src/world/heightfield';
import { makeGrid } from './helpers';

/** Land north of z = 0 (gentle slope), sea south of it. */
function coastGrid(): ReturnType<typeof makeGrid> {
  return makeGrid(41, 41, 8, 8, (_x, z) => (z >= 0 ? -1 - z * 0.05 : 0.5 - z * 0.05));
}

describe('shore lock (pure)', () => {
  const grid = coastGrid();

  it('lets steps on land pass unchanged', () => {
    expect(restrictToLand(grid, 0, -50, 0.3, -0.2)).toEqual({ dx: 0.3, dz: -0.2 });
  });

  it('blocks a step into the sea', () => {
    const z = -6;
    expect(isWalkable(grid, 0, z)).toBe(true);
    expect(restrictToLand(grid, 0, z, 0, 2.5)).toEqual({ dx: 0, dz: 0 });
  });

  it('slides along the shore on a diagonal step', () => {
    expect(restrictToLand(grid, 0, -6, 0.5, 2.5)).toEqual({ dx: 0.5, dz: 0 });
  });

  it('blocks steps out of the world', () => {
    const edge = grid.sizeX / 2 - CONFIG.shore.worldEdgeMarginM - 0.1;
    expect(restrictToLand(grid, edge, -50, 1, 0)).toEqual({ dx: 0, dz: 0 });
  });

  it('finds the nearest walkable point from the sea', () => {
    const found = nearestWalkable(grid, 10, 60);
    expect(found).not.toBeNull();
    if (!found) return;
    expect(isWalkable(grid, found.x, found.z)).toBe(true);
    expect(Math.hypot(found.x - 10, found.z - 60)).toBeLessThan(70);
  });
});

describe('shore lock (controller)', () => {
  beforeAll(async () => {
    await initRapier();
  });

  it('never enters the sea, never falls through the ground, and walks at 4 m/s', () => {
    const grid = coastGrid();
    const physics = createPhysicsWorld(grid, []);
    const player = createPlayerController(physics, grid, 0, -60);
    const dt = 1 / 60;
    let maxSpeed = 0;
    for (let i = 0; i < 60 * 30; i += 1) {
      player.update(dt, { x: 0.2, z: 1, sprint: false });
      physics.step(dt);
      const { x, y, z, speed } = player.state;
      expect(isSea(grid, x, z)).toBe(false);
      expect(y).toBeGreaterThan(heightAt(grid, x, z) - 0.05);
      expect(y).toBeLessThan(heightAt(grid, x, z) + 0.6);
      maxSpeed = Math.max(maxSpeed, speed);
    }
    expect(player.state.z).toBeGreaterThan(-12);
    expect(player.state.z).toBeLessThan(0);
    expect(player.state.x).toBeGreaterThan(1);
    expect(maxSpeed).toBeGreaterThan(3.5);
    expect(maxSpeed).toBeLessThan(4.3);
    expect(player.state.onGround).toBe(true);
    physics.dispose();
  });

  it('sprints at 8 m/s and stops at the world edge', () => {
    const grid = makeGrid(41, 41, 8, 8, () => 5);
    const physics = createPhysicsWorld(grid, []);
    const player = createPlayerController(physics, grid, 0, 0);
    const dt = 1 / 60;
    let maxSpeed = 0;
    for (let i = 0; i < 60 * 40; i += 1) {
      player.update(dt, { x: 1, z: 0, sprint: true });
      physics.step(dt);
      maxSpeed = Math.max(maxSpeed, player.state.speed);
    }
    expect(maxSpeed).toBeGreaterThan(7.5);
    expect(maxSpeed).toBeLessThan(8.3);
    expect(player.state.x).toBeLessThanOrEqual(grid.sizeX / 2 - CONFIG.shore.worldEdgeMarginM);
    expect(player.state.x).toBeGreaterThan(grid.sizeX / 2 - CONFIG.shore.worldEdgeMarginM - 1);
    physics.dispose();
  });

  it('teleports out of the sea onto land', () => {
    const grid = coastGrid();
    const physics = createPhysicsWorld(grid, []);
    const player = createPlayerController(physics, grid, 0, -60);
    expect(player.teleport(20, 100)).toBe(true);
    expect(isSea(grid, player.state.x, player.state.z)).toBe(false);
    expect(player.teleport(Number.NaN, 0)).toBe(false);
    physics.dispose();
  });
});

describe('building interiors', () => {
  const ring: [number, number][] = [
    [-10, 10],
    [10, 10],
    [10, -10],
    [-10, -10],
  ];
  const index = createFootprintIndex([{ id: 1, ring, height_m: 6, kind: 'yes' }]);

  it('answers point-in-footprint queries', () => {
    expect(pointInRing(ring, 0, 0)).toBe(true);
    expect(pointInRing(ring, 10.5, 0)).toBe(false);
    expect(index.contains(9.5, -9.5)).toBe(true);
    expect(index.contains(40, 40)).toBe(false);
    expect(index.blocks(10.4, 0, 0.6)).toBe(true);
    expect(index.blocks(11, 0, 0.6)).toBe(false);
  });

  it('moves a teleport target out of a building', () => {
    const grid = makeGrid(41, 41, 8, 8, () => 5);
    const found = nearestWalkable(grid, 0, 0, 2000, (x, z) => index.blocks(x, z, 0.6));
    expect(found).not.toBeNull();
    if (!found) return;
    expect(index.blocks(found.x, found.z, 0.6)).toBe(false);
    expect(Math.hypot(found.x, found.z)).toBeLessThan(14);
  });
});

describe('arrival on roads', () => {
  const ring: [number, number][] = [
    [-10, 10],
    [10, 10],
    [10, -10],
    [-10, -10],
  ];
  const index = createFootprintIndex([{ id: 1, ring, height_m: 6, kind: 'yes' }]);
  const blocked = (x: number, z: number): boolean => index.blocks(x, z, 0.6);
  const grid = makeGrid(41, 41, 8, 8, () => 5);
  const road = (id: string, z: number, tunnel: boolean): Road => ({
    id,
    kind: 'residential',
    width_m: 6,
    bridge: false,
    tunnel,
    points: [
      [-60, z],
      [60, z],
    ],
  });
  const roads = [road('through', 0, false), road('street', 30, false), road('tunnel', 14, true)];

  it('keeps a free target unchanged', () => {
    expect(resolveArrival(grid, roads, 40, 50, 150, blocked)).toEqual({ x: 40, z: 50 });
  });

  it('moves a blocked target onto the nearest free road point, skipping tunnels', () => {
    const found = resolveArrival(grid, roads, 0, 5, 150, blocked);
    expect(found).not.toBeNull();
    if (!found) return;
    expect(blocked(found.x, found.z)).toBe(false);
    expect(found.z).toBe(0);
    expect(Math.abs(found.x)).toBeGreaterThan(10);
    expect(Math.abs(found.x)).toBeLessThan(14);
  });

  it('falls back to the nearest free ground when no road is in reach', () => {
    expect(nearestRoadPoint(grid, roads, 0, 5, 3, blocked)).toBeNull();
    const found = resolveArrival(grid, roads, 0, 5, 3, blocked);
    expect(found).not.toBeNull();
    if (!found) return;
    expect(blocked(found.x, found.z)).toBe(false);
    expect(found.z).not.toBe(0);
  });
});
