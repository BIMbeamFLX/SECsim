/**
 * The first objectives after the intro, as data: ride to the flat, move in, go to the cowork,
 * Pablo takes over, play a match. Change the story here, not in the system.
 *
 * Gigi's lines are fiction, not quotes; each one is marked and needs Gigi's release. Pablo is a
 * placeholder host without likeness. The flatmates BrainOrb and Franchovy are Street of SEC
 * roster characters (opt-in by registration); their lines are fiction in their canon voice.
 */
import type { BeatDef, ObjectiveDef, RideLine, ShotFraming } from './logic';

/** Tunables of the story system. */
export const STORY = {
  /** localStorage key of the active objective. */
  storageKey: 'secsim.story.v1',
  /** Objective a game without the intro starts at (or resumes from storage). */
  resumeDefault: 'go-to-cowork',
  /** Objectives that can be resumed after a reload; earlier ones need the intro's trailer. */
  resumable: ['go-to-cowork', 'play-match'],
  /** Seconds of play without a cinematic before a game without handover starts by itself. */
  autoStartS: 0.6,
  /** Seconds the HUD stays quiet after the handover, so the first frame shows one hint. */
  handoverQuietS: 6,
  /** Gap between two ride lines, seconds. */
  rideLineGapS: 7,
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

/** The objective chain. */
export const OBJECTIVES: readonly ObjectiveDef[] = [
  {
    id: 'ride-to-flat',
    text: 'Ride to your flat',
    label: 'Your flat',
    target: { kind: 'location', nr: 3 },
    reachM: 22,
    stopBelowMps: 1.2,
    beat: 'move-in',
    next: 'go-to-cowork',
    ringM: 6,
    beaconM: 220,
  },
  {
    id: 'go-to-cowork',
    text: 'Go to the cowork',
    label: 'Cowork',
    target: { kind: 'location', nr: 2 },
    reachM: 18,
    beat: 'pablo',
    next: 'play-match',
    ringM: 6,
    beaconM: 160,
  },
  {
    // The match itself is another package; it ends this objective with complete('play-match').
    id: 'play-match',
    text: 'Play a match',
    label: 'Table tennis',
    target: { kind: 'spot', name: 'tableTennis' },
    ringM: 2.2,
    beaconM: 7,
  },
];

/** Story beats, played between objectives. */
export const BEATS: readonly BeatDef[] = [
  {
    // The camera frames each speaker (look) and hands the view back after the last line. A
    // look comes a moment before a figure's first line, so the camera is there when it speaks.
    id: 'move-in',
    endS: 22.4,
    steps: [
      { atS: 0, action: 'gigi-off', look: 'gigi' },
      // needs Gigi's release
      { atS: 0.6, speaker: 'GIGI', text: "Drop anchor. Everybody ashore. That's mostly me." },
      {
        atS: 4.1,
        action: 'key',
        speaker: 'GIGI',
        // needs Gigi's release
        text: 'Your key. Never hand your keys to anyone. Except now.',
      },
      { atS: 8.4, action: 'door-open', look: 'door' },
      {
        atS: 9.2,
        look: 'brainorb',
        speaker: 'BRAINORB',
        text: 'New flatmate! My 14 AI agents voted you in. 13 to 1. One is jealous.',
      },
      {
        atS: 13.5,
        look: 'franchovy',
        speaker: 'FRANCHOVY',
        text: "I'm Franchovy. I cook. If your agent says dinner's ready, ask me first.",
      },
      {
        atS: 17.5,
        look: 'gigi',
        speaker: 'GIGI',
        // needs Gigi's release
        text: "Stow your bag. The cowork is close. Don't stop for cables.",
      },
      { atS: 22.3, action: 'details-on', look: 'free' },
    ],
  },
  {
    id: 'pablo',
    endS: 18.7,
    steps: [
      { atS: 0, look: 'gigi', ifFlag: 'gigi-dropped' },
      {
        atS: 0.5,
        speaker: 'GIGI',
        // needs Gigi's release
        // [F] Felix decides: a map wink; Maps stays unexplained.
        text: "Shortcut. It's on a map you don't have.",
        ifFlag: 'gigi-dropped',
      },
      { atS: 4.3, look: 'pablo' },
      {
        atS: 4.9,
        speaker: 'PABLO',
        // [F] Felix decides: promises the captain's hat of week 6 without revealing more.
        text: 'Hola! I run the weeks. Every week a new captain. This week: not you. Yet.',
      },
      {
        atS: 9.3,
        speaker: 'PABLO',
        text: 'House rules: ship on Friday, walk on Monday, table tennis is mandatory.',
      },
      {
        atS: 13.7,
        speaker: 'PABLO',
        text: 'The table is free. Like the software. Show me your backhand.',
      },
    ],
  },
];

/** Gigi's lines from the trailer on the way to the flat; all need Gigi's release. */
export const RIDE_LINES: readonly RideLine[] = [
  {
    id: 'uptime',
    during: 'ride-to-flat',
    speaker: 'GIGI',
    // needs Gigi's release
    text: "Fun fact: this trailer has better uptime than Banco Lentíssimo. And it's a trailer.",
    trigger: { afterM: 300 },
  },
  {
    id: 'stairs',
    during: 'ride-to-flat',
    speaker: 'GIGI',
    // needs Gigi's release
    text: 'Harbour down there, Monte up there. In between: stairs. I counted twice. Two numbers.',
    trigger: { withinM: 1300 },
  },
  {
    id: 'door',
    during: 'ride-to-flat',
    speaker: 'GIGI',
    // needs Gigi's release
    text: 'Slow down. Our flat is the one with the door. They all have doors. Slow down anyway.',
    // Close enough that the flat is the next thing, not a bend and a junction away.
    trigger: { withinM: 140 },
  },
];

/** Item toasts by action name. */
export const ITEMS: Readonly<Record<string, { title: string; note: string }>> = {
  key: {
    title: 'New item: flat key',
    note: "Orange fob. Self-custody starts at home. There is no 'forgot key' button.",
  },
};
