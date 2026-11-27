/**
 * STACK! v2 (mg3, INTRO.md section 5.2), pure rules. Five biscuits stand on the tray and the
 * whole cabin holds a copy of the same tower on a tin lid. A biscuit hovers over the top and an
 * orange ring closes on it on the beat; one click, tap or Enter drops it. Every press lands
 * (no miss state): on the beat is 'perfect', straight on top, and steps the sound up a semitone;
 * a bit off is 'good' and sits a little off centre; far off is 'ok' and lands clearly crooked,
 * on the side of the miss (late: one way, early: the other). Off-beat drops add up, so a sloppy
 * tower leans and a run on the beat stands straight: that is what a second run can master. Each landing is copied by the cabin, row
 * by row (the echo events). After five landings the neighbour whispers the dare and holds out a
 * gold biscuit; a press swaps it in at the bottom (the player cheats), or after a while he does
 * it himself. The play ends on the swap; the result shot lets the tower slide apart while the
 * cabin holds up its copies: NOPE. Idle players get the neighbour's hand on the beat.
 * Teaches: each block fits the one before; change an old one and everything after it breaks;
 * everyone keeps a copy, so a fake is caught by comparing.
 */
import type { Rng } from '../../util/random';
import { baseState, emit, type GameStateBase, type MinigameRules } from './types';

/** Biscuits on the tray at play 0 (s13 ends on five). */
export const STACK_BASE = 5;
/** Landings before the dare. */
export const STACK_DROPS = 5;
/** Play seconds of the first beat. */
export const STACK_FIRST_BEAT_S = 0.9;
/** Seconds between beats (reduced motion: slower). */
export function beatS(reduced: boolean): number {
  return reduced ? 0.85 : 0.6;
}
/** Distance to the nearest beat for a perfect and a good drop, seconds. */
export const STACK_PERFECT_S = 0.09;
export const STACK_GOOD_S = 0.2;
/** Seconds a biscuit falls before it lands. */
export const STACK_FALL_S = 0.18;
/** Seconds without input after which the neighbour drops on every beat. */
export const STACK_IDLE_S = 2.0;
/** Seconds after the fifth landing before the dare. */
export const STACK_DARE_AFTER_S = 0.5;
/** Play seconds of the dare at the latest. */
export const STACK_DARE_S = 6.5;
/** Seconds after the dare before the neighbour swaps himself. */
export const STACK_AUTO_SWAP_S = 3.0;
/** Seconds of the swap before the play ends. */
export const STACK_SWAP_S = 0.6;
/** Play window, seconds. */
export const STACK_WINDOW_S = 10;
/** Delay of the copy in the rows behind (5 to 8) after a landing, seconds. */
export const STACK_ECHO_S = [0.12, 0.19, 0.26, 0.33] as const;
/** Gag lines of the cabin in the result (mg3.gag.0 to mg3.gag.5). */
export const STACK_GAGS = 6;
/** Sideways offset of a 'good' and an 'ok' drop from the biscuit below, metres. */
export const STACK_GOOD_DX = 0.007;
export const STACK_OK_DX = 0.018;
/** Highest semitone step of the landing sound. */
export const STACK_MAX_SEMITONES = 7;

/** How well a drop hit the beat; 'auto' is the neighbour's. */
export type StackGrade = 'perfect' | 'good' | 'ok' | 'auto';

/** One biscuit the player (or the neighbour) put on the tower. */
export interface Landed {
  /** Play seconds it landed. */
  at: number;
  grade: StackGrade;
  /** Sideways offset from the biscuit below, metres: 0 on the beat, signed by early or late. */
  dx: number;
}

/** State of STACK. */
export interface StackState extends GameStateBase {
  /** 'stack': drops on the beat; 'dare': the gold biscuit waits; 'swapped': the play is over. */
  phase: 'stack' | 'dare' | 'swapped';
  /** The landings of this play only; the base five are implied. */
  tower: Landed[];
  /** A biscuit in the air: when it was let go, its grade and offset. */
  falling: { at: number; grade: StackGrade; dx: number } | null;
  /** Perfect hits in a row (the semitone step). */
  streak: number;
  /** Perfect hits in total. */
  perfect: number;
  /** Index of the last beat the neighbour dropped on. */
  lastAutoBeat: number;
  /** Copies still to arrive in the rows behind: when, and which row (0 = row 5). */
  echoes: { at: number; row: number }[];
  dareAt: number | null;
  swapAt: number | null;
  /** Who swapped the bottom biscuit. */
  cheater: 'player' | 'neighbour' | null;
  /** Gag line of the result, 0 to STACK_GAGS - 1 (from the seed). */
  gag: number;
  doneAt: number | null;
}

