/**
 * The delivery run, tested through its own rules: no DOM, no clock, a seeded generator. The
 * cases here are the ones a player would hit: a clean run, a run that arrives late, a run that
 * doubles back, and the one that matters most — a run that skips a stop and must not become a
 * dead end.
 */
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/util/random';
import {
  abandonRun,
  clockLeftS,
  customerInReach,
  type DeliveryJob,
  latePayFactor,
  payFor,
  REACH_M,
  type RunGround,
  type RunInput,
  type RunState,
  startRun,
  stepRun,
} from '../src/minigames/delivery';

/** Flat ground: the simplest world, so speed is the only thing under test. */
const FLAT: RunGround = { heightAt: () => 0 };

/** A hill that rises 10 % from the start, for the grade test. */
const HILL: RunGround = { heightAt: (d: number) => d * 0.1 };

const IDLE: RunInput = { throttle: 0, brake: 0, steer: 0, hop: false, plant: false };
const FULL: RunInput = { throttle: 1, brake: 0, steer: 0, hop: false, plant: false };
const PLANT: RunInput = { throttle: 0, brake: 0, steer: 0, hop: false, plant: true };

function job(overrides: Partial<DeliveryJob> = {}): DeliveryJob {
  return {
    id: 'w1-test',
    clockS: 120,
    topSpeedMps: 10,
    gripMps: 0.9,
    customers: [
      { id: 'a', atM: 100, patienceS: 20, pay: 50, lineKey: 'a.line' },
      { id: 'b', atM: 300, patienceS: 45, pay: 80, lineKey: 'b.line' },
    ],
    ...overrides,
  };
}

/** Ride with full throttle until the given distance, or give up after a sane number of steps. */
function rideTo(state: RunState, j: DeliveryJob, targetM: number, ground = FLAT): RunState {
  const rng = createRng(7);
  let guard = 0;
  while (state.s < targetM && state.end === null && guard < 100000) {
    stepRun(state, j, FULL, 1 / 60, ground, rng);
    guard += 1;
  }
  return state;
}

