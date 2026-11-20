import type { Vec2 } from './format';

/** Metres per degree of longitude at the equator (contract constant). */
export const METRES_PER_DEG_LON = 111320;
/** Metres per degree of latitude (contract constant). */
export const METRES_PER_DEG_LAT = 110574;

/** Geographic position in degrees. */
export interface GeoPoint {
  lon: number;
  lat: number;
}

/** Project lon/lat to local metres: x east, z south. */
export function lonLatToLocal(origin: GeoPoint, lon: number, lat: number): Vec2 {
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  return [
    (lon - origin.lon) * cosLat * METRES_PER_DEG_LON,
    -(lat - origin.lat) * METRES_PER_DEG_LAT,
  ];
}

/** Inverse of lonLatToLocal. */
export function localToLonLat(origin: GeoPoint, x: number, z: number): GeoPoint {
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  return {
    lon: origin.lon + x / (cosLat * METRES_PER_DEG_LON),
    lat: origin.lat - z / METRES_PER_DEG_LAT,
  };
}
