import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, Scene, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../src/physics/world';
import { createPlaceholderAvatar } from '../src/player/avatar';
import { createPlayerController, type PlayerController } from '../src/player/controller';
import { createInput } from '../src/player/input';
import { createRng } from '../src/util/random';
import { createVehicles, type Vehicles, type VehiclesOptions } from '../src/vehicles';
import { SCOOTER } from '../src/vehicles/config';
import { createWheelGeometry, isWheelTriangle, keepFacing } from '../src/vehicles/model';
import { createScooter } from '../src/vehicles/scooter';
import type { Building, Road } from '../src/world/format';
import { heightAt, isWalkable } from '../src/world/heightfield';
import { makeGrid } from './helpers';

const DT = 1 / 60;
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
const inHouse = (x: number, z: number): boolean => Math.abs(x) < 5.6 && z > 14.4 && z < 25.6;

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

interface World {
  physics: PhysicsWorld;
  player: PlayerController;
  vehicles: Vehicles;
  step(seconds: number, throttle?: number): void;
}

/** Flat world with one house; the model file is missing, so the box model stands in. */
async function createWorld(spawnX = 0, spawnZ = 0, arrivalParking?: VehiclesOptions['arrivalParking'], roads: Road[] = []): Promise<World> {
  const grid = makeGrid(41, 41, 8, 8, () => 5);
  const physics = createPhysicsWorld(grid, [house]);
  const player = createPlayerController(physics, grid, spawnX, spawnZ, inHouse);
  const vehicles = await createVehicles({
    scene: new Scene(),
    physics,
    grid,
    roads,
    locations: [],
    player,
    avatar: createPlaceholderAvatar(),
    isBlocked: inHouse,
    modelUrl: 'missing:/scooter.glb',
    spawn: { x: spawnX, z: spawnZ },
    arrivalParking,
    rng: createRng('vehicles-test'),
  });
  const camera = { yaw: 0, bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 } };
  return {
    physics,
    player,
    vehicles,
    step(seconds: number, throttle = 0): void {
      for (let i = 0; i < Math.round(seconds / DT); i += 1) {
        vehicles.drive(DT, { throttle, steer: 0, boost: false });
        physics.step(DT);
        vehicles.update(DT, camera, false);
      }
    },
  };
}

it('uses the authored bay when clear and finds free parking if it is occupied', async () => {
  for (const z of [10, 20]) {
    const bay = { x: 0, z, heading: -Math.PI / 2 };
    const world = await createWorld(0, 0, bay);
    try {
      const parked = world.vehicles.debug.getState();
      if (z === 10) expect(parked).toMatchObject(bay);
      else expect(inHouse(parked.x, parked.z)).toBe(false);
    } finally {
      world.vehicles.dispose();
      world.physics.dispose();
    }
  }
});

describe('scooter against a wall', () => {
  it('stops in front of the house and loses its speed', () => {
    const grid = makeGrid(41, 41, 8, 8, () => 5);
    const physics = createPhysicsWorld(grid, [house]);
    const model = {
      template: new Group(),
      fallback: true,
      error: null,
      steerAxis: new Vector3(0, 1, 0),
      frontRadiusM: 0.22,
      rearRadiusM: 0.22,
      decalCount: 0,
      instantiate: () => new Group(),
      dispose: () => undefined,
    };
    const env = {
      heightAt: (x: number, z: number) => heightAt(grid, x, z),
      isWalkable: (x: number, z: number) => isWalkable(grid, x, z),
    };
    const scooter = createScooter({ physics, grid, env, model, ignore: [] }, 0, 0, 0);
    scooter.mounted = true;
    let fastest = 0;
    for (let i = 0; i < 60 * 8; i += 1) {
      scooter.drive(DT, { throttle: 1, steer: 0, boost: true });
      physics.step(DT);
      fastest = Math.max(fastest, scooter.state.speed);
      expect(scooter.state.z + SCOOTER.collision.noseM).toBeLessThan(15.05);
    }
    expect(fastest).toBeGreaterThan(8);
    expect(scooter.state.speed).toBeLessThan(0.5);
    expect(scooter.state.z).toBeGreaterThan(12);
    expect(scooter.hasClearLine(0, 20)).toBe(false);
    expect(scooter.hasClearLine(3, 0)).toBe(true);
    scooter.dispose();
    physics.dispose();
  });
});

