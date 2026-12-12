import { describe, expect, it } from 'vitest';
import { SCOOTER } from '../src/vehicles/config';
import {
  createScooterState,
  maxSteerAngle,
  stepScooter,
  topSpeed,
  type ScooterEnv,
  type ScooterInput,
  type ScooterState,
} from '../src/vehicles/dynamics';
import { traceBitcoinBody, traceBitcoinCounters, type PathSink } from '../src/vehicles/logo';
import { createRoadIndex } from '../src/vehicles/roadIndex';
import { connectedComponents, partitionTriangles } from '../src/vehicles/split';
import { createRandom } from './helpers';

const DT = 1 / 60;
const FLAT: ScooterEnv = { heightAt: () => 0, isWalkable: () => true };
const IDLE: ScooterInput = { throttle: 0, steer: 0, boost: false };
const GAS: ScooterInput = { throttle: 1, steer: 0, boost: false };

/** Plane rising towards +z with the given grade. */
function slope(grade: number): ScooterEnv {
  return { heightAt: (_x, z) => z * grade, isWalkable: () => true };
}

function run(
  state: ScooterState,
  input: ScooterInput,
  seconds: number,
  env: ScooterEnv = FLAT,
): ScooterState {
  let current = state;
  for (let i = 0; i < Math.round(seconds / DT); i += 1) {
    current = stepScooter(current, input, DT, env);
  }
  return current;
}

