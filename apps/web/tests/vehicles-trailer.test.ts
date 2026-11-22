import { Object3D, Scene } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createPlaceholderAvatar } from '../src/player/avatar';
import { createPlayerController } from '../src/player/controller';
import { createRng } from '../src/util/random';
import { createVehicles, type Vehicles } from '../src/vehicles';
import {
  atBend,
  blockDepth,
  createTrailerFollower,
  followHitch,
  hitchPoint,
  poseGap,
  pullToHitch,
  restingTow,
  settleLeastBlocked,
  settleTrailer,
  tonguePoint,
  TRAILER,
  trailerBox,
  trailerCorners,
  wrapAngle,
  type TowPose,
  type TrailerState,
} from '../src/vehicles/trailer';
import type { Building } from '../src/world/format';
import { makeGrid } from './helpers';

const DT = 1 / 60;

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

function box(id: number, x0: number, z0: number, x1: number, z1: number): Building {
  return {
    id,
    ring: [
      [x0, z1],
      [x1, z1],
      [x1, z0],
      [x0, z0],
    ],
    height_m: 9,
    kind: 'yes',
  };
}

function inside(buildings: readonly Building[], x: number, z: number, margin = 0): boolean {
  return buildings.some((building) => {
    const xs = building.ring.map((point) => point[0]);
    const zs = building.ring.map((point) => point[1]);
    return (
      x > Math.min(...xs) - margin &&
      x < Math.max(...xs) + margin &&
      z > Math.min(...zs) - margin &&
      z < Math.max(...zs) + margin
    );
  });
}

/** Whether the trailer box and a building overlap: a corner of one inside the other. */
function inHouse(buildings: readonly Building[], state: TrailerState): boolean {
  if (trailerCorners(state).some((corner) => inside(buildings, corner.x, corner.z))) return true;
  const box = trailerBox(state);
  const ax = Math.sin(box.yaw);
  const az = Math.cos(box.yaw);
  return buildings.some((building) =>
    building.ring.some(([x, z]) => {
      const along = (x - box.x) * ax + (z - box.z) * az;
      const side = (x - box.x) * az - (z - box.z) * ax;
      return Math.abs(along) < box.halfLengthM && Math.abs(side) < box.halfWidthM;
    }),
  );
}

interface World {
  vehicles: Vehicles;
  /** Drive towards the waypoints in turn; calls each(frame) after every step. */
  follow(points: [number, number][], seconds: number, each?: () => void): void;
  step(seconds: number, throttle: number, steer: number): void;
  dispose(): void;
}

async function createWorld(buildings: Building[], x: number, z: number): Promise<World> {
  const grid = makeGrid(41, 41, 8, 8, () => 5);
  const physics = createPhysicsWorld(grid, buildings);
  const blocked = (px: number, pz: number): boolean => inside(buildings, px, pz, 0.6);
  const player = createPlayerController(physics, grid, x, z, blocked);
  const vehicles = await createVehicles({
    scene: new Scene(),
    physics,
    grid,
    roads: [],
    locations: [],
    player,
    avatar: createPlaceholderAvatar(),
    isBlocked: blocked,
    modelUrl: 'missing:/scooter.glb',
    spawn: { x, z },
    rng: createRng('trailer-test'),
    trailerKey: false,
  });
  const camera = { yaw: 0, bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 } };
  const frame = (throttle: number, steer: number): void => {
    vehicles.drive(DT, { throttle, steer, boost: false });
    physics.step(DT);
    vehicles.update(DT, camera, false);
  };
  return {
    vehicles,
    follow(points, seconds, each): void {
      let index = 0;
      for (let i = 0; i < Math.round(seconds / DT); i += 1) {
        const state = vehicles.debug.getState();
        const [tx, tz] = points[index];
        const near = Math.hypot(tx - state.x, tz - state.z) < 2;
        if (near && index < points.length - 1) index += 1;
        const error = wrapAngle(Math.atan2(tx - state.x, tz - state.z) - state.heading);
        const done = near && index === points.length - 1;
        frame(done ? -Math.sign(state.speed) : 0.45, Math.max(-1, Math.min(1, -error * 3)));
        each?.();
      }
    },
    step(seconds, throttle, steer): void {
      for (let i = 0; i < Math.round(seconds / DT); i += 1) frame(throttle, steer);
    },
    dispose(): void {
      vehicles.dispose();
      physics.dispose();
    },
  };
}

