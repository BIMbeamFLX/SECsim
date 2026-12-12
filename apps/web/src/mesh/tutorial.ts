/**
 * The guided first run of First Light (Felix, 2026-11-26: "I don't understand the antenna
 * game."), as a pure step machine: every step advances only when the player does it. Walk to
 * the crate, take an antenna (E), stand under the cowork roof, hold Q and watch the preview,
 * release to plant ("On air!"), break one on purpose behind a wall to see the why-not sign, pick
 * it up again (X), then the goal. K skips at any step. Lines: ui/howto.data.ts (MESH_GUIDE).
 */

/** The steps, in order, then done. */
export type TutorStep =
  | 'crate'
  | 'take'
  | 'roof'
  | 'aim'
  | 'plant'
  | 'onair'
  | 'fail'
  | 'pickup'
  | 'goal'
  | 'done';

export const TUTOR_STEPS: readonly TutorStep[] = [
  'crate',
  'take',
  'roof',
  'aim',
  'plant',
  'onair',
  'fail',
  'pickup',
  'goal',
  'done',
];

/** Steps the player only reads: they move on after a while, or with Enter. */
export const TUTOR_READ_S: Partial<Record<TutorStep, number>> = { onair: 4.5, goal: 9 };
/** Seconds of looking with Q held before the aim step counts. */
export const TUTOR_LOOK_S = 1.2;

/** A correction under the line of a step, or null. */
export type TutorNote = 'notYet' | 'onAirAnyway' | null;

/** Where the guided run stands. */
export interface TutorState {
  step: TutorStep;
  /** Seconds in this step. */
  stepS: number;
  /** Seconds with Q held in the aim step. */
  lookS: number;
  note: TutorNote;
  skipped: boolean;
}

/** What the mesh knows each frame. */
export interface TutorFacts {
  /** Standing at a crate that has antennas. */
  nearCrate: boolean;
  /** An antenna on the back. */
  carrying: boolean;
  /** Standing under the cowork roof perch. */
  nearRoof: boolean;
  /** Q is held. */
  aiming: boolean;
}

/** Something the player did. */
export type TutorEvent =
  | { type: 'tick'; dt: number; facts: TutorFacts }
  | { type: 'plant'; onAir: boolean }
  | { type: 'pickup' }
  /** Enter on a read step. */
  | { type: 'next' }
  /** K: skip the tour. */
  | { type: 'skip' };

/** A fresh tour at its first step. */
export function startTutor(): TutorState {
  return { step: 'crate', stepS: 0, lookS: 0, note: null, skipped: false };
}

/** True while the tour runs. */
export function tutorActive(state: TutorState | null): boolean {
  return state !== null && state.step !== 'done';
}

function to(state: TutorState, step: TutorStep, note: TutorNote = null): TutorState {
  return { ...state, step, stepS: 0, lookS: 0, note };
}

/** The steps before the first antenna stands: a fresh plant ends them. */
const BEFORE_PLANT: readonly TutorStep[] = ['crate', 'take', 'roof', 'aim', 'plant'];

/** The tour after one event. */
export function reduceTutor(state: TutorState, event: TutorEvent): TutorState {
  if (state.step === 'done') return state;
  if (event.type === 'skip') return { ...to(state, 'done'), skipped: true };
  if (event.type === 'next') {
    if (TUTOR_READ_S[state.step] === undefined) return state;
    return to(state, TUTOR_STEPS[TUTOR_STEPS.indexOf(state.step) + 1]);
  }
  if (event.type === 'plant') {
    if (BEFORE_PLANT.includes(state.step)) {
      // On air: the loop is learnt, whichever way. Not on air: pick it up, try the roof.
      return event.onAir ? to(state, 'onair') : { ...to(state, 'plant'), note: 'notYet' };
    }
    if (state.step === 'fail') {
      return event.onAir ? { ...state, note: 'onAirAnyway' } : to(state, 'pickup');
    }
    return state;
  }
  if (event.type === 'pickup') {
    if (state.step === 'pickup') return to(state, 'goal');
    // A note asked for X: the step goes on from where the player stands now.
    if (state.note !== null) return { ...state, note: null };
    return state;
  }
  const { dt, facts } = event;
  const next: TutorState = { ...state, stepS: state.stepS + Math.max(dt, 0) };
  switch (state.step) {
    case 'crate':
      if (facts.carrying) return to(next, 'roof');
      return facts.nearCrate ? to(next, 'take') : next;
    case 'take':
      return facts.carrying ? to(next, 'roof') : next;
    case 'roof':
      if (!facts.carrying && !facts.aiming) return next.stepS > 0.5 ? to(next, 'take') : next;
      return facts.nearRoof ? to(next, 'aim') : next;
    case 'aim': {
      const lookS = facts.aiming ? next.lookS + Math.max(dt, 0) : 0;
      return lookS >= TUTOR_LOOK_S ? to(next, 'plant') : { ...next, lookS };
    }
    case 'plant':
      // Q let go without a plant: hands empty (dropped it on the scooter, say) go back to the
      // crate; an antenna in hand (picked up after a dark plant) goes back to the roof.
      if (facts.aiming || state.note !== null || next.stepS <= 0.5) return next;
      return to(next, facts.carrying ? 'roof' : 'take');
    case 'onair':
    case 'goal': {
      const read = TUTOR_READ_S[state.step] ?? 0;
      return next.stepS >= read ? to(next, TUTOR_STEPS[TUTOR_STEPS.indexOf(state.step) + 1]) : next;
    }
    default:
      return next;
  }
}

