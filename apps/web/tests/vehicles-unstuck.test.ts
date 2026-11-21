import { Group, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { SCOOTER } from '../src/vehicles/config';
import { createScooterState, stepScooter } from '../src/vehicles/dynamics';
import { createScooter } from '../src/vehicles/scooter';
import type { Building } from '../src/world/format';
import { heightAt, isWalkable } from '../src/world/heightfield';
import { makeGrid } from './helpers';

const DT = 1 / 60;

beforeAll(async () => {
  await initRapier();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterAll(() => {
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

function makeScooter(buildings: Building[], x: number, z: number, heading: number) {
  const grid = makeGrid(41, 41, 8, 8, () => 5);
  const physics = createPhysicsWorld(grid, buildings);
  const env = {
    heightAt: (px: number, pz: number) => heightAt(grid, px, pz),
    isWalkable: (px: number, pz: number) => isWalkable(grid, px, pz),
  };
  const scooter = createScooter({ physics, grid, env, model, ignore: [] }, x, z, heading);
  scooter.mounted = true;
  return {
    scooter,
    run(seconds: number, throttle: number, steer: number): void {
      for (let i = 0; i < Math.round(seconds / DT); i += 1) {
        scooter.drive(DT, { throttle, steer, boost: false });
        physics.step(DT);
      }
    },
    /** Hold the controls until clear() holds; seconds it took, or Infinity after limitS. */
    until(clear: () => boolean, limitS: number, throttle: number, steer: number): number {
      for (let i = 1; i <= Math.round(limitS / DT); i += 1) {
        scooter.drive(DT, { throttle, steer, boost: false });
        physics.step(DT);
        if (clear()) return i * DT;
      }
      return Infinity;
    },
    dispose(): void {
      scooter.dispose();
      physics.dispose();
    },
  };
}

/** Clearance the centre needs so that neither nose nor tail can touch a wall, metres. */
const CLEAR_M = SCOOTER.collision.noseM + 0.4;

describe('scooter nose against a facade', () => {
  for (const angleDeg of [0, 10, 20, 30]) {
    for (const steer of [-1, 1]) {
      it(`backs out within 3 s from a frontal hit at ${angleDeg} deg, steer ${steer}`, () => {
        const heading = (angleDeg * Math.PI) / 180;
        const test = makeScooter([box(1, -30, 15, 30, 25)], 0, 12, heading);
        test.run(2, 1, 0);
        const pinned = { ...test.scooter.state };
        expect(Math.abs(pinned.speed)).toBeLessThan(0.5);
        expect(15 - pinned.z).toBeLessThan(CLEAR_M);
        expect(test.scooter.blockedS).toBeGreaterThan(0.5);
        const free = () => 15 - test.scooter.state.z > CLEAR_M;
        const seconds = test.until(free, 3, -1, steer);
        expect(seconds, JSON.stringify({ pinned, now: test.scooter.state })).toBeLessThan(3);
        expect(test.scooter.blockedS).toBe(0);
        test.dispose();
      });
    }
  }

  for (const steer of [-1, 1]) {
    it(`backs out of a corner within 3 s, steer ${steer}`, () => {
      // Facade ahead (z > 15) and a side wall (x > 2): nose pinned in the inner corner.
      const test = makeScooter(
        [box(1, -30, 15, 30, 25), box(2, 2, -10, 12, 15)],
        0.2,
        12,
        Math.PI / 4,
      );
      test.run(3, 1, 0);
      const pinned = { ...test.scooter.state };
      expect(Math.abs(pinned.speed)).toBeLessThan(0.5);
      // Free: clear of the facade and rolling, even if it brushes along the side wall.
      const free = () => 15 - test.scooter.state.z > CLEAR_M && test.scooter.blockedS === 0;
      const seconds = test.until(free, 3, -1, steer);
      expect(seconds, JSON.stringify({ pinned, now: test.scooter.state })).toBeLessThan(3);
      test.dispose();
    });
  }

  it('pivots out under reverse when the tail is held too', () => {
    // Narrow slot: wall ahead and wall behind, 2.6 m apart; reversing alone cannot free it.
    const walls = [box(1, -30, 15, 30, 25), box(2, -30, 2.4, 30, 12.4)];
    const test = makeScooter(walls, 0, 13.7, 0);
    test.run(1, 1, 0);
    const start = test.scooter.state.heading;
    test.run(3, -1, 1);
    const turned = Math.abs(test.scooter.state.heading - start);
    expect(turned).toBeGreaterThan(0.5);
    test.dispose();
  });
});

describe('scooter glancing off a facade', () => {
  it('slides along the wall and turns parallel instead of stopping', () => {
    const heading = (60 * Math.PI) / 180;
    const test = makeScooter([box(1, -60, 15, 60, 25)], -20, 11, heading);
    let slowest = Infinity;
    let touched = false;
    for (let i = 0; i < 60 * 3; i += 1) {
      test.run(DT, 1, 0);
      const state = test.scooter.state;
      if (15 - state.z < SCOOTER.collision.noseM + 0.2) touched = true;
      if (touched) slowest = Math.min(slowest, state.speed);
    }
    expect(touched).toBe(true);
    expect(slowest).toBeGreaterThan(2);
    const state = test.scooter.state;
    expect(Math.abs(state.heading - Math.PI / 2)).toBeLessThan(0.35);
    expect(state.z).toBeLessThan(15 - 0.4);
    test.dispose();
  });
});

describe('backing up a steep lane', () => {
  // 20 degrees, as in the steep lanes above the Old Town; +z runs downhill.
  const grade = Math.tan((20 * Math.PI) / 180);
  const env = { heightAt: (_x: number, z: number) => -z * grade, isWalkable: () => true };

  it('reverses up a slope it climbs forwards', () => {
    let up = createScooterState(env, 0, 0, Math.PI);
    let back = createScooterState(env, 0, 0, 0);
    for (let i = 0; i < 60 * 3; i += 1) {
      up = stepScooter(up, { throttle: 1, steer: 0, boost: false }, DT, env);
      back = stepScooter(back, { throttle: -1, steer: 0, boost: false }, DT, env);
    }
    expect(up.z).toBeLessThan(-1);
    expect(back.z).toBeLessThan(-1);
  });

  it('asks for boost when the slope holds the scooter', () => {
    const steep = Math.tan((26 * Math.PI) / 180);
    const grid = makeGrid(41, 41, 8, 8, (_x, z) => 40 - z * steep);
    const physics = createPhysicsWorld(grid, []);
    const lane = {
      heightAt: (px: number, pz: number) => heightAt(grid, px, pz),
      isWalkable: () => true,
    };
    const scooter = createScooter({ physics, grid, env: lane, model, ignore: [] }, 0, 20, Math.PI);
    for (let i = 0; i < 60 * 2; i += 1) {
      scooter.drive(DT, { throttle: 1, steer: 0, boost: false });
      physics.step(DT);
    }
    expect(scooter.stalledS).toBeGreaterThan(1);
    expect(scooter.blockedS).toBe(0);
    for (let i = 0; i < 60 * 2; i += 1) {
      scooter.drive(DT, { throttle: 1, steer: 0, boost: true });
      physics.step(DT);
    }
    expect(scooter.state.z).toBeLessThan(19);
    expect(scooter.stalledS).toBe(0);
    scooter.dispose();
    physics.dispose();
  });
});

describe('scooter meeting a post', () => {
  it('slips round a post a little off its line instead of sticking to it', () => {
    // A 0.3 m post 0.2 m right of the line (right of +z is -x).
    const test = makeScooter([box(1, -0.35, 10, -0.05, 10.3)], 0, 0, 0);
    let held = 0;
    for (let i = 0; i < 60 * 4; i += 1) {
      test.run(DT, 0.6, 0);
      if (test.scooter.blockedS > 0.5) held += 1;
    }
    expect(test.scooter.state.z).toBeGreaterThan(14);
    expect(held).toBe(0);
    test.dispose();
  });

  it('stops square in front of a wall', () => {
    const test = makeScooter([box(1, -10, 10, 10, 12)], 0, 0, 0);
    test.run(4, 0.6, 0);
    expect(test.scooter.state.x).toBeCloseTo(0, 6);
    expect(test.scooter.state.z).toBeLessThan(10 - SCOOTER.collision.noseM + 0.05);
    expect(test.scooter.blockedS).toBeGreaterThan(1);
    test.dispose();
  });
});

describe('slipping round a post the way the rider steers', () => {
  for (const steer of [-1, 1]) {
    it(`goes round a post on its line to the ${steer < 0 ? 'left' : 'right'}`, () => {
      // Post dead ahead; the rider holds a little steer to pick the side.
      const test = makeScooter([box(1, -0.15, 10, 0.15, 10.3)], 0, 0, 0);
      for (let i = 0; i < 60 * 4; i += 1) {
        test.run(DT, 0.6, test.scooter.state.z < 8.5 ? 0 : steer * 0.3);
      }
      const { x, z } = test.scooter.state;
      expect(z).toBeGreaterThan(11);
      // Left of +z is +x: steering left (negative) ends on the +x side.
      expect(Math.sign(x)).toBe(-steer);
      test.dispose();
    });
  }
});
