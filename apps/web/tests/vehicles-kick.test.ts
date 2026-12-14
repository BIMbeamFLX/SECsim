import { Mesh, type Object3D, Scene, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createPlaceholderAvatar } from '../src/player/avatar';
import { createPlayerController } from '../src/player/controller';
import { keyHints, type RideKind } from '../src/ui/controls';
import { createRng } from '../src/util/random';
import { createVehicles, stallHint } from '../src/vehicles';
import { KICK, RIDEABLES, SCOOTER } from '../src/vehicles/config';
import {
  createScooterState,
  type ScooterEnv,
  type ScooterState,
  stepScooter,
  topSpeed,
} from '../src/vehicles/dynamics';
import {
  createKickModel,
  kickGeometry,
  type KickRental,
  kickRental,
  provideKickRental,
} from '../src/vehicles/kick';
import { SCOOTER_NODES } from '../src/vehicles/model';
import { CUT_AT_M, PICKUP_M } from '../src/walk/route';
import { makeGrid } from './helpers';

const FLAT: ScooterEnv = { heightAt: () => 0, isWalkable: () => true };

/** Ground that climbs `grade` metres per metre towards +z. */
function ramp(grade: number): ScooterEnv {
  return { heightAt: (_x, z) => z * grade, isWalkable: () => true };
}

/** Full throttle for `seconds` at 60 Hz with the kick's numbers. */
function ride(env: ScooterEnv, seconds: number, boost = false): ScooterState {
  let state = createScooterState(env, 0, 0, 0);
  for (let t = 0; t < seconds; t += 1 / 60) {
    state = stepScooter(state, { throttle: 1, steer: 0, boost }, 1 / 60, env, KICK);
  }
  return state;
}

/** The topmost ancestor of an object: the scene if it is drawn. */
function rootOf(object: Object3D): Object3D {
  let root = object;
  while (root.parent) root = root.parent;
  return root;
}

function triangles(geometry: { getAttribute(name: string): { count: number } }): number {
  return geometry.getAttribute('position').count / 3;
}

describe('the rental kick (TECH-WALK section 3)', () => {
  it("keeps RIDEABLES' 12 m/s, with no boost", () => {
    expect(topSpeed(false, true, KICK)).toBe(RIDEABLES.kickScooter.maxSpeedMps);
    expect(topSpeed(true, true, KICK)).toBe(12);
    const flat = ride(FLAT, 12, true);
    expect(flat.speed).toBeGreaterThan(11.5);
    expect(flat.speed).toBeLessThanOrEqual(12.05);
    // The orange scooter is untouched by the second kind.
    expect(topSpeed(false)).toBe(SCOOTER.drive.maxSpeedMps);
  });

  it('holds its top speed up the Passeio ramps and on footways', () => {
    expect(ride(ramp(0.2), 12).speed).toBeGreaterThan(11.5);
    const footway: ScooterEnv = { ...FLAT, isRoad: () => false };
    expect(topSpeed(false, false, KICK)).toBe(12);
    expect(ride(footway, 12).speed).toBeGreaterThan(11.5);
  });

  it('crosses the story route in about 48 s at top speed', () => {
    expect((CUT_AT_M - PICKUP_M) / KICK.drive.maxSpeedMps).toBeCloseTo(48, 0);
  });

  it('is built with every node the fleet and the rider rig drive', () => {
    const model = createKickModel();
    const object = model.instantiate();
    for (const name of Object.values(SCOOTER_NODES)) {
      expect(object.getObjectByName(name), name).toBeTruthy();
    }
    const steer = object.getObjectByName(SCOOTER_NODES.steer);
    const held = [SCOOTER_NODES.frontWheel, SCOOTER_NODES.gripLeft, SCOOTER_NODES.gripRight];
    for (const name of held) {
      expect(steer?.getObjectByName(name), name).toBeTruthy();
    }
    object.updateMatrixWorld(true);
    const at = (name: string): Vector3 =>
      object.getObjectByName(name)!.getWorldPosition(new Vector3());
    // Feet one behind the other on the deck; the left one in front.
    expect(at(SCOOTER_NODES.footLeft).y).toBeCloseTo(KICK.stance.deckM, 5);
    expect(at(SCOOTER_NODES.footLeft).z).toBeGreaterThan(at(SCOOTER_NODES.footRight).z);
    expect(at(SCOOTER_NODES.seat).y).toBeCloseTo(KICK.stance.deckM, 5);
    expect(at(SCOOTER_NODES.gripLeft).y).toBeGreaterThan(0.9);
    expect(at(SCOOTER_NODES.gripLeft).x).toBeGreaterThan(0);
    model.dispose();
  });

  it('stays light: under 400 triangles in at most five draws', () => {
    const geometry = kickGeometry();
    expect(triangles(geometry)).toBeLessThan(400);
    expect(geometry.getAttribute('color')).toBeTruthy();
    geometry.dispose();
    const model = createKickModel();
    let draws = 0;
    model.template.traverse((child) => {
      if (child instanceof Mesh) draws += 1;
    });
    expect(draws).toBeLessThanOrEqual(5);
    model.dispose();
  });

  it('registers one rental at a time and forgets it on undo', () => {
    const port: KickRental = {
      ride: () => true,
      giveBack: () => undefined,
      riding: false,
      limit: () => undefined,
    };
    const undo = provideKickRental(port);
    expect(kickRental()).toBe(port);
    undo();
    expect(kickRental()).toBeNull();
  });
});

