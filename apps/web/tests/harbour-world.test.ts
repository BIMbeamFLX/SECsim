/**
 * The harbour of the baked world: every pontoon can be walked to from the quay, decks and
 * jetties do not stand as blocks over the land, and nobody ends up inside a quay wall.
 * Skipped when the generated world is missing; the gangway checks need a world baked with the
 * harbour grading (tools/bake/harbour.py), whose quays are low enough for a gangway.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Scene } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../src/physics/world';
import { createPlaceholderAvatar } from '../src/player/avatar';
import { createPlayerController } from '../src/player/controller';
import { createRng } from '../src/util/random';
import { createVehicles } from '../src/vehicles';
import { pointInRing } from '../src/world/footprints';
import type { WorldData } from '../src/world/format';
import { gridFromWorld, heightAt, isWalkable, type HeightGrid } from '../src/world/heightfield';
import { loadWorld } from '../src/world/load';
import { addMolheFenders } from '../src/world/layers/harbour/fenders';
import { ModelBuilder } from '../src/world/layers/harbour/model';
import {
  buildPierColliders,
  buildPierSolid,
  createPierIndex,
  distanceToRing,
  type PierIndex,
  type PierPlan,
  planWorldPiers,
  quaySiteOf,
} from '../src/world/mesh/piers';
import { buildQuays, planQuayCaps } from '../src/world/mesh/quay';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const BASE = 'real:/';
const META = join(REAL_WORLD_DIR, 'meta.json');
const hasWorld = existsSync(META);
const graded = hasWorld && /"harbour"\s*:/.test(readFileSync(META, 'utf8'));

describe.skipIf(!hasWorld)('harbour of the baked world', () => {
  let world: WorldData;
  let grid: HeightGrid;
  let plans: PierPlan[];
  let physics: PhysicsWorld;
  let index: PierIndex;
  const groundAt = (x: number, z: number): number => heightAt(grid, x, z);

  beforeAll(async () => {
    await initRapier();
    world = await loadWorld(BASE, dirFetch(REAL_WORLD_DIR, BASE));
    grid = gridFromWorld(world);
    plans = planWorldPiers(world, grid);
    physics = createPhysicsWorld(grid, [], buildPierColliders(world, grid));
    physics.step(1 / 60);
    index = createPierIndex(plans, groundAt);
  }, 60000);

  it('plans the piers of a world once and reuses them for the same grid', () => {
    expect(planWorldPiers(world, grid)).toBe(plans);
    expect(planWorldPiers(world)).toBe(plans);
    const other = gridFromWorld(world);
    const replanned = planWorldPiers(world, other);
    expect(replanned).not.toBe(plans);
    expect(replanned.length).toBe(plans.length);
  });

  it('hangs eight fenders below the walking surface of the fort berth', () => {
    const model = new ModelBuilder();
    const { faces } = buildQuays(quaySiteOf(plans, grid, true));
    addMolheFenders(model, faces);
    const centres = new Set<number>();
    for (let i = 0; i < model.positions.length; i += 3) {
      const [x, y, z] = model.positions.slice(i, i + 3);
      const station = Math.round((x + 76) / 16);
      const mx = -76 + station * 16;
      const wall = faces.find(f => f.sea && f.nz < 0 && Math.min(f.ax, f.bx) <= mx &&
        Math.max(f.ax, f.bx) > mx && Math.abs(f.az - z) < 15);
      expect(wall).toBeDefined();
      expect(y).toBeLessThan(wall!.topY);
      const offset = (x - wall!.ax) * wall!.nx + (z - wall!.az) * wall!.nz;
      expect(offset).toBeGreaterThan(-.05);
      expect(offset).toBeLessThan(.51);
      centres.add(station);
    }
    expect(centres.size).toBe(8);
  });

  it('keeps every deck and jetty within a step of the walkable ground beside it', () => {
    for (const plan of plans) {
      if (plan.kind !== 'deck' && plan.kind !== 'jetty') continue;
      const solid = buildPierSolid(plan, groundAt, grid);
      const v = solid.vertices;
      for (let e = 0; e < solid.boundary.length / 2; e += 1) {
        const a = solid.boundary[e * 2] * 3;
        const b = solid.boundary[e * 2 + 1] * 3;
        const length = Math.hypot(v[b] - v[a], v[b + 2] - v[a + 2]);
        if (length < 1e-3) continue;
        const mx = (v[a] + v[b]) / 2;
        const mz = (v[a + 2] + v[b + 2]) / 2;
        const top = (v[a + 1] + v[b + 1]) / 2;
        const ox = mx - ((v[b + 2] - v[a + 2]) / length) * 0.5;
        const oz = mz + ((v[b] - v[a]) / length) * 0.5;
        if (pointInRing(plan.ring, ox, oz) || !isWalkable(grid, ox, oz)) continue;
        const beside = Math.max(physics.groundBelow(ox, oz), groundAt(mx, mz));
        expect(top - beside, `${plan.kind} ${plan.id} at ${ox},${oz}`).toBeLessThanOrEqual(0.4);
      }
    }
  });

  it('builds jetties only where they span water', () => {
    for (const plan of plans) {
      if (plan.kind !== 'jetty' || !plan.line) continue;
      let wet = 0;
      const [a, b] = [plan.line[0], plan.line[plan.line.length - 1]];
      for (let t = 0; t <= 1; t += 0.02) {
        if (groundAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) < grid.seaLevel) wet += 1;
      }
      expect(wet, `jetty ${plan.id}`).toBeGreaterThan(5);
    }
  });

  it.skipIf(!graded)('connects every pontoon to the quay by a gangway or another pontoon', () => {
    const pontoons = plans.filter((plan) => plan.kind === 'pontoon');
    const reached = new Set(plans.filter((p) => p.kind === 'gangway').map((p) => p.id));
    let grew = true;
    while (grew) {
      grew = false;
      for (const pontoon of pontoons) {
        if (reached.has(pontoon.id)) continue;
        const touches = pontoons.some(
          (other) =>
            reached.has(other.id) &&
            (pontoon.line ?? []).some(
              ([x, z]) => pointInRing(other.ring, x, z) || distanceToRing(other.ring, x, z) < 0.5,
            ),
        );
        if (touches) {
          reached.add(pontoon.id);
          grew = true;
        }
      }
    }
    expect(pontoons.length).toBeGreaterThan(0);
    expect(pontoons.filter((p) => !reached.has(p.id)).map((p) => p.id)).toEqual([]);
  });

  it.skipIf(!graded)('lets a walker go down every gangway onto its pontoon', () => {
    const gangways = plans.filter((plan) => plan.kind === 'gangway');
    expect(gangways.length).toBeGreaterThan(0);
    for (const gangway of gangways) {
      const line = gangway.line ?? [];
      const [ux, uz] = line[0];
      const [nx, nz] = line[1];
      const back = Math.hypot(ux - nx, uz - nz) || 1;
      const start = { x: ux + ((ux - nx) / back) * 3, z: uz + ((uz - nz) / back) * 3 };
      const [tx, tz] = line[line.length - 1];
      const player = createPlayerController(physics, grid, start.x, start.z, undefined, index);
      for (let i = 0; i < 60 * 25; i += 1) {
        const dx = tx - player.state.x;
        const dz = tz - player.state.z;
        const length = Math.hypot(dx, dz);
        if (length < 0.4) break;
        player.update(1 / 60, { x: dx / length, z: dz / length, sprint: false });
        physics.step(1 / 60);
      }
      const reach = Math.hypot(tx - player.state.x, tz - player.state.z);
      expect(reach, `gangway of pontoon ${gangway.id}`).toBeLessThan(1);
      expect(player.state.y).toBeLessThan(1.2);
      player.dispose();
    }
  }, 60000);

  it('stops a walker at the waterline off the east end of the harbour quay', () => {
    // East of the harbour arrival point the quay ends over the rubble of its breakwater, whose
    // outline lies out in the water at x 519: the figure used to wade out to it.
    const quay = { x: 500, z: 1310 };
    const sea = { x: 519, z: 1310 };
    expect(isWalkable(grid, quay.x, quay.z)).toBe(true);
    expect(isWalkable(grid, sea.x, sea.z)).toBe(false);
    expect(index.contains(sea.x, sea.z)).toBe(true);
    // Low rubble counts as sea: the figure stops on dry stone, not waist-deep in the water.
    const dry = grid.seaLevel + CONFIG.shore.rubbleMinHeightM - 0.05;
    const player = createPlayerController(physics, grid, 462, 1310, undefined, index);
    for (let i = 0; i < 60 * 14; i += 1) {
      player.update(1 / 60, { x: 1, z: 0, sprint: true });
      physics.step(1 / 60);
      expect(player.state.y).toBeGreaterThan(dry);
    }
    expect(player.state.x).toBeGreaterThan(quay.x);
    expect(player.state.x).toBeLessThan(sea.x - 2);
    expect(player.teleport(sea.x, sea.z)).toBe(true);
    expect(Math.hypot(player.state.x - sea.x, player.state.z - sea.z)).toBeGreaterThan(2);
    expect(player.state.y).toBeGreaterThan(dry);
    expect(player.teleport(quay.x, quay.z)).toBe(true);
    expect(player.state.x).toBeCloseTo(quay.x, 6);
    expect(player.state.z).toBeCloseTo(quay.z, 6);
    expect(player.state.y).toBeGreaterThan(2);
    player.dispose();
  });

  it('keeps a walker on dry rubble beside Zarco’s Drift and at the Lido sea wall', () => {
    // Both walks used to end 0.14 to 0.24 m above the sea, standing waist-deep on screen.
    const dry = grid.seaLevel + CONFIG.shore.rubbleMinHeightM - 0.05;
    for (const [x, z, tx, tz] of [
      [477.8, 1301.9, 470, 1360],
      [-1640, 2380, -1620, 2410],
      [-1640, 2380, -1600, 2420],
    ]) {
      const player = createPlayerController(physics, grid, x, z, undefined, index);
      const length = Math.hypot(tx - x, tz - z);
      for (let i = 0; i < 60 * 9; i += 1) {
        player.update(1 / 60, { x: (tx - x) / length, z: (tz - z) / length, sprint: true });
        physics.step(1 / 60);
        expect(player.state.y, `walk from ${x}, ${z}`).toBeGreaterThan(dry);
      }
      player.dispose();
    }
  });

  it('stops a scooter at the waterline off the east end of the harbour quay', async () => {
    // The same ride on the scooter used to end at x 519.7 with both wheels under the water.
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const player = createPlayerController(physics, grid, 470, 1310, undefined, index);
    const vehicles = await createVehicles({
      scene: new Scene(),
      physics,
      grid,
      roads: [],
      locations: [],
      player,
      avatar: createPlaceholderAvatar(),
      isBlocked: () => false,
      modelUrl: 'missing:/scooter.glb',
      spawn: { x: 470, z: 1310 },
      rng: createRng('quay-east'),
    });
    const camera = { yaw: 0, bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 } };
    expect(vehicles.debug.mount()).toBe(true);
    expect(vehicles.debug.teleportTo(470, 1310, Math.PI / 2)).toBe(true);
    vehicles.debug.drive({ throttle: 1, steer: 0, boost: false });
    for (let i = 0; i < 60 * 10; i += 1) {
      vehicles.drive(1 / 60, { throttle: 0, steer: 0, boost: false });
      physics.step(1 / 60);
      vehicles.update(1 / 60, camera, false);
      expect(vehicles.debug.getState().y).toBeGreaterThan(grid.seaLevel);
    }
    expect(vehicles.debug.getState().x).toBeGreaterThan(500);
    expect(vehicles.debug.getState().x).toBeLessThan(517);
    vehicles.dispose();
    player.dispose();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps a scooter on the quay cap where it meets the sea', async () => {
    // Off the cap (2.2 m) the strip at the foot of the wall is 0.2 to 0.44 m high and counts
    // as land: the scooter used to drop onto it and stand in the drawn sea.
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const camera = { yaw: 0, bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 } };
    for (const [x, z, heading] of [
      [420, 1205, 0],
      [380, 1215, 0],
      [520, 1260, Math.PI / 2],
      [470, 1300, 0],
    ]) {
      const player = createPlayerController(physics, grid, x, z, undefined, index);
      const vehicles = await createVehicles({
        scene: new Scene(),
        physics,
        grid,
        roads: [],
        locations: [],
        player,
        avatar: createPlaceholderAvatar(),
        isBlocked: () => false,
        modelUrl: 'missing:/scooter.glb',
        spawn: { x, z },
        rng: createRng('quay-edge'),
      });
      expect(vehicles.debug.mount()).toBe(true);
      expect(vehicles.debug.teleportTo(x, z, heading)).toBe(true);
      vehicles.debug.drive({ throttle: 1, steer: 0, boost: false });
      for (let i = 0; i < 60 * 8; i += 1) {
        vehicles.drive(1 / 60, { throttle: 0, steer: 0, boost: false });
        physics.step(1 / 60);
        vehicles.update(1 / 60, camera, false);
        const y = vehicles.debug.getState().y;
        expect(y, `ride from ${x}, ${z}`).toBeGreaterThan(
          grid.seaLevel + CONFIG.shore.rubbleMinHeightM - 0.05,
        );
      }
      vehicles.dispose();
      player.dispose();
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }, 60000);

  it('places a figure on the quay cap, never inside the wall', () => {
    const caps = planQuayCaps(quaySiteOf(plans, grid));
    let checked = 0;
    for (const [x, z] of [
      [650, 1218],
      [650, 1216],
      [430, 1214],
      [600, 1222],
    ]) {
      const cap = caps.capAt(x, z);
      if (cap === null) continue;
      const player = createPlayerController(physics, grid, x, z, undefined, index);
      const covered = caps.capAt(player.state.x, player.state.z);
      if (covered !== null) {
        expect(player.state.y).toBeGreaterThanOrEqual(covered - 0.05);
        checked += 1;
      }
      player.dispose();
    }
    expect(checked).toBeGreaterThan(0);
  });
});
