/**
 * Balloon ground stations on Madeira, with the figures that decide where the cohort puts them.
 *
 * The coordinates are the real summits and harbour. The CTR clearance column is computed
 * against the published Madeira control zone: a circle of 5 NM radius centred on the
 * aerodrome reference point at 324139N 0164641W, surface to 2000 ft (AIP LPMA AD 2.17).
 * Everything on this island also sits inside Madeira TMA, class C, 300 m to FL245
 * (AIP ENR 2.1), which is why no summit launch is ever clear of controlled airspace
 * once it is above the ground.
 *
 * Coverage is the share of the island's land surface that the site can see over terrain,
 * ray-marched on data/madeira_height.png with 4/3-earth curvature. It is the reason the
 * cohort climbs: a mast at Poiso reaches a quarter of the island, a mast at Ruivo more
 * than a third, and neither reaches the other's valley.
 */

/** A place a base station can stand. */
export interface Site {
  id: string;
  name: string;
  /** WGS84 latitude, degrees. */
  lat: number;
  /** WGS84 longitude, degrees. */
  lon: number;
  /** Antenna height above sea level, metres. */
  heightM: number;
  /** Straight-line distance to the aerodrome reference point, km. */
  ctrDistanceKm: number;
  /** Whether the site itself is inside the control zone, surface to 2000 ft. */
  insideCtr: boolean;
  /** Share of the island's land surface visible over terrain, 0..1. */
  islandCoverage: number;
  /** One line the player reads on the map. */
  note: string;
}

/**
 * Control zone radius, km. 5 NM at 1852 m per nautical mile.
 * The zone is surface to 2000 ft, so a balloon leaving any of these summits is already
 * above its ceiling and under the TMA instead.
 */
export const CTR_RADIUS_KM = 5 * 1.852;
/** Control zone ceiling, metres (2000 ft). */
export const CTR_CEILING_M = 2000 * 0.3048;
/** TMA floor, metres (300 m). */
export const TMA_FLOOR_M = 300;
/** TMA ceiling, metres (FL245). */
export const TMA_CEILING_M = 24500 * 0.3048;

/** The aerodrome reference point of LPMA, Madeira. */
export const LPMA_ARP = { lat: 32 + 41 / 60 + 39 / 3600, lon: -(16 + 46 / 60 + 41 / 3600) };

/**
 * The sites the cohort uses, best first. The four with coverage above 0.2 are the ones
 * the mesh is actually built on; Bica da Cana is the spare the player may discover.
 */
export const SITES: readonly Site[] = [
  {
    id: 'ruivo',
    name: 'Pico Ruivo',
    lat: 32.7585,
    lon: -16.9422,
    heightM: 1862,
    ctrDistanceKm: 16.94,
    insideCtr: false,
    islandCoverage: 0.379,
    note: 'The highest point on the island. Sees more of Madeira than any other mast.',
  },
  {
    id: 'pauldaserra',
    name: 'Paúl da Serra',
    lat: 32.75,
    lon: -17.13,
    heightM: 1500,
    ctrDistanceKm: 33.5,
    insideCtr: false,
    islandCoverage: 0.274,
    note: 'The western plateau. Flat, road-accessible, and the only mast that reaches Calheta.',
  },
  {
    id: 'poiso',
    name: 'Poiso',
    lat: 32.7167,
    lon: -16.9,
    heightM: 1400,
    ctrDistanceKm: 11.68,
    insideCtr: false,
    islandCoverage: 0.244,
    note: 'The pass above Funchal. Closest summit to the city, and still outside the zone.',
  },
  {
    id: 'arieiro',
    name: 'Pico do Arieiro',
    lat: 32.7356,
    lon: -16.9287,
    heightM: 1818,
    ctrDistanceKm: 14.82,
    insideCtr: false,
    islandCoverage: 0.238,
    note: 'The ridge the tourists drive to. Good line north, poor line into the bay.',
  },
  {
    id: 'bicadacana',
    name: 'Bica da Cana',
    lat: 32.7547,
    lon: -17.0575,
    heightM: 1620,
    ctrDistanceKm: 26.99,
    insideCtr: false,
    islandCoverage: 0.003,
    note: 'A candidate the cohort has not built. High, and blind: it sits in its own bowl.',
  },
];

/** The harbour, where the boat leaves from. Not a mast; the sea launch point. */
export const HARBOUR: Site = {
  id: 'harbour',
  name: 'Funchal harbour',
  lat: 32.6455,
  lon: -16.9103,
  heightM: 3,
  ctrDistanceKm: 13.51,
  insideCtr: false,
  islandCoverage: 0.026,
  note: 'Where the boat loads. Ten kilometres offshore clears the zone in under an hour.',
};

/** A site by id, or null. */
export function site(id: string): Site | null {
  if (id === HARBOUR.id) return HARBOUR;
  return SITES.find((item) => item.id === id) ?? null;
}

/** The sites that carry a mast, i.e. everything with a useful view. */
export function mastSites(): Site[] {
  return SITES.filter((item) => item.islandCoverage >= 0.2);
}
