/**
 * Monday evening, the barbecue at Câmara de Lobos (docs/W1-DEMO-SPEC.md rows 11 to 14): follow
 * the smoke to Franchovy, his slip for the week and the grey gentleman's camera, a poncha at
 * Zé's grill, the taxi home, bed. The steps start on the Câmara stage (world/stage); the
 * barbecue part (src/week1/monday/bbq.ts) runs the actions, Zé's lines are in
 * barbecue/barbecue.data.ts. Lines marked PROPOSAL in the spec are Claude's, to be confirmed.
 */
import { hoursOf } from '../../calendar/days';
import { STAGE, STAGE_SPOTS } from '../../world/stage/data';
import type { BeatDef, ObjectiveDef } from '../logic';
import { sleepStep } from './steps';

/**
 * Where the stage's steps start after a reload or a jump. Camera yaw: forward is (-sin yaw,
 * -cos yaw), so a spot's facing is the yaw facing - PI.
 */
const START = {
  /** Out of the tunnel the Walk came through, looking east into the stage. */
  exit: STAGE.exit,
  /** In front of Zé's grill, looking north at him over the coals. */
  grill: {
    x: STAGE_SPOTS.buyer.x,
    z: STAGE_SPOTS.buyer.z,
    yaw: STAGE_SPOTS.buyer.facing - Math.PI,
  },
  /** Beside the taxi lane, 3 m up the deck from the stop, looking west where the taxi comes. */
  pickup: { x: STAGE.pickup.x, z: STAGE.pickup.z - 3, yaw: Math.PI / 2 },
} as const;

export const objectives: readonly ObjectiveDef[] = [
  {
    id: 'follow-smoke',
    verb: 'dinner',
    text: 'Find Franchovy by the grill',
    label: 'Barbecue',
    target: { kind: 'npc', id: 'franchovy' },
    reachM: 3,
    beat: 'slip',
    next: 'pay-poncha',
    ringM: 1.6,
    beaconM: 8,
    guide: 'beacon',
    day: 'monday',
    hours: hoursOf('17:30'),
    startAt: START.exit,
    help: {
      by: 'FRANCHOVY',
      line: 'Follow the smoke to my table. No app needed. Smoke never hallucinates.',
    },
  },
  {
    // Zé's grill ends it (bbq.ts): E · Poncha · 3,000 sats, or 2 · a story for free.
    id: 'pay-poncha',
    verb: 'pay',
    text: 'Poncha at the grill · E at Zé',
    label: 'Zé',
    target: { kind: 'npc', id: 'ze' },
    beat: 'poncha',
    next: 'taxi-home',
    ringM: 1.6,
    beaconM: 6,
    day: 'monday',
    hours: hoursOf('17:40'),
    startAt: START.grill,
    help: { by: 'ZÉ', line: 'E pays in sats. 2 pays with a story. Bad stories welcome.' },
  },
  {
    id: 'taxi-home',
    verb: 'taxi',
    text: 'Home · P: taxi',
    taxi: { beyondM: 300 },
    label: 'Your flat',
    target: { kind: 'location', nr: 3 },
    reachM: 22,
    beat: 'home',
    next: 'sleep-mon',
    ringM: 6,
    beaconM: 160,
    leash: 'lgtm',
    day: 'monday',
    hours: hoursOf('20:00'),
    startAt: START.pickup,
    help: { by: 'LGTM', line: 'P calls a taxi. It takes you home. I would drive, but no hands.' },
  },
  sleepStep('sleep-mon', 'monday', '20:30', 'market-coffee', {
    by: 'BRAINORB',
    line: 'E at the door. The clanker just asked how much paint we have left.',
  }),
];

export const beats: readonly BeatDef[] = [
  {
    // Franchovy's run list for the week, then the grey gentleman's camera. One toast at a time:
    // the slip's stays up 3.6 s (STORY.toastS) before the flyer's replaces it.
    id: 'slip',
    endS: 11,
    steps: [
      { atS: 0, look: 'franchovy' },
      {
        atS: 0.3,
        speaker: 'FRANCHOVY',
        text: "Friday. Coffee with Scarf before the bank calls our number. Here’s the list.",
      },
      { atS: 3.3, action: 'slip' },
      { atS: 5.1, look: 'photographer', action: 'frame-photo' },
      // The flash, the word CLICK and the flyer's toast (week1/monday/grey.ts).
      { atS: 6.9, action: 'photo' },
      // A caption, no speaker: the grey gentleman never says a word.
      { atS: 6.95, speaker: '', text: 'CLICK. My calendar. Friday. Ten minutes.' },
      {
        atS: 8.5,
        look: 'franchovy',
      },
      {
        atS: 10.65,
        exchange: {
          speaker: 'FRANCHOVY',
          evidence: 'calendar',
          text: 'Grey Gentleman. His bank sells your free time to your boss. He just spotted ten minutes.',
          replies: [
            {
              label: 'Why get a bank ticket?',
              speaker: 'FRANCHOVY',
              text: 'Take a ticket Thursday. Let’s see what comes first on Friday. Coffee or your turn?',
            },
            {
              label: 'Did he get my good side?',
              speaker: 'FRANCHOVY',
              text: 'He cropped you out. All he wants is the gap in your calendar.',
            },
          ],
        },
      },
      { atS: 10.85, look: 'free' },
    ],
  },
  {
    // Three skewers later: the action "evening" cuts to the taxi lane at eight. The cut (2.5 s)
    // ends before the beat does, so the taxi step starts on a clear screen.
    id: 'poncha',
    endS: 8.2,
    // The chip names the taxi only once the cut has moved the scene to the taxi lane.
    chipHoldS: 5.4,
    // Give Zé the last word at the grill.
    steps: [
      {
        atS: 0.3,
        look: 'ze',
        speaker: 'ZÉ',
        text: 'Hand-grilled. No agent touched it. You can taste the difference.',
      },
      { atS: 5.4, look: 'free', action: 'evening' },
    ],
  },
  {
    // At the flat door. The first paid ride ends on the driver's line (taxi/data.ts
    // TAXI_LINES.unlocked), said at the drop, as this beat starts (a skipped ride) or earlier:
    // BrainOrb waits until it has had its time on the subtitle (lineSeconds, 3.66 s).
    id: 'home',
    endS: 8.4,
    steps: [
      { atS: 0, look: 'brainorb' },
      {
        atS: 3.7,
        speaker: 'BRAINORB',
        text: 'LGTM set an alarm for Wednesday, six. I did not stop it.',
      },
      { atS: 8.25, look: 'free' },
    ],
  },
];
