/**
 * One run of a minigame inside its play shot, as a pure state machine: the pre-roll (input
 * off), the play (input on, the game clock runs on the shot's capped frame time), done (solved,
 * the shot may end early), and the end: solved, at the timeout along the automatic path, or
 * with the default result after a skip or a chapter jump. No DOM, so Node tests drive it.
 */
import type { Rng } from '../../util/random';
import type { GameStateBase, MinigameInput, MinigameRules } from './types';

/** Longest step of a game in seconds; longer frames are cut into steps this long. */
export const MAX_STEP_S = 1 / 20;

/** Where a session is. */
export type SessionPhase = 'pre' | 'play' | 'done' | 'ended';

/** How a game ended. */
export type EndReason = 'solved' | 'timeout' | 'default';

/** A running game. */
export interface Session<S extends GameStateBase, R> {
  readonly rules: MinigameRules<S, R>;
  /** Seconds into the shot when input opens. */
  readonly preRollS: number;
  readonly state: S;
  readonly phase: SessionPhase;
  readonly outcome: EndReason | null;
  /** Shot seconds the session has reached. */
  readonly localS: number;
  /**
   * Move to a shot time: pre-roll first, then play. Inputs during the pre-roll or after the
   * game is done are dropped; returns how many inputs the game was given.
   */
  advance(localS: number, inputs: readonly MinigameInput[]): number;
  /** End the game and return its result (the same result on every later call). */
  end(reason: EndReason): R;
}

/** Start a game for a play shot whose input opens at preRollS. */
export function createSession<S extends GameStateBase, R>(
  rules: MinigameRules<S, R>,
  rng: Rng,
  reducedMotion: boolean,
  preRollS: number,
): Session<S, R> {
  let state = rules.init(rng, reducedMotion);
  let phase: SessionPhase = preRollS > 0 ? 'pre' : 'play';
  let outcome: EndReason | null = null;
  let localS = 0;
  let result: R | null = null;

  function play(dt: number, inputs: readonly MinigameInput[]): void {
    let left = dt;
    let pending = inputs;
    // Inputs land in the first step; long frames are cut so motion stays the same at any rate.
    do {
      const step = Math.min(left, MAX_STEP_S);
      state = rules.step(state, step, pending);
      pending = [];
      left -= step;
      if (rules.done(state)) {
        phase = 'done';
        return;
      }
    } while (left > 1e-9);
  }

  return {
    rules,
    preRollS,
    get state(): S {
      return state;
    },
    get phase(): SessionPhase {
      return phase;
    },
    get outcome(): EndReason | null {
      return outcome;
    },
    get localS(): number {
      return localS;
    },
    advance(to: number, inputs: readonly MinigameInput[]): number {
      if (phase === 'ended' || phase === 'done' || !(to > localS)) {
        localS = Math.max(localS, Number.isFinite(to) ? to : localS);
        return 0;
      }
      const from = localS;
      localS = to;
      if (phase === 'pre') {
        if (to < preRollS) return 0;
        phase = 'play';
        play(to - Math.max(from, preRollS), []);
        return 0;
      }
      play(to - from, inputs);
      return inputs.length;
    },
    end(reason: EndReason): R {
      if (result !== null && outcome !== null) return result;
      if (reason === 'default') {
        state = rules.finish(state);
        result = rules.defaultResult;
      } else if (reason === 'timeout' && !rules.done(state)) {
        state = rules.finish(state);
        result = rules.result(state);
      } else {
        result = rules.result(state);
      }
      outcome = reason === 'timeout' && rules.done(state) && phase === 'done' ? 'solved' : reason;
      phase = 'ended';
      return result;
    },
  };
}

/**
 * Run a game from the start of its play shot to a shot time with scripted inputs, as the
 * director would at the given frame rate. For tests and for seeks into a play shot.
 */
export function runSession<S extends GameStateBase, R>(
  rules: MinigameRules<S, R>,
  rng: Rng,
  options: {
    reducedMotion?: boolean;
    preRollS?: number;
    untilS: number;
    fps?: number;
    /** Inputs at shot seconds. */
    script?: readonly { atS: number; input: MinigameInput }[];
  },
): Session<S, R> {
  const session = createSession(rules, rng, options.reducedMotion ?? false, options.preRollS ?? 0);
  const dt = 1 / (options.fps ?? 60);
  const script = [...(options.script ?? [])].sort((a, b) => a.atS - b.atS);
  let next = 0;
  for (let t = dt; t <= options.untilS + 1e-9; t += dt) {
    const inputs: MinigameInput[] = [];
    while (next < script.length && script[next].atS <= t) inputs.push(script[next++].input);
    session.advance(t, inputs);
    if (session.phase === 'done') break;
  }
  return session;
}
