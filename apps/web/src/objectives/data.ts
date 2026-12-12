/**
 * The story of week 1 as data, Sunday arrival to Friday night (docs/W1-DEMO-SPEC.md, section 1):
 * the chain is composed from one file per stretch of the week (src/objectives/week1), each
 * exporting its objectives and beats, then free time. Change the story there, not in the
 * system (CLAUDE.md, "Playful, short, guardrailed").
 *
 * Gigi's lines are fiction, not quotes; each one is marked and needs Gigi's release. Pablo is a
 * placeholder host without likeness. The flatmates BrainOrb and Franchovy are Street of SEC
 * roster characters (opt-in by registration); their lines are fiction in their canon voice.
 */
import type { BeatDef, ObjectiveDef, ShotFraming } from './logic';
import * as friday from './week1/friday.data';
import * as heist from './week1/heist.data';
import * as mondayAm from './week1/monday-am.data';
import * as mondayBbq from './week1/monday-bbq.data';
import * as mondayWalk from './week1/monday-walk.data';
import * as sunday from './week1/sunday.data';

/** Tunables of the story system. */
export const STORY = {
  /** localStorage key of the active objective. */
  storageKey: 'secsim.story.v1',
  /** Objective a game without the intro starts at (or resumes from storage). */
  resumeDefault: 'go-to-cowork',
  /**
   * Objectives that can be resumed after a reload: every step of week 1 but the two rides that
   * need their start (the intro's handover, the rabbit's route), and free time.
   */
  resumable: [
    'catch-key',
    'dinner',
    'sleep',
    'go-to-cowork',
    'hear-kickoff',
    'to-lido',
    'rent-kick',
    'follow-smoke',
    'pay-poncha',
    'taxi-home',
    'sleep-mon',
    'market-coffee',
    'sleep-tue',
    'notices-0600',
    'harbour-crate',
    'sleep-wed',
    'bank-ticket',
    'sleep-thu',
    'lock-in',
    'play-match',
    'demo-w1',
    'bbq-friday',
    'bedside-notes',
    'week-end',
    'free-time',
  ],
  /**
   * Stored objectives that resume as another: a reload during the ride starts at the door, one
   * during the rabbit's ride at the rental row.
   */
  resumeAs: { 'ride-to-flat': 'catch-key', 'follow-rabbit': 'rent-kick' } as Readonly<
    Record<string, string>
  >,
  /** Scooter parking in front of the flat, metres out and to the side. */
  parkFrontM: 3.2,
  parkSideM: 2.6,
  /** A reload on Sunday evening puts the player this far in front of the door, metres. */
  resumeFrontM: 4,
  /** The last objective: an old "done" in storage resumes here. */
  last: 'free-time',
  /** Seconds of play without a cinematic before a game without handover starts by itself. */
  autoStartS: 0.6,
  /** Seconds the HUD stays quiet after the handover, so the first frame shows one hint. */
  handoverQuietS: 6,
  /** Gigi walks home to the cowork once the player is this far from him, metres. */
  gigiLeavesM: 70,
  /** Doors are searched on walls within this distance of the flat's arrival point, metres. */
  doorSearchM: 30,
  /** Flatmates stand this far in front of the door, metres, and this far apart. */
  flatmateFrontM: 1.9,
  flatmateApartM: 1.5,
  /** Gigi steps off this far beside the trailer, metres. */
  gigiSideM: 1.3,
  /** Seconds the door takes to swing open. */
  doorOpenS: 0.9,
  /** Seconds an item toast stays. */
  toastS: 3.6,
} as const;

/** Framing of the guided shots in the beats: three-quarter views at eye level. */
export const SHOT: ShotFraming = {
  figureM: 3.4,
  doorM: 5.4,
  headM: 1.45,
  doorLookM: 1.35,
  liftM: 0.2,
  sideRad: 0.42,
  talkSideRad: 0.8,
  pairMinM: 0.6,
  pairMaxM: 7,
  pairHalfRad: 0.5,
  pairBodyM: 0.5,
  pairEyeMaxM: 9,
};

