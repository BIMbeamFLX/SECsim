/**
 * DECLINE! (mg1, INTRO.md section 5.2), pure rules. Eight half-hour invitations of the
 * Time-Savings Bank slide into the calendar. Click a card's small orange cross, or press Enter
 * for the oldest open card: it bursts into an orange hour flower that drops onto the desk. A card
 * nobody touches for 2.2 s accepts itself: KA-CHUNK, the clock jumps half an hour. The lunch
 * card's cross dodges the first click once, then gives up (reduced motion: a MANDATORY stamp
 * instead of the dodge); the first two cards wait longer, so a player may look first. Declining
 * speeds the next card up; ignoring everything still resolves all eight before the timeout.
 * Teaches: your time is yours; saying no keeps it (Momo).
 */
import type { Rng } from '../../util/random';
import {
  baseState,
  emit,
  type GameStateBase,
  type MinigameInput,
  type MinigameRules,
} from './types';

/** Number of invitations. */
export const DECLINE_CARDS = 8;
/** Seconds between two invitations when nobody answers. */
export const DECLINE_SPACING_S = 1.25;
/** Seconds after a decision before the next card comes, if it was not due yet. */
export const DECLINE_SOON_S = 0.45;
/** An open card accepts itself after this many seconds ... */
export const DECLINE_SELF_ACCEPT_S = 2.2;
/**
 * ... except the first cards, which wait longer: a newcomer looks at the calendar first, and the
 * lunch cross hops away (jury 2026-11-22: a careful player lost the first five cards).
 */
export const DECLINE_FIRST_SELF_ACCEPT_S = 3.5;
/** How many cards wait the longer time. */
export const DECLINE_FIRST_CARDS = 2;
/** After its cross hopped away, the lunch card waits at least this long for the chase. */
export const LUNCH_AFTER_DODGE_S = 1.8;
/** Seconds from a decline until its flower lands on the desk. */
export const DECLINE_FLOWER_S = 0.45;
/** Seconds after the last card before the play may end. */
export const DECLINE_OUTRO_S = 0.6;
/** Play window, seconds (mg1 is 12 s). */
export const DECLINE_WINDOW_S = 12;
/** Minutes every invitation eats from the afternoon: 12:30 + 8 x 31.25 = 16:40. */
export const DECLINE_BLOCK_MIN = 31.25;
/** Clock at the start of the game, minutes after midnight (12:30). */
export const DECLINE_START_MIN = 12 * 60 + 30;
/** Index of the lunch card, whose cross dodges once. */
export const LUNCH_CARD = 0;
/** A click on the lunch cross this soon after it dodged hits where it was: nothing. */
export const DODGE_GRACE_S = 0.2;

/** One invitation. */
export interface Invitation {
  /** Play seconds it arrived, or null while it is still to come. */
  arriveAt: number | null;
  decided: 'accept' | 'decline' | null;
  decidedAt: number;
  /** The decline came from the player (not the clock). */
  byPlayer: boolean;
  /** The flower of a decline has landed. */
  landed: boolean;
}

/** State of DECLINE. */
export interface DeclineState extends GameStateBase {
  cards: Invitation[];
  /** Next card to arrive and when. */
  next: number;
  nextAt: number;
  /** The lunch card's cross has dodged (or been stamped MANDATORY). */
  lunchGag: boolean;
  /** Play seconds of the dodge. */
  lunchGagAt: number;
  doneAt: number | null;
}

/** Result of DECLINE. */
export interface DeclineResult {
  declined: number;
}

function open(state: DeclineState): number[] {
  const list: number[] = [];
  state.cards.forEach((card, i) => {
    if (card.arriveAt !== null && card.decided === null) list.push(i);
  });
  return list;
}

function decide(state: DeclineState, i: number, how: 'accept' | 'decline', byPlayer: boolean) {
  const card = state.cards[i];
  card.decided = how;
  card.decidedAt = state.t;
  card.byPlayer = byPlayer;
  emit(state, how, String(i));
  // Nothing waiting: the next invitation comes soon instead of on its slot.
  if (open(state).length === 0) state.nextAt = Math.min(state.nextAt, state.t + DECLINE_SOON_S);
}

function arrive(state: DeclineState): void {
  while (state.next < DECLINE_CARDS && state.t >= state.nextAt) {
    state.cards[state.next].arriveAt = state.nextAt;
    emit(state, 'arrive', String(state.next));
    state.next += 1;
    state.nextAt += DECLINE_SPACING_S;
  }
}

