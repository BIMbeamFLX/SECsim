/**
 * Monday Walk lines (docs/ARRIVAL-V3.md section 6, V3-5; W1-DEMO-SPEC row 10): the kick ride
 * west along the Passeio from the rental stand to the rabbit hole. Every line the ride says lives
 * here, in one editable file; the beats around it (Gigi at the door, the Lido cut, the rental,
 * the cut to Câmara) are objectives/week1/monday-walk.data.ts. Banter primes, never defines:
 * terms belong to week 1. Distances are metres along WALK_ROUTE (walk/route.ts); the rental row
 * and the crew's spots on the promenade are here too.
 *
 * Nobody here speaks as Gigi: his release covers his own talk in the kick-off only. He rides at
 * the front and lets the rabbit lead; Shadrach, who keeps old copies of every map, calls the
 * turns. The jokes land on the tourists' habits, maps, physics and the cohort's own quirks;
 * none is about a real person.
 */
import { RIDEABLES } from '../vehicles/config';
import { HERD_AT_M, PICKUP_M, routeHeading, routeSide, SELFIE_AT_M, SUNBURN_AT_M } from './route';

/** Who talks on the ride: the player, the two flatmates and the tourists on the Passeio. */
export type WalkSpeaker = 'you' | 'bitblitboi' | 'shadrach' | 'tourist' | 'sound';

export interface WalkLine {
  readonly who: WalkSpeaker;
  readonly text: string;
}

/** The rental kick on the Walk: KICK in vehicles/config.ts rides it; the price is PRICES. */
export const KICK_SCOOTER = {
  /** Keep the estimate in sync with the vehicle. */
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

/** The kiosk faces inland. Kicks line up behind the player, leaving the lane clear. */
const facing = routeHeading(PICKUP_M) - Math.PI / 2;
export const RENTAL_ROW: RentalRowDef = {
  first: routeSide(PICKUP_M - 1.8, -1.7),
  yaw: facing,
  count: 4,
  spacingM: 0.8,
  stand: { ...routeSide(PICKUP_M, -1.7), yaw: facing },
  reachM: 2.6,
};

/** The cohort waits across the lane, leaving a clear view of the rabbit. */
export const WALK_CREW: readonly { readonly id: string; readonly at: WalkPoint }[] = [
  { id: 'bitblitboi', at: routeSide(PICKUP_M - 0.8, 1.7) },
  { id: 'shadrach', at: routeSide(PICKUP_M + 0.6, 1.7) },
  { id: 'gigi', at: routeSide(PICKUP_M + 2, 1.7) },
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
    text: 'Hard left. Braking is included.',
  },
];

/**
 * Where the banter plays, metres along: between the calls and the gags, so that at the kick's
 * top speed an exchange ends before the next call (walk/lines.ts lets a call go first anyway).
 * The hint for Tuesday plays after the last call, before the tunnel.
 */
export const BANTER_AT_M: readonly number[] = [60, 320, 897];

/** Ride banter: exchanges that prime week 1, never define a term. */
export const WALK_BANTER: readonly (readonly WalkLine[])[] = [
  [
    { who: 'bitblitboi', text: 'Rent paid. Traced it.' },
    { who: 'you', text: 'A scooter rental?' },
    { who: 'bitblitboi', text: 'I trace everything. Ask my toaster.' },
  ],
  [
    { who: 'bitblitboi', text: 'How many stops did Juros plan?' },
    { who: 'shadrach', text: 'Compound walks. Every stop adds a stop.' },
  ],
  [
    { who: 'you', text: 'Next stop, the market?' },
    { who: 'shadrach', text: 'Tuesday. Sardine tin under the flowers.' },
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
      { who: 'tourist', text: 'One more with the sea. And me. And the sea.' },
      { who: 'bitblitboi', text: 'Forty backups. One wave.' },
    ],
  },
  {
    id: 'sunburn',
    atM: SUNBURN_AT_M,
    blocks: false,
    lines: [
      { who: 'tourist', text: 'Cloudy. No sunscreen.' },
      { who: 'bitblitboi', text: 'Clouds leak UV. Lobster by dinner.' },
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
