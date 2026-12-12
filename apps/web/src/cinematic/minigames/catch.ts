/**
 * CATCH! (mg5, INTRO.md section 5.2), pure rules. At the flat door Franchovy tosses the flat
 * fob (docs/ARRIVAL-V3.md B2); it flies in slow motion towards the player's hand; an orange ring
 * shrinks around the hand. Click or Enter while the key is inside the ring: SNAP! Too early:
 * PLINK, the key lands in Franchovy's espresso first ("Self-custody takes practice.", his line).
 * Nobody acts: the player catches it anyway at the end of the window. The 3D throw always lands;
 * this game only decides how. The window is at least 0.4 s (0.7 s with reduced motion, with a
 * bigger, slower ring). Teaches, lightly: you hold your own key.
 */
import type { Rng } from '../../util/random';
import { baseState, emit, type GameStateBase, type MinigameRules } from './types';

/** Seconds from the throw to the hand (play time; the arrival set maps act 22 to 24 onto it). */
export const CATCH_FLIGHT_S = 3.2;
/** The hit window ends with the key in the hand; it opens this long before. */
export function catchWindowS(reduced: boolean): number {
  return reduced ? 0.75 : 0.45;
}
/** Seconds after a catch before the play may end. */
export const CATCH_AFTER_S = 0.7;
/** Franchovy's line after a miss stays this long (its reading time and a little). */
export const CATCH_MISS_S = 2.6;
/** Play window, seconds (mg5 is 8 s with a 2.2 s pre-roll). */
export const CATCH_WINDOW_S = 5.8;

/** Ring radius in pixels at a play time: from wide to hand size at the catch. */
export function ringRadius(t: number, reduced: boolean): number {
  const k = Math.min(Math.max(t / CATCH_FLIGHT_S, 0), 1);
  const [from, to] = reduced ? [230, 56] : [190, 36];
  return from + (to - from) * k;
}

/** State of CATCH. */
export interface CatchState extends GameStateBase {
  /** 'flying' until caught; 'caught' or 'missed' after. */
  phase: 'flying' | 'caught' | 'missed';
  caughtAt: number | null;
  missAt: number | null;
  /** Caught by the player (not at the end of the window by itself). */
  byPlayer: boolean;
  doneAt: number | null;
}

/** CATCH keeps whether the key was caught on the first try. */
export interface CatchResult {
  caught: boolean;
}

/** True while the key is inside the ring. */
export function inWindow(state: CatchState): boolean {
  return state.t >= CATCH_FLIGHT_S - catchWindowS(state.reduced) && state.t <= CATCH_FLIGHT_S;
}

/** The rules of CATCH. */
export const CATCH_RULES: MinigameRules<CatchState, CatchResult> = {
  id: 'catch',
  windowS: CATCH_WINDOW_S,
  defaultResult: { caught: true },

  init(_rng: Rng, reducedMotion: boolean): CatchState {
    return {
      ...baseState(reducedMotion),
      phase: 'flying',
      caughtAt: null,
      missAt: null,
      byPlayer: false,
      doneAt: null,
    };
  },

  step(state, dt, inputs): CatchState {
    for (const input of inputs) {
      if (input.kind !== 'press' || state.phase !== 'flying') continue;
      if (input.target !== 'enter' && input.target !== 'catch') continue;
      if (inWindow(state)) {
        state.phase = 'caught';
        state.caughtAt = state.t;
        state.byPlayer = true;
        emit(state, 'snap');
      } else {
        // Too early: the key takes a detour through the espresso.
        state.phase = 'missed';
        state.missAt = state.t;
        emit(state, 'plink');
      }
      state.inputs += 1;
      state.idleS = 0;
    }
    state.t += dt;
    state.idleS += dt;
    if (state.phase === 'flying' && state.t >= CATCH_FLIGHT_S) {
      state.phase = 'caught';
      state.caughtAt = state.t;
      emit(state, 'catch');
    }
    if (state.doneAt === null) {
      const landed = state.t >= CATCH_FLIGHT_S + CATCH_AFTER_S - 0.1;
      if (state.phase === 'caught' && state.t >= (state.caughtAt ?? 0) + CATCH_AFTER_S) {
        state.doneAt = state.t;
      } else if (state.phase === 'missed' && landed) {
        if (state.t >= (state.missAt ?? 0) + CATCH_MISS_S) state.doneAt = state.t;
      }
    }
    return state;
  },

  done(state): boolean {
    return state.doneAt !== null;
  },

  finish(state): CatchState {
    if (state.phase === 'flying') {
      state.phase = 'caught';
      state.caughtAt = state.t;
      emit(state, 'catch');
    }
    state.doneAt ??= state.t;
    return state;
  },

  result(state): CatchResult {
    return { caught: state.phase !== 'missed' };
  },

  lines(state): readonly string[] {
    const keys = state.phase === 'flying' ? ['mg5.verb'] : [];
    if (state.missAt !== null && state.t < state.missAt + CATCH_MISS_S) keys.push('mg5.miss');
    return keys;
  },
};