describe('trailer settle step', () => {
  const tow: TowPose = { x: 0, y: 0, z: 0, heading: 0 };

  it('keeps a free pose as it is', () => {
    const wanted = atBend(tow, 0.4);
    expect(settleTrailer(wanted, tow, () => false)).toEqual(wanted);
  });

  it('swings towards straight behind first, within the bend limit', () => {
    const wanted = atBend(tow, 0.9);
    const free = settleTrailer(wanted, tow, (state) => wrapAngle(state.yaw - tow.heading) > 0.3);
    const bend = wrapAngle(free.yaw - tow.heading);
    expect(bend).toBeLessThanOrEqual(0.3 + 1e-9);
    expect(bend).toBeGreaterThan(0.3 - TRAILER.settleStepRad - 1e-9);
    const hitch = hitchPoint(tow);
    expect(Math.hypot(hitch.x - free.x, hitch.z - free.z)).toBeCloseTo(TRAILER.drawbarM, 9);
  });

  it('tries the other side when straight behind is blocked too', () => {
    const wanted = atBend(tow, 0.5);
    const free = settleTrailer(wanted, tow, (state) => wrapAngle(state.yaw - tow.heading) > -0.6);
    expect(wrapAngle(free.yaw - tow.heading)).toBeLessThanOrEqual(-0.6);
    expect(wrapAngle(free.yaw - tow.heading)).toBeGreaterThanOrEqual(-TRAILER.maxAngleRad - 1e-9);
  });

  it('finds a free pose a hair to the side before swinging a whole step', () => {
    const wanted = atBend(tow, 0.4);
    // Free only for bends below 0.39 and above 0.38: a wall touching both sides of the box.
    const free = settleTrailer(wanted, tow, (state) => {
      const bend = wrapAngle(state.yaw - tow.heading);
      return bend > 0.395 || bend < 0.38;
    });
    const bend = wrapAngle(free.yaw - tow.heading);
    expect(bend).toBeLessThanOrEqual(0.395);
    expect(bend).toBeGreaterThanOrEqual(0.38);
  });

  it('returns the wanted pose when nothing is free, so the scooter is never held', () => {
    const wanted = atBend(tow, 0.2);
    expect(settleTrailer(wanted, tow, () => true)).toEqual(wanted);
  });

  it('limits the bend to 60 degrees', () => {
    expect(TRAILER.maxAngleRad).toBeCloseTo(Math.PI / 3, 9);
    const sideways: TrailerState = { x: 3, z: -0.98, yaw: 0 };
    const next = followHitch(sideways, tow);
    expect(Math.abs(wrapAngle(next.yaw - tow.heading))).toBeCloseTo(Math.PI / 3, 9);
  });

  it('rests with its tongue under the hitch of the resting tow pose', () => {
    const state: TrailerState = { x: 4, z: -2, yaw: 1.1 };
    const rest = restingTow(state, 3);
    const hitch = hitchPoint(rest);
    const tongue = tonguePoint(state);
    expect(hitch.x).toBeCloseTo(tongue.x, 9);
    expect(hitch.z).toBeCloseTo(tongue.z, 9);
    expect(followHitch(state, rest)).toEqual(
      expect.objectContaining({ x: expect.closeTo(4, 9), z: expect.closeTo(-2, 9) }),
    );
  });

  it('falls back to the pose that overlaps least when no full box is free', () => {
    const wanted = atBend(tow, 0.3);
    // Every full box is blocked; the 0.7 box is free from a bend of -0.2 on.
    const blocked = (state: TrailerState, scale: number): boolean =>
      scale > 0.75 || wrapAngle(state.yaw - tow.heading) > -0.2;
    const free = settleLeastBlocked(wanted, tow, blocked);
    expect(wrapAngle(free.yaw - tow.heading)).toBeLessThanOrEqual(-0.2);
    expect(blockDepth(free, blocked)).toBe(2);
    expect(blockDepth(wanted, blocked)).toBe(TRAILER.shrinkSteps.length + 1);
    expect(blockDepth(wanted, () => false)).toBe(0);
    expect(settleLeastBlocked(wanted, tow, () => true)).toEqual(wanted);
  });

  it('pulls a trailer onto the hitch softly instead of jumping', () => {
    const rigid = atBend(tow, 0.2);
    let state: TrailerState = { x: rigid.x + 0.9, z: rigid.z - 0.6, yaw: rigid.yaw + 0.5 };
    const start = poseGap(state, rigid);
    expect(start).toBeGreaterThan(1.1);
    let worst = 0;
    let frames = 0;
    for (let done = false; !done && frames < 600; frames += 1) {
      const step = pullToHitch(state, rigid, DT);
      worst = Math.max(worst, poseGap(step.state, state));
      state = step.state;
      done = step.done;
    }
    expect(worst).toBeLessThanOrEqual(TRAILER.pullMaxMps * DT + 1e-9);
    expect(frames * DT).toBeLessThan(1.5);
    expect(state).toEqual(rigid);
  });

  it('lets the follower adopt a trailer pose from the tow pose', () => {
    const object = new Object3D();
    const follower = createTrailerFollower(object, () => 0);
    const pose: TrailerState = { x: 2, z: 3, yaw: 0.5 };
    follower.place({ ...tow, trailer: pose });
    expect(follower.state).toEqual(pose);
    follower.update({ ...tow, trailer: { x: 2.5, z: 3, yaw: 0.4 } });
    expect(object.position.x).toBeCloseTo(2.5, 9);
    expect(object.rotation.y).toBeCloseTo(0.4, 9);
  });
});

