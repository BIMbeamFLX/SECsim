/**
 * SEAL! (mg4, INTRO.md section 5.2), pure rules. ROLL!: click the die (or Enter); it rattles
 * and the blank stamp face of the seal stone ("600 000 000 000", "www.600.wtf" engraved) gets a
 * pattern of its own, from a throwaway seed ("Nobody issued it."). A napkin on Time-Savings
 * Bank letterhead slides over: "Lend us your stone? Just to verify." Clicking its OK box gets
 * it slapped away by the neighbour's hand; ignoring it
 * gets it flicked away after its reading time: the same gag, NOPE. SEAL!: click the gm napkin
 * (or Enter): KA-THUNK, a purple seal. Three copies travel three routes: the trolley refuses
 * one, a forger writes "gn" on one and the seal cracks, hands at the window pass the last to
 * the cockpit. Idle players get the neighbour's hand. No real key exists anywhere: the seal is
 * a picture drawn from a seed. Teaches: your name is a key pair you make yourself; you seal
 * your own note; relays only pass it on; a change breaks the seal; never lend the stone.
 */
import type { Rng } from '../../util/random';
import { PLAYER_DEFAULT_SEED } from '../engine/results';
import { baseState, emit, type GameStateBase, type MinigameRules } from './types';

/** Play window, seconds (mg4 is 13.5 s, no pre-roll: s14a sets it up). */
export const SEAL_WINDOW_S = 13.5;
/** Seconds without input before the neighbour's hand rolls the die. */
export const SEAL_IDLE_S = 3;
/** The die rattles this long. */
export const SEAL_ROLL_S = 0.5;
/** "Nobody issued it." stays this long after the roll. */
export const SEAL_ISSUED_S = 1.6;
/** The bank napkin starts sliding in this long after the roll, and slides for SEAL_SLIDE_S. */
export const SEAL_BANK_AFTER_S = 1.3;
export const SEAL_SLIDE_S = 0.3;
/** The bank napkin is flicked away after its reading time (readS of up to 38 characters). */
export const SEAL_BANK_READ_S = 2.95;
/**
 * The neighbour's hand stamps only after this long without input, counted from the start of the
 * SEAL! beat: a player who rightly ignored the bank's napkin made no input for seconds and must
 * still get the time to seal the note himself (jury 2026-11-22: 0.6 s was too short).
 */
export const SEAL_STAMP_IDLE_S = 2.8;
/** The relay of the three copies: refused, forged, delivered, then the play ends. */
export const SEAL_RELAY = { refused: 0.9, forged: 1.3, delivered: 2.0, end: 2.4 } as const;

/** The beats of SEAL. */
export type SealPhase = 'roll' | 'rolling' | 'bank' | 'seal' | 'relay' | 'over';

/** State of SEAL. */
export interface SealState extends GameStateBase {
  phase: SealPhase;
  /** Per-play part of the seed (from the rng), mixed with the moment of the roll. */
  seedBase: number;
  glyphSeed: string | null;
  rollAt: number | null;
  rolledAt: number | null;
  /** When the bank napkin starts sliding in, and when it went. */
  bankAt: number | null;
  bankGoneAt: number | null;
  /** 'ok': clicked and slapped away; 'ignored': flicked away after it was read. */
  bankHow: 'ok' | 'ignored' | null;
  sealAt: number | null;
  stampAt: number | null;
  /** Rolled or stamped by the neighbour's hand. */
  rollAuto: boolean;
  stampAuto: boolean;
  doneAt: number | null;
}

/** SEAL keeps the seed of the player's seal and that the gm arrived. */
export interface SealResult {
  glyphSeed: string;
  gmDelivered: boolean;
}

/** Seed of the player's seal: the play's own number and the moment of the roll. */
export function playerSeed(seedBase: number, rollAt: number): string {
  return `secsim:intro:player:${seedBase}:${Math.round(rollAt * 60)}`;
}

function roll(state: SealState, auto: boolean): boolean {
  if (state.phase !== 'roll') return false;
  state.phase = 'rolling';
  state.rollAt = state.t;
  state.rollAuto = auto;
  emit(state, 'roll');
  return true;
}

function goBank(state: SealState, how: 'ok' | 'ignored'): void {
  state.bankHow = how;
  state.bankGoneAt = state.t;
  emit(state, how === 'ok' ? 'slap' : 'flick');
  emit(state, 'nope');
  state.phase = 'seal';
  state.sealAt = state.t;
}

function stamp(state: SealState, auto: boolean): boolean {
  if (state.phase !== 'seal') return false;
  state.phase = 'relay';
  state.stampAt = state.t;
  state.stampAuto = auto;
  emit(state, 'stamp');
  return true;
}