describe('getting on and off', () => {
  it('parks the scooter and trailer outside the lane for the flat arrival', async () => {
    const road: Road = { id: 1, kind: 'residential', width_m: 8, bridge: false,
      tunnel: false, points: [[0, -120], [0, 0]] };
    const world = await createWorld(0, -40, undefined, [road]);
    try {
      expect(world.vehicles.placeRider(0, -40, 0)).toBe(true);
      world.vehicles.parkAtArrival();
      expect(world.vehicles.riding).toBe(false);
      const scooter = world.vehicles.debug.getState();
      expect(Math.abs(scooter.x)).toBeGreaterThan(4 + SCOOTER.park.clearanceM);
      const trailer = world.vehicles.debug.trailer?.();
      expect(trailer?.hitched).toBe(true);
      expect(Math.abs(trailer!.x)).toBeGreaterThan(5);
      expect(trailer?.blocked).toBe(false);
    } finally {
      world.vehicles.dispose();
      world.physics.dispose();
    }
  });

  it('ignores the key out of reach and mounts within reach', async () => {
    const world = await createWorld();
    const parked = world.vehicles.debug.getState();
    expect(parked.model).toBe('fallback');
    expect(world.vehicles.hud().prompt).not.toBeNull();
    world.player.teleport(parked.x + 30, parked.z);
    expect(world.vehicles.toggle()).toBe(false);
    expect(world.vehicles.riding).toBe(false);
    world.player.teleport(parked.x + 1.5, parked.z);
    expect(world.vehicles.toggle()).toBe(true);
    expect(world.vehicles.riding).toBe(true);
    expect(world.vehicles.debug.mount()).toBe(false);
    world.vehicles.dispose();
    world.physics.dispose();
  });

  it('puts the rider on a free spot, never into the house or behind a wall', async () => {
    const world = await createWorld();
    expect(world.vehicles.debug.mount()).toBe(true);
    expect(world.vehicles.debug.teleportTo(-3, 13.3)).toBe(true);
    const scooter = world.vehicles.debug.getState();
    expect(inHouse(scooter.x, scooter.z)).toBe(false);
    expect(world.vehicles.toggle()).toBe(true);
    expect(world.vehicles.riding).toBe(false);
    const { x, z } = world.player.state;
    expect(inHouse(x, z)).toBe(false);
    expect(z).toBeLessThan(15);
    expect(Math.hypot(x - scooter.x, z - scooter.z)).toBeLessThan(2.5);
    world.vehicles.dispose();
    world.physics.dispose();
  });

  it('brakes first when the key is pressed at speed, then lets the rider off', async () => {
    const world = await createWorld(0, -100);
    world.vehicles.debug.mount();
    world.vehicles.debug.teleportTo(0, -100);
    world.step(3, 1);
    const fast = world.vehicles.debug.getState().speed;
    expect(fast).toBeGreaterThan(SCOOTER.rider.dismountMaxSpeedMps + 3);
    expect(world.vehicles.toggle()).toBe(true);
    expect(world.vehicles.riding).toBe(true);
    world.step(0.2, 1);
    expect(world.vehicles.debug.getState().speed).toBeLessThan(fast);
    world.step(3, 1);
    expect(world.vehicles.riding).toBe(false);
    expect(world.vehicles.debug.getState().speed).toBe(0);
    world.vehicles.dispose();
    world.physics.dispose();
  });

  it('moves scooter and rider together and eases the view over', async () => {
    const world = await createWorld();
    expect(world.vehicles.teleportRider(40, 40)).toBe(false);
    const before = world.vehicles.debug.getState();
    world.player.teleport(before.x + 2, before.z);
    world.vehicles.toggle();
    const offset = world.vehicles.viewOffset();
    expect(Math.hypot(offset.x, offset.z)).toBeCloseTo(2, 1);
    world.step(1.5);
    expect(Math.hypot(world.vehicles.viewOffset().x, world.vehicles.viewOffset().z)).toBe(0);
    expect(world.vehicles.teleportRider(40, 40)).toBe(true);
    const ground = vi.spyOn(world.physics, 'groundBelow');
    const pose = world.vehicles.riderPose();
    expect(ground).not.toHaveBeenCalled();
    const rider = world.vehicles.riderState();
    expect(ground).toHaveBeenCalledOnce();
    expect(rider).toEqual({ ...pose, onGround: true });
    expect(rider?.x).toBeCloseTo(40, 0);
    expect(rider?.z).toBeCloseTo(40, 0);
    world.vehicles.debug.dismount();
    expect(world.vehicles.riderPose()).toBeNull();
    expect(Math.hypot(world.player.state.x - 40, world.player.state.z - 40)).toBeLessThan(3);
    const leaving = world.vehicles.viewOffset();
    expect(Math.hypot(leaving.x, leaving.z)).toBeGreaterThan(0.5);
    world.vehicles.dispose();
    world.physics.dispose();
  });
});