/** STACK keeps the height of the rebuilt tower; the rest lives in the final state. */
export interface StackResult {
  towerHeight: number;
  perfect: number;
  cheater: 'player' | 'neighbour';
}

/** Play seconds of beat k (k = 0 is the first). */
export function beatAt(k: number, reduced: boolean): number {
  return STACK_FIRST_BEAT_S + k * beatS(reduced);
}

/** Index of the beat nearest a play time (0 at the latest before the first). */
export function nearestBeat(t: number, reduced: boolean): number {
  return Math.max(0, Math.round((t - STACK_FIRST_BEAT_S) / beatS(reduced)));
}

/** Seconds a press at play time t is off its nearest beat (negative: early). */
export function offBeat(t: number, reduced: boolean): number {
  return t - beatAt(nearestBeat(t, reduced), reduced);
}

/** Grade of a press at play time t by its distance to the nearest beat. */
export function gradeAt(t: number, reduced: boolean): StackGrade {
  const off = Math.abs(offBeat(t, reduced));
  if (off <= STACK_PERFECT_S) return 'perfect';
  if (off <= STACK_GOOD_S) return 'good';
  return 'ok';
}

/** Play seconds of the last landing, or null. */
function lastLanding(state: StackState): number | null {
  return state.tower[state.tower.length - 1]?.at ?? null;
}

function startFall(state: StackState, grade: StackGrade): void {
  const side = offBeat(state.t, state.reduced) < 0 ? -1 : 1;
  const dx = grade === 'ok' ? STACK_OK_DX : grade === 'good' ? STACK_GOOD_DX : 0;
  state.falling = { at: state.t, grade, dx: dx === 0 ? 0 : side * dx };
  emit(state, 'drop', grade);
}

function land(state: StackState, echoes: boolean): void {
  const fall = state.falling;
  if (!fall) return;
  state.falling = null;
  state.tower.push({ at: state.t, grade: fall.grade, dx: fall.dx });
  if (fall.grade === 'perfect') {
    state.streak += 1;
    state.perfect += 1;
  } else {
    state.streak = 0;
  }
  emit(state, 'land', `${fall.grade}:${fall.grade === 'perfect' ? state.streak : 0}`);
  if (state.tower.length === 1) emit(state, 'first');
  if (echoes) {
    STACK_ECHO_S.forEach((delay, row) => state.echoes.push({ at: state.t + delay, row }));
  }
}

function dare(state: StackState): void {
  if (state.phase !== 'stack' || state.falling) return;
  // At the latest dare the neighbour fills the tower at once (no copies for those).
  while (state.tower.length < STACK_DROPS) {
    state.falling = { at: state.t, grade: 'auto', dx: 0 };
    land(state, false);
  }
  state.phase = 'dare';
  state.dareAt = state.t;
  emit(state, 'dare');
}

function swap(state: StackState, cheater: 'player' | 'neighbour'): void {
  if (state.phase !== 'dare') return;
  state.phase = 'swapped';
  state.swapAt = state.t;
  state.cheater = cheater;
  emit(state, 'swap', cheater);
}

/**
 * Play seconds of the neighbour's own swap: dare + 3 s, but with a second to spare inside the
 * window (reduced motion, with its slower beat, reaches the dare last).
 */
export function autoSwapAt(dareAt: number): number {
  return Math.min(dareAt + STACK_AUTO_SWAP_S, STACK_WINDOW_S - STACK_SWAP_S - 0.5);
}

