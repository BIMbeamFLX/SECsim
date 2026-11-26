import { describe, expect, it } from 'vitest';
import {
  createSightState,
  LABEL_SIGHT,
  pickSightTests,
  SIGHT_TESTS_PER_FRAME,
  type SightState,
  stepSight,
} from '../src/render/sight';

const DT = 1 / 60;

/** Run readings through a state, one per frame; returns the opacity after each frame. */
function run(state: SightState, readings: (boolean | null)[]): number[] {
  return readings.map((blocked) => stepSight(state, blocked, DT));
}

describe('stepSight', () => {
  it('starts hidden, so nothing flashes through a wall on the first frame', () => {
    const state = createSightState();
    expect(state.opacity).toBe(0);
    expect(stepSight(state, true, DT)).toBe(0);
    expect(run(state, Array(600).fill(true)).every((opacity) => opacity === 0)).toBe(true);
  });

  it('shows a label in view after the show delay and fades it in', () => {
    const state = createSightState();
    const frames = Math.ceil(LABEL_SIGHT.showAfterS / DT);
    const before = run(state, Array(frames - 2).fill(false));
    expect(before.every((opacity) => opacity === 0)).toBe(true);
    const after = run(state, Array(60).fill(false));
    expect(after.at(-1)).toBe(1);
    for (let i = 1; i < after.length; i += 1) expect(after[i]).toBeGreaterThanOrEqual(after[i - 1]);
  });

  it('hides a label behind a wall whole: opacity falls to zero and stays there', () => {
    const state = createSightState(true);
    const opacities = run(state, Array(120).fill(true));
    expect(opacities.at(-1)).toBe(0);
    expect(state.shown).toBe(false);
    const gone = Math.ceil((LABEL_SIGHT.hideAfterS + LABEL_SIGHT.fadeS) / DT) + 2;
    expect(opacities[gone]).toBe(0);
  });

  it('does not flicker at an edge: alternating readings never flip the decision', () => {
    for (const start of [true, false]) {
      const state = createSightState(start);
      const flicker = Array.from({ length: 600 }, (_, i) => Math.floor(i / 3) % 2 === 0);
      const opacities = run(state, flicker);
      expect(state.shown).toBe(start);
      expect(opacities.every((opacity) => opacity === (start ? 1 : 0))).toBe(true);
    }
  });

  it('keeps counting on the last reading while a label is not tested', () => {
    const state = createSightState(true);
    run(state, [true, ...Array(119).fill(null)]);
    expect(state.shown).toBe(false);
    expect(state.opacity).toBe(0);
    run(state, [false, ...Array(119).fill(null)]);
    expect(state.shown).toBe(true);
    expect(state.opacity).toBe(1);
  });

  it('hides faster than it shows', () => {
    expect(LABEL_SIGHT.hideAfterS).toBeLessThan(LABEL_SIGHT.showAfterS);
    expect(LABEL_SIGHT.hideAfterS + LABEL_SIGHT.fadeS).toBeLessThan(0.5);
  });
});

describe('pickSightTests', () => {
  it('tests every candidate in turn within a bounded number of rays per frame', () => {
    const candidates = Array.from({ length: 21 }, (_, i) => i % 2 === 0);
    const seen = new Set<number>();
    let cursor = 0;
    for (let frame = 0; frame < 3; frame += 1) {
      const turn = pickSightTests(candidates, cursor);
      expect(turn.picked.length).toBeLessThanOrEqual(SIGHT_TESTS_PER_FRAME);
      for (const i of turn.picked) {
        expect(candidates[i]).toBe(true);
        seen.add(i);
      }
      cursor = turn.cursor;
    }
    expect(seen.size).toBe(11);
  });

  it('tests a single candidate every frame and nothing without candidates', () => {
    const one = [false, false, true, false];
    expect(pickSightTests(one, 0).picked).toEqual([2]);
    expect(pickSightTests(one, 2).picked).toEqual([2]);
    expect(pickSightTests([false, false], 1)).toEqual({ picked: [], cursor: 1 });
    expect(pickSightTests([], 0)).toEqual({ picked: [], cursor: 0 });
  });
});