/** Bank napkin fully in: clickable, and its reading time runs. */
export function bankIn(state: SealState): boolean {
  return state.bankAt !== null && state.t >= state.bankAt + SEAL_SLIDE_S;
}

/** The rules of SEAL. */
export const SEAL_RULES: MinigameRules<SealState, SealResult> = {
  id: 'seal',
  windowS: SEAL_WINDOW_S,
  defaultResult: { glyphSeed: PLAYER_DEFAULT_SEED, gmDelivered: true },

  init(rng: Rng, reducedMotion: boolean): SealState {
    return {
      ...baseState(reducedMotion),
      phase: 'roll',
      seedBase: rng.int(1_000_000),
      glyphSeed: null,
      rollAt: null,
      rolledAt: null,
      bankAt: null,
      bankGoneAt: null,
      bankHow: null,
      sealAt: null,
      stampAt: null,
      rollAuto: false,
      stampAuto: false,
      doneAt: null,
    };
  },

  step(state, dt, inputs): SealState {
    for (const input of inputs) {
      if (input.kind !== 'press') continue;
      const enter = input.target === 'enter';
      let changed = false;
      if (state.phase === 'roll' && (enter || input.target === 'die')) changed = roll(state, false);
      else if (state.phase === 'bank' && input.target === 'ok' && bankIn(state)) {
        // Enter does not answer the bank: its napkin stays until it has been read.
        goBank(state, 'ok');
        changed = true;
      } else if (state.phase === 'seal' && (enter || input.target === 'napkin')) {
        changed = stamp(state, false);
      }
      if (changed) {
        state.inputs += 1;
        state.idleS = 0;
      }
    }
    state.t += dt;
    state.idleS += dt;
    if (state.phase === 'roll' && state.idleS >= SEAL_IDLE_S) roll(state, true);
    if (state.phase === 'rolling' && state.t >= (state.rollAt ?? 0) + SEAL_ROLL_S) {
      state.rolledAt = state.t;
      // A seed for a picture, never a key.
      state.glyphSeed = playerSeed(state.seedBase, state.rollAt ?? 0);
      emit(state, 'rolled');
      state.phase = 'bank';
      state.bankAt = state.t + SEAL_BANK_AFTER_S;
    }
    if (state.phase === 'bank' && bankIn(state)) {
      const read = (state.bankAt ?? 0) + SEAL_SLIDE_S + SEAL_BANK_READ_S;
      if (state.t >= read) goBank(state, 'ignored');
    }
    if (state.phase === 'seal') {
      const quiet = Math.min(state.idleS, state.t - (state.sealAt ?? state.t));
      if (quiet >= SEAL_STAMP_IDLE_S) stamp(state, true);
    }
    if (state.phase === 'relay' && state.stampAt !== null) {
      const s = state.t - state.stampAt;
      const has = (kind: string): boolean => state.events.some((event) => event.kind === kind);
      if (s >= SEAL_RELAY.refused && !has('refused')) emit(state, 'refused', 'r1');
      if (s >= SEAL_RELAY.forged && !has('forged')) emit(state, 'forged', 'r2');
      if (s >= SEAL_RELAY.delivered && !has('delivered')) emit(state, 'delivered', 'r3');
      if (s >= SEAL_RELAY.end) {
        state.phase = 'over';
        state.doneAt = state.t;
      }
    }
    return state;
  },

  done(state): boolean {
    return state.doneAt !== null;
  },

  finish(state): SealState {
    if (state.phase === 'roll') roll(state, true);
    if (state.phase === 'rolling') {
      state.rolledAt = state.t;
      state.glyphSeed = playerSeed(state.seedBase, state.rollAt ?? 0);
      emit(state, 'rolled');
      state.phase = 'bank';
      state.bankAt = state.t;
    }
    if (state.phase === 'bank') goBank(state, 'ignored');
    if (state.phase === 'seal') stamp(state, true);
    for (const kind of ['refused', 'forged', 'delivered']) {
      if (!state.events.some((event) => event.kind === kind)) emit(state, kind);
    }
    state.phase = 'over';
    state.doneAt ??= state.t;
    return state;
  },

  result(state): SealResult {
    return { glyphSeed: state.glyphSeed ?? PLAYER_DEFAULT_SEED, gmDelivered: true };
  },

  lines(state): readonly string[] {
    const keys: string[] = [];
    if (state.phase === 'roll' || state.phase === 'rolling') keys.push('mg4.verb.roll');
    if (state.phase === 'seal') keys.push('mg4.verb.seal');
    const rolled = state.rolledAt;
    if (rolled !== null && state.t < rolled + SEAL_ISSUED_S) keys.push('mg4.issued');
    return keys;
  },
};