describe('stepScooter speed', () => {
  it('accelerates smoothly up to the limit and never beyond', () => {
    let state = createScooterState(FLAT, 0, 0);
    let previous = 0;
    let largestJump = 0;
    for (let i = 0; i < 20 * 60; i += 1) {
      state = stepScooter(state, GAS, DT, FLAT);
      expect(state.speed).toBeLessThanOrEqual(SCOOTER.drive.maxSpeedMps + 1e-9);
      expect(state.speed).toBeGreaterThanOrEqual(previous - 1e-9);
      largestJump = Math.max(largestJump, state.speed - previous);
      previous = state.speed;
    }
    expect(state.speed).toBeGreaterThan(SCOOTER.drive.maxSpeedMps * 0.99);
    expect(largestJump).toBeLessThan(SCOOTER.drive.accelMps2 * DT * 1.01);
    expect(run(createScooterState(FLAT, 0, 0), GAS, 2).speed).toBeGreaterThan(8);
  });

  it('goes faster with boost: about 16 and 22 m/s', () => {
    const normal = run(createScooterState(FLAT, 0, 0), GAS, 20);
    const boosted = run(createScooterState(FLAT, 0, 0), { ...GAS, boost: true }, 20);
    expect(normal.speed).toBeCloseTo(16, 0);
    expect(boosted.speed).toBeCloseTo(22, 0);
    expect(boosted.speed).toBeLessThanOrEqual(SCOOTER.drive.boostSpeedMps + 1e-9);
    expect(topSpeed(false)).toBe(16);
    expect(topSpeed(true)).toBe(22);
  });

  it('brakes to a stop and then reverses slowly', () => {
    const fast = run(createScooterState(FLAT, 0, 0), GAS, 20);
    const braking = run(fast, { ...IDLE, throttle: -1 }, 0.5);
    expect(braking.speed).toBeLessThan(fast.speed - 4);
    expect(braking.speed).toBeGreaterThan(0);
    const stopped = run(fast, { ...IDLE, throttle: -1 }, 1.5);
    expect(Math.abs(stopped.speed)).toBeLessThan(0.5);
    const reversing = run(fast, { ...IDLE, throttle: -1 }, 8);
    expect(reversing.speed).toBeLessThan(-1);
    expect(reversing.speed).toBeGreaterThanOrEqual(-SCOOTER.drive.reverseSpeedMps - 1e-9);
  });

  it('coasts to a halt without throttle and stays put', () => {
    const fast = run(createScooterState(FLAT, 0, 0), GAS, 20);
    const coasting = run(fast, IDLE, 2);
    expect(coasting.speed).toBeLessThan(fast.speed);
    expect(coasting.speed).toBeGreaterThan(fast.speed - SCOOTER.drive.brakeMps2 * 2);
    const rest = run(fast, IDLE, 30);
    expect(rest.speed).toBe(0);
    const later = run(rest, IDLE, 5);
    expect(later.x).toBe(rest.x);
    expect(later.z).toBe(rest.z);
  });

  it('is slower uphill and faster downhill, and does not roll back', () => {
    const level = run(createScooterState(FLAT, 0, 0), GAS, 20).speed;
    const up = run(createScooterState(slope(0.15), 0, 0), GAS, 20, slope(0.15));
    const down = run(createScooterState(slope(-0.15), 0, 0), GAS, 20, slope(-0.15));
    expect(up.speed).toBeLessThan(level - 0.5);
    expect(down.speed).toBeGreaterThan(level + 0.2);
    expect(down.speed).toBeLessThan(level * 1.1);
    expect(up.pitch).toBeGreaterThan(0.1);
    expect(down.pitch).toBeLessThan(-0.1);
    expect(up.y).toBeCloseTo(up.z * 0.15, 6);
    const parked = run(createScooterState(slope(0.3), 0, 0), IDLE, 5, slope(0.3));
    expect(parked.speed).toBe(0);
    expect(parked.z).toBe(0);
    const wall = run(createScooterState(slope(3), 0, 0), GAS, 5, slope(3));
    expect(wall.speed).toBe(0);
    expect(wall.z).toBe(0);
  });

  it('keeps to the limits on a steep descent: forwards, boosted and in reverse', () => {
    const steep = slope(-0.23);
    const normal = run(createScooterState(steep, 0, 0), GAS, 20, steep);
    const boosted = run(createScooterState(steep, 0, 0), { ...GAS, boost: true }, 20, steep);
    expect(normal.speed).toBeLessThan(SCOOTER.drive.maxSpeedMps * 1.1);
    expect(boosted.speed).toBeLessThan(SCOOTER.drive.boostSpeedMps * 1.1);
    const rising = slope(0.23);
    const back = run(createScooterState(rising, 0, 0), { ...IDLE, throttle: -1 }, 10, rising);
    expect(back.speed).toBeLessThan(-SCOOTER.drive.reverseSpeedMps * 0.9);
    expect(back.speed).toBeGreaterThan(-SCOOTER.drive.reverseSpeedMps * 1.35);
    const dropping = run(boosted, GAS, 6, steep);
    expect(dropping.speed).toBeLessThan(SCOOTER.drive.maxSpeedMps * 1.1);
    expect(dropping.speed).toBeLessThan(boosted.speed);
  });

  it('coasts to a halt on a steep descent as well and then holds', () => {
    const steep = slope(-0.23);
    const fast = run(createScooterState(steep, 0, 0), GAS, 10, steep);
    expect(fast.speed).toBeGreaterThan(12);
    let state = fast;
    let previous = fast.speed;
    for (let i = 0; i < 60 * 40 && state.speed > 0; i += 1) {
      state = stepScooter(state, IDLE, DT, steep);
      expect(state.speed).toBeLessThan(previous);
      previous = state.speed;
    }
    expect(state.speed).toBe(0);
    const later = run(state, IDLE, 5, steep);
    expect(later.z).toBe(state.z);
  });

  it('is slower away from roads', () => {
    const grass: ScooterEnv = { ...FLAT, isRoad: () => false };
    const offRoad = run(createScooterState(grass, 0, 0), GAS, 20, grass);
    expect(offRoad.speed).toBeCloseTo(16 * SCOOTER.drive.offRoadSpeedFactor, 0);
    const fast = run(createScooterState(FLAT, 0, 0), GAS, 20);
    const leaving = run(fast, GAS, 3, grass);
    expect(leaving.speed).toBeLessThan(fast.speed - 4);
    expect(leaving.speed).toBeGreaterThan(0);
  });
});

