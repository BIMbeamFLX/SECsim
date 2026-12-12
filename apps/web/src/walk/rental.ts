/**
 * Where the kicks of the rental row stand (walk.data.ts RENTAL_ROW): the spots for the view
 * (world/walk/rental.ts), the middle of the row, and the stand: its counter, where the step's
 * ring lies, and its footprint. Pure: no three.js.
 */
import { RENTAL_ROW, type RentalRowDef, type WalkPoint } from './walk.data';

/** Where the kicks of a row stand, first to last. */
export function rentalSpots(row: RentalRowDef = RENTAL_ROW): WalkPoint[] {
  // The row runs to the kicks' right (their stands are on the left): south for kicks facing east.
  const along = { x: -Math.cos(row.yaw), z: Math.sin(row.yaw) };
  return Array.from({ length: row.count }, (_, i) => ({
    x: row.first.x + along.x * row.spacingM * i,
    z: row.first.z + along.z * row.spacingM * i,
  }));
}

/** The middle of a row, between its first and last kick. */
export function rentalMiddle(row: RentalRowDef = RENTAL_ROW): WalkPoint {
  const spots = rentalSpots(row);
  const last = spots[spots.length - 1];
  return { x: (row.first.x + last.x) / 2, z: (row.first.z + last.z) / 2 };
}

/** The stand's counter, metres: its half width and half depth on the ground, its top. */
export const RENTAL_COUNTER = { halfWidthM: 0.7, halfDepthM: 0.3, topM: 1.05 } as const;

/**
 * How far in front of the counter the player stands to rent, metres: more than the step's ring
 * radius (1 m, monday-walk.data.ts), so the whole ring lies in front of the counter.
 */
export const COUNTER_GAP_M = 1.1;

/**
 * A point in the stand's frame on the ground: across along its local +x (three.js, rotation.y =
 * yaw, as standGeometry builds it; a customer's right as they face the counter), out along its
 * local +z (from the counter's front).
 */
function standPoint(row: RentalRowDef, acrossM: number, outM: number): WalkPoint {
  const { x, z, yaw } = row.stand;
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return { x: x + s * outM + c * acrossM, z: z + c * outM - s * acrossM };
}

/** Where the player stands at the counter: the step's ring, in front of it. */
export function rentalCounter(row: RentalRowDef = RENTAL_ROW): WalkPoint {
  return standPoint(row, 0, RENTAL_COUNTER.halfDepthM + COUNTER_GAP_M);
}

/** The counter's four ground corners, for the collider and the placement checks. */
export function counterCorners(row: RentalRowDef = RENTAL_ROW): WalkPoint[] {
  const { halfWidthM: w, halfDepthM: d } = RENTAL_COUNTER;
  return [
    standPoint(row, -w, d),
    standPoint(row, w, d),
    standPoint(row, w, -d),
    standPoint(row, -w, -d),
  ];
}

/** Distance from (x, z) to the counter's footprint on the ground, metres; 0 inside. */
export function counterDistanceM(x: number, z: number, row: RentalRowDef = RENTAL_ROW): number {
  const dx = x - row.stand.x;
  const dz = z - row.stand.z;
  const s = Math.sin(row.stand.yaw);
  const c = Math.cos(row.stand.yaw);
  const out = dx * s + dz * c;
  const across = dx * c - dz * s;
  const ax = Math.max(Math.abs(across) - RENTAL_COUNTER.halfWidthM, 0);
  const az = Math.max(Math.abs(out) - RENTAL_COUNTER.halfDepthM, 0);
  return Math.hypot(ax, az);
}
