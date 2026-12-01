/**
 * The first hour after the intro, as data. Sunday (docs/ARRIVAL-V3.md 3.2): ride to the flat
 * alone, Franchovy throws the fob (CATCH!), move in, dinner with the flatmates, sleep. Monday:
 * the Walk at the Lido (until the Walk is built it sends the player on to the cowork), beat
 * Pablo once, Mapsky's pitch, the week 1 lock-in, then free time. Change the story here, not in
 * the system (CLAUDE.md, "Playful, short, guardrailed").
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
  /** Objectives that can be resumed after a reload; the ride needs the intro's trailer. */
  resumable: [
    'catch-key',
    'dinner',
    'sleep',
    'walk-lido',
    'go-to-cowork',
    'play-match',
    'hear-pitch',
    'lock-in',
    'free-time',
  ],
  /** Stored objectives that resume as another: a reload during the ride starts at the door. */
  resumeAs: { 'ride-to-flat': 'catch-key' } as Readonly<Record<string, string>>,
  /** The dinner table stands this far out from the door and this far along the wall, metres. */
  tableFrontM: 3.2,
  tableSideM: 2.6,
  /** Around the table the flatmates stand this far from its centre, metres. */
  tableSeatM: 1.1,
  /** A reload on Sunday evening puts the player this far in front of the door, metres. */
  resumeFrontM: 4,
  /** The last objective: an old "done" in storage resumes here. */
  last: 'free-time',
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

/** The objective chain: short and guided (Felix 2026-11-26, "playful, short, guardrailed"). */
export const OBJECTIVES: readonly ObjectiveDef[] = [
  {
    id: 'ride-to-flat',
    verb: 'ride',
    text: 'Ride to your flat',
    label: 'Your flat',
    target: { kind: 'location', nr: 3 },
    reachM: 22,
    stopBelowMps: 1.2,
    beat: 'at-door',
    next: 'catch-key',
    ringM: 6,
    beaconM: 220,
    // Alone on Sunday: the player's own thoughts keep the ride on track.
    leash: 'self',
    day: 'sunday',
  },
  {
    // CATCH! (B2, src/flat/catch.ts) ends it; it always ends with the fob in the hand.
    id: 'catch-key',
    verb: 'catch',
    text: 'Catch the fob · E or click when the ring glows',
    label: 'Catch',
    target: { kind: 'none' },
    beat: 'move-in',
    next: 'dinner',
    ringM: 0,
    beaconM: 0,
    day: 'sunday',
    resumeAtDoor: true,
  },
  {
    id: 'dinner',
    verb: 'dinner',
    text: 'Dinner with the flatmates',
    label: 'Dinner',
    target: { kind: 'door', frontM: STORY.tableFrontM, sideM: STORY.tableSideM },
    reachM: 2.6,
    beat: 'dinner',
    next: 'sleep',
    ringM: 1.4,
    beaconM: 5,
    leash: 'flat',
    day: 'sunday',
    resumeAtDoor: true,
  },
  {
    // The bed is behind the door; E there ends Sunday (B6).
    id: 'sleep',
    verb: 'sleep',
    text: 'Sleep · E at the door',
    label: 'Bed',
    target: { kind: 'door', frontM: 0.9 },
    useM: 2.6,
    usePrompt: 'E: go to bed',
    beat: 'sleep',
    next: 'walk-lido',
    ringM: 1,
    beaconM: 4,
    leash: 'flat',
    day: 'sunday',
    resumeAtDoor: true,
  },
  {
    // Monday. Until the Walk is built (docs/ARRIVAL-V3.md V3-5) the Lido sends you to the cowork,
    // so the goal says what happens there: a meeting, not the Walk.
    id: 'walk-lido',
    verb: 'lido',
    // From the flat it is a taxi ride, not a 2.7 km walk (CLAUDE.md, "avoid long walking"): the
    // chip names the call key (TAXI.callLabel), and on foot no walking route is drawn.
    text: 'Meet at the Lido · P: taxi',
    taxi: { beyondM: 300 },
    label: 'Lido',
    target: { kind: 'location', nr: 9 },
    reachM: 30,
    beat: 'lido-early',
    next: 'go-to-cowork',
    ringM: 6,
    beaconM: 160,
    leash: 'monday',
    day: 'monday',
  },
  {
    id: 'go-to-cowork',
    verb: 'cowork',
    text: 'Go to the cowork · P: taxi',
    // About 3 km from the Lido: a taxi ride like the first leg, no walking route on foot.
    taxi: { beyondM: 300 },
    label: 'Cowork',
    target: { kind: 'location', nr: 2 },
    reachM: 18,
    beat: 'pablo',
    next: 'play-match',
    ringM: 6,
    beaconM: 160,
    leash: 'brainorb',
    day: 'monday',
  },
  {
    // Only a won match ends it (src/minigames/pingpong/welcome.ts); the game calls complete().
    id: 'play-match',
    verb: 'tableTennis',
    text: 'Beat Pablo once',
    label: 'Table tennis',
    target: { kind: 'spot', name: 'tableTennis' },
    beat: 'won',
    next: 'hear-pitch',
    ringM: 2.2,
    beaconM: 7,
    leash: 'pablo',
    day: 'monday',
  },
  {
    // Ends when Mapsky's pitch is seen or skipped (src/talks).
    id: 'hear-pitch',
    verb: 'pitch',
    text: "Hear Mapsky's pitch",
    label: 'Mapsky',
    target: { kind: 'npc', id: 'mapsky' },
    next: 'lock-in',
    ringM: 1.6,
    beaconM: 6,
    leash: 'pablo',
  },
  {
    // Ends when the first Proof of Coffee is brewed (src/lockin); the words get explained here.
    // [F] Felix decides whether the lock-in belongs in the first hour (docs/FIRST-HOUR.md).
    id: 'lock-in',
    verb: 'lockIn',
    text: 'Lock in: your demo',
    label: 'Lock-in',
    target: { kind: 'point', x: 148.6, z: 736 },
    next: 'free-time',
    ringM: 2,
    beaconM: 8,
    leash: 'pablo',
  },
  {
    // The chain never ends empty: the chip always says what to do next.
    id: 'free-time',
    verb: 'freeTime',
    text: 'Free time · P: taxi · rematch Pablo · raise an antenna',
    label: 'Free time',
    target: { kind: 'none' },
    ringM: 0,
    beaconM: 0,
  },
];

