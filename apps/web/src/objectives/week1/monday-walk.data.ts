/**
 * Monday afternoon, the Walk (docs/W1-DEMO-SPEC.md rows 8 to 10): E at Gigi by the cowork door,
 * the cut to the Lido at half four, a rented kick scooter, then the white rabbit west through
 * the rock. src/week1/monday/lido.ts plays them with src/walk; the ride's own lines are in
 * src/walk/walk.data.ts. Nobody speaks as Gigi here: his release covers his own talk in the
 * kick-off (CLAUDE.md, "Gigi's release"), so the rabbit and the cohort hand the Walk over.
 */
import { hoursOf } from '../../calendar/days';
import { rentalCounter } from '../../walk/rental';
import { RENTAL_ROW } from '../../walk/walk.data';
import type { BeatDef, ObjectiveDef } from '../logic';
import { facing } from './steps';

/** Gigi's spot by the cowork door: place 2's arrival point, offset (-2.6, 0.4). */
const GIGI_AT_DOOR = { x: 174.04 - 2.6, z: 728.02 + 0.4 } as const;
/** Where the player waits in the courtyard after a reload, facing Gigi. */
const COURTYARD = { x: 167.5, z: 731 } as const;
/** The Lido gate: the start of the 997 m route, where the cut puts the player. */
const LIDO_GATE = { x: -1657.5, z: 2349.5 } as const;
/**
 * In front of the rental stand's counter (walk.data.ts RENTAL_ROW): the beacon's ring, clear of
 * the Lido's walls (Felix, 2026-12-11), and where a jump to the rental puts the player.
 */
const RENTAL = rentalCounter();
/** At the gate, looking west along the route: the ride starts here. */
const AT_GATE = { x: LIDO_GATE.x, z: LIDO_GATE.z, yaw: Math.PI / 2 } as const;
/** The route's end at the bay's west edge; the portal mouth is at 989 m. */
const WEST_EDGE = { x: -2343, z: 2459.5 } as const;

export const objectives: readonly ObjectiveDef[] = [
  {
    // E at Gigi ends it; no taxi: a ride to the Lido would strand the player there. 3 m reach:
    // where the welcome match leaves the player at the table (2.6 m from Gigi), E is his.
    id: 'to-lido',
    verb: 'lido',
    text: 'Walk with Gigi · E at Gigi',
    label: 'Gigi',
    target: { kind: 'npc', id: 'gigi' },
    useM: 3,
    usePrompt: 'E · Walk with Gigi',
    beat: 'lido',
    next: 'rent-kick',
    ringM: 1.6,
    beaconM: 6,
    leash: 'pablo',
    day: 'monday',
    hours: hoursOf('10:45'),
    startAt: facing(COURTYARD, GIGI_AT_DOOR),
    help: { by: 'PABLO', line: 'Gigi. Door. E. The rabbit hates waiting.' },
  },
  {
    // E at the rental row (lido.ts: E · Unlock · 500 sats) pays, mounts and ends it.
    id: 'rent-kick',
    verb: 'pay',
    text: 'Rent a kick scooter · 500 sats',
    label: 'Rental',
    target: { kind: 'point', x: RENTAL.x, z: RENTAL.z },
    beat: 'kick',
    next: 'follow-rabbit',
    ringM: 1,
    beaconM: 8,
    day: 'monday',
    hours: hoursOf('16:30'),
    startAt: facing(RENTAL, RENTAL_ROW.stand),
    help: { by: 'BITBLITBOI', line: 'Press E on the promenade. No queue. No KYC. No walking on the Walk.' },
  },
  {
    // The rabbit leads 12 m ahead: no route line. The Walk ends it at 981 m; the reach at the
    // route's end is a fallback.
    id: 'follow-rabbit',
    verb: 'ride',
    text: 'Follow the white rabbit',
    label: 'Rabbit',
    target: { kind: 'point', x: WEST_EDGE.x, z: WEST_EDGE.z },
    reachM: 12,
    beat: 'camara',
    next: 'follow-smoke',
    ringM: 3,
    beaconM: 12,
    guide: 'beacon',
    day: 'monday',
    hours: hoursOf('16:35'),
    // A jump lands at the gate; lido.ts puts the player on a kick there.
    startAt: AT_GATE,
    // The ride takes 100 to 122 s and the Leash lines call back a player who strays: the help
    // waits past a slow ride, so it never nags one who follows the rabbit.
    help: { by: 'SHADRACH', line: 'Stay behind the rabbit. West, through the rock.', afterS: 180 },
  },
];

export const beats: readonly BeatDef[] = [
  {
    // The rabbit hands the Walk over at the door (lido.ts sets it there), LGTM approves it
    // unread, and the cut takes everyone to the Lido at half four.
    id: 'lido',
    endS: 8.8,
    steps: [
      { atS: 0, look: 'gigi' },
      {
        atS: 0.3,
        speaker: '',
        text: 'A white rabbit looks back. His tag reads “JUROS · IF FOUND, WALK ME.”',
        action: 'rabbit-door',
      },
      {
        atS: 3.2,
        speaker: 'LGTM',
        text: 'Rabbit approved. All tests passed. Total tests run: zero.',
      },
      { atS: 8.4, look: 'free' },
      { atS: 8.5, action: 'lido-cut' },
    ],
  },
  {
    id: 'kick',
    endS: 9,
    steps: [
      {
        atS: 0.3,
        speaker: 'BITBLITBOI',
        text: '500 sats, one tap. The bank would still be printing a form.',
      },
      { atS: 5, speaker: 'SHADRACH', text: 'West, through the rock. I keep a copy, in case.' },
    ],
  },
  {
    // Through the tunnel: the cut lands at the stage exit in Câmara de Lobos.
    id: 'camara',
    endS: 4.5,
    steps: [{ atS: 0, action: 'camara-cut' }],
  },
];