/** The objective chain: short and guided (Felix 2026-11-26, "playful, short, guardrailed"). */
export const OBJECTIVES: readonly ObjectiveDef[] = [
  ...sunday.objectives,
  ...mondayAm.objectives,
  ...mondayWalk.objectives,
  ...mondayBbq.objectives,
  ...heist.objectives,
  ...friday.objectives,
  {
    // The chain never ends empty: the chip always says what to do next.
    id: 'free-time',
    verb: 'freeTime',
    // needs Pablo's release
    text: 'Free time · P: taxi · rematch Pablo · raise an antenna',
    label: 'Free time',
    target: { kind: 'none' },
    ringM: 0,
    beaconM: 0,
  },
];

/** Story beats, played between objectives; Space skips the rest of a beat. */
export const BEATS: readonly BeatDef[] = [
  ...sunday.beats,
  ...mondayAm.beats,
  ...mondayWalk.beats,
  ...mondayBbq.beats,
  ...heist.beats,
  ...friday.beats,
];

/**
 * Soft guardrails: when the goal gets leashM further away than at the start of the objective,
 * the companion says one line and the camera turns gently to the goal. No wall, no stop.
 */
export const GUARD = {
  /** Metres beyond the start distance before the first line. */
  leashM: 250,
  /** Metres beyond the start distance from which "back on track" is offered. */
  lostM: 600,
  /** Seconds the scooter may sit still under throttle before "back on track" is offered. */
  stuckS: 6,
  /** Below this speed with throttle, m/s, the scooter counts as stuck. */
  stuckMps: 0.5,
  /** Seconds between two leash lines. */
  lineGapS: 25,
  /** Back on track puts the player this far before the goal, metres. */
  respawnBeforeM: 60,
  /** The camera turns only after this long without look input, seconds, and over turnS. */
  calmS: 2,
  turnS: 0.8,
  /** Key and prompt of "back on track". */
  respawnKey: 'Backspace',
  respawnPrompt: 'Lost? Backspace: back on track',
} as const;

/** What each companion says when the player wanders off. */
export const GUARD_LINES: Readonly<Record<string, readonly { speaker: string; text: string }[]>> = {
  // Riding alone (the Sunday arrival): the player thinks it.
  self: [
    { speaker: 'YOU', text: "That's the airport road. I just came from there." },
    { speaker: 'YOU', text: 'The arrow points the other way. The arrow has been right so far.' },
  ],
  // Sunday evening at the flat: the table and the bed are right there.
  flat: [
    { speaker: 'FRANCHOVY', text: 'Dinner is here. Not down there. The food does not travel.' },
    { speaker: 'BRAINORB', text: 'The flat is behind you. My agents can see it from here.' },
  ],
  // Tuesday to Friday, off to the day's one stop: LGTM keeps count.
  lgtm: [
    { speaker: 'LGTM', text: 'Wrong way. I checked. Twice. The arrow agrees with me.' },
    { speaker: 'LGTM', text: 'The goal is the other way. P calls a taxi. I would, but no hands.' },
  ],
  brainorb: [
    { speaker: 'BRAINORB', text: 'My agents say you are lost. My agents are usually lost too.' },
    { speaker: 'BRAINORB', text: 'Cowork is the other way. Or press P and a taxi finds it.' },
  ],
  pablo: [
    { speaker: 'PABLO', text: 'The cowork is behind you. The fun is behind you. Turn around.' },
    { speaker: 'PABLO', text: 'Exploring already? Respect. The goal is still the other way.' },
  ],
};

/** Item toasts by action name. */
export const ITEMS: Readonly<Record<string, { title: string; note: string }>> = {
  key: {
    title: 'New item: flat key',
    note: "Orange fob. Self-custody starts at home. There is no 'forgot key' button.",
  },
  // Monday at the barbecue: Franchovy's run list for the week.
  slip: {
    title: "Franchovy's slip",
    note: 'Tue: Market Hall, coffee. Wed: harbour, crate. Thu: bank, a number.',
  },
  // The grey gentleman's flyer, left after his photo.
  flyer: {
    title: 'A grey flyer',
    note: 'Time-Savings Bank · We turn coffee breaks into billable hours.',
  },
};
