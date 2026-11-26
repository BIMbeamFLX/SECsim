/**
 * Boats as mesh stations: the ground end that can be placed anywhere on the water.
 *
 * The game already has boats — `world/layers/harbour/boats.ts` builds three hull types and
 * `harbour/ship.ts` berths the three-master. None of that changes here. What this adds is the
 * reason the balloon arc needs a boat at all, and the arithmetic that makes it a decision
 * rather than a cutscene.
 *
 * A balloon is a bent pipe: it relays between two ground ends that must both see it. N balloons
 * therefore need N+1 ground ends, and where there is no island the ground end floats. That is
 * the whole design. On Madeira specifically the boat also solves the airspace problem, because
 * the control zone is 5 NM across and the island sits under a TMA from 300 m up, so a summit
 * launch is in class C airspace the moment it leaves the ground.
 *
 * Pure: no three.js, no DOM. Tested in node.
 */

import { radioHorizonM, relaySpanM, type Station } from './flight';

/** Kind of hull available as a station. */
export type HullKind = 'fishing' | 'sail' | 'motor' | 'pirate-ship';

/** What a hull gives you when it is holding station. */
export interface Hull {
  kind: HullKind;
  /** Name the player sees. */
  name: string;
  /** Masthead antenna height above the waterline, metres. */
  mastHeightM: number;
  /** Height above the waterline of the cabin the radio sits in, metres. */
  cabinHeightM: number;
  /** Cruise speed, knots. */
  cruiseKn: number;
  /** Fuel burn at cruise, litres per hour. */
  burnLph: number;
  /** Usable fuel, litres. */
  fuelL: number;
  /** Solar on the cabin or the rigging, watts peak. */
  solarWp: number;
  /** Receiver draw, watts. */
  rxW: number;
  /** Note for the site list. */
  note: string;
}

/**
 * The hulls that can hold a station. The three-master is the best of them and is already in
 * play from week 1, which is why the first relay is a pirate ship rather than a purchase.
 */
export const HULLS: readonly Hull[] = [
  {
    kind: 'pirate-ship',
    name: 'The Jolly Router',
    mastHeightM: 25,
    cabinHeightM: 6,
    cruiseKn: 4,
    burnLph: 4,
    fuelL: 6000,
    solarWp: 400,
    rxW: 2,
    note: 'Tallest mast in the fleet, a generator, and already moored in the harbour.',
  },
  {
    kind: 'sail',
    name: 'Charter sloop',
    mastHeightM: 14,
    cabinHeightM: 2.2,
    cruiseKn: 6,
    burnLph: 2,
    fuelL: 120,
    solarWp: 200,
    rxW: 2,
    note: 'Good mast for its size, but a sailing yacht is the least willing to sit still.',
  },
  {
    kind: 'motor',
    name: 'Motor cruiser',
    mastHeightM: 7,
    cabinHeightM: 2.4,
    cruiseKn: 14,
    burnLph: 18,
    fuelL: 600,
    solarWp: 300,
    rxW: 2,
    note: 'Fast, so it clears the zone soonest, and thirsty, so it cannot stay out long.',
  },
  {
    kind: 'fishing',
    name: 'Fishing boat',
    mastHeightM: 5,
    cabinHeightM: 1.9,
    cruiseKn: 8,
    burnLph: 6,
    fuelL: 400,
    solarWp: 120,
    rxW: 2,
    note: 'The cheapest station and the shortest reach. Good enough for a sea hop.',
  },
];

/** A hull by kind, or null. */
export function hull(kind: HullKind): Hull | null {
  return HULLS.find((item) => item.kind === kind) ?? null;
}

/** Antenna height above sea level for a hull, metres. */
export function antennaHeightM(item: Hull, useMast = false): number {
  return useMast ? item.mastHeightM : item.cabinHeightM;
}

/** A hull as a station the flight module can reason about. */
export function hullStation(item: Hull, id: string, useMast = false): Station {
  return { id, heightM: antennaHeightM(item, useMast), kind: 'boat' };
}

/**
 * Minutes to steam a distance. Cruise speed is in knots, which is knots * 1.852 km/h.
 */
