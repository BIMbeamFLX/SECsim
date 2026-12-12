/**
 * Monday morning: up the lane to the cowork, Gigi's kick-off in the annex (src/talks), then the
 * invitation to the Walk. Pablo is a placeholder host without likeness; Jin is on the
 * Street of SEC roster (opt-in by registration). Gigi's talk lives in src/talks/gigi.data.ts.
 */
import { hoursOf } from '../../calendar/days';
import { KICKOFF_STAGE } from '../../talks/gigi.data';
import type { BeatDef, ObjectiveDef } from '../logic';
import { facing } from './steps';

/**
 * Where the player stands for the kick-off after a reload or ?step=: in the aisle, facing Gigi,
 * 2.3 m from him, inside his E reach (talks/engine.ts OFFER_M, 2.5 m), so E works at once.
 */
const KICKOFF_SEAT = { x: 155.5, z: 736.5 } as const;

export const objectives: readonly ObjectiveDef[] = [
  {
    // 234 m from the flat (439 m by road): a short walk, no taxi on the chip.
    id: 'go-to-cowork',
    verb: 'cowork',
    text: 'Go to the cowork · kick-off at nine',
    label: 'Cowork',
    target: { kind: 'location', nr: 2 },
    reachM: 18,
    beat: 'annex',
    next: 'hear-kickoff',
    ringM: 6,
    beaconM: 160,
    leash: 'brainorb',
    day: 'monday',
    hours: hoursOf('08:30'),
    // Like every morning it starts at the wake, outside the flat door: a reload, a jump or
    // ?step= starts it there too. The game's spawn lies inside the cowork's reach, so without
    // it the step would end the moment it began.
    resumeAtDoor: true,
    help: {
      by: 'LGTM',
      line: 'The cowork is up the lane. Follow the arrow. I saved you five seats.',
    },
  },
  {
    // Ends when the kick-off is seen or skipped (src/talks, the quest log's talk signal).
    id: 'hear-kickoff',
    verb: 'pitch',
    text: "Hear Gigi's kick-off · E at Gigi",
    label: 'Kick-off',
    target: { kind: 'npc', id: 'gigi' },
    beat: 'pablo',
    next: 'to-lido',
    ringM: 1.6,
    beaconM: 6,
    leash: 'pablo',
    day: 'monday',
    hours: hoursOf('09:00'),
    startAt: facing(KICKOFF_SEAT, KICKOFF_STAGE),
    help: { by: 'LGTM', line: 'Gigi talks in the annex. E at Gigi, Space for the next slide.' },
  },
];

export const beats: readonly BeatDef[] = [
  {
    id: 'annex',
    endS: 5.2,
    steps: [
      {
        atS: 0.2,
        exchange: {
          evidence: 'bakery',
          speaker: 'DONA LURDES · SÉ BAKERY',
          text: 'One bolo do caco. Your voucher says “expired”. My till says “paid”.',
          replies: [
            {
              label: 'Retry with my spare voucher.',
              speaker: 'DONA LURDES',
              text: 'Two orders. One mouth. I’ll keep the second slip for Friday.',
              remember: 'bolo-retry',
            },
            {
              label: 'Keep the slip. Trust the till.',
              speaker: 'DONA LURDES',
              text: 'The coffee machine has never lied. The milk, sometimes.',
            },
          ],
        },
      },
      {
        atS: 0.3,
        speaker: 'JIN',
        text: 'Kick-off in the annex. LGTM saved you a seat. And four others.',
      },
    ],
  },
  {
    // A message from the desk by the switch. The Walk starts after the reply.
    id: 'pablo',
    endS: 10.6,
    steps: [
      {
        atS: 0.2,
        exchange: {
          speaker: 'SCARF · OFFICE CHAT',
          text: 'I called on time. Why did you mark me late? Ten minutes for coffee on Friday?',
          replies: [
            {
              label: 'Friday. Two taps on your mug.',
              speaker: 'SCARF',
              text: 'One tap back. I take your mug to meetings. They still think you work here.',
            },
            {
              label: 'LGTM, book us a call.',
              speaker: 'LGTM',
              text: 'Private call booked. I’ve asked the entire office to respect your privacy.',
              remember: 'coffee-invite-bot',
            },
          ],
        },
      },
      { atS: 0.3, look: 'pablo' },
      {
        atS: 0.4,
        speaker: 'PABLO',
        text: "You're in. Walk at 16:30 from the Lido. Gigi leads.",
      },
      {
        atS: 5,
        speaker: 'PABLO',
        text: "Gigi waits by the cowork door. E at Gigi when you're ready.",
      },
      // Fade before releasing the benches and resetting the cast for the Walk.
      { atS: 9.9, action: 'annex-cut' },
      { atS: 10.5, look: 'free' },
    ],
  },
];
