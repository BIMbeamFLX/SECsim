/**
 * The morning scooter (docs/W1-DEMO-SPEC.md 3.3): Vehicles.parkOwn parks the player's own
 * scooter at the flat door with what rides on it (the trailer, the coffee bag), and the scooters
 * at the locations stay where they stand.
 */
import { Scene, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createPlaceholderAvatar } from '../src/player/avatar';
import { createPlayerController } from '../src/player/controller';
import { createRng } from '../src/util/random';
import { createVehicles } from '../src/vehicles';
import { SCOOTER } from '../src/vehicles/config';
import { createCargo } from '../src/week1/heist/cargo';
import type { Road, WorldLocation } from '../src/world/format';
import { makeGrid } from './helpers';

const DT = 1 / 60;
const CAMERA = { yaw: 0, bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 } };
/** The flat door's parking spot of these tests, away from every scooter. */
const DOOR = { x: 24, z: -96, heading: Math.PI / 2 };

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

/** A location that gets a parked scooter (SCOOTER.park.locationNrs). */
function location(nr: number, x: number, z: number): WorldLocation {
  return { nr, name: `Location ${nr}`, purpose: '', lat: 0, lon: 0, x, z, verified: true };
}

/**
 * A flat, open world along one road: the scooter from the airport at the spawn, one at each of
 * locations 4 and 7. The model file is missing, so the box model stands in.
 */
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
    locations: [location(4, 60, -40), location(7, -60, -40)],
    player,
    avatar: createPlaceholderAvatar(),
    isBlocked: () => false,
    modelUrl: 'missing:/scooter.glb',
    spawn: { x: 0, z: -40 },
    rng: createRng('park-own-test'),
  });
  const fleet = () => vehicles.debug.getState().fleet;
  /** Walk up to the fleet scooter i and get on and off it, as E does. */
  function rideAndLeave(i: number): void {
    const { x, z } = fleet()[i];
    expect(player.teleport(x + 1.5, z)).toBe(true);
    expect(vehicles.toggle()).toBe(true);
    expect(vehicles.riding).toBe(true);
    expect(vehicles.toggle()).toBe(true);
    expect(vehicles.riding).toBe(false);
  }
  return { physics, player, vehicles, scene, fleet, rideAndLeave };
}

type World = Awaited<ReturnType<typeof createWorld>>;

/** Run a test over a fresh world and free it after. */
async function withWorld(test: (world: World) => void): Promise<void> {
  const world = await createWorld();
  try {
    test(world);
  } finally {
    world.vehicles.dispose();
    world.physics.dispose();
  }
}

const near = (at: { x: number; z: number }, x: number, z: number): number =>
  Math.hypot(at.x - x, at.z - z);

describe('the own scooter in the morning', () => {
  it('is the one from the airport while the player rode none, whichever stands nearer', () =>
    withWorld(({ player, vehicles, fleet }) => {
      const before = fleet();
      expect(before).toHaveLength(3);
      // The player stands by the scooter of location 4: it is not theirs.
      expect(player.teleport(before[1].x + 1.5, before[1].z)).toBe(true);
      expect(vehicles.parkOwn(DOOR.x, DOOR.z, DOOR.heading)).toBe(true);
      const after = fleet();
      expect(near(after[0], DOOR.x, DOOR.z)).toBeLessThan(1);
      expect(after[0].heading).toBeCloseTo(DOOR.heading, 5);
      expect(after.slice(1)).toEqual(before.slice(1));
    }));

  it('is the fleet scooter the player last got off', () =>
    withWorld(({ player, vehicles, fleet, rideAndLeave }) => {
      const before = fleet();
      rideAndLeave(2);
      const left = fleet()[2];
      // Home on foot: the morning brings the scooter of location 7, the others stay.
      expect(player.teleport(DOOR.x - 6, DOOR.z)).toBe(true);
      expect(vehicles.parkOwn(DOOR.x, DOOR.z, DOOR.heading)).toBe(true);
      const after = fleet();
      expect(near(after[2], DOOR.x, DOOR.z)).toBeLessThan(1);
      expect(near(left, DOOR.x, DOOR.z)).toBeGreaterThan(30);
      expect(after.slice(0, 2)).toEqual(before.slice(0, 2));
    }));

  it('is the one that tows the trailer, with the trailer and the bag on its bed', () =>
    withWorld(({ scene, vehicles, fleet, rideAndLeave }) => {
      expect(vehicles.placeRider(0, -40, 0)).toBe(true);
      vehicles.parkAtArrival();
      expect(vehicles.debug.trailer?.()?.hitched).toBe(true);
      const { x, z } = fleet()[0];
      const cargo = createCargo(scene, (px, pz, maxM) => vehicles.cargoAnchor(px, pz, maxM));
      expect(cargo.load(x, z, 12)).toBe(true);
      // The player last got off another scooter; the rig with the bag is still theirs.
      rideAndLeave(1);
      const before = fleet();
      expect(vehicles.parkOwn(DOOR.x, DOOR.z, DOOR.heading)).toBe(true);
      vehicles.update(DT, CAMERA, false);
      const after = fleet();
      expect(near(after[0], DOOR.x, DOOR.z)).toBeLessThan(1);
      expect(after.slice(1)).toEqual(before.slice(1));
      const trailer = vehicles.debug.trailer?.();
      expect(trailer?.hitched).toBe(true);
      expect(near(trailer!, DOOR.x, DOOR.z)).toBeLessThan(3);
      const bag = scene.getObjectByName('heist-coffee-bag');
      bag!.updateWorldMatrix(true, false);
      expect(near(bag!.getWorldPosition(new Vector3()), DOOR.x, DOOR.z)).toBeLessThan(3);
      cargo.dispose();
    }));

  it('stands clear of a scooter that waits on the spot already', () =>
    withWorld(({ vehicles, fleet }) => {
      const before = fleet();
      const other = before[1];
      expect(vehicles.parkOwn(other.x, other.z, DOOR.heading)).toBe(true);
      const after = fleet();
      expect(after[1]).toEqual(other);
      expect(near(after[0], other.x, other.z)).toBeGreaterThanOrEqual(
        2 * SCOOTER.park.clearanceM);
      expect(near(after[0], other.x, other.z)).toBeLessThan(5);
    }));

  it('leaves everything as it is while the player rides', () =>
    withWorld(({ vehicles, fleet }) => {
      expect(vehicles.placeRider(0, -40, 0)).toBe(true);
      const before = fleet();
      expect(vehicles.parkOwn(DOOR.x, DOOR.z, DOOR.heading)).toBe(false);
      expect(fleet()).toEqual(before);
    }));
});
