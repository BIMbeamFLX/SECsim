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
    // The first brew earns the node and opens the courtyard match.
    id: 'lock-in',
    verb: 'lockIn',
    // The quest's title: the logbook then says where and which key instead.
    text: 'Proof of Coffee',
    label: 'Annex',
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
      line: 'E at the annex wall. Three lamps, one coffee.',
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
    endS: 5.4,
    steps: [
      { atS: 0, look: 'pablo' },
      {
        atS: 0.2,
        speaker: 'PABLO',
        text: 'The stage is in the annex. E at the wall. Show what you built.',
      },
      { atS: 5.3, look: 'free' },
    ],
  },
  {
    id: 'friday-bbq',
    endS: 10,
    chipHoldS: 9.9,
    steps: [
      { atS: 0, look: 'pablo' },
      {
        atS: 0.1,
        speaker: 'PABLO',
        // needs Pablo's release
        text: 'My console says six thirty. Your phone owes me 21 seconds.',
      },
      {
        atS: 4.1,
        look: 'ze',
        exchange: {
          speaker: 'SCARF · INCOMING CALL',
          evidence: 'mugs',
          text: 'TAP TAP. The bank booked a quick sync over our coffee.',
          recall: {
            flag: 'coffee-invite-bot',
            text: 'TAP TAP. LGTM invited the entire office. Even the printer.',
          },
          replies: [
            {
              label: 'Tap back.',
              speaker: 'YOU',
              text: 'TAP. My phone’s in the coffee.',
            },
            {
              label: 'Grill on speaker.',
              speaker: 'ZÉ',
              text: 'SSSSSS. The boss is trying to mute a sausage.',
            },
          ],
        },
      },
      {
        atS: 4.2,
        exchange: {
          // needs Pablo's release
          speaker: 'PABLO’S HANDHELD · REPLAY',
          evidence: 'clocks',
          text: 'One order. One bolo. Sandwich has been guarding it in his sleep.',
          recall: {
            flag: 'bolo-retry',
            text: 'Both vouchers cleared. Sandwich has slept on my spare bolo since Monday.',
          },
          replies: [
            {
              label: 'Open clock settings.',
              speaker: 'CLOCK · AIRPORT_WELCOME_FREE_WIFI',
              text: 'Airport Wi-Fi set my clock 21 seconds fast. Scarf was on time.',
            },
            {
              label: 'Bill the bank 21 s.',
              speaker: 'CLOCK · AIRPORT_WELCOME_FREE_WIFI',
              text: 'Claim denied. Last clock sync was Airport Wi-Fi. Your phone ran fast.',
            },
          ],
        },
      },
      { atS: 4.3, speaker: 'SCARF', text: 'Am I late?' },
      { atS: 6.9, speaker: 'YOU', text: 'No. We’ve got ten minutes.' },
      { atS: 9.8, look: 'free' },
      { atS: 9.9, action: 'friday-cut' },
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