/** The rules of STACK. */
export const STACK_RULES: MinigameRules<StackState, StackResult> = {
  id: 'stack',
  windowS: STACK_WINDOW_S,
  defaultResult: { towerHeight: 10, perfect: 0, cheater: 'neighbour' },

  init(rng: Rng, reducedMotion: boolean): StackState {
    return {
      ...baseState(reducedMotion),
      phase: 'stack',
      tower: [],
      falling: null,
      streak: 0,
      perfect: 0,
      lastAutoBeat: -1,
      echoes: [],
      dareAt: null,
      swapAt: null,
      cheater: null,
      gag: rng.int(STACK_GAGS),
      doneAt: null,
    };
  },

  step(state, dt, inputs): StackState {
    const reduced = state.reduced;
    for (const input of inputs) {
      if (input.kind !== 'press' || (input.target !== 'tap' && input.target !== 'enter')) continue;
      let changed = false;
      if (state.phase === 'stack') {
        // Before the first beat, or while one falls: ignored (no queue, mashing cannot run
        // ahead of the copies).
        if (!state.falling && state.t >= STACK_FIRST_BEAT_S - STACK_GOOD_S) {
          startFall(state, gradeAt(state.t, reduced));
          changed = true;
        }
      } else if (state.phase === 'dare') {
        swap(state, 'player');
        changed = true;
      }
      if (changed) {
        state.inputs += 1;
        state.idleS = 0;
      }
    }
    const before = state.t;
    state.t += dt;
    state.idleS += dt;
    const t = state.t;
    if (state.falling && t >= state.falling.at + STACK_FALL_S) land(state, true);
    // The copies arrive row by row.
    if (state.echoes.length > 0) {
      const due = state.echoes.filter((echo) => echo.at <= t);
      if (due.length > 0) {
        state.echoes = state.echoes.filter((echo) => echo.at > t);
        for (const echo of due) emit(state, 'echo', String(echo.row));
      }
    }
    if (state.phase === 'stack') {
      // A beat crossed in this step: the tick, and the neighbour's drop for idle players.
      const k = nearestBeat(t, reduced);
      const at = beatAt(k, reduced);
      if (at > before && at <= t) {
        emit(state, 'beat', String(k));
        const idle = state.idleS >= STACK_IDLE_S;
        if (idle && !state.falling && k !== state.lastAutoBeat && state.tower.length < STACK_DROPS) {
          state.lastAutoBeat = k;
          startFall(state, 'auto');
        }
      }
      const last = lastLanding(state);
      const full = state.tower.length >= STACK_DROPS && last !== null;
      if ((full && t >= (last ?? 0) + STACK_DARE_AFTER_S) || t >= STACK_DARE_S) dare(state);
    }
    if (state.phase === 'dare' && t >= autoSwapAt(state.dareAt ?? t)) swap(state, 'neighbour');
    if (state.phase === 'swapped' && state.doneAt === null) {
      if (t >= (state.swapAt ?? 0) + STACK_SWAP_S) state.doneAt = t;
    }
    return state;
  },

  done(state): boolean {
    return state.doneAt !== null;
  },

  finish(state): StackState {
    if (state.falling) land(state, false);
    state.echoes = [];
    if (state.phase === 'stack') dare(state);
    if (state.phase === 'dare') swap(state, 'neighbour');
    state.doneAt ??= state.t;
    return state;
  },

  result(state): StackResult {
    return { towerHeight: 10, perfect: state.perfect, cheater: state.cheater ?? 'neighbour' };
  },

  lines(state): readonly string[] {
    if (state.phase === 'stack') {
      return state.t < 3 || state.tower.length === 0 ? ['mg3.hint.stack'] : [];
    }
    if (state.phase === 'dare') return ['mg3.dare', 'mg3.hint.swap'];
    return [];
  },
};

/** Seconds into mg3r of the result lines (INTRO.md, mg3r). */
export const STACK_RESULT_LINES = {
  /** Branch B only: the neighbour's shrug while his tower slides. */
  reply: [0.8, 2.3],
  /** The seeded gag of a passenger after NOPE. */
  gag: [2.55, 4.75],
  /** The neighbour names it over the rebuilt tower. */
  say: [5.0, Infinity],
} as const;

/** Keys of the byGame lines of the result shot at a local time, from the final state. */
export function stackResultLines(state: Readonly<StackState>, localS: number): string[] {
  const keys: string[] = [];
  const within = ([a, b]: readonly [number, number]): boolean => localS >= a && localS < b;
  if ((state.cheater ?? 'neighbour') === 'neighbour' && within(STACK_RESULT_LINES.reply)) {
    keys.push('mg3.b.reply');
  }
  if (within(STACK_RESULT_LINES.gag)) keys.push(`mg3.gag.${state.gag % STACK_GAGS}`);
  if (within(STACK_RESULT_LINES.say)) keys.push('mg3.result.say');
  return keys;
}
