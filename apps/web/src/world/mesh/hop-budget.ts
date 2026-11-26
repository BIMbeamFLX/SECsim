/**
 * How far a balloon reaches, and from where it may leave. Two sheets of numbers the game reads:
 *
 * - the radio horizon, the geometry that sets a hop: a balloon at 12 km sees a mast on Pico Ruivo
 *   about 630 km away, the "600 km hop"; the same balloon sees a 3 m boat mast at 458 km, still past
 *   the "300 km hop". Both are the same formula, and neither needs a datasheet.
 * - the launch sheet: the peaks that are high enough to launch from, the airport zone a balloon may
 *   not enter, the drone ceiling, and the protected areas that need a permit.
 *
 * Everything here is a model. The heights come from the baked terrain (SRTM, not surveyed); the
 * airspace figures are the published ones of the real island and are the game's own simplification
 * of them (see docs/BALLOONS-IN-SECSIM.md). The link budget itself is in relay-boats.ts.
 */

/** One altitude a pico balloon really flies, with what it means for the game. */
export interface BalloonAltitude {
  /** Flight level in metres. */
  m: number;
  /** How the game speaks about it. */
  note: string;
}

/**
 * Real pico-balloon altitudes, from the flight records of the balloon work: a latex balloon of
 * about 90 cm carrying 12 to 30 g stabilises between roughly 2 km and 15 km, most often around
 * 10 to 12 km. It is not a satellite: it is a slow drifter at the top of the weather.
 */
export const BALLOON_ALTITUDES: readonly BalloonAltitude[] = [
  { m: 2000, note: 'Below the cloud belt. A balloon here is a local relay, and the wind owns it.' },
  { m: 5000, note: 'Above the ridge, under the jet. The first altitude that crosses the island.' },
  { m: 10000, note: 'The working altitude of a pico balloon: above the weather, still drifting.' },
  { m: 12000, note: 'High flight. Sees a mast on the summit from 600 km, and Europe from Madeira.' },
  { m: 15000, note: 'The ceiling of a latex balloon. Above this it bursts, and the flight ends.' },
];

/** One place the cohort may launch from. */
export interface LaunchSite {
  id: string;
  name: string;
  /** Real position of the site, degrees. */
  lon: number;
  lat: number;
  /** Ground height from the terrain model, metres. */
  heightM: number;
  /** Why this place is in the sheet. */
  why: string;
}

/**
 * The launch sites of the island. The peaks are the point: a launch from a summit starts in clear
 * air and in wind, not in a garden where the balloon snags a tree. Heights are read from the baked
 * terrain (data/madeira_height.png), which is SRTM at 62 m per pixel, not a survey.
 */
export const LAUNCH_SITES: readonly LaunchSite[] = [
  {
    id: 'pico-ruivo',
    name: 'Pico Ruivo',
    lon: -16.9422,
    lat: 32.7585,
    heightM: 1792,
    why: 'The highest ground of the island: a mast here reaches a balloon at 12 km from 630 km.',
  },
  {
    id: 'pico-arieiro',
    name: 'Pico do Arieiro',
    lon: -16.9284,
    lat: 32.7357,
    heightM: 1800,
    why: 'Second summit, road access, and the ridge walk to Ruivo: the first view in all directions.',
  },
  {
    id: 'bica-da-cana',
    name: 'Bica da Cana',
    lon: -17.045,
    lat: 32.7555,
    heightM: 1283,
    why: 'The western shoulder: a launch to the north-west that clears the ridge, not the bay.',
  },
  {
    id: 'funchal-bay',
    name: 'Funchal bay',
    lon: -16.9131,
    lat: 32.6504,
    heightM: 62,
    why:
      'The base: the cowork and the harbour, 14 km from the airfield, so outside the control zone. ' +
      'Low and sheltered: a balloon needs the boat to get a clean release here.',
  },
];

/** Airspace and park limits of the real island, as the game reads them. */
export interface AirspaceSheet {
  /** Radius of the airport control zone, km: 5 NM around the runway. */
  ctrRadiusKm: number;
  /** Top of the control zone, feet. */
  ctrTopFt: number;
  /** Ceiling of an open-category drone flight near people and cities, metres. */
  droneCeilingM: number;
  /** Sites inside a protected area, where a flight needs a permit. */
  parkSites: readonly string[];
  /** One sentence of what all this means for a launch. */
  rule: string;
}

/**
 * The published limits, simplified for the game: the airfield's control zone is a 5 NM circle
 * (about 9.3 km) up to 2,500 ft; a drone flies at most 120 m above the ground without a specific
 * authorisation; the central massif (Pico do Arieiro, Pico Ruivo, Paul da Serra) and Fanal are
 * Natura 2000 / Natural Park, so a flight there needs the forest authority's permit.
 */
export const MADEIRA_AIRSPACE: AirspaceSheet = {
  ctrRadiusKm: 9.26,
  ctrTopFt: 2500,
  droneCeilingM: 120,
  parkSites: ['pico-arieiro', 'pico-ruivo', 'bica-da-cana', 'paul-da-serra', 'fanal'],
  rule:
    'From the peaks a launch is legal with the park permit and the weather. The bay is 14 km from ' +
    'the airfield and therefore outside the zone, but low: a boat gives the clean release.',
};

/** Earth's effective radius factor of the radio horizon, km per sqrt(m): 4.12. */
export const HORIZON_FACTOR_KM = 4.12;

/**
 * Geometric radio horizon between two heights, km: 4.12 * (sqrt(h1) + sqrt(h2)) with heights in
 * metres. This is a horizon, not a link budget: diffraction can do worse, and a clear Fresnel zone
 * is a separate condition (relay-boats.ts).
 */
export function radioHorizonKm(heightA: number, heightB: number): number {
  return HORIZON_FACTOR_KM * (Math.sqrt(Math.max(heightA, 0)) + Math.sqrt(Math.max(heightB, 0)));
}

/** Distance a balloon at `altitudeM` and a ground side at `groundM` reach, km. */
export function hopBudgetKm(altitudeM: number, groundM: number): number {
  return radioHorizonKm(altitudeM, groundM);
}

/**
 * Altitude a balloon needs to reach `hopKm` over a ground side at `groundM`, metres. Zero when the
 * ground side already reaches that far on its own (a summit sees past the horizon of the hop).
 */
export function balloonAltitudeForHopKm(hopKm: number, groundM: number): number {
  const needed = hopKm / HORIZON_FACTOR_KM - Math.sqrt(Math.max(groundM, 0));
  if (needed <= 0) return 0;
  return needed * needed;
}

/** Verdict of a balloon hop: in reach, in reach only from the summit, or out of reach. */
export type BalloonHopVerdict = 'works' | 'needs-summit' | 'too-far';

/**
 * Judge one hop: a balloon at `altitudeM` over a ground side at `groundM`, for a distance of
 * `hopKm`. A hop that only works from the peaks is `needs-summit`, which is the map's lesson.
 */
export function classifyBalloonHop(
  altitudeM: number,
  groundM: number,
  hopKm: number,
): BalloonHopVerdict {
  if (hopKm <= hopBudgetKm(altitudeM, groundM)) return 'works';
  if (hopKm <= hopBudgetKm(altitudeM, 1792)) return 'needs-summit';
  return 'too-far';
}