/** Number of the step for "Step n of m" (1-based; done counts as the last). */
export function tutorNumber(step: TutorStep): { n: number; total: number } {
  const total = TUTOR_STEPS.length - 1;
  return { n: Math.min(TUTOR_STEPS.indexOf(step) + 1, total), total };
}

/** What the goal chip points at during a step. */
export type TutorTarget = 'crate' | 'roof' | 'onair' | 'lane' | 'stake' | 'place';

/**
 * Where the goal chip points during a step: the crate, the roof, the fresh antenna, the lane of
 * the deliberate failure, the red antenna, the nearest dark place. Every step has one, so the
 * chip never shows another goal while the tour runs.
 */
export function tutorTarget(state: TutorState, carrying: boolean): TutorTarget | null {
  switch (state.step) {
    case 'crate':
    case 'take':
      return 'crate';
    case 'roof':
    case 'aim':
    case 'plant':
      return 'roof';
    case 'onair':
      return 'onair';
    case 'fail':
      return carrying ? 'lane' : 'crate';
    case 'pickup':
      return 'stake';
    case 'goal':
      return 'place';
    default:
      return null;
  }
}

/** Which "Next:" line the Bay channel box shows during a step (ui/howto.data.ts GUIDE_NEXT). */
export type TutorNextId =
  | 'crate'
  | 'take'
  | 'roof'
  | 'aim'
  | 'plant'
  | 'onair'
  | 'failTake'
  | 'failCarry'
  | 'pickup'
  | 'goal'
  | 'note';

/** The "Next:" line of a step; a correction asks for X first. Null when the tour is over. */
export function tutorNext(state: TutorState, carrying: boolean): TutorNextId | null {
  if (state.step === 'done') return null;
  if (state.note !== null) return 'note';
  if (state.step === 'fail') return carrying ? 'failCarry' : 'failTake';
  return state.step;
}

/**
 * True if the guided run may show its coach, goal chip and "Next:" line. While the goal chip
 * names a story quest ('play') it waits until the player picks the game: E at a crate or the
 * Games tab (repair round 1: two games never fight over the chip).
 */
export function tutorShown(show: 'all' | 'play' | 'none', chosen: boolean): boolean {
  return chosen || show !== 'play';
}

/** What decides whether the antenna crate carries its tall goal beam. */
export interface CrateBeaconFacts {
  /** True while the week gate holds First Light (fresh save before week 4). */
  held: boolean;
  /** The hole is solved. */
  done: boolean;
  /** Antennas standing. */
  planted: number;
  /** True while the player carries an antenna. */
  carrying: boolean;
  /** True while the guided run's step is "get an antenna". */
  tourCrate: boolean;
}

/**
 * True if the crate glows as a goal: until the first antenna stands, or while the guided run
 * asks for one. Never while the week gate holds the game: then the crate is only scenery.
 */
/**
 * True if a node gets its halo and beam: on air or the gateway, and never while the week gate
 * holds First Light, so the cowork roof shows no antenna beam before week 4 (repair round 1).
 */
export function nodeGlows(status: string, held: boolean): boolean {
  return !held && (status === 'onAir' || status === 'gateway');
}

export function crateBeacon(f: CrateBeaconFacts): boolean {
  if (f.held) return false;
  return (!f.done && f.planted === 0 && !f.carrying) || f.tourCrate;
}

/**
 * True if X may pick an antenna up now: always outside the tour; inside it only where a step or
 * a correction asks for it, so the one good antenna is not offered back during the tour.
 */
export function tutorAllowsPickup(state: TutorState | null): boolean {
  if (!state || state.step === 'done') return true;
  return state.step === 'pickup' || state.note !== null;
}