/** From this objective on the taxi takes the player (the first ride is on Gigi). */
export const TAXI_FROM = 'go-to-cowork';

/** Story beats, played between objectives; Space skips the rest of a beat. */
export const BEATS: readonly BeatDef[] = [
  {
    // B1: park at the door; Franchovy opens it and throws the fob (CATCH! follows).
    id: 'at-door',
    endS: 3.6,
    steps: [
      // The scooter and the trailer stay at the flat: the next way is on foot or by taxi.
      { atS: 0, action: 'park', look: 'door' },
      { atS: 0.4, action: 'door-open' },
      { atS: 0.8, look: 'franchovy', speaker: 'FRANCHOVY', text: 'New flatmate? Catch.' },
      { atS: 3.5, look: 'free' },
    ],
  },
  {
    // B3. The camera frames each speaker (look) and hands the view back after the last line. A
    // look comes a moment before a figure's first line, so the camera is there when it speaks.
    id: 'move-in',
    endS: 14.9,
    steps: [
      { atS: 0, action: 'key', look: 'brainorb' },
      {
        atS: 0.4,
        speaker: 'BRAINORB',
        text: 'New flatmate! My 14 AI agents voted you in. 13 to 1. One is jealous.',
      },
      { atS: 5.8, speaker: 'BRAINORB', text: "Fourteen cables? You'll fit right in." },
      {
        atS: 9.4,
        speaker: 'LGTM',
        text: "Never hand your keys to anyone. Except me. I'm basically anyone.",
      },
      // Both flatmates go to the table: dinner is outside the door.
      { atS: 14.6, action: 'to-table', look: 'free' },
      { atS: 14.8, action: 'details-on' },
    ],
  },
  {
    // B4 and B5: dinner at the table, then tomorrow's plan. Tourist vein: behaviour only.
    id: 'dinner',
    endS: 14.9,
    steps: [
      { atS: 0, look: 'franchovy' },
      {
        atS: 0.3,
        speaker: 'FRANCHOVY',
        text: "I cook. If your agent says dinner's ready, ask me first.",
      },
      { atS: 4.75, look: 'brainorb' },
      {
        atS: 4.9,
        speaker: 'BRAINORB',
        text: 'Enjoy the quiet. Cruise ship Tuesday. Then the lane is a queue.',
      },
      {
        atS: 9.6,
        speaker: 'BRAINORB',
        text: 'Walk tomorrow. Lido, half four. Gigi says half four. He means it.',
      },
      { atS: 14.88, look: 'free' },
    ],
  },
  {
    // B6: E at the door. The sleep card (src/flat/sleep.ts) shows the Sunday day card, then
    // Monday 15:45; "wake" ends it, Space skips to it.
    id: 'sleep',
    endS: 7.5,
    steps: [
      { atS: 0, action: 'sleep' },
      { atS: 7.4, action: 'wake' },
    ],
  },
  {
    // Interim until the Walk (docs/ARRIVAL-V3.md V3-5): nobody at the Lido yet.
    id: 'lido-early',
    endS: 5,
    steps: [
      { atS: 0.2, speaker: 'YOU', text: 'Half four. Nobody. Island time. Cowork first, then.' },
    ],
  },
  {
    // No table prompt before Pablo asks: the beat is scripted until his last line.
    id: 'pablo',
    endS: 10.3,
    steps: [
      { atS: 0, look: 'pablo' },
      {
        atS: 0.4,
        speaker: 'PABLO',
        // [F] Felix decides: promises the captain's hat of week 6 without revealing more.
        text: 'Hola! I run the weeks. New captain every week. Not you. Yet.',
      },
      {
        atS: 5.2,
        speaker: 'PABLO',
        text: "House rule: table tennis is mandatory. Beat me once, you're in.",
      },
      { atS: 10.2, look: 'free' },
    ],
  },
  {
    id: 'won',
    endS: 10.6,
    steps: [
      // No taxi toast here: the first ride already unlocked it ("Sats only").
      { atS: 0, look: 'pablo' },
      {
        atS: 0.4,
        speaker: 'PABLO',
        text: 'You are in. Mapsky has a pitch. Nobody asked. Go anyway.',
      },
      {
        atS: 5,
        speaker: 'PABLO',
        text: 'Mapsky waits by the annex. Follow the arrow, E at Mapsky. Bring patience.',
      },
      { atS: 10.5, look: 'free' },
    ],
  },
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

/** What each companion says when the player wanders off; Gigi's lines need his release. */
export const GUARD_LINES: Readonly<Record<string, readonly { speaker: string; text: string }[]>> = {
  // Riding alone (the Sunday arrival): the player thinks it.
  self: [
    { speaker: 'YOU', text: "That's the airport road. I just came from there." },
    { speaker: 'YOU', text: 'The arrow points the other way. The arrow has been right so far.' },
  ],
  // For Tuesday's antenna run with Gigi in the trailer (docs/ARRIVAL-V3.md 6.4).
  gigi: [
    {
      speaker: 'GIGI',
      // needs Gigi's release
      text: "That's not the flat. That's the airport. You just came from there.",
    },
    {
      speaker: 'GIGI',
      // needs Gigi's release
      text: 'Funchal is the other way. The arrow knows. Trust the arrow.',
    },
  ],
  // Sunday evening at the flat: the table and the bed are right there.
  flat: [
    { speaker: 'FRANCHOVY', text: 'Dinner is here. Not down there. The food does not travel.' },
    { speaker: 'BRAINORB', text: 'The flat is behind you. My agents can see it from here.' },
  ],
  // Monday on the way to the Lido, alone.
  monday: [
    { speaker: 'YOU', text: 'The Lido is by the sea. The sea is the other way.' },
    { speaker: 'YOU', text: 'Half four at the Lido. The arrow knows. I do not.' },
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

/**
 * Gigi's lines from the trailer on the way to the flat; all need Gigi's release. They play only
 * with Gigi in the trailer, so not on the Sunday arrival (alone); they move to Tuesday's
 * antenna run (docs/ARRIVAL-V3.md 6.4).
 */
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
    trigger: { withinM: 600 },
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