describe('the rental kick in the world', () => {
  beforeAll(async () => {
    await initRapier();
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stands in the scene with its rider while ridden, and leaves it when given back', async () => {
    const scene = new Scene();
    const grid = makeGrid(41, 41, 8, 8, () => 5);
    const physics = createPhysicsWorld(grid, []);
    const player = createPlayerController(physics, grid, 0, 0, () => false);
    const avatar = createPlaceholderAvatar();
    scene.add(avatar.object);
    const vehicles = await createVehicles({
      scene,
      physics,
      grid,
      roads: [],
      locations: [],
      player,
      avatar,
      isBlocked: () => false,
      modelUrl: 'missing:/scooter.glb',
      spawn: { x: 0, z: 0 },
      rng: createRng('kick-in-the-world'),
    });
    expect(vehicles.kick.ride(1, 1, 0)).toBe(true);
    expect(vehicles.kick.riding).toBe(true);
    const kick = scene.getObjectByName('kick');
    expect(kick && rootOf(kick)).toBe(scene);
    // The rider stands on the deck, so it is drawn only while the kick is.
    expect(rootOf(avatar.object)).toBe(scene);
    expect(avatar.object.parent).not.toBe(scene);
    vehicles.kick.giveBack();
    expect(scene.getObjectByName('kick')).toBeUndefined();
    expect(avatar.object.parent).toBe(scene);
    vehicles.dispose();
    physics.dispose();
  });

  it('never takes the trailer: the kick has no hitch', async () => {
    const grid = makeGrid(41, 41, 8, 8, () => 5);
    const physics = createPhysicsWorld(grid, []);
    const player = createPlayerController(physics, grid, 0, 0, () => false);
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
      spawn: { x: 0, z: 0 },
      rng: createRng('kick-no-hitch'),
      trailerKey: false,
    });
    const camera = { yaw: 0, bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 } };
    const frames = (seconds: number, throttle: () => number): void => {
      for (let i = 0; i < Math.round(seconds * 60); i += 1) {
        vehicles.drive(1 / 60, { throttle: throttle(), steer: 0, boost: false });
        physics.step(1 / 60);
        vehicles.update(1 / 60, camera, false);
      }
    };
    expect(vehicles.placeRider(0, 0, 0)).toBe(true);
    frames(0.5, () => 0);
    expect(vehicles.toggleTrailer()).toBe(true);
    const loose = vehicles.towPose();
    if (!loose) throw new Error('no tow pose');
    // The scooter rides off and stops; the kick stands where it stood, 0.5 m on.
    frames(2, () => 0.5);
    frames(3, () => -Math.sign(vehicles.debug.getState().speed) * 0.5);
    const x = loose.x + Math.sin(loose.heading) * 0.5;
    const z = loose.z + Math.cos(loose.heading) * 0.5;
    expect(vehicles.kick.ride(x, z, loose.heading)).toBe(true);
    frames(0.2, () => 0);
    expect(vehicles.hud().prompt).not.toBe('G: hitch trailer');
    expect(vehicles.toggleTrailer()).toBe(false);
    expect(vehicles.towPose()?.hitched).toBe(false);
    vehicles.dispose();
    physics.dispose();
  });
});

describe('the kick stall hint', () => {
  it('offers no boost on the kick, which has none', () => {
    expect(stallHint(true)).not.toContain('boost');
    expect(stallHint(false)).toContain('Shift: boost');
  });

  it('shows neither boost nor trailer in the key hints on the kick, the radio still', () => {
    const labels = (kind: RideKind): string[] => keyHints(true, true, kind).map((h) => h.label);
    expect(labels('kick')).toEqual(['ride and steer', 'radio', 'phone']);
    expect(labels('scooter')).toEqual(['ride and steer', 'boost', 'trailer', 'radio', 'phone']);
    expect(keyHints(true)).toEqual(keyHints(true, true, 'scooter'));
  });
});
