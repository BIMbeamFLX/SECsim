/**
 * Monday Walk data (docs/ARRIVAL-V3.md section 6, V3-5): Gigi at the Lido, the white rabbit,
 * the e-scooter ride west along the promenade to the tunnel ("the rabbit hole"). All lines and
 * numbers in one editable file. Banter primes, never defines: terms belong to week 1.
 * Distances are metres along the promenade from the Lido rank (assumption until the route is
 * snapped to the OSM way "Passeio Público Marítimo").
 */

export type WalkSpeaker = 'gigi' | 'you' | 'bitblitboi' | 'shadrach' | 'rabbit' | 'tourist';

export interface WalkLine {
  readonly who: WalkSpeaker;
  readonly text: string;
}

/** C5: Gigi's first appearance (lines moved from cinematic s22). */
export const GIGI_BEAT: readonly WalkLine[] = [
  { who: 'gigi', text: 'GM.' },
  { who: 'gigi', text: 'Follow the white rabbit. The rabbit hole is deep.' },
];

/** C4: the two flatmates join at the rank. */
export const JOINS: readonly WalkLine[] = [
  { who: 'bitblitboi', text: 'Your taxi payment settled before he found reverse. I checked. Twice.' },
  { who: 'shadrach', text: 'West, through the rock. I keep a copy, in case.' },
];

/** Ride tuning for rental kick e-scooters (assumption: EU rental limit 25 km/h). */
export const KICK_SCOOTER = {
  topSpeedMps: 7,
  turnRadiusM: 2.5,
  rentalSats: 500,
} as const;

/** Promenade length from the Lido rank to the tunnel portal at the bay-world edge. */
export const ROUTE_LENGTH_M = 700;

/** Turn calls along the route, at metres from the start. */
export const TURN_CALLS: readonly { readonly atM: number; readonly text: string }[] = [
  { atM: 0, text: 'West. Follow the rabbit.' },
  { atM: 180, text: 'Bend left, stay on the promenade.' },
  { atM: 420, text: 'Under the cliff. Keep the sea on your left.' },
  { atM: 640, text: 'The tunnel. Into the rabbit hole.' },
];

/** Ride banter: exchanges that prime week 1, never define a term. */
export const WALK_BANTER: readonly (readonly WalkLine[])[] = [
  [
    { who: 'gigi', text: 'Paid a taxi in sats today?' },
    { who: 'you', text: 'He thinks it was his idea.' },
    { who: 'gigi', text: "Good. That's how it spreads." },
  ],
  [
    { who: 'bitblitboi', text: 'Why does the rabbit know the way?' },
    { who: 'shadrach', text: 'Nobody gave it a map. It made its own.' },
  ],
  [
    { who: 'you', text: 'Where does this end?' },
    { who: 'gigi', text: 'Fish, fire and a question you will ask all week.' },
  ],
];

/** Tourist gags on the way: behaviour cliches only (Vibe, Tourists bullets). */
export interface TouristGag {
  readonly id: string;
  readonly atM: number;
  readonly lines: readonly WalkLine[];
  /** True if the herd blocks the path until the bell rings or the rabbit hops through. */
  readonly blocks: boolean;
}

export const TOURIST_GAGS: readonly TouristGag[] = [
  {
    id: 'cruise-herd',
    atM: 260,
    blocks: true,
    lines: [
      { who: 'tourist', text: 'Group seven! All of Madeira by six, then the buffet!' },
      { who: 'shadrach', text: 'Four hours for the island. Bold.' },
    ],
  },
  {
    id: 'selfie-stick',
    atM: 380,
    blocks: false,
    lines: [
      { who: 'tourist', text: 'Wait, wait, one more with the sea. And one with me. And the sea.' },
      { who: 'bitblitboi', text: 'Forty photos of one wave. Full backup.' },
    ],
  },
  {
    id: 'sunburn',
    atM: 520,
    blocks: false,
    lines: [
      { who: 'tourist', text: 'It is cloudy, I do not need cream.' },
      { who: 'gigi', text: 'Day one. Lobster by dinner.' },
    ],
  },
];

/** The bell that opens a blocking herd. */
export const BELL = { sound: 'TRING', key: 'E' } as const;

/** Leash: lines when the player turns back or strays from the promenade. */
export const LEASH = {
  /** Metres beside the promenade before the leash plays. */
  strayM: 25,
  /** Metres of backwards progress before the leash plays. */
  backM: 30,
  lines: [
    'The rabbit went the other way. The rabbit is always right.',
    'Wrong way. The rabbit is waiting. Rabbits do not wait long.',
    'Fish are west. So is the rabbit.',
  ],
} as const;
