/**
 * STACK! (mg3, INTRO.md section 5.2), pure rules. Five biscuits already stand on the player's
 * tray; each carries a scribbled entry and an orange notch that fits the one below. A biscuit
 * swings over the tower on a string; click or Enter drops it. Centred enough (the overhang
 * rule, no physics) it lands with its notch on the last one, and the same biscuit lands on the
 * five copies in the row behind. Too far out it drops into the neighbour's coffee ("Stale.
 * Still delicious."). After five drops, or after a while, the neighbour dares the player to
 * cheat: the bottom biscuit glows; click it (or Enter) to swap it for a shiny one. The play
 * ends on the swap; the result shot shows the tower sliding apart while every copy still
 * holds the true one. Idle players get the neighbour's hand. Teaches: each block sits on the
 * last; change an old one and everything after it breaks; everyone keeps a copy.
 */
import type { Rng } from '../../util/random';
import { baseState, emit, type GameStateBase, type MinigameRules } from './types';

/** Biscuits on the tray before the first drop. */
export const STACK_BASE = 5;
/** Drops before the dare comes. */
export const STACK_DROPS = 5;
/** Play seconds after which the dare comes anyway (9 s into the shot, after a 4.5 s pre-roll). */
export const STACK_DARE_S = 4.5;
/** Play seconds at which the neighbour's hand does the swap himself. */
export const STACK_AUTO_SWAP_S = 7;
/** Seconds without input before the neighbour drops one, and between his drops. */
export const STACK_IDLE_S = 3;
export const STACK_AUTO_EVERY_S = 2.5;
/** Seconds a biscuit falls before it lands (or misses). */
export const STACK_FALL_S = 0.35;
/** Seconds before the next biscuit swings in after a drop. */
export const STACK_NEXT_S = 0.25;
/** Seconds the miss balloon stays (its reading time and a little). */
export const STACK_MISS_S = 2.2;
/** Seconds of the swap before the play ends. */
export const STACK_SWAP_S = 0.7;
/** Play window, seconds (mg3 is 14 s with a 4.5 s pre-roll). */
export const STACK_WINDOW_S = 9.5;

/** Swing of the biscuit in biscuit widths and its period in seconds (reduced motion: slow). */
export function swing(reduced: boolean): { amplitude: number; periodS: number } {
  return reduced ? { amplitude: 0.6, periodS: 2.6 } : { amplitude: 1.25, periodS: 1.6 };
}

/** One biscuit of the tower: offset from the tray centre in biscuit widths. */
export interface Biscuit {
  x: number;
  /** Play seconds it landed (negative: there from the start). */
  at: number;
  /** Dropped by the neighbour's hand. */
  auto: boolean;
}

/** State of STACK. */
export interface StackState extends GameStateBase {
  tower: Biscuit[];
  /** 'stack': a biscuit swings; 'dare': the bottom one glows; 'swapped': the play is over. */
  phase: 'stack' | 'dare' | 'swapped';
  /** Phase of the swing at the start (from the seed), radians. */
  swingPhase: number;
  /** Play seconds the swing of the current biscuit started. */
  swingAt: number;
  /** A biscuit in the air: where it was let go and when, and whether it will land. */
  falling: { x: number; at: number; hit: boolean; auto: boolean } | null;
  dropped: number;
  misses: number;
  lastAutoAt: number;
  dareAt: number | null;
  swapAt: number | null;
  /** The swap was done by the neighbour's hand. */
  swapAuto: boolean;
  missAt: number | null;
  doneAt: number | null;
}

/** STACK keeps the height of the rebuilt tower. */
export interface StackResult {
  towerHeight: number;
}

/** x of the swinging biscuit at a play time, in biscuit widths from the tray centre. */
export function swingX(state: StackState, t: number): number {
  const { amplitude, periodS } = swing(state.reduced);
  return amplitude * Math.sin(((t - state.swingAt) / periodS) * Math.PI * 2 + state.swingPhase);
}

/** Top of the tower (x of the last biscuit). */
function topX(state: StackState): number {
  return state.tower[state.tower.length - 1]?.x ?? 0;
}

/** Let the swinging biscuit go; the neighbour aims (auto) straight at the top. */
function drop(state: StackState, auto: boolean): boolean {
  if (state.phase !== 'stack' || state.falling) return false;
  if (state.t < state.swingAt) return false;
  const x = auto ? topX(state) : swingX(state, state.t);
  const hit = Math.abs(x - topX(state)) <= 0.5;
  state.falling = { x, at: state.t, hit, auto };
  emit(state, auto ? 'drop-auto' : 'drop');
  return true;
}

