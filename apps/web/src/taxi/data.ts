/**
 * The taxi as data (Felix 2026-11-26: "we also need a taxi, best soon"). Fast travel between
 * places the player knows; the scooter stays the tool for missions, cargo and short trips.
 * Stylised Funchal taxi: yellow with a blue band, no logo, no company name, an invented plate.
 * The driver is an invented local without likeness.
 */

/** Tunables of the taxi. */
export const TAXI = {
  /** Key that calls a taxi anywhere (checked free against every other Key* in src). */
  callKey: 'KeyP',
  callLabel: 'P',
  /** localStorage key of the known places and the ride count. */
  storageKey: 'secsim.taxi.v1',
  /** Seconds the taxi needs to pull up; the wait is the price of a ride. */
  waitS: 4,
  /** The taxi pulls up from this far back along the road, metres. */
  approachM: 32,
  /** A pickup needs a rideable road this close, metres. */
  pickupRoadM: 40,
  /**
   * A pickup always works this close to the taxi's last drop-off, metres: where it set the
   * player down it can fetch them again, also where the arrival point lies further than
   * pickupRoadM from the road (the Lido). Game-feel number, chosen to match pickupRoadM.
   */
  dropPickupM: 40,
  /** A refused call looks for the nearest pickup spot within this distance, metres. */
  pickupSearchM: 1000,
  /** The way to that spot stays on the goal chip and the route this long, seconds. */
  pickupGuideS: 120,
  /** Fade to black and back, seconds. */
  fadeS: 0.45,
  /** The cut between pickup and drop, seconds; Space skips it. */
  rideS: 2.6,
  /** The taxi drives off after the drop over this time, seconds, and this far, metres. */
  leaveS: 3,
  leaveM: 28,
  /** Game minutes a ride costs. */
  rideMinutes: 15,
  /** A place counts as known once the player was this close to its arrival point, metres. */
  visitM: 35,
  /** Places this close to the player are not offered as destinations, metres. */
  hereM: 60,
  /** A destination's arrival must lie this close to a rideable road, metres. */
  destinationRoadM: 60,
  /** Longest destination list (number keys 1 to 7). */
  maxDestinations: 7,
  /** A rank sign answers E within this distance, metres. */
  rankReachM: 3,
  /** Rank signs stand by these places (location numbers): the flat and the cowork. */
  rankPlaces: [3, 2],
  /** The rank's parked taxi stands this far back along the kerb from the drop's road point, m. */
  rankCarBackM: 6,
  /** Road kinds a taxi drives on. */
  roadKinds: [
    'trunk',
    'primary',
    'secondary',
    'tertiary',
    'unclassified',
    'residential',
    'trunk_link',
    'primary_link',
    'secondary_link',
    'tertiary_link',
  ],
} as const;

/** Name the driver speaks under. [F] Felix decides the name ("Senhor Tó" is a working name). */
export const DRIVER = 'Senhor Tó';

/** Lines of the taxi; the driver's are fiction, no likeness. */
export const TAXI_LINES = {
  /** The first ride paid in sats, right after CONVINCE! (docs/ARRIVAL-V3.md C3). */
  first: { speaker: DRIVER, text: "That's it? No 'card not read'? No Thursday?" },
  /** At the drop of that first ride. */
  unlocked: { speaker: DRIVER, text: "Taxi: P. Sats only. Don't tell my cousin." },
  /** Later rides, one per ride in turn. */
  rides: [
    { speaker: DRIVER, text: 'Cohort? You all ask me to verify the route. I am the route.' },
    { speaker: DRIVER, text: 'No antennas. Last time the radio talked back.' },
    { speaker: DRIVER, text: 'Madeira has two speeds: uphill and brakes.' },
    { speaker: DRIVER, text: 'My cousin sells tokens. We do not invite him to dinner.' },
    { speaker: DRIVER, text: 'Tip in sats? Fine. Tip in tokens? Out of my taxi.' },
  ],
  /** Why there is no ride right now. */
  riding: 'Taxis do not take scooters. Get off first (E).',
  noRoad: "Walk to the street. Taxis don't do stairs.",
  locked: 'Taxis start Monday. Tonight the flat is the whole island.',
  busy: 'Not now.',
  nowhere: 'You know nowhere yet. Explore a bit, then call.',
} as const;

/** HUD texts of the picker. */
export const TAXI_UI = {
  title: 'Taxi · where to?',
  goalTag: 'Goal',
  homeTag: 'Home',
  /** {keys} is "1" or "1–3": only the number keys that pick something. */
  keys: '{keys} · pick   Esc · cancel',
  waiting: 'Your taxi is on its way',
  ride: 'Space · skip the ride',
  /** Names P too: the goal chip says "P: taxi" for the same step (one key in both texts). */
  rankPrompt: 'E or P · call a taxi',
  callPrompt: 'P · taxi',
  /** Goal chip and route label after "Walk to the street": the way to the nearest pickup spot. */
  streetChip: 'Walk to the street · P: taxi',
  streetLabel: 'Street',
  /** One name per place in every picker list, whatever list it comes from (newcomer check 2). */
  placeNames: { 2: 'Cowork' } as Readonly<Record<number, string>>,
  sign: 'TAXI',
  /** Invented plate text; no real registration format. */
  plate: 'SEC-21-TX',
} as const;

/** Colours of the stylised taxi (linear-ish hex, vertex colours). */
export const TAXI_COLORS = {
  body: 0xf2c418,
  band: 0x1f57b8,
  glass: 0x26313d,
  tyre: 0x1b1d20,
  roof: 0xf7f4ea,
  light: 0xfff1c4,
  plate: 0xf2f2f2,
} as const;
