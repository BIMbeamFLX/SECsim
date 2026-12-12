import { describe, expect, it } from 'vitest';
import {
  HOLD_START,
  type HoldFrame,
  type HoldState,
  SETTLE_MAX_S,
  stepHolds,
  TIER_HOLD_MAX_S,
  tierHolds,
} from '../src/cinematic/engine/readiness';

const QUIET: HoldFrame = {
  rawS: 1 / 60,
  quiet: true,
  tierTaken: false,
  tierPainting: false,
  busy: false,
  viewsDone: false,
};

/** Run frames of rawS seconds for a while; returns the state after them. */
function run(state: HoldState, frame: HoldFrame, seconds: number): HoldState {
  let next = state;
  for (let t = 0; t < seconds - 1e-9; t += frame.rawS) next = stepHolds(next, frame);
  return next;
}

describe('the load hold', () => {
  it('waits until loading is quiet, then for 1.5 s of calm frames, and latches once', () => {
    // Loading: the build's long tasks make slow frames.
    let state = run(HOLD_START, { ...QUIET, quiet: false, rawS: 0.4 }, 5);
    expect(state.settled).toBe(false);
    state = run(state, QUIET, 1.4);
    expect(state.settled).toBe(false);
    state = run(state, QUIET, 0.2);
    expect(state.settled).toBe(true);
    // A seek after it, even with slow frames and loading again, never waits again.
    state = run(state, { ...QUIET, quiet: false, rawS: 0.5 }, 3);
    expect(state.settled).toBe(true);
  });

  it('counts calm frames from before loading went quiet', () => {
    // Calm is measured since the last slow frame, whatever was loading then.
    let state = run(HOLD_START, { ...QUIET, quiet: false }, 2);
    expect(state.settled).toBe(false);
    state = stepHolds(state, QUIET);
    expect(state.settled).toBe(true);
  });

  it('starts the calm again after a slow frame', () => {
    let state = run(HOLD_START, QUIET, 1.2);
    state = stepHolds(state, { ...QUIET, rawS: 0.3 });
    expect(state.calmS).toBe(0);
    state = run(state, QUIET, 1.2);
    expect(state.settled).toBe(false);
    state = run(state, QUIET, 0.4);
    expect(state.settled).toBe(true);
  });

  it('gives up waiting for calm 8 s after loading went quiet on a device that never runs fast', () => {
    const slow = { ...QUIET, rawS: 0.11 };
    let state = run(HOLD_START, slow, SETTLE_MAX_S - 0.2);
    expect(state.settled).toBe(false);
    state = run(state, slow, 0.3);
    expect(state.settled).toBe(true);
  });
});

describe('the tier hold', () => {
  const taken: HoldFrame = { ...QUIET, tierTaken: true };

  it('does not count while the picture is painted or the game rebuilds', () => {
    let state = run(HOLD_START, { ...taken, tierPainting: true }, 20);
    state = run(state, { ...taken, busy: true, rawS: 0.5 }, 20);
    expect(state.tierFreeS).toBe(0);
    expect(state.tierSettled).toBe(false);
  });

  it('ends once the views are drawn and 0.5 s of frames were calm', () => {
    let state = run(HOLD_START, { ...taken, viewsDone: false }, 1);
    expect(state.tierSettled).toBe(false);
    state = run(state, { ...taken, viewsDone: true }, 0.55);
    expect(state.tierSettled).toBe(true);
  });

  it('ends TIER_HOLD_MAX_S after the rebuild even if no view is ever drawn', () => {
    // A frozen hold or a set that is not ready draws no view: the hold must not stall.
    const frozen = { ...taken, viewsDone: false };
    let state = run(HOLD_START, frozen, TIER_HOLD_MAX_S - 0.1);
    expect(state.tierSettled).toBe(false);
    state = run(state, frozen, 0.2);
    expect(state.tierSettled).toBe(true);
  });

  it('holds world shots only, while painting, rebuilding or settling in a hold', () => {
    const idle = { painting: false, busy: false, taken: false, settled: false, holding: true };
    expect(tierHolds({ stage: 'studio' }, { ...idle, busy: true })).toBe(false);
    expect(tierHolds({ stage: 'world' }, idle)).toBe(false);
    expect(tierHolds({ stage: 'world' }, { ...idle, painting: true })).toBe(true);
    expect(tierHolds({ stage: 'world' }, { ...idle, busy: true })).toBe(true);
    expect(tierHolds({ stage: 'world' }, { ...idle, taken: true })).toBe(true);
    expect(tierHolds({ stage: 'world' }, { ...idle, taken: true, settled: true })).toBe(false);
    // A shot already playing is not stopped for the settle.
    expect(tierHolds({ stage: 'world' }, { ...idle, taken: true, holding: false })).toBe(false);
  });
});
