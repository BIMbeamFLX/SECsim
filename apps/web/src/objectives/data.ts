/**
 * The first objectives after the intro, as data: ride to the flat, move in, go to the cowork,
 * Pablo takes over, play a match. Change the story here, not in the system.
 *
 * Gigi's lines are fiction, not quotes; each one is marked and needs Gigi's release. Pablo is a
 * placeholder host without likeness. Kai and Mira are invented flatmates, anonymous.
 */
import type { BeatDef, ObjectiveDef, RideLine } from './logic';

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
    id: 'move-in',
    endS: 20.5,
    steps: [
      // needs Gigi's release
      { atS: 0, action: 'gigi-off', speaker: 'GIGI', text: 'Last stop. Everybody out. Mostly me.' },
      {
        atS: 3.6,
        action: 'key',
        speaker: 'GIGI',
        // needs Gigi's release
        text: 'Your key. Never hand your keys to anyone. Except now.',
      },
      { atS: 7.8, action: 'door-open' },
      {
        atS: 8.3,
        speaker: 'KAI',
        text: 'New flatmate! I run 14 AI agents. They all agree the bug is your fault.',
      },
      {
        atS: 12.6,
        speaker: 'MIRA',
        text: "I'm Mira. Three frames, eleven hours. It's not slow, it's a statement.",
      },
      // needs Gigi's release
      { atS: 16.9, speaker: 'GIGI', text: 'Drop your bag. The cowork is close. Meet me there.' },
      { atS: 20.4, action: 'details-on' },
    ],
  },
  {
    id: 'pablo',
    endS: 14.5,
    steps: [
      // needs Gigi's release
      { atS: 0, speaker: 'GIGI', text: 'Shortcut. Do not ask.', ifFlag: 'gigi-dropped' },
      {
        atS: 2.4,
        speaker: 'PABLO',
        text: 'Hola! I run the weeks here. Most people find the bakery first.',
      },
      {
        atS: 6.4,
        speaker: 'PABLO',
        text: 'House rules: ship on Friday, walk on Monday, table tennis is mandatory.',
      },
      { atS: 10.8, speaker: 'PABLO', text: 'The table is free. Show me your backhand.' },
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
    text: 'Fun fact: this trailer has better uptime than most banks.',
    trigger: { afterM: 300 },
  },
  {
    id: 'stairs',
    during: 'ride-to-flat',
    speaker: 'GIGI',
    // needs Gigi's release
    text: 'Down there, the harbour. Up there, Monte. In between: stairs. So many stairs.',
    trigger: { withinM: 1300 },
  },
  {
    id: 'door',
    during: 'ride-to-flat',
    speaker: 'GIGI',
    // needs Gigi's release
    text: 'Slow down. Our flat is the one with the door. They all have doors. Slow down anyway.',
    trigger: { withinM: 330 },
  },
];

/** Item toasts by action name. */
export const ITEMS: Readonly<Record<string, { title: string; note: string }>> = {
  key: { title: 'New item: flat key', note: 'Orange fob. Self-custody starts at home.' },
};