describe('trailer in narrow streets', () => {
  // A street north along x = 0 between two blocks, then a sharp turn east at z = 7.6 around
  // the inner corner (1.8, 6); a block north of the cross street closes it at z = 9.8.
  const blocks = [
    box(1, -14, -40, -1.8, 6),
    box(2, 1.8, -40, 30, 6),
    box(3, -14, 9.8, 30, 30),
  ];
  const route: [number, number][] = [
    [0, 3],
    [0.3, 7.6],
    [5, 7.6],
    [20, 7.6],
  ];

  it('takes a tight corner without putting the trailer into a house', async () => {
    const world = await createWorld(blocks, 0, -20);
    expect(world.vehicles.placeRider(0, -20, 0)).toBe(true);
    let hits = 0;
    let worstBend = 0;
    let worstDepth = 0;
    world.follow(route, 14, () => {
      const tow = world.vehicles.towPose();
      if (!tow) throw new Error('no tow pose');
      if (inHouse(blocks, tow.trailer)) hits += 1;
      worstBend = Math.max(worstBend, Math.abs(wrapAngle(tow.trailer.yaw - tow.heading)));
      worstDepth = Math.max(worstDepth, world.vehicles.debug.trailer?.()?.depth ?? 0);
    });
    expect(world.vehicles.debug.getState().x).toBeGreaterThan(12);
    expect(hits).toBe(0);
    expect(worstDepth).toBe(0);
    expect(worstBend).toBeLessThanOrEqual(TRAILER.maxAngleRad + 1e-6);
    world.dispose();
  });

  for (const steer of [-1, 1]) {
    it(`does not jackknife into the wall when reversing with steer ${steer}`, async () => {
      // A 4.4 m alley; before the trailer limit the trailer went into a facade here.
      const alley = [box(1, -14, -60, -2.2, 60), box(2, 2.2, -60, 30, 60)];
      const world = await createWorld(alley, 0, -20);
      world.vehicles.placeRider(0, -20, 0);
      world.step(1.5, 0.4, 0);
      world.step(1.5, 0, 0);
      const start = world.vehicles.debug.getState();
      let hits = 0;
      let early = false;
      for (let i = 0; i < Math.round(4 / DT); i += 1) {
        world.step(DT, -1, steer);
        const tow = world.vehicles.towPose();
        if (tow && inHouse(alley, tow.trailer)) hits += 1;
        if (i * DT < TRAILER.jamHintAfterS) {
          early ||= /Trailer jammed/.test(world.vehicles.hud().prompt ?? '');
        }
      }
      const last = world.vehicles.debug.getState();
      expect(hits).toBe(0);
      expect(early).toBe(false);
      expect(start.z - last.z).toBeGreaterThan(1);
      // Never trapped: driving on straightens the rig.
      world.step(2, 1, 0);
      const away = world.vehicles.debug.getState();
      expect(Math.hypot(away.x - last.x, away.z - last.z)).toBeGreaterThan(3);
      world.dispose();
    });
  }

  it('holds a scooter that backs its trailer into a wall and only then says jammed', async () => {
    // A dead end 3 m behind the trailer in a 4.4 m alley: backing up would push it in.
    const blocks = [box(1, -14, -60, -2.2, 60), box(2, 2.2, -60, 30, 60), box(3, -3, -40, 3, -30)];
    const world = await createWorld(blocks, 0, -20);
    world.vehicles.placeRider(0, -24, 0);
    world.step(0.5, 0, 0);
    let hits = 0;
    let hintAtS = Infinity;
    for (let i = 1; i <= Math.round(5 / DT); i += 1) {
      world.step(DT, -1, 0.4);
      const tow = world.vehicles.towPose();
      if (tow && inHouse(blocks, tow.trailer)) hits += 1;
      const jammed = /Trailer jammed/.test(world.vehicles.hud().prompt ?? '');
      if (jammed && hintAtS === Infinity) hintAtS = i * DT;
    }
    expect(hits).toBe(0);
    expect(world.vehicles.debug.trailer?.()?.depth).toBe(0);
    expect(hintAtS).toBeGreaterThan(TRAILER.jamHintAfterS + 0.3);
    expect(hintAtS).toBeLessThan(5);
    const held = world.vehicles.debug.getState();
    world.step(2, 1, 0);
    const away = world.vehicles.debug.getState();
    expect(Math.hypot(away.x - held.x, away.z - held.z)).toBeGreaterThan(3);
    world.step(TRAILER.jamHintS + 0.1, 0, 0);
    expect(world.vehicles.hud().prompt ?? '').not.toMatch(/Trailer jammed/);
    world.dispose();
  });

  for (const [heading, steer] of [
    [0.7, -1],
    [-0.7, 1],
    [0.5, -1],
    [1.2, -1],
  ]) {
    it(`keeps the box out of the facade driving off (heading ${heading})`, async () => {
      // Ride into the facade of a 4.4 m alley at an angle, back up with full steer, then drive
      // off with full counter-steer: before the forward limit the box went through the wall.
      const alley = [box(1, -14, -60, -2.2, 60), box(2, 2.2, -60, 30, 60)];
      const world = await createWorld(alley, 0, -20);
      world.vehicles.placeRider(0, -20, heading);
      world.step(0.6, 0, 0);
      world.step(5, 1, 0);
      world.step(3, -1, steer);
      let hits = 0;
      let worstDepth = 0;
      for (let i = 0; i < Math.round(1.5 / DT); i += 1) {
        world.step(DT, 1, -steer);
        const tow = world.vehicles.towPose();
        if (tow && inHouse(alley, tow.trailer)) hits += 1;
        worstDepth = Math.max(worstDepth, world.vehicles.debug.trailer?.()?.depth ?? 0);
      }
      expect(worstDepth).toBe(0);
      expect(hits).toBe(0);
      // Never trapped: backing out straight, as the jam hint says, still moves the rig.
      const held = world.vehicles.debug.getState();
      world.step(1.5, -1, 0);
      const back = world.vehicles.debug.getState();
      expect(Math.hypot(back.x - held.x, back.z - held.z)).toBeGreaterThan(0.5);
      world.dispose();
    });
  }

  for (const [heading, steer] of [
    [0.7, 1],
    [-0.4, -1],
  ]) {
    it(`never traps the rig: held driving on, it drags the box free (heading ${heading})`,
      async () => {
        // A 3.6 m alley: into the facade, back up with full steer, drive on with counter-steer.
        // The trailer ends at its bend limit where every step would touch a wall; without the
        // drag the scooter stood still for good whatever was pressed (only G helped).
        const alley = [box(1, -14, -60, -1.8, 60), box(2, 1.8, -60, 30, 60)];
        const world = await createWorld(alley, 0, -20);
        world.vehicles.placeRider(0, -20, heading);
        world.step(0.6, 0, 0);
        world.step(4, 1, 0);
        world.step(3, -1, steer);
        world.step(2, 1, -steer);
        const held = world.vehicles.debug.getState();
        let worstDepth = 0;
        for (let i = 0; i < Math.round(2.5 / DT); i += 1) {
          world.step(DT, 1, 0);
          worstDepth = Math.max(worstDepth, world.vehicles.debug.trailer?.()?.depth ?? 0);
        }
        const away = world.vehicles.debug.getState();
        expect(Math.hypot(away.x - held.x, away.z - held.z)).toBeGreaterThan(3);
        expect(worstDepth).toBeLessThanOrEqual(1);
        world.dispose();
      });
  }

  it('backs out of a facade with the trailer hitched', async () => {
    const world = await createWorld(blocks, 0, -20);
    world.vehicles.placeRider(0, 0, 0);
    world.step(4, 1, 0);
    const pinned = world.vehicles.debug.getState();
    expect(pinned.z).toBeGreaterThan(8);
    expect(world.vehicles.hud().prompt).toMatch(/Stuck\? S \+ steer: back out · G: unhitch/);
    let seconds = Infinity;
    let worstDepth = 0;
    for (let i = 1; i <= 180; i += 1) {
      world.step(DT, -1, 1);
      worstDepth = Math.max(worstDepth, world.vehicles.debug.trailer?.()?.depth ?? 0);
      if (world.vehicles.debug.getState().z < 9.8 - 1.35) {
        seconds = i * DT;
        break;
      }
    }
    expect(seconds).toBeLessThan(3);
    expect(worstDepth).toBe(0);
    const tow = world.vehicles.towPose();
    expect(tow && inHouse(blocks, tow.trailer)).toBe(false);
    world.dispose();
  });
});