describe('stepScooter steering', () => {
  it('allows less steering angle the faster it goes', () => {
    const speeds = [0, 2, 4, 8, 12, 16, 22];
    const angles = speeds.map((speed) => maxSteerAngle(speed));
    expect(angles[0]).toBe(SCOOTER.drive.steerMaxRad);
    for (let i = 1; i < angles.length; i += 1) {
      expect(angles[i]).toBeLessThanOrEqual(angles[i - 1]);
    }
    expect(angles[5]).toBeLessThan(angles[0] / 5);
    expect(maxSteerAngle(-8)).toBe(maxSteerAngle(8));

    const slow = run({ ...createScooterState(FLAT, 0, 0), speed: 3 }, { ...GAS, steer: 1 }, 0.3);
    const fast = run({ ...createScooterState(FLAT, 0, 0), speed: 16 }, { ...GAS, steer: 1 }, 0.3);
    expect(Math.abs(fast.steer)).toBeLessThan(Math.abs(slow.steer));
  });

  it('turns right for positive steer, left for negative, and leans into the curve', () => {
    const start = { ...createScooterState(FLAT, 0, 0), speed: 8 };
    const right = run(start, { ...GAS, steer: 1 }, 1);
    const left = run(start, { ...GAS, steer: -1 }, 1);
    expect(right.heading).toBeLessThan(-0.2);
    expect(left.heading).toBeGreaterThan(0.2);
    expect(right.x).toBeLessThan(-0.5);
    expect(left.x).toBeGreaterThan(0.5);
    expect(right.lean).toBeGreaterThan(0.1);
    expect(left.lean).toBeLessThan(-0.1);
    expect(left.heading).toBeCloseTo(-right.heading, 9);
    expect(Math.abs(right.lean)).toBeLessThanOrEqual(SCOOTER.drive.leanMaxRad);
    const straight = run(right, GAS, 3);
    expect(Math.abs(straight.lean)).toBeLessThan(0.01);
    expect(Math.abs(straight.steer)).toBeLessThan(0.001);
  });

  it('does not turn while standing', () => {
    const turned = run(createScooterState(FLAT, 0, 0), { ...IDLE, steer: 1 }, 2);
    expect(turned.heading).toBe(0);
    expect(turned.x).toBe(0);
  });
});