describe('interact key', () => {
  it('reports one press once and ignores key repeat', () => {
    const handlers = new Map<string, (event: unknown) => void>();
    const target = {
      addEventListener: (type: string, handler: (event: unknown) => void) => {
        handlers.set(type, handler);
      },
      removeEventListener: () => undefined,
    };
    vi.stubGlobal('window', target);
    const input = createInput(target as unknown as HTMLCanvasElement);
    const press = (repeat: boolean): void =>
      handlers.get('keydown')?.({ code: 'KeyE', repeat, preventDefault: () => undefined });
    expect(input.consume().interact).toBe(false);
    press(false);
    for (let i = 0; i < 10; i += 1) press(true);
    expect(input.consume().interact).toBe(true);
    expect(input.consume().interact).toBe(false);
    press(true);
    expect(input.consume().interact).toBe(false);
    input.dispose();
  });
});

describe('model helpers', () => {
  it('builds a round wheel about the x axis', () => {
    const radius = 0.23;
    const geometry = createWheelGeometry(radius, 0.06);
    const position = geometry.getAttribute('position');
    const rim = new Array<number>(36).fill(0);
    for (let i = 0; i < position.count; i += 1) {
      const y = position.getY(i);
      const z = position.getZ(i);
      expect(Math.abs(position.getX(i))).toBeLessThanOrEqual(0.06 + 1e-6);
      const sector = Math.floor(((Math.atan2(y, z) + Math.PI) / (Math.PI * 2)) * 36) % 36;
      rim[sector] = Math.max(rim[sector], Math.hypot(y, z));
    }
    for (const reach of rim) {
      expect(reach).toBeLessThanOrEqual(radius + 1e-6);
      expect(reach).toBeGreaterThan(radius * 0.985);
    }
    expect(geometry.getAttribute('color').count).toBe(position.count);
    geometry.dispose();
  });

  it('assigns edge triangles of the tyre to the wheel', () => {
    const axle = { y: 0.25, z: 0 };
    const centroid = (corners: [number, number, number][]): [number, number, number] => [
      (corners[0][0] + corners[1][0] + corners[2][0]) / 3,
      (corners[0][1] + corners[1][1] + corners[2][1]) / 3,
      (corners[0][2] + corners[1][2] + corners[2][2]) / 3,
    ];
    const check = (corners: [number, number, number][]): boolean =>
      isWheelTriangle(corners, centroid(corners), axle, 0.25, 0.06);
    expect(check([[0, 0.02, 0], [0.05, 0.03, 0.02], [0.02, 0.05, 0.05]])).toBe(true);
    expect(check([[0.05, 0.4, 0], [0.055, 0.45, 0.02], [0.09, 0.42, 0.05]])).toBe(true);
    expect(check([[0.05, 0.4, 0], [0.2, 0.45, 0.02], [0.2, 0.42, 0.05]])).toBe(false);
    expect(check([[0, 0.9, 0], [0.05, 0.93, 0.02], [0.02, 0.95, 0.05]])).toBe(false);
  });

  it('drops decal triangles that face away', () => {
    const geometry: BufferGeometry = new BoxGeometry(1, 1, 1).toNonIndexed();
    geometry.setAttribute(
      'extra',
      new Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count), 1),
    );
    keepFacing(geometry, new Vector3(0, 0, 1), 0.15);
    const position = geometry.getAttribute('position');
    expect(position.count).toBe(6);
    expect(geometry.getAttribute('uv').count).toBe(6);
    expect(geometry.getAttribute('extra').count).toBe(6);
    for (let i = 0; i < position.count; i += 1) expect(position.getZ(i)).toBeCloseTo(0.5, 6);
    geometry.dispose();
  });
});