function press(state: DeclineState, input: MinigameInput): boolean {
  const waiting = open(state);
  if (input.target === 'enter') {
    if (waiting.length === 0) return false;
    decide(state, waiting[0], 'decline', true);
    return true;
  }
  const [kind, raw] = input.target.split(':');
  const i = Number(raw);
  if (!waiting.includes(i)) return false;
  if (kind === 'accept') {
    decide(state, i, 'accept', true);
    return true;
  }
  if (kind !== 'x') return false;
  if (i === LUNCH_CARD && !state.lunchGag) {
    state.lunchGag = true;
    state.lunchGagAt = state.t;
    emit(state, state.reduced ? 'mandatory' : 'dodge', String(i));
    return true;
  }
  // The cross just hopped away: the click lands where it was.
  if (i === LUNCH_CARD && !state.reduced && state.t - state.lunchGagAt < DODGE_GRACE_S) {
    return false;
  }
  decide(state, i, 'decline', true);
  return true;
}

/** The rules of DECLINE. */
export const DECLINE_RULES: MinigameRules<DeclineState, DeclineResult> = {
  id: 'decline',
  windowS: DECLINE_WINDOW_S,
  defaultResult: { declined: 0 },

  init(_rng: Rng, reducedMotion: boolean): DeclineState {
    return {
      ...baseState(reducedMotion),
      cards: Array.from({ length: DECLINE_CARDS }, () => ({
        arriveAt: null,
        decided: null,
        decidedAt: 0,
        byPlayer: false,
        landed: false,
      })),
      next: 0,
      nextAt: 0,
      lunchGag: false,
      lunchGagAt: -1,
      doneAt: null,
    };
  },

  step(state, dt, inputs): DeclineState {
    arrive(state);
    for (const input of inputs) {
      let changed = false;
      if (input.kind === 'press') changed = press(state, input);
      else if (input.kind === 'hover' && input.target === `x:${LUNCH_CARD}`) {
        // The pointer comes close: the lunch cross hops away once (no dodge with less motion).
        if (!state.reduced && !state.lunchGag && open(state).includes(LUNCH_CARD)) {
          state.lunchGag = true;
          state.lunchGagAt = state.t;
          emit(state, 'dodge', String(LUNCH_CARD));
          changed = true;
        }
      }
      if (changed) {
        state.inputs += 1;
        state.idleS = 0;
      }
    }
    state.t += dt;
    state.idleS += dt;
    arrive(state);
    for (const i of open(state)) {
      if (state.t >= selfAcceptAt(state, i)) decide(state, i, 'accept', false);
    }
    state.cards.forEach((card, i) => {
      const due = state.t >= card.decidedAt + DECLINE_FLOWER_S;
      if (card.decided === 'decline' && !card.landed && due) {
        card.landed = true;
        emit(state, 'flower', String(i));
      }
    });
    if (state.doneAt === null && state.cards.every((card) => card.decided !== null)) {
      const last = Math.max(...state.cards.map((card) => card.decidedAt));
      const settle = Math.max(DECLINE_OUTRO_S, DECLINE_FLOWER_S + 0.1);
      if (state.t >= last + settle) state.doneAt = state.t;
    }
    return state;
  },

  done(state): boolean {
    return state.doneAt !== null;
  },

  finish(state): DeclineState {
    while (state.next < DECLINE_CARDS) {
      state.cards[state.next].arriveAt = state.t;
      state.next += 1;
    }
    state.cards.forEach((card, i) => {
      if (card.decided === null) {
        card.decided = 'accept';
        card.decidedAt = state.t;
        emit(state, 'accept', String(i));
      }
      if (card.decided === 'decline') card.landed = true;
    });
    state.doneAt ??= state.t;
    return state;
  },

  result(state): DeclineResult {
    return { declined: state.cards.filter((card) => card.decided === 'decline').length };
  },

  lines(): readonly string[] {
    return [];
  },
};

/** Play seconds at which an open card accepts itself (Infinity before it arrived). */
export function selfAcceptAt(state: DeclineState, i: number): number {
  const at = state.cards[i].arriveAt;
  if (at === null) return Infinity;
  const wait = i < DECLINE_FIRST_CARDS ? DECLINE_FIRST_SELF_ACCEPT_S : DECLINE_SELF_ACCEPT_S;
  const dodged = i === LUNCH_CARD && state.lunchGag ? state.lunchGagAt + LUNCH_AFTER_DODGE_S : 0;
  return Math.max(at + wait, dodged);
}

/** Clock minutes after midnight: accepted blocks jump at once, declined ones run smoothly. */
export function declineClock(state: DeclineState): number {
  let minutes = DECLINE_START_MIN;
  for (const card of state.cards) {
    if (card.decided === 'accept') minutes += DECLINE_BLOCK_MIN;
    else if (card.decided === 'decline') {
      const k = Math.min(Math.max((state.t - card.decidedAt) / 1.2, 0), 1);
      minutes += DECLINE_BLOCK_MIN * k;
    }
  }
  return minutes;
}

/** Accepted cards so far (the haze thickens with each). */
export function acceptedCount(state: DeclineState): number {
  return state.cards.filter((card) => card.decided === 'accept').length;
}