describe('stepScooter limits', () => {
  /** Land for z below 50, sea beyond. */
  const coast: ScooterEnv = { heightAt: () => 0, isWalkable: (_x, z) => z < 50 };

  it('stops in front of the sea and can back away', () => {
    let state = createScooterState(coast, 0, 0);
    for (let i = 0; i < 30 * 60; i += 1) {
      state = stepScooter(state, { ...GAS, boost: true }, DT, coast);
      expect(coast.isWalkable(state.x, state.z)).toBe(true);
    }
    expect(state.speed).toBe(0);
    expect(state.z).toBeGreaterThan(40);
    expect(state.z).toBeLessThan(50);
    const back = run(state, { ...IDLE, throttle: -1 }, 2, coast);
    expect(back.z).toBeLessThan(state.z - 1);
  });

  it('turns away from the sea under throttle and drives off again', () => {
    let state = run(createScooterState(coast, 0, 0), { ...GAS, boost: true }, 30, coast);
    expect(state.speed).toBe(0);
    const held = { x: state.x, z: state.z };
    const idle = run(state, { ...IDLE, steer: 1 }, 2, coast);
    expect(idle.heading).toBe(state.heading);
    let steps = 0;
    while (Math.abs(state.heading) < Math.PI * 0.75 && steps < 60 * 8) {
      state = stepScooter(state, { ...GAS, steer: 1 }, DT, coast);
      expect(coast.isWalkable(state.x, state.z)).toBe(true);
      steps += 1;
    }
    expect(steps).toBeLessThan(60 * 6);
    state = run(state, GAS, 3, coast);
    expect(state.z).toBeLessThan(held.z - 5);
    expect(state.speed).toBeGreaterThan(SCOOTER.drive.shoreCreepMps);
  });

  it('turns on the spot in front of a slope it cannot climb', () => {
    const wall = slope(3);
    const held = run(createScooterState(wall, 0, 0), { ...GAS, steer: 1 }, 1, wall);
    expect(Math.abs(held.z)).toBeLessThan(0.05);
    expect(held.heading).toBeLessThan(-0.3);
    const free = run(held, { ...GAS, steer: 1 }, 4, wall);
    expect(Math.hypot(free.x, free.z)).toBeGreaterThan(1);
    const idle = run(createScooterState(wall, 0, 0), { ...IDLE, steer: 1 }, 2, wall);
    expect(idle.heading).toBe(0);
  });

  it('never enters water even when pushed in at speed', () => {
    let state: ScooterState = { ...createScooterState(coast, 0, 49.9), speed: 22 };
    for (let i = 0; i < 120; i += 1) {
      state = stepScooter(state, GAS, DT, coast);
      expect(coast.isWalkable(state.x, state.z)).toBe(true);
    }
    expect(state.speed).toBe(0);
  });

  it('produces no NaN for wild input', () => {
    const random = createRandom(21);
    const wild = [NaN, Infinity, -Infinity, 1e9, -1e9, 0, 1, -1, 0.5];
    const bumpy: ScooterEnv = {
      heightAt: (x, z) => Math.sin(x * 0.3) * 4 + Math.cos(z * 0.2) * 6,
      isWalkable: (x, z) => Math.hypot(x, z) < 300,
      isRoad: (x) => Math.floor(x / 10) % 2 === 0,
    };
    let state = createScooterState(bumpy, 0, 0);
    for (let i = 0; i < 5000; i += 1) {
      const input: ScooterInput = {
        throttle: wild[Math.floor(random() * wild.length)],
        steer: wild[Math.floor(random() * wild.length)],
        boost: random() < 0.5,
      };
      const dt = [DT, 0, -1, NaN, 5, 1e-6, Infinity][Math.floor(random() * 7)];
      state = stepScooter(state, input, dt, bumpy);
      for (const value of Object.values(state)) expect(Number.isFinite(value)).toBe(true);
      expect(Math.abs(state.speed)).toBeLessThanOrEqual(SCOOTER.drive.boostSpeedMps * 1.3);
      expect(Math.abs(state.heading)).toBeLessThanOrEqual(Math.PI + 1e-9);
    }
    const broken: ScooterEnv = { heightAt: () => NaN, isWalkable: () => true };
    const kept = stepScooter({ ...createScooterState(FLAT, 1, 2), speed: 5 }, GAS, DT, broken);
    expect(kept.x).toBe(1);
    expect(kept.speed).toBe(0);
  });

  it('is deterministic and leaves its arguments alone', () => {
    const drive = (): ScooterState => {
      const random = createRandom(7);
      let state = createScooterState(FLAT, 3, -4, 0.5);
      for (let i = 0; i < 2000; i += 1) {
        const input = {
          throttle: random() * 2 - 1,
          steer: random() * 2 - 1,
          boost: random() < 0.3,
        };
        state = stepScooter(state, input, DT, slope(0.05));
      }
      return state;
    };
    expect(drive()).toEqual(drive());
    const start = Object.freeze({ ...createScooterState(FLAT, 0, 0), speed: 5 });
    const input = Object.freeze({ ...GAS, steer: 0.5 });
    const next = stepScooter(start, input, DT, FLAT);
    expect(next).not.toBe(start);
    expect(start.speed).toBe(5);
    expect(stepScooter(start, input, 0, FLAT)).toEqual(start);
  });
});

