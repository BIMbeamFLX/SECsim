/**
 * Monday Walk lines (docs/ARRIVAL-V3.md section 6, V3-5; W1-DEMO-SPEC row 10): the kick ride
 * west along the Passeio from the Lido gate to the rabbit hole. Every line the ride says lives
 * here, in one editable file; the beats around it (Gigi at the door, the Lido cut, the rental,
 * the cut to Câmara) are objectives/week1/monday-walk.data.ts. Banter primes, never defines:
 * terms belong to week 1. Distances are metres along WALK_ROUTE (walk/route.ts); the rental row
 * and the crew's spots at the Lido gate are here too.
 *
 * Nobody here speaks as Gigi: his release covers his own talk in the kick-off only. He rides at
 * the front and lets the rabbit lead; Shadrach, who keeps old copies of every map, calls the
 * turns. The jokes land on the tourists' habits, maps, physics and the cohort's own quirks;
 * none is about a real person.
 */
import { RIDEABLES } from '../vehicles/config';
import { HERD_AT_M, SELFIE_AT_M, SUNBURN_AT_M } from './route';

/** Who talks on the ride: the player, the two flatmates and the tourists on the Passeio. */
export type WalkSpeaker = 'you' | 'bitblitboi' | 'shadrach' | 'tourist' | 'sound';

export interface WalkLine {
  readonly who: WalkSpeaker;
  readonly text: string;
}

/** The rental kick on the Walk: KICK in vehicles/config.ts rides it; the price is PRICES. */
export const KICK_SCOOTER = {
  /** RIDEABLES' 10 m/s: 100 s for the route (TECH-WALK section 3). */
  topSpeedMps: RIDEABLES.kickScooter.maxSpeedMps,
} as const;

/** A point on the ground, metres. */
export interface WalkPoint {
  readonly x: number;
  readonly z: number;
}

/** The rental's stand: where the kiosk stands and where its counter looks (0 looks +z). */
export interface RentalStandDef extends WalkPoint {
  readonly yaw: number;
}

/** A row of parked kicks beside its stand, the kiosk with the plate on its canopy. */
export interface RentalRowDef {
  /** The first kick; the others follow to its right, spacingM apart. */
  readonly first: WalkPoint;
  /** Where the kicks look: radians, 0 looks +z. */
  readonly yaw: number;
  readonly count: number;
  readonly spacingM: number;
  /** The kiosk: its middle on the ground and its counter's facing. */
  readonly stand: RentalStandDef;
  /** E unlocks a kick within this distance of one, metres. */
  readonly reachM: number;
}

/**
 * The rental row at the Lido gate (TECH-WALK section 3): parked kicks side by side in the 4 m
 * passage between the Lido's west wall and the ticket office, noses to the wall, clear of the
 * courier hatch at (-1665, 2356). The stand (Felix, 2026-12-11: "build a stand in front of
 * it") closes the passage's north mouth beside the first kick, west of it: its counter looks
 * north at the route's start, 1.1 m off the ticket office, 1.5 m off the route and clear of
 * both Lido doors. The crew waits behind and beside it, turned to the gate.
 */
export const RENTAL_ROW: RentalRowDef = {
  // The others follow southwards; the kicks look east, at the wall.
  first: { x: -1659.7, z: 2350.1 },
  yaw: Math.PI / 2,
  count: 4,
  spacingM: 0.8,
  stand: { x: -1661.45, z: 2349.75, yaw: Math.PI },
  reachM: 2.6,
};

/**
 * Who waits at the rental row: the two flatmates who talk on the ride, and Gigi, who leads it
 * without a word. They stand off the ramp, so nobody blocks the way down, and south of the view
 * from the gate down the ramp, so nobody hides the rabbit waiting there.
 */
export const WALK_CREW: readonly { readonly id: string; readonly at: WalkPoint }[] = [
  { id: 'bitblitboi', at: { x: -1661.5, z: 2350.6 } },
  { id: 'shadrach', at: { x: -1661.7, z: 2351.9 } },
  { id: 'gigi', at: { x: -1661.6, z: 2353.0 } },
];

