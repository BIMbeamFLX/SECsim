/**
 * Seats the landmarks build themselves: the chairs of the Barreirinha terrace. The props layer
 * publishes its cafe chairs on its root (userData.seats, chairSeats in props/placement.ts).
 * Pure, no three.
 */
import type { WorldLocation } from '../../format';
import { activeSites, BARREIRINHA } from '../landmarks/sites';
import type { SeatSpot } from './placement';

/** Tables on the Barreirinha terrace, as landmarks/barreirinha.ts terrace() sets them. */
const TERRACE_TABLES = { count: 5, firstM: 6.7, stepM: 4.4, inset: -0.2 } as const;
/** Chairs round a parasol table, as landmarks/furniture.ts parasolTable() sets them. */
const PARASOL_CHAIRS = { count: 4, radiusM: 0.78, startRad: 0.4 } as const;

/** Chairs of the Barreirinha terrace, facing their tables; none if the site is not built. */
export function landmarkSeats(locations: readonly WorldLocation[]): SeatSpot[] {
  if (!activeSites(locations).some((site) => site.id === 'barreirinha')) return [];
  const { x0, z0, z1 } = BARREIRINHA.terrace;
  const seats: SeatSpot[] = [];
  for (let t = 0; t < TERRACE_TABLES.count; t += 1) {
    const tx = x0 + TERRACE_TABLES.firstM + t * TERRACE_TABLES.stepM;
    const tz = (z0 + z1) / 2 + TERRACE_TABLES.inset;
    for (let c = 0; c < PARASOL_CHAIRS.count; c += 1) {
      const a = (c / PARASOL_CHAIRS.count) * Math.PI * 2 + PARASOL_CHAIRS.startRad;
      const x = tx + Math.cos(a) * PARASOL_CHAIRS.radiusM;
      const z = tz + Math.sin(a) * PARASOL_CHAIRS.radiusM;
      // Facing the table centre; yaw about y with 0 = +z.
      seats.push({ x, z, yaw: Math.atan2(tx - x, tz - z) });
    }
  }
  return seats;
}