describe('road index', () => {
  const index = createRoadIndex([
    { width_m: 6, points: [[0, 0], [100, 0]] },
    { width_m: 4, points: [[50, 0], [50, 80]] },
    { width_m: 8, tunnel: true, points: [[0, 200], [100, 200]] },
  ]);

  it('knows what is road', () => {
    expect(index.isRoad(40, 2.9)).toBe(true);
    expect(index.isRoad(40, 3.1)).toBe(false);
    expect(index.isRoad(40, 3.1, 1)).toBe(true);
    expect(index.isRoad(51.9, 60)).toBe(true);
    expect(index.isRoad(50, 200)).toBe(false);
    expect(index.isRoad(NaN, 0)).toBe(false);
  });

  it('finds the nearest centre line point with its direction', () => {
    const east = index.nearest(20, 10, 50);
    expect(east).toMatchObject({ x: 20, z: 0, halfWidth: 3, distance: 10 });
    expect(east?.heading).toBeCloseTo(Math.PI / 2, 9);
    const south = index.nearest(60, 40, 50);
    expect(south).toMatchObject({ x: 50, z: 40, halfWidth: 2 });
    expect(south?.heading).toBeCloseTo(0, 9);
    expect(index.nearest(20, 10, 5)).toBeNull();
    expect(index.nearest(-30, 0, 100)).toMatchObject({ x: 0, z: 0 });
  });
});

describe('mesh splitting', () => {
  /** Two separate quads: one at x 0..1, one at x 5..6 with duplicated corner vertices. */
  const positions = [
    ...[0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
    ...[5, 0, 0, 6, 0, 0, 6, 1, 0, 5, 0, 0, 6, 1, 0, 5, 1, 0],
    ...[5, 1, 0, 6, 1, 0, 6, 2, 0],
  ];
  const index = [0, 1, 2, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  it('finds connected components across duplicated vertices', () => {
    const components = connectedComponents(positions, index);
    expect(components.sizes).toEqual([3, 2]);
    expect([...components.ofTriangle]).toEqual([1, 1, 0, 0, 0]);
  });

  it('sorts triangles into parts and keeps every triangle once', () => {
    const parts = partitionTriangles(positions, index, ['low', 'high'] as const, (_t, _c, centre) =>
      centre[1] > 1 ? 'high' : 'low',
    );
    expect(parts.high).toEqual([10, 11, 12]);
    expect(parts.low.length + parts.high.length).toBe(index.length);
  });
});

describe('Bitcoin sign path', () => {
  function record(): { sink: PathSink; points: [number, number][]; calls: string[] } {
    const points: [number, number][] = [];
    const calls: string[] = [];
    const sink: PathSink = {
      beginPath: () => calls.push('begin'),
      moveTo: (x, y) => points.push([x, y]),
      lineTo: (x, y) => points.push([x, y]),
      arc: (x, y, radius) => {
        calls.push('arc');
        points.push([x + radius, y], [x, y - radius], [x, y + radius]);
      },
      rect: (x, y, width, height) => {
        calls.push('rect');
        points.push([x, y], [x + width, y + height]);
      },
      closePath: () => calls.push('close'),
    };
    return { sink, points, calls };
  }

  it('has two bowls, two serifs and four strokes inside the unit box', () => {
    const body = record();
    traceBitcoinBody(body.sink);
    expect(body.calls.filter((call) => call === 'arc')).toHaveLength(2);
    expect(body.calls.filter((call) => call === 'rect')).toHaveLength(6);
    for (const [x, y] of body.points) {
      expect(Math.abs(x)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(y)).toBeLessThanOrEqual(0.5);
    }
    const ys = body.points.map((point) => point[1]);
    expect(Math.min(...ys)).toBe(-0.5);
    expect(Math.max(...ys)).toBe(0.5);
  });

  it('has two counters inside the bowls', () => {
    const counters = record();
    traceBitcoinCounters(counters.sink);
    expect(counters.calls.filter((call) => call === 'arc')).toHaveLength(2);
    for (const [x, y] of counters.points) {
      expect(x).toBeGreaterThanOrEqual(-0.06);
      expect(x).toBeLessThanOrEqual(0.19 + 1e-9);
      expect(Math.abs(y)).toBeLessThanOrEqual(0.25 + 1e-9);
    }
  });
});
