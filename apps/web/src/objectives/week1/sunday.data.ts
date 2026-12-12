/**
 * Sunday (docs/ARRIVAL-V3.md 3.2): ride to the flat alone, Franchovy throws the fob (CATCH!),
 * move in, dinner with the flatmates, sleep. The beat "sleep" (the day card, then the morning)
 * is shared by every night of the week. BrainOrb and Franchovy are Street of SEC roster
 * characters (opt-in by registration); their lines are fiction in their canon voice.
 */
import { hoursOf } from '../../calendar/days';
import type { BeatDef, ObjectiveDef } from '../logic';
import { sleepStep } from './steps';

export const objectives: readonly ObjectiveDef[] = [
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
    hours: hoursOf('19:10'),
    help: { by: 'YOU', line: 'Arrow, ring, stop. Even I can follow that.' },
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
    hours: hoursOf('19:20'),
    resumeAtDoor: true,
    help: { by: 'FRANCHOVY', line: 'E when the ring glows. Or click. I aim for hands, mostly.' },
  },
  {
    id: 'dinner',
    verb: 'dinner',
    text: 'Dinner with the flatmates',
    label: 'Dinner',
    target: { kind: 'door', frontM: 1.55 },
    reachM: 1.6,
    beat: 'dinner',
    next: 'sleep',
    ringM: 1.4,
    beaconM: 5,
    leash: 'flat',
    day: 'sunday',
    hours: hoursOf('19:30'),
    resumeAtDoor: true,
    help: {
      by: 'FRANCHOVY',
      line: 'Come in through the front door. Follow the smell of garlic.',
    },
  },
  // The bed is behind the door; E there ends Sunday (B6).
  sleepStep('sleep', 'sunday', '22:00', 'go-to-cowork', {
    by: 'BRAINORB',
    line: 'E at the flat door for poncha. You can head straight to bed if you want.',
  }),
];

export const beats: readonly BeatDef[] = [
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
        text: 'Meet my AI assistant, LGTM. Looks Good To Me.',
      },
      { atS: 5.8, speaker: 'BRAINORB', text: 'LGTM, did you test the key?' },
      {
        atS: 9.4,
        speaker: 'LGTM',
        text: 'Yes. The photo opened first time.',
      },
      // Both hosts head inside. The player follows them through the door.
      { atS: 14.6, action: 'to-table', look: 'free' },
      { atS: 14.8, action: 'details-on' },
    ],
  },
  {
    // B4 and B5: dinner at the table, then tomorrow's plan. Tourist vein: behaviour only.
    id: 'dinner',
    endS: 29.6,
    steps: [
      { atS: 0, action: 'housewarming' },
      {
        atS: 0.3,
        speaker: 'FRANCHOVY',
        text: "I cook. If your agent says dinner's ready, ask me first.",
      },
      { atS: 5, speaker: 'LGTM', text: 'Dinner is ready.' },
      { atS: 7.7, speaker: 'FRANCHOVY', text: 'That was the smoke alarm.' },
      { atS: 10.6, speaker: 'LGTM', text: 'I gave it five stars. Very responsive.' },
      {
        atS: 14.4, speaker: 'BRAINORB',
        text: 'From Monday, get off the scooter by a road. Press P to call a taxi.',
      },
      {
        atS: 19.7, speaker: 'FRANCHOVY',
        text: 'Pick a number for a place you know. He takes sats. I tried garlic.',
      },
      {
        atS: 24.9,
        speaker: 'BRAINORB',
        text: 'Kick-off tomorrow at nine. Gigi in the annex.',
      },
    ],
  },
  {
    // B6 and every night after: E at the door. The sleep card (src/flat/sleep.ts) shows the
    // day card, then the morning (calendar/days.ts WAKES); "wake" ends it, Space skips to it.
    id: 'sleep',
    endS: 7.5,
    steps: [
      { atS: 0, action: 'sleep' },
      { atS: 7.4, action: 'wake' },
    ],
  },
];
