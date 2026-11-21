/**
 * City zones of the bay, defined once for every layer: the old town (calçada, zone A facades),
 * the centre (zone B facades) and the harbour. They are anchored on real places in lon/lat and do
 * not depend on the mission places. Radii and height limits are assumptions, not surveyed limits.
 */
import { lonLatToLocal, type GeoPoint } from './projection';

/** Circle on the ground plane, local metres. */
export interface ZoneCircle {
  x: number;
  z: number;
  radius: number;
}

/** All city zones in the local frame of one world. */
export interface WorldZones {
  /** Historic core: Zona Velha, the market and the cathedral quarter. */
  oldTown: readonly ZoneCircle[];
  /** Downtown around the cathedral. */
  centre: ZoneCircle;
  /** Port and marina. */
  harbour: ZoneCircle;
}

interface GeoCircle {
  lon: number;
  lat: number;
  radiusM: number;
}

/** Zone anchors in degrees: the single source for roads, buildings and terrain. */
export const ZONE_ANCHORS: {
  oldTown: readonly GeoCircle[];
  centre: GeoCircle;
  harbour: GeoCircle;
} = {
  oldTown: [
    // Zona Velha around Rua de Santa Maria, up to the fort of São Tiago.
    { lon: -16.9005, lat: 32.6482, radiusM: 440 },
    // Mercado dos Lavradores.
    { lon: -16.904, lat: 32.6487, radiusM: 380 },
    // Sé cathedral.
    { lon: -16.9085, lat: 32.6483, radiusM: 380 },
  ],
  centre: { lon: -16.9085, lat: 32.6483, radiusM: 700 },
  harbour: { lon: -16.9115, lat: 32.6455, radiusM: 350 },
};

/** Ground above this height over the sea is not old town, even inside its circles, metres. */
export const OLD_TOWN_MAX_HEIGHT_M = 45;
/** Ground above this height over the sea is not centre, metres. */
export const CENTRE_MAX_HEIGHT_M = 90;
/** Width of the soft rim of the old town where the ground blends out, metres. */
export const OLD_TOWN_FEATHER_M = 60;

function local(origin: GeoPoint, circle: GeoCircle): ZoneCircle {
  const [x, z] = lonLatToLocal(origin, circle.lon, circle.lat);
  return { x, z, radius: circle.radiusM };
}

/** Project the zone anchors into the local frame of a world with this origin. */
export function worldZones(origin: GeoPoint): WorldZones {
  return {
    oldTown: ZONE_ANCHORS.oldTown.map((circle) => local(origin, circle)),
    centre: local(origin, ZONE_ANCHORS.centre),
    harbour: local(origin, ZONE_ANCHORS.harbour),
  };
}

/** Whether a point lies in one of the circles. */
export function inZones(circles: readonly ZoneCircle[], x: number, z: number): boolean {
  for (const circle of circles) {
    if (Math.hypot(x - circle.x, z - circle.z) <= circle.radius) return true;
  }
  return false;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(Math.max((value - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

/** 1 inside the circles, 0 outside, falling over featherM inside the rim. */
export function zoneWeight(
  circles: readonly ZoneCircle[],
  x: number,
  z: number,
  featherM: number,
): number {
  let weight = 0;
  for (const circle of circles) {
    const distance = Math.hypot(x - circle.x, z - circle.z);
    weight = Math.max(weight, 1 - smoothstep(circle.radius - featherM, circle.radius, distance));
  }
  return weight;
}

/** Whether a point at heightM above the sea belongs to the old town. */
export function isOldTown(zones: WorldZones, x: number, z: number, heightM: number): boolean {
  return heightM < OLD_TOWN_MAX_HEIGHT_M && inZones(zones.oldTown, x, z);
}

/** Old town share 0..1 with soft rims, for blending ground materials. */
export function oldTownWeight(zones: WorldZones, x: number, z: number, heightM: number): number {
  const low = 1 - smoothstep(OLD_TOWN_MAX_HEIGHT_M - 10, OLD_TOWN_MAX_HEIGHT_M, heightM);
  return low > 0 ? low * zoneWeight(zones.oldTown, x, z, OLD_TOWN_FEATHER_M) : 0;
}

/** Whether a point at heightM above the sea belongs to the centre. */
export function isCentre(zones: WorldZones, x: number, z: number, heightM: number): boolean {
  return heightM < CENTRE_MAX_HEIGHT_M && inZones([zones.centre], x, z);
}
