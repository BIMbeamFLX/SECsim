/**
 * Friday: the lock-in in the annex (src/lockin), a courtyard match, the show at two,
 * the courtyard barbecue (src/week1/friday/bbq.ts), the two messages at the bedside
 * (notes.ts), then the end card of the week. Every Gigi line needs his release.
 */
import { hoursOf } from '../../calendar/days';
import type { BeatDef, ObjectiveDef } from '../logic';
import { facing } from './steps';

/** The annex wall, where E opens the lock-in and the show. */
const ANNEX_WALL = { x: 148.6, z: 736 } as const;
/**
 * The drum grill of the courtyard (world/layers/landmarks/coworkTech.ts), where Friday's barbecue
 * stands: clear of the long tables and of the lock-in strip along the annex wall.
 */
export const COURTYARD_GRILL = { x: 153.1, z: 728.6 } as const;

export const objectives: readonly ObjectiveDef[] = [
  {
    // Ends when the table is ready or the optional coffee room is solved.
    id: 'lock-in',
    verb: 'lockIn',
    // The quest's title: the logbook then says where and which key instead.
    text: 'Steal the Table',
    label: 'Workshop',
    target: { kind: 'point', x: ANNEX_WALL.x, z: ANNEX_WALL.z },
    next: 'play-match',
    ringM: 2,
    beaconM: 8,
    leash: 'pablo',
    day: 'friday',
    hours: hoursOf('08:30'),
    resumeAtDoor: true,
    help: {
      by: 'LGTM',
      line: 'E at the annex wall. Stick some tape on the table and serve once. I call that QA.',
    },
  },
  {
    // Only a won match ends it (src/minigames/pingpong/welcome.ts); the game calls complete().
    id: 'play-match',
    verb: 'tableTennis',
    text: 'Beat Pablo once',
    label: 'Table tennis',
    target: { kind: 'spot', name: 'tableTennis' },
    beat: 'won',
    next: 'demo-w1',
    ringM: 2.2,
    beaconM: 7,
    leash: 'pablo',
    day: 'friday',
    hours: hoursOf('13:00'),
    startAt: facing({ x: 173, z: 731 }, { x: 175, z: 731 }),
    help: {
      by: 'PABLO',
      line: 'The table is in the courtyard. E at the table. I am already serving.',
    },
  },
  {
    // Ends with the first show (the quest log's show signal).
    id: 'demo-w1',
    verb: 'demo',
    text: 'Demo Day · the stage in the annex',
    label: 'Demo Day',
    target: { kind: 'point', x: ANNEX_WALL.x, z: ANNEX_WALL.z },
    next: 'bbq-friday',
    ringM: 2,
    beaconM: 8,
    leash: 'pablo',
    day: 'friday',
    hours: hoursOf('14:00'),
    // Inside the E strip of the annex wall, looking at it.
    startAt: { x: ANNEX_WALL.x + 1, z: ANNEX_WALL.z, yaw: Math.PI / 2 },
    help: { by: 'PABLO', line: 'The stage is in the annex. E at the wall. Show what you built.' },
  },
  {
    // E at Zé ends it; the cut takes the night on to the flat.
    id: 'bbq-friday',
    verb: 'dinner',
    text: 'Friday barbecue · E at Zé',
    label: 'Grill',
    target: { kind: 'npc', id: 'ze' },
    beat: 'friday-bbq',
    next: 'bedside-notes',
    ringM: 1.6,
    beaconM: 6,
    leash: 'pablo',
    day: 'friday',
    hours: hoursOf('18:30'),
    startAt: facing({ x: COURTYARD_GRILL.x + 2.4, z: COURTYARD_GRILL.z + 2.6 }, COURTYARD_GRILL),
    help: {
      by: 'PABLO',
      line: 'The grill is in the courtyard. E at Zé. The first skewer is free.',
    },
  },
  {
    // Both seals inspected ends it.
    id: 'bedside-notes',
    verb: 'notes',
    text: 'Bedside: two messages',
    label: 'Messages',
    target: { kind: 'door', frontM: 0.9 },
    beat: 'notes',
    next: 'week-end',
    ringM: 1,
    beaconM: 4,
    leash: 'lgtm',
    day: 'friday',
    hours: hoursOf('23:00'),
    resumeAtDoor: true,
    help: {
      by: 'LGTM',
      line: 'E at your door. Two messages. Check the seals. Not my handwriting.',
    },
  },
  {
    // The end card's Continue ends it (story.complete): week 2 begins in free time.
    id: 'week-end',
    verb: 'weekEnd',
    text: 'End of week one · E at the door',
    label: 'Week one',
    target: { kind: 'door', frontM: 0.9 },
    next: 'free-time',
    ringM: 1,
    beaconM: 4,
    // No leash: after "Stay on Friday" the night is the player's (in a beta build for good) and
    // the taxi runs; the chip and the beacon still name the door, where E opens the card again
    // (CARD_REACH_M in week1/friday/notes.ts: short of the taxi rank's E).
    day: 'friday',
    hours: hoursOf('23:30'),
    resumeAtDoor: true,
    // Build-neutral: a beta build (VITE_DEMO_END=w1) has no Continue on the card.
    help: {
      by: 'LGTM',
      line: "Your week's receipt waits at the door. E. I checked the maths. LGTM.",
    },
  },
];