describe('latePayFactor', () => {
  it('pays in full up to the patience, then fades out by 90 s', () => {
    expect(latePayFactor(0)).toBe(1);
    expect(latePayFactor(-5)).toBe(1);
    expect(latePayFactor(30)).toBe(0.5);
    expect(latePayFactor(45)).toBe(0.375);
    expect(latePayFactor(90)).toBe(0);
    expect(latePayFactor(500)).toBe(0);
  });

  it('never goes negative', () => {
    for (const late of [0, 1, 30, 89, 90, 91, 1000]) {
      expect(latePayFactor(late)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('payFor', () => {
  it('rounds to the money unit and keeps the full pay when on time', () => {
    const c = { id: 'x', atM: 0, patienceS: 0, pay: 37, lineKey: 'x' };
    expect(payFor(c, 0)).toBe(37);
    expect(Number.isInteger(payFor(c, 12))).toBe(true);
  });
});

describe('the ride', () => {
  it('accelerates from a standstill and moves', () => {
    const j = job();
    const state = startRun(j, 2);
    const rng = createRng(1);
    stepRun(state, j, FULL, 1 / 60, FLAT, rng);
    expect(state.v).toBeGreaterThan(0);
    expect(state.s).toBeGreaterThan(0);
  });

  it('crests slower on a hill than on the flat', () => {
    const j = job();
    const flat = rideTo(startRun(j, 2), j, 400, FLAT);
    const hill = rideTo(startRun(j, 2), j, 400, HILL);
    expect(flat.v).toBeGreaterThan(hill.v);
  });

  it('does not exceed the top speed', () => {
    const j = job();
    const state = rideTo(startRun(j, 2), j, 300, FLAT);
    expect(state.v).toBeLessThanOrEqual(j.topSpeedMps + 1e-9);
  });

  it('a hop stalls the ride but not the clock', () => {
    const j = job();
    const state = startRun(j, 2);
    const rng = createRng(2);
    rideTo(state, j, 50);
    const sBefore = state.s;
    stepRun(state, j, { ...FULL, hop: true }, 1 / 60, FLAT, rng);
    expect(state.s).toBe(sBefore);
    expect(state.hopS).toBeGreaterThan(0);
    const tBefore = state.t;
    stepRun(state, j, IDLE, 0.1, FLAT, rng);
    expect(state.t).toBeGreaterThan(tBefore);
  });
});

describe('reaching a customer', () => {
  it('serves the rider standing at the customer they reached', () => {
    const j = job();
    const state = rideTo(startRun(j, 2), j, 100);
    expect(customerInReach(state, j)?.id).toBe('a');
    const rng = createRng(3);
    stepRun(state, j, PLANT, 1 / 60, FLAT, rng);
    expect(state.customers[0].done).toBe(true);
    expect(state.load).toBe(1);
    expect(state.paidTotal).toBe(50);
  });

  it('is out of reach beyond the hand-over distance', () => {
    const j = job();
    const state = startRun(j, 2);
    state.s = 100 + REACH_M + 5;
    expect(customerInReach(state, j)).toBeNull();
  });

  it('does not become a dead end when the first stop is skipped', () => {
    // The bug this test exists for: an order-enforcing run cannot serve anyone once it has
    // passed the first customer without delivering.
    const j = job();
    const state = rideTo(startRun(j, 2), j, 300);
    expect(state.customers[0].done).toBe(false);
    expect(customerInReach(state, j)?.id).toBe('b');
    const rng = createRng(4);
    stepRun(state, j, PLANT, 1 / 60, FLAT, rng);
    expect(state.customers[1].done).toBe(true);
    expect(state.paidTotal).toBe(80);
  });

  it('is late and paid less once the patience is gone', () => {
    const j = job({ customers: [{ id: 'a', atM: 50, patienceS: 1, pay: 90, lineKey: 'a' }] });
    const state = rideTo(startRun(j, 1), j, 50);
    expect(state.t).toBeGreaterThan(1);
    const rng = createRng(5);
    stepRun(state, j, PLANT, 1 / 60, FLAT, rng);
    expect(state.customers[0].lateByS).toBeGreaterThan(0);
    expect(state.paidTotal).toBeLessThan(90);
    expect(state.paidTotal).toBeGreaterThan(0);
  });
});

describe('ending', () => {
  it('expires during a hop and rejects handovers with an empty trailer', () => {
    const j = job({ clockS: 1 });
    const state = startRun(j, 0);
    state.s = j.customers[0].atM;
    stepRun(state, j, PLANT, 0.5, FLAT, createRng(1));
    expect(state.customers[0].done).toBe(false);
    state.hopS = 0.3;
    stepRun(state, j, PLANT, 0.5, FLAT, createRng(1));
    expect(state.end).toBe('late');
    expect(state.paidTotal).toBe(0);
  });

  it('ends delivered when every customer is served', () => {
    const j = job({ customers: [{ id: 'a', atM: 20, patienceS: 60, pay: 10, lineKey: 'a' }] });
    const state = rideTo(startRun(j, 1), j, 20);
    const rng = createRng(6);
    stepRun(state, j, PLANT, 1 / 60, FLAT, rng);
    expect(state.end).toBe('delivered');
    expect(state.events.at(-1)).toMatchObject({ kind: 'end', end: 'delivered', paid: 10 });
  });

  it('ends late, not failed, when the clock runs out', () => {
    const j = job({ clockS: 2 });
    const state = rideTo(startRun(j, 2), j, 999);
    expect(state.end).toBe('late');
    expect(state.events.some((e) => e.kind === 'missed')).toBe(true);
  });

  it('can be abandoned and then does nothing more', () => {
    const j = job();
    const state = startRun(j, 2);
    abandonRun(state);
    expect(state.end).toBe('abandoned');
    const sBefore = state.s;
    stepRun(state, j, FULL, 1, FLAT, createRng(8));
    expect(state.s).toBe(sBefore);
  });

  it('has a clock that only counts down', () => {
    const j = job();
    const state = startRun(j, 2);
    const first = clockLeftS(state, j);
    rideTo(state, j, 40);
    expect(first).toBe(120);
    expect(clockLeftS(state, j)).toBeLessThan(first);
  });
});
