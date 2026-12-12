/**
 * Where the week 1 heist's cargo rides (docs/W1-DEMO-SPEC.md 3.3): Vehicles.cargoAnchor gives the
 * rear rack of the scooter in reach, or the box of the trailer it tows, so the heist parents its
 * box and bag without touching src/vehicles.
 */
import { readFileSync } from 'node:fs';
import { Scene, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createPlaceholderAvatar } from '../src/player/avatar';
import { createPlayerController } from '../src/player/controller';
import { createRng } from '../src/util/random';
import { createVehicles, type Vehicles } from '../src/vehicles';
import { type Cargo, createCargo } from '../src/week1/heist/cargo';
import type { Road } from '../src/world/format';
import { makeGrid } from './helpers';

const DT = 1 / 60;

beforeAll(async () => {
  await initRapier();
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A flat, open world along one road; the model file is missing, so the box model stands in. */
async function createWorld() {
  const grid = makeGrid(41, 41, 8, 8, () => 5);
  const physics = createPhysicsWorld(grid, []);
  const player = createPlayerController(physics, grid, 0, -40, () => false);
  const road: Road = { id: 1, kind: 'residential', width_m: 8, bridge: false,
    tunnel: false, points: [[0, -120], [0, 0]] };
  const scene = new Scene();
  const vehicles = await createVehicles({
    scene,
    physics,
    grid,
    roads: [road],
    locations: [],
    player,
    avatar: createPlaceholderAvatar(),
    isBlocked: () => false,
    modelUrl: 'missing:/scooter.glb',
    spawn: { x: 0, z: -40 },
    rng: createRng('cargo-test'),
  });
  return { physics, vehicles, scene };
}

describe('the cargo anchor', () => {
  it('is the rear rack of the scooter in reach, the same each time, none further', async () => {
    const { physics, vehicles } = await createWorld();
    try {
      const { x, z, heading } = vehicles.debug.getState();
      const rack = vehicles.cargoAnchor(x + 2, z, 12);
      expect(rack?.name).toBe('cargo-rack');
      expect(vehicles.cargoAnchor(x, z + 3, 12)).toBe(rack);
      expect(vehicles.cargoAnchor(x + 30, z, 12)).toBeNull();
      // It rides with the scooter: behind its middle, above the ground, and moving along.
      const at = rack!.getWorldPosition(new Vector3());
      expect(at.y).toBeGreaterThan(5.3);
      const back = { x: -Math.sin(heading), z: -Math.cos(heading) };
      expect((at.x - x) * back.x + (at.z - z) * back.z).toBeGreaterThan(0.2);
      expect(Math.hypot(at.x - x, at.z - z)).toBeLessThan(1.5);
      expect(vehicles.debug.teleportTo(x + 6, z, heading)).toBe(true);
      vehicles.update(DT, { yaw: 0, bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0,
        fovDeg: 0 } }, false);
      rack!.updateWorldMatrix(true, false);
      const moved = rack!.getWorldPosition(new Vector3());
      expect(moved.x - at.x).toBeCloseTo(6, 0);
      expect(moved.z - at.z).toBeCloseTo(0, 0);
    } finally {
      vehicles.dispose();
      physics.dispose();
    }
  });

  it("is the trailer's box while the scooter in reach tows it", async () => {
    const { physics, vehicles } = await createWorld();
    try {
      expect(vehicles.placeRider(0, -40, 0)).toBe(true);
      vehicles.parkAtArrival();
      const trailer = vehicles.debug.trailer?.();
      expect(trailer?.hitched).toBe(true);
      const { x, z } = vehicles.debug.getState();
      const box = vehicles.cargoAnchor(x, z, 12);
      expect(box?.name).toBe('cargo-trailer');
      expect(Math.hypot(box!.position.x - trailer!.x, box!.position.z - trailer!.z))
        .toBeLessThan(2);
      expect(box!.position.y).toBeGreaterThan(5);
    } finally {
      vehicles.dispose();
      physics.dispose();
    }
  });
});

describe("the heist's bag on the vehicles' anchor", () => {
  /** The heist's cargo over the vehicles' anchor, the way game.ts hands it to week 1. */
  function cargoOf(vehicles: Vehicles, scene: Scene): Cargo {
    return createCargo(scene, (x, z, maxM) => vehicles.cargoAnchor(x, z, maxM));
  }

  it('rides on the bed of the trailer the scooter tows, without a top box', async () => {
    const { physics, vehicles, scene } = await createWorld();
    try {
      expect(vehicles.placeRider(0, -40, 0)).toBe(true);
      vehicles.parkAtArrival();
      expect(vehicles.debug.trailer?.()?.hitched).toBe(true);
      const { x, z } = vehicles.debug.getState();
      const cargo = cargoOf(vehicles, scene);
      expect(cargo.load(x, z, 12)).toBe(true);
      const bed = scene.getObjectByName('cargo-trailer');
      expect(bed?.getObjectByName('heist-coffee-bag')).toBeDefined();
      expect(scene.getObjectByName('heist-top-box')).toBeUndefined();
      cargo.dispose();
      expect(scene.getObjectByName('heist-coffee-bag')).toBeUndefined();
    } finally {
      vehicles.dispose();
      physics.dispose();
    }
  });

  it('rides in a top box on the rear rack once the trailer is unhitched', async () => {
    const { physics, vehicles, scene } = await createWorld();
    try {
      expect(vehicles.placeRider(0, -40, 0)).toBe(true);
      expect(vehicles.toggleTrailer()).toBe(true);
      vehicles.parkAtArrival();
      expect(vehicles.debug.trailer?.()?.hitched).toBe(false);
      const { x, z } = vehicles.debug.getState();
      const cargo = cargoOf(vehicles, scene);
      expect(cargo.load(x, z, 12)).toBe(true);
      const rack = vehicles.cargoAnchor(x, z, 12);
      expect(rack?.name).toBe('cargo-rack');
      expect(rack?.getObjectByName('heist-top-box')).toBeDefined();
      expect(rack?.getObjectByName('heist-coffee-bag')).toBeDefined();
      expect(scene.getObjectByName('cargo-trailer')?.getObjectByName('heist-coffee-bag'))
        .toBeUndefined();
      cargo.dispose();
    } finally {
      vehicles.dispose();
      physics.dispose();
    }
  });

  it('reaches week 1 through the cargoAnchor port game.ts passes to the hub', () => {
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    const hub = game.indexOf('const week1 = createWeek1(');
    const port = game.indexOf('cargoAnchor: (x, z, maxM) => vehicles.cargoAnchor(x, z, maxM),');
    expect(hub).toBeGreaterThan(0);
    expect(port).toBeGreaterThan(hub);
    expect(port).toBeLessThan(game.indexOf('flatDoor: () => {', hub));
  });
});
