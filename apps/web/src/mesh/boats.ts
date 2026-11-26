/**
 * Boats as mesh nodes (stage 3): a node that can be placed anywhere on the water. Pure, tested
 * in node. From felix-bot's PR #3; the hull ids are the ones of world/layers/harbour/boats.ts
 * plus the pirate ship, and every number comes from rules.data.ts.
 *
 * Antenna heights: the ship and the sloop carry the antenna on a mast; our fishing and motor
 * hulls have no mast, so they carry a whip (radio.boatMastM).
 */
import type { BoatType } from '../world/layers/harbour/boats';
import { LINES } from './lines.data';
import { RULES } from './rules.data';
import { radioHorizonM } from './sight';

/** Kind of hull that can carry a node. */
export type HullKind = BoatType | 'pirate-ship';

/** What a hull gives a node on the water. */
export interface Hull {
  kind: HullKind;
  name: string;
  note: string;
  /** Antenna height above the waterline, metres. */
  antennaM: number;
  cruiseKn: number;
  /** Fuel burn at cruise, litres per hour. */
  burnLph: number;
  fuelL: number;
  /** Solar on the cabin or the rigging, watts peak. */
  solarWp: number;
  /** Receiver draw, watts. */
  rxW: number;
}

const KNOT_KMH = 1.852;

function antennaOf(kind: HullKind): number {
  if (kind === 'pirate-ship') return RULES['mount.shipMastM'].value;
  if (kind === 'sail') return RULES['mount.sloopMastM'].value;
  return RULES['radio.boatMastM'].value;
}

/** The hulls, best antenna first, from the data file. */
export function hulls(): Hull[] {
  return RULES['boat.hulls'].value.map((kind, i) => ({
    kind,
    name: LINES.hulls[kind].name,
    note: LINES.hulls[kind].note,
    antennaM: antennaOf(kind),
    cruiseKn: RULES['boat.cruiseKn'].value[i],
    burnLph: RULES['boat.burnLph'].value[i],
    fuelL: RULES['boat.fuelL'].value[i],
    solarWp: RULES['boat.solarWp'].value[i],
    rxW: RULES['power.boatRxW'].value,
  }));
}

/** A hull by kind, or null. */
export function hull(kind: HullKind): Hull | null {
  return hulls().find((item) => item.kind === kind) ?? null;
}

/** Minutes to steam a distance at cruise. */
export function steamMinutes(item: Hull, distanceKm: number): number {
  return (distanceKm / (item.cruiseKn * KNOT_KMH)) * 60;
}

/** Fuel burnt on a run, litres. */
export function fuelFor(item: Hull, distanceKm: number): number {
  return (steamMinutes(item, distanceKm) / 60) * item.burnLph;
}

/** Whether a hull can make a run and still hold position for reserveH hours. */
export function canAffordRun(item: Hull, distanceKm: number, reserveH = RULES['boat.reserveH'].value): boolean {
  return fuelFor(item, distanceKm) + reserveH * item.burnLph <= item.fuelL;
}

/** Energy a node on a hull needs to listen for a day, Wh. */
export function listenWhPerDay(item: Hull): number {
  return item.rxW * 24;
}

/** Whether the solar on the hull covers listening on a dark winter day. */
export function solarCoversListening(item: Hull, peakSunHours = RULES['power.solarMinSunH'].value): boolean {
  return item.solarWp * peakSunHours >= listenWhPerDay(item);
}

/** Radio horizon of a hull's antenna over the sea, metres. */
export function hullHorizonM(item: Hull): number {
  return radioHorizonM(item.antennaM);
}
