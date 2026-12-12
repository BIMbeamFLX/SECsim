/**
 * Tuesday to Thursday, the heist for Friday's demo (docs/W1-DEMO-SPEC.md rows 15 to 21): one
 * stop a day, short trips, then the cut to the evening and bed. Coffee at the Market Hall, the
 * notice board at six and the crate on the mole, a ticket at the bank. The stops themselves are
 * in src/week1/heist; each ends its step there, and the places come from its places.ts.
 */
import { hoursOf } from '../../calendar/days';
import { BANK } from '../../week1/heist/lines.data';
import { CRATE_AT } from '../../week1/heist/places';
import type { BeatDef, ObjectiveDef } from '../logic';
import { facing, sleepStep } from './steps';

/** The front of the annex door, where the notice board hangs at dawn. */
const ANNEX_DOOR = { x: 168, z: 758 } as const;
/** The FIAT LUX branch door, near the bank's approach. */
const BANK_DOOR = { x: 574.6, z: 1104.35 } as const;
/** On the mole, 2 m in front of the crate's lock: a reload starts within reach of E. */
const CRATE_FRONT = { x: CRATE_AT.x, z: CRATE_AT.z - 2 } as const;

export const objectives: readonly ObjectiveDef[] = [
  {
    // The vendor ends it once the coffee is bought and his lines are said; the cut takes the
    // day to the evening.
    id: 'market-coffee',
    verb: 'coffee',
    text: 'Market Hall: coffee for the demo · P: taxi',
    taxi: { beyondM: 300 },
    label: 'Market Hall',
    target: { kind: 'location', nr: 6 },
    beat: 'coffee',
    next: 'sleep-tue',
    ringM: 6,
    beaconM: 160,
    leash: 'lgtm',
    day: 'tuesday',
    hours: hoursOf('08:30'),
    resumeAtDoor: true,
    help: {
      by: 'FRANCHOVY',
      line: 'Market Hall, the coffee stall. One kilo. Not the bag with flags.',
    },
  },
  sleepStep('sleep-tue', 'tuesday', '19:30', 'notices-0600', {
    by: 'BRAINORB',
    line: 'E at the door. Come see what the whisk is wearing. Six comes early.',
  }),
  {
    // A forged notice's seal checked in the dawn courtyard ends it, once the player is back out.
    id: 'notices-0600',
    verb: 'seal',
    text: '06:00 · Cowork: the notice board',
    label: 'Notice board',
    target: { kind: 'point', x: ANNEX_DOOR.x, z: ANNEX_DOOR.z },
    beat: 'notice',
    next: 'harbour-crate',
    ringM: 2,
    beaconM: 8,
    leash: 'lgtm',
    day: 'wednesday',
    hours: hoursOf('06:00'),
    resumeAtDoor: true,
    help: { by: 'LGTM', line: 'Annex door, E. Check the seals on the board. Or I check them.' },
  },
  {
    // The open crate ends it (the code, a bica for Shadrach, or LGTM), once its lines are said.
    id: 'harbour-crate',
    verb: 'crate',
    text: 'Harbour: the crate on the mole · P: taxi',
    taxi: { beyondM: 300 },
    label: 'Crate',
    target: { kind: 'location', nr: 4 },
    beat: 'crate',
    next: 'sleep-wed',
    ringM: 6,
    beaconM: 160,
    leash: 'lgtm',
    day: 'wednesday',
    hours: hoursOf('07:00'),
    startAt: facing(CRATE_FRONT, CRATE_AT),
    help: { by: 'SHADRACH', line: 'The crate is on the mole. Two digits. The board knows them.' },
  },
  sleepStep('sleep-wed', 'wednesday', '19:30', 'bank-ticket', {
    by: 'BRAINORB',
    line: 'E at the door. One quick poncha. The bank opens at half eight.',
  }),
  {
    // The FIAT LUX room ends it (week1/heist/bank.ts): the ticket in hand, back on the street,
    // kept at once or after the wait of at most 20 s. The ticket is free.
    id: 'bank-ticket',
    verb: 'bank',
    text: 'FIAT LUX: take a number · P: taxi',
    taxi: { beyondM: 300 },
    label: 'FIAT LUX',
    target: { kind: 'point', x: BANK_DOOR.x, z: BANK_DOOR.z },
    beat: 'ticket',
    next: 'sleep-thu',
    ringM: 2,
    beaconM: 12,
    leash: 'lgtm',
    day: 'thursday',
    hours: hoursOf('08:30'),
    resumeAtDoor: true,
    help: { by: 'FRANCHOVY', line: 'FIAT LUX, the grey branch. E at the door. Take a number.' },
  },
  sleepStep('sleep-thu', 'thursday', '19:30', 'lock-in', {
    by: 'BRAINORB',
    line: 'E at the door. We saved you a glass. Demo Day tomorrow.',
  }),
];

export const beats: readonly BeatDef[] = [
  {
    id: 'coffee',
    endS: 5.6,
    steps: [
      {
        atS: 0.3,
        speaker: 'YOU',
        text: 'That tin’s 21 seconds slow. Same as the bakery. They’ve never met.',
      },
      { atS: 5.4, action: 'day-cut' },
    ],
  },
  {
    // BrainOrb waits at the annex door (week1/heist/dawn.ts); the guided camera turns its shot
    // of him clear of the annex walls.
    id: 'notice',
    endS: 5,
    steps: [
      { atS: 0, look: 'brainorb' },
      {
        atS: 0.3,
        speaker: 'BRAINORB',
        text: 'I faked it. I wanted one game before everyone got good.',
      },
      {
        atS: 4.7,
        exchange: {
          speaker: 'LGTM',
          evidence: 'cat',
          text: 'I had the notice independently reviewed.',
          replies: [
            { label: 'By whom?', speaker: 'LGTM', text: 'Me. In a private tab. The cat abstained.' },
            {
              label: 'Can a signed receipt be wrong?',
              speaker: 'LGTM',
              text: 'I signed “I am a dolphin”. Check the seal. Then check for fins.',
            },
          ],
        },
      },
      { atS: 4.9, look: 'free' },
    ],
  },
  {
    id: 'crate',
    endS: 4.4,
    steps: [
      { atS: 0.3, speaker: 'SHADRACH', text: 'Remember seat 4B? Always keep a spare copy.' },
      { atS: 4.2, action: 'day-cut' },
    ],
  },
  {
    // Out on the street with the ticket (week1/heist/bank.ts): the caption, then the evening.
    id: 'ticket',
    endS: 5.6,
    steps: [
      {
        atS: 0.3,
        speaker: '',
        text: `Ticket ${BANK.number}. The till stamped the order. My phone called time.`,
      },
      { atS: 5.4, action: 'day-cut' },
    ],
  },
];