describe('hitching and unhitching', () => {
  it('unhitches with the key, leaves the trailer standing and hitches up again', async () => {
    const world = await createWorld([], 0, 0);
    const vehicles = world.vehicles;
    expect(vehicles.towPose()).toBeNull();
    expect(vehicles.toggleTrailer()).toBe(false);
    vehicles.placeRider(0, 0, 0);
    expect(vehicles.towPose()?.hitched).toBe(true);
    world.step(2, 0.6, 0);
    world.step(2, -1, 0);
    world.step(1, 0, 0);
    const parked = vehicles.towPose();
    if (!parked) throw new Error('no tow pose');
    expect(vehicles.toggleTrailer()).toBe(true);
    const loose = vehicles.towPose();
    expect(loose?.hitched).toBe(false);
    expect(loose?.speed).toBe(0);
    expect(vehicles.debug.trailer?.()?.hitched).toBe(false);
    world.step(3, 0.6, 0);
    const away = vehicles.debug.getState();
    expect(Math.hypot(away.x - parked.x, away.z - parked.z)).toBeGreaterThan(5);
    expect(vehicles.towPose()?.trailer).toEqual(loose?.trailer);
    expect(vehicles.toggleTrailer()).toBe(false);
    expect(vehicles.hud().prompt).toBeNull();
    world.dispose();
  });

  it('hitches a loose trailer to a scooter backed up to it', async () => {
    const world = await createWorld([], 0, 0);
    const vehicles = world.vehicles;
    vehicles.placeRider(0, 0, 0);
    world.step(0.5, 0, 0);
    expect(vehicles.toggleTrailer()).toBe(true);
    const loose = vehicles.towPose();
    if (!loose) throw new Error('no tow pose');
    world.step(2, 0.5, 0);
    world.step(2, 0, 0);
    expect(vehicles.hud().prompt).toBeNull();
    // Back up so the hitch stops 1.5 m short of the tongue, at an angle of 20 degrees.
    const heading = loose.heading + 0.35;
    const x = loose.x + Math.sin(heading) * 1.5;
    const z = loose.z + Math.cos(heading) * 1.5;
    expect(vehicles.debug.teleportTo(x, z, heading)).toBe(true);
    world.step(0.2, 0, 0);
    expect(vehicles.hud().prompt).toBe('G: hitch trailer');
    const resting = vehicles.towPose()?.trailer;
    expect(vehicles.toggleTrailer()).toBe(true);
    // No jump on the key: the trailer is pulled onto the hitch over the next frames.
    expect(vehicles.towPose()?.trailer).toEqual(resting);
    expect(vehicles.debug.trailer?.()?.pulling).toBe(true);
    let previous = vehicles.towPose()?.trailer;
    let worst = 0;
    for (let i = 0; i < Math.round(1.5 / DT); i += 1) {
      world.step(DT, 0, 0);
      const now = vehicles.towPose()?.trailer;
      if (now && previous) worst = Math.max(worst, poseGap(now, previous));
      previous = now;
    }
    expect(worst).toBeLessThanOrEqual(TRAILER.pullMaxMps * DT + 1e-6);
    expect(vehicles.debug.trailer?.()?.pulling).toBe(false);
    const tow = vehicles.towPose();
    expect(tow?.hitched).toBe(true);
    if (!tow) throw new Error('no tow pose');
    const hitch = hitchPoint(tow);
    const tongue = tonguePoint(tow.trailer);
    expect(Math.hypot(hitch.x - tongue.x, hitch.z - tongue.z)).toBeLessThan(1e-3);
    world.dispose();
  });

  it('stands as a solid body once unhitched: a scooter stops at it', async () => {
    const world = await createWorld([], 0, 0);
    const vehicles = world.vehicles;
    vehicles.placeRider(0, 0, 0);
    world.step(0.5, 0, 0);
    expect(vehicles.debug.trailer?.()?.solid).toBe(false);
    expect(vehicles.toggleTrailer()).toBe(true);
    expect(vehicles.debug.trailer?.()?.solid).toBe(true);
    const loose = vehicles.towPose();
    if (!loose) throw new Error('no tow pose');
    const box = trailerBox(loose.trailer);
    // Ride at the trailer from the side, 6 m away, aimed at the middle of the bed.
    const side = loose.trailer.yaw + Math.PI / 2;
    const x = box.x + Math.sin(side) * 6;
    const z = box.z + Math.cos(side) * 6;
    expect(vehicles.debug.teleportTo(x, z, side + Math.PI)).toBe(true);
    world.step(3, 0.5, 0);
    const scooter = vehicles.debug.getState();
    const across = (scooter.x - box.x) * Math.sin(side) + (scooter.z - box.z) * Math.cos(side);
    expect(across).toBeGreaterThan(box.halfWidthM + 0.3);
    expect(vehicles.towPose()?.trailer).toEqual(loose.trailer);
    world.dispose();
  });

  it('asks to back up when the scooter noses up to the loose trailer', async () => {
    const world = await createWorld([], 0, 0);
    const vehicles = world.vehicles;
    vehicles.placeRider(0, 0, 0);
    world.step(0.5, 0, 0);
    expect(vehicles.toggleTrailer()).toBe(true);
    const loose = vehicles.towPose();
    if (!loose) throw new Error('no tow pose');
    // Ride round and come back nose first along the drawbar.
    const tongue = tonguePoint(loose.trailer);
    const heading = loose.trailer.yaw + Math.PI;
    const x = tongue.x - Math.sin(heading) * 6;
    const z = tongue.z - Math.cos(heading) * 6;
    expect(vehicles.debug.teleportTo(x, z, heading)).toBe(true);
    world.step(0.2, 0, 0);
    expect(vehicles.hud().prompt).toBeNull();
    let asked = false;
    for (let i = 0; i < Math.round(4 / DT); i += 1) {
      world.step(DT, 0.4, 0);
      asked ||= vehicles.hud().prompt === 'Back up to the trailer to hitch it';
    }
    expect(asked).toBe(true);
    expect(vehicles.toggleTrailer()).toBe(false);
    const state = vehicles.debug.getState();
    const box = trailerBox(loose.trailer);
    expect(Math.hypot(state.x - box.x, state.z - box.z)).toBeGreaterThan(box.halfLengthM + 0.4);
    world.dispose();
  });

  it('shows the hitch hint while backing up into the loose trailer', async () => {
    const world = await createWorld([], 0, 0);
    const vehicles = world.vehicles;
    vehicles.placeRider(0, 0, 0);
    world.step(0.5, 0, 0);
    expect(vehicles.toggleTrailer()).toBe(true);
    world.step(2.5, 0.5, 0);
    world.step(1.5, 0, 0);
    expect(vehicles.hud().prompt).toBeNull();
    let firstHintM = -1;
    let missed = 0;
    for (let i = 0; i < Math.round(8 / DT); i += 1) {
      world.step(DT, -0.6, 0);
      const tow = vehicles.towPose();
      const scooter = vehicles.debug.getState();
      if (!tow) throw new Error('no tow pose');
      const tongue = tonguePoint(tow.trailer);
      const hitch = hitchPoint({ ...scooter, y: 0 });
      const gap = Math.hypot(hitch.x - tongue.x, hitch.z - tongue.z);
      const hint = vehicles.hud().prompt === 'G: hitch trailer';
      if (hint && firstHintM < 0) firstHintM = gap;
      if (gap < TRAILER.hitchReachM - 0.05 && !hint) missed += 1;
    }
    expect(firstHintM).toBeGreaterThan(TRAILER.hitchReachM - 0.2);
    expect(missed).toBe(0);
    // Pinned against the bed the hint stays, the stuck hint does not take its place.
    expect(vehicles.hud().prompt).toBe('G: hitch trailer');
    expect(vehicles.toggleTrailer()).toBe(true);
    world.dispose();
  });

  it('will not unhitch at speed', async () => {
    const world = await createWorld([], 0, 0);
    world.vehicles.placeRider(0, 0, 0);
    world.step(3, 1, 0);
    expect(Math.abs(world.vehicles.debug.getState().speed)).toBeGreaterThan(5);
    expect(world.vehicles.toggleTrailer()).toBe(false);
    expect(world.vehicles.towPose()?.hitched).toBe(true);
    world.dispose();
  });
});