/**
 * Shadrach's turn calls before the bends of the route (TECH-WALK section 2), metres along: the
 * hairpin ramp at the gate, the switchbacks up the cliff from 205 m, the wiggle onto the
 * headland at 720 to 755 m, and the last sharp bend at 895 m, called before its slow zone.
 */
export const TURN_CALLS: readonly { readonly atM: number; readonly text: string }[] = [
  { atM: 0, text: 'Down the ramp, then west. Mind the tourists. They do not mind you.' },
  { atM: 190, text: 'Right, then left up the ramp. The clanker suggested the stairs.' },
  { atM: 750, text: 'Left, onto the headland. Sea on your left. Sea on your right means stop.' },
  {
    atM: 852,
    text: 'Hard left at the rock. The rental brakes for you. Not a bug: a business model.',
  },
];

/**
 * Where the banter plays, metres along: between the calls and the gags, so that at the kick's
 * top speed an exchange ends before the next call (walk/lines.ts lets a call go first anyway).
 * The last one ("Where does this end?") plays after the last call, before the tunnel.
 */
export const BANTER_AT_M: readonly number[] = [60, 320, 910];

/** Ride banter: exchanges that prime week 1, never define a term. */
export const WALK_BANTER: readonly (readonly WalkLine[])[] = [
  [
    { who: 'bitblitboi', text: 'The rental settled before my foot left the ground. I traced it.' },
    { who: 'you', text: 'You traced a scooter rental?' },
    { who: 'bitblitboi', text: 'I trace everything. Ask my toaster.' },
  ],
  [
    { who: 'bitblitboi', text: 'Why does the rabbit know the way?' },
    { who: 'shadrach', text: 'Nobody gave it a map. It made its own.' },
  ],
  [
    { who: 'you', text: 'Where does this end?' },
    { who: 'shadrach', text: 'Fish, fire, and a question you will ask all week.' },
  ],
];

/** Tourist gags on the way: behaviour cliches only (CLAUDE.md, Vibe and Tourists). */
export interface TouristGag {
  readonly id: string;
  /** Where it plays, metres along; herd.ts stands the figures there. */
  readonly atM: number;
  /** Its lines start this far before atM, metres; default 0 (a blocking herd shouts first). */
  readonly heardM?: number;
  readonly lines: readonly WalkLine[];
  /** True if the herd blocks the path until the bell rings or it opens by itself (herd.ts). */
  readonly blocks: boolean;
}

export const TOURIST_GAGS: readonly TouristGag[] = [
  {
    id: 'cruise-herd',
    atM: HERD_AT_M,
    // Heard as the riders roll up, before they reach its front (herd.ts HERD_FRONT_M).
    heardM: 12,
    blocks: true,
    lines: [
      { who: 'tourist', text: 'Group seven! All of Madeira by six, then the buffet!' },
      { who: 'shadrach', text: 'Four hours for the island. Bold.' },
    ],
  },
  {
    id: 'selfie-stick',
    atM: SELFIE_AT_M,
    blocks: false,
    lines: [
      { who: 'tourist', text: 'Wait, wait, one more with the sea. And one with me. And the sea.' },
      { who: 'bitblitboi', text: 'Forty photos of one wave. Full backup.' },
    ],
  },
  {
    id: 'sunburn',
    atM: SUNBURN_AT_M,
    blocks: false,
    lines: [
      { who: 'tourist', text: 'It is cloudy, I do not need cream.' },
      { who: 'bitblitboi', text: 'Clouds let the UV through. I checked. Lobster by dinner.' },
    ],
  },
];

/** The bell that opens a blocking herd. */
export const BELL = { sound: 'TRING', key: 'E' } as const;

/** Leash: Shadrach calls the player back who turns round or leaves the Passeio. */
export const LEASH = {
  by: 'shadrach',
  /** Metres beside the route before the leash plays. */
  strayM: 25,
  /** Metres of backwards progress before the leash plays. */
  backM: 30,
  lines: [
    'The rabbit went the other way. The rabbit is always right.',
    'Wrong way. The rabbit is waiting. Rabbits do not wait long.',
    'Fish are west. So is the rabbit.',
  ],
} as const satisfies { by: WalkSpeaker; strayM: number; backM: number; lines: readonly string[] };