function swap(state: StackState, auto: boolean): boolean {
  if (state.phase !== 'dare') return false;
  state.phase = 'swapped';
  state.swapAt = state.t;
  state.swapAuto = auto;
  emit(state, 'swap');
  return true;
}

function dare(state: StackState): void {
  if (state.phase !== 'stack' || state.falling) return;
  state.phase = 'dare';
  state.dareAt = state.t;
  emit(state, 'dare');
}

/** The rules of STACK. */
export const STACK_RULES: MinigameRules<StackState, StackResult> = {
  id: 'stack',
  windowS: STACK_WINDOW_S,
  defaultResult: { towerHeight: 10 },

  init(rng: Rng, reducedMotion: boolean): StackState {
    const tower: Biscuit[] = Array.from({ length: STACK_BASE }, (_, i) => ({
      x: (i % 2 === 0 ? 1 : -1) * 0.04 * i,
      at: -1,
      auto: true,
    }));
    return {
      ...baseState(reducedMotion),
      tower,
      phase: 'stack',
      swingPhase: rng.range(0, Math.PI * 2),
      swingAt: 0,
      falling: null,
      dropped: 0,
      misses: 0,
      lastAutoAt: -99,
      dareAt: null,
      swapAt: null,
      swapAuto: false,
      missAt: null,
      doneAt: null,
    };
  },

  step(state, dt, inputs): StackState {
    for (const input of inputs) {
      if (input.kind !== 'press') continue;
      const enter = input.target === 'enter';
      let changed = false;
      if (state.phase === 'stack' && (enter || input.target === 'drop')) {
        changed = drop(state, false);
      } else if (state.phase === 'dare' && (enter || input.target === 'swap')) {
        changed = swap(state, false);
      }
      if (changed) {
        state.inputs += 1;
        state.idleS = 0;
      }
    }
    state.t += dt;
    state.idleS += dt;
    const fall = state.falling;
    if (fall && state.t >= fall.at + STACK_FALL_S) {
      state.falling = null;
      if (fall.hit) {
        const last = topX(state);
        // The notch pulls it half way back onto the one below.
        state.tower.push({ x: last + (fall.x - last) * 0.5, at: state.t, auto: fall.auto });
        state.dropped += 1;
        emit(state, state.dropped === 1 ? 'first' : 'land');
      } else {
        state.misses += 1;
        state.missAt = state.t;
        emit(state, 'miss');
      }
      state.swingAt = state.t + STACK_NEXT_S;
    }
    if (state.phase === 'stack') {
      const auto = state.idleS >= STACK_IDLE_S && state.t - state.lastAutoAt >= STACK_AUTO_EVERY_S;
      if (auto && drop(state, true)) state.lastAutoAt = state.t;
      if (state.dropped >= STACK_DROPS || state.t >= STACK_DARE_S) dare(state);
    }
    if (state.phase === 'dare' && state.t >= STACK_AUTO_SWAP_S) swap(state, true);
    if (state.phase === 'swapped' && state.doneAt === null) {
      if (state.t >= (state.swapAt ?? 0) + STACK_SWAP_S) state.doneAt = state.t;
    }
    return state;
  },

  done(state): boolean {
    return state.doneAt !== null;
  },

  finish(state): StackState {
    if (state.falling) {
      const fall = state.falling;
      state.falling = null;
      if (fall.hit) {
        state.tower.push({ x: fall.x, at: state.t, auto: fall.auto });
        state.dropped += 1;
      }
    }
    if (state.phase === 'stack') dare(state);
    if (state.phase === 'dare') swap(state, true);
    state.doneAt ??= state.t;
    return state;
  },

  result(state): StackResult {
    return { towerHeight: Math.min(state.tower.length, 12) };
  },

  lines(state): readonly string[] {
    const keys: string[] = [];
    if (state.phase === 'stack') keys.push('mg3.verb');
    else keys.push('mg3.verb2');
    if (state.phase === 'dare') keys.push('mg3.cheat');
    if (state.missAt !== null && state.t < state.missAt + STACK_MISS_S) keys.push('mg3.miss');
    return keys;
  },
};
