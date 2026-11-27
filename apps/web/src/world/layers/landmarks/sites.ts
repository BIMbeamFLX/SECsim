/**
 * Where the hand-built landmarks stand: their footprints, the OSM buildings they replace and
 * the place they belong to. Pure data, shared by the layer, the physics and the tests.
 */
import type { Building, FeatureArea, Vec2, WorldLocation } from '../../format';

/** Building kind of a landmark footprint: collides like a building, drawn by the landmarks. */
export const LANDMARK_KIND = 'landmark';

/** Axis-aligned rectangle in the local frame, metres. */
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** One solid volume of a landmark: its outline and the collider height above the ground. */
export interface LandmarkFootprint {
  id: string;
  ring: Vec2[];
  heightM: number;
}

/** A landmark site: the place it belongs to and what it puts into the building data. */
export interface LandmarkSite {
  id: 'cowork' | 'barreirinha';
  /** Number of the location the site belongs to. */
  locationNr: number;
  /** Where that location is expected; the site is skipped if the world has it elsewhere. */
  anchor: Vec2;
  /** OSM building ids drawn and collided by the landmark instead. */
  replaces: string[];
  footprints: LandmarkFootprint[];
  /** Paved open ground of the site where no plant may grow (courtyard, square, terrace). */
  clearings: Vec2[][];
}

/** Area kind of a clearing: paved pedestrian ground, where the vegetation plants nothing. */
export const CLEARING_KIND = 'pedestrian';

/** A location farther than this from a site's anchor means another world: skip the site. */
export const ANCHOR_TOLERANCE_M = 30;

/** Ring of a rectangle, counter-clockwise on the map (north up). */
export function rectRing(r: Rect): Vec2[] {
  return [
    [r.x1, r.z0],
    [r.x0, r.z0],
    [r.x0, r.z1],
    [r.x1, r.z1],
  ];
}

/**
 * Coworking (fictional, place 2): an old town house of four storeys on the south side, a
 * double-height hall for talks on the west side and a covered courtyard between them and the
 * convent wall. The gate is a passage through the ground floor of the house.
 */
export const COWORK = {
  hall: { x0: 134, x1: 147, z0: 729, z1: 755 },
  houseWest: { x0: 147, x1: 157.5, z0: 743, z1: 755 },
  houseEast: { x0: 161, x1: 174, z0: 743, z1: 755 },
  /** Courtyard floor, up to the convent walls in the north and east. */
  courtyard: [
    [147.3, 742.9],
    [147.3, 729.2],
    [151.2, 727.9],
    [156, 726],
    [168.4, 723.9],
    [176, 722.1],
    [178.6, 729.4],
    [180.6, 736.6],
    [175.3, 739.6],
    [176.1, 742.9],
  ] as Vec2[],
  /** Pergola over the west part of the courtyard; the table tennis corner stays open. */
  pergola: { x0: 148.2, x1: 167.5, z0: 729.5, z1: 742.2 },
  /** Ground floor height of the house; the passage is this tall. */
  groundFloorM: 4.2,
  upperFloorM: 3.4,
  floors: 4,
  hallHeightM: 8.8,
} as const;

/** Barreirinha (place 5): bar, church and Largo do Socorro, outlines from OSM. */
export const BARREIRINHA = {
  /** OSM way 167240961, Igreja do Socorro; the facade is the south edge (last two points). */
  church: [
    [1629.52, 1080.71],
    [1616.63, 1080.98],
    [1617.05, 1100.91],
    [1629.94, 1100.64],
  ] as Vec2[],
  /** OSM way 202171703, Barreirinha Bar Café; the front is the south edge (first two points). */
  bar: [
    [1650.72, 1106.57],
    [1661.85, 1102.41],
    [1661.16, 1088.82],
    [1651.6, 1091.58],
  ] as Vec2[],
  /** Calçada square in front of the church. */
  baths: { x0: 1641, x1: 1668, z0: 1135, z1: 1141 },
  largo: { x0: 1608.5, x1: 1641, z0: 1101.4, z1: 1111.5 },
  /** Bar terrace above the beach, between the street and the footway. */
  terrace: { x0: 1648.5, x1: 1673.5, z0: 1110.8, z1: 1116.8 },
} as const;

/** All sites with their footprints. */
export const LANDMARK_SITES: readonly LandmarkSite[] = [
  {
    id: 'cowork',
    locationNr: 2,
    anchor: [174.04, 728.02],
    replaces: [],
    footprints: [
      { id: 'landmark:cowork-hall', ring: rectRing(COWORK.hall), heightM: 11 },
      { id: 'landmark:cowork-house-west', ring: rectRing(COWORK.houseWest), heightM: 16 },
      { id: 'landmark:cowork-house-east', ring: rectRing(COWORK.houseEast), heightM: 16 },
    ],
    clearings: [[...COWORK.courtyard]],
  },
  {
    id: 'barreirinha',
    locationNr: 5,
    anchor: [1656.07, 1098.0],
    replaces: ['w167240961', 'w202171703', 'w373280748'],
    footprints: [
      { id: 'landmark:igreja-do-socorro', ring: [...BARREIRINHA.church], heightM: 13 },
      { id: 'landmark:barreirinha-baths', ring: rectRing(BARREIRINHA.baths), heightM: 3.9 },
      { id: 'landmark:barreirinha-bar', ring: [...BARREIRINHA.bar], heightM: 7 },
    ],
    clearings: [rectRing(BARREIRINHA.largo), rectRing(BARREIRINHA.terrace)],
  },
];

/** Sites whose place lies where the site expects it (none in the fixture world). */
export function activeSites(locations: readonly WorldLocation[]): LandmarkSite[] {
  return LANDMARK_SITES.filter((site) => {
    const location = locations.find((l) => l.nr === site.locationNr);
    if (!location) return false;
    const distance = Math.hypot(location.x - site.anchor[0], location.z - site.anchor[1]);
    return distance <= ANCHOR_TOLERANCE_M;
  });
}

/** Building entries of a site's footprints, for colliders and the footprint index. */
export function landmarkBuildings(site: LandmarkSite): Building[] {
  return site.footprints.map((footprint) => ({
    id: footprint.id,
    ring: footprint.ring.map(([x, z]): Vec2 => [x, z]),
    height_m: footprint.heightM,
    kind: LANDMARK_KIND,
  }));
}

/**
 * Swap the OSM buildings of the active sites for the landmark footprints and mark their paved
 * ground as clearings, in place. Runs once: a second call changes nothing. Returns the number
 * of OSM buildings removed.
 */
export function applyLandmarkSites(data: {
  buildings: Building[];
  locations: readonly WorldLocation[];
  features?: { areas: FeatureArea[] };
}): number {
  if (data.buildings.some((b) => b.kind === LANDMARK_KIND)) return 0;
  const sites = activeSites(data.locations);
  if (sites.length === 0) return 0;
  const replaced = new Set(sites.flatMap((site) => site.replaces));
  const before = data.buildings.length;
  const kept = data.buildings.filter((b) => !replaced.has(String(b.id)));
  const removed = before - kept.length;
  data.buildings.length = 0;
  for (const building of kept) data.buildings.push(building);
  for (const building of sites.flatMap(landmarkBuildings)) data.buildings.push(building);
  for (const ring of sites.flatMap((site) => site.clearings)) {
    data.features?.areas.push({ kind: CLEARING_KIND, ring: ring.map(([x, z]): Vec2 => [x, z]) });
  }
  return removed;
}