export function steamMinutes(item: Hull, distanceKm: number): number {
  return (distanceKm / (item.cruiseKn * 1.852)) * 60;
}

/** Fuel burnt on a run, litres. */
export function fuelFor(item: Hull, distanceKm: number): number {
  return (steamMinutes(item, distanceKm) / 60) * item.burnLph;
}

/** Whether a hull can make a run and still hold station for a while. */
export function canAffordRun(item: Hull, distanceKm: number, reserveH = 24): boolean {
  const burnt = fuelFor(item, distanceKm);
  const reserve = reserveH * item.burnLph;
  return burnt + reserve <= item.fuelL;
}

/**
 * Energy a station needs to listen for a day: the receiver is the load that matters, because
 * it must run while the balloon is asleep.
 */
export function listenWhPerDay(item: Hull): number {
  return item.rxW * 24;
}

/**
 * Whether the solar on the hull covers listening, assuming a conservative 3 peak-sun-hours a
 * day for Madeira in winter. A boat is power-rich where a balloon is power-starved, and that
 * asymmetry is the day/night rhythm of the whole mesh.
 */
export function solarCoversListening(item: Hull, peakSunHours = 3): boolean {
  return item.solarWp * peakSunHours >= listenWhPerDay(item);
}

/** Why the boat is out there at all. */
export type BoatRole =
  /** Carry the balloon clear of controlled airspace before release. */
  | 'ferry'
  /** Hold position as one ground end of a hop. */
  | 'station'
  /** Do both on the same trip. */
  | 'both';

/** A leg of a boat's working day. */
export interface BoatLeg {
  role: BoatRole;
  /** Where it starts and ends, as station ids. */
  from: string;
  to: string;
  distanceKm: number;
  minutes: number;
  fuelL: number;
}

/**
 * Plan a ferry run that also leaves the hull useful as a station.
 *
 * The balloon needs to be about 10 km offshore to be clear of a 9.26 km control zone; the hull
 * then either comes home or stays out as a relay. Staying out is usually right, because the
 * fuel for the return trip buys nothing, and the hull is more valuable as an antenna than as a
 * delivery van.
 */
export function planFerryRun(
  item: Hull,
  offshoreKm: number,
  role: BoatRole = 'both',
): BoatLeg {
  return {
    role,
    from: 'harbour',
    to: 'offshore',
    distanceKm: offshoreKm,
    minutes: steamMinutes(item, offshoreKm),
    fuelL: fuelFor(item, offshoreKm),
  };
}

/**
 * How much segment length a hull buys compared with a summit mast, metres.
 *
 * Negative: a boat is worse than a mast, and the point is that it can be somewhere the mast
 * cannot. Stated as a number so the trade is visible rather than implied.
 */
export function costAgainstSummit(
  item: Hull,
  summitHeightM: number,
  floatAltitudeM: number,
  otherEndHeightM = 0,
): number {
  const boat = relaySpanM(
    { id: 'boat', heightM: item.mastHeightM, kind: 'boat' },
    { id: 'other', heightM: otherEndHeightM, kind: 'shore' },
    floatAltitudeM,
  );
  const mast = relaySpanM(
    { id: 'summit', heightM: summitHeightM, kind: 'summit' },
    { id: 'other', heightM: otherEndHeightM, kind: 'shore' },
    floatAltitudeM,
  );
  return boat - mast;
}

/**
 * How close a hull must stay to its station to keep the link, metres.
 *
 * This is the seamanship problem in one number: at 12 km float the hop budget is long, so a
 * boat has room, but a hull that has drifted out of position has to notice before the chain
 * notices for it.
 */
export function stationKeepingBudgetM(item: Hull, floatAltitudeM: number, hopDistanceM: number): number {
  const span = relaySpanM(
    { id: 'boat', heightM: item.mastHeightM, kind: 'boat' },
    { id: 'end', heightM: 0, kind: 'shore' },
    floatAltitudeM,
  );
  // Spare span, if any, is how far the hull can drift before the hop stops closing.
  return Math.max(0, span - hopDistanceM);
}

/** A hull's horizon, metres, for the HUD. */
export function hullHorizonM(item: Hull, useMast = true): number {
  return radioHorizonM(antennaHeightM(item, useMast));
}