export const beats: readonly BeatDef[] = [
  {
    id: 'won',
    endS: 14.5,
    steps: [
      { atS: 0, speaker: 'LGTM', text: 'Saved your first napp.' },
      { atS: 2.9, look: 'sandwich', speaker: 'SANDWICH', text: 'napplet*' },
      { atS: 4.7, speaker: 'YOU', text: 'What did you call them originally?' },
      { atS: 7.3, speaker: 'SANDWICH', text: 'napps' },
      {
        atS: 9.2,
        look: 'pablo',
        speaker: 'PABLO',
        text: 'The stage is in the annex. E at the wall. Show what you built.',
      },
      { atS: 14.4, look: 'free' },
    ],
  },
  {
    id: 'friday-bbq',
    endS: 13.8,
    steps: [
      // Zé's words and the free skewer are PROPOSALs (barbecue.data.ts; spec, Open for Felix 7).
      {
        atS: 0.3,
        look: 'ze',
        speaker: 'ZÉ',
        text: 'Demo Day rule. The first skewer is free. The poncha is not.',
      },
      { atS: 5, look: 'pablo' },
      { atS: 5, speaker: 'PABLO', text: 'Week one shipped. Nobody lost a key. LGTM lost three.' },
      {
        atS: 9.2,
        look: 'ze',
        exchange: {
          speaker: 'SCARF · INCOMING CALL',
          text: 'TAP TAP. The bank booked a quick sync over our coffee. Are you there?',
          recall: {
            flag: 'coffee-invite-bot',
            text: 'TAP TAP. Your clanker invited the entire office. The boss brought a mug.',
          },
          replies: [
            {
              label: 'Tap your cup once.',
              speaker: 'SCARF',
              text: 'There you are. I tapped at half past. How can I be late again?',
            },
            {
              label: 'Put the grill on speaker.',
              speaker: 'ZÉ',
              text: 'Everyone on the call, you’re on mute. Good. Listen to that sizzle.',
            },
          ],
        },
      },
      {
        atS: 9.3,
        exchange: {
          speaker: 'LGTM · CLOCK CHECK',
          evidence: 'clocks',
          text: 'One order. One bolo. I checked both. Which clock needs fixing?',
          recall: {
            flag: 'bolo-retry',
            text: 'Both vouchers cleared. Sandwich guarded your second bolo. Which clock is off?',
          },
          replies: [
            {
              label: 'Roll my phone back 21 s.',
              speaker: 'LGTM',
              text: 'Airport Wi-Fi set it fast. Fixed. Scarf was on time. You owe a coffee.',
            },
            {
              label: 'Bill the bank 21 s.',
              speaker: 'LGTM',
              text: 'Claim rejected. Airport Wi-Fi set your phone 21 s fast. I fixed it.',
            },
          ],
        },
      },
      { atS: 9.4, speaker: 'YOU', text: 'Two cups. Ten minutes. This time we keep them.' },
      { atS: 13.6, look: 'free' },
      { atS: 13.7, action: 'friday-cut' },
    ],
  },
  {
    id: 'notes',
    endS: 4.8,
    steps: [
      { atS: 0.3, speaker: 'YOU', text: 'No name. Just a key. Someone wants to be known by it.' },
    ],
  },
];
