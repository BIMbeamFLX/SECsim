/**
 * Balloon flight physics and radio reach: the two pieces of arithmetic the W5 test balloon
 * and the W6 mesh finale both need. Pure — no three.js, no DOM, tested in node.
 *
 * Every constant here traces to a measurement or a published figure, not a guess:
 *
 * - Envelope 46.84 g and 270 L nominal are the Yokohama 32" film measured in the balloon
 *   programme (`MEASURED-MASSES.md`, `BALLOON-VOLUME-AND-ALTITUDE.md`). The curve this module
 *   reproduces lands on that document's published table to the metre, see the tests.
 * - Atmosphere is ISA (ISO 2533) up to 11 km and the 216.65 K isothermal layer above it.
 * - Radio reach is the 4/3-earth radio horizon, r = 4.12 * sqrt(h_m) km. That single relation
 *   is why 300 km is a conservative link and 600 km is possible only from a summit.
 *
 * The game never pretends these are more than a model: the HUD says "predicted", and the
 * Builder notebook shows the real measured state. See docs/BALLOON-MESH.md.
 */

/** Standard gravity at sea level, m/s². */
const G0 = 9.80665;
/** Specific gas constant of dry air, J/(kg·K). */
const R_AIR = 287.05;
/** Sea-level pressure, Pa. */
const P0 = 101325;
/** Sea-level temperature, K. */
const T0 = 288.15;
/** Temperature lapse rate in the troposphere, K/m (positive). */
const LAPSE = 0.0065;
/** Tropopause height, m. */
const H_TROPOPAUSE = 11000;
/** Tropopause temperature, K. */
const T_TROPOPAUSE = 216.65;

/** Molar mass of dry air, g/mol. */
const M_AIR = 28.9647;
/** Molar mass of helium, g/mol. */
const M_HE = 4.0026;
/** Molar mass of hydrogen, g/mol. */
const M_H2 = 2.01588;

/** Lifting gas. */
export type LiftGas = 'helium' | 'hydrogen';

/** Envelope geometry and mass, as measured on the Yokohama 32" film. */
export interface Envelope {
  /** Film mass, g. Measured 46.84 g with the marker tared out. */
  massG: number;
  /** Volume when taut, litres. Nominal 270 L is the manufacturer's own figure. */
  volumeL: number;
  /** Rigging (spars, flight train, antenna mast), g. */
  riggingG: number;
}

/** The envelope the programme actually flies. */
export const YOKOHAMA_32: Envelope = { massG: 46.84, volumeL: 270, riggingG: 2.2 };

/**
 * Air density at a geometric altitude, kg/m³. ISA below the tropopause, isothermal above,
 * so a 12 km float is inside the model rather than extrapolated from it.
 */
export function airDensity(altitudeM: number): number {
  const h = Math.max(0, altitudeM);
  if (h <= H_TROPOPAUSE) {
    const t = T0 - LAPSE * h;
    const p = P0 * Math.pow(t / T0, G0 / (R_AIR * LAPSE));
    return p / (R_AIR * t);
  }
  const t = T_TROPOPAUSE;
  const pTrop = P0 * Math.pow(t / T0, G0 / (R_AIR * LAPSE));
  const p = pTrop * Math.exp((-G0 * (h - H_TROPOPAUSE)) / (R_AIR * t));
  return p / (R_AIR * t);
}

/**
 * Float altitude in metres for a given all-up mass and volume.
 *
 * A superpressure balloon carries a fixed mass of gas: it launches partly filled, the film
 * stretches as it climbs and goes taut at float, where the gas has settled to ambient. So the
 * float altitude depends only on the dry mass and the taut volume — not on how much gas went
 * in. Free lift decides only whether the envelope ever reaches full volume.
 */
export function floatAltitudeM(dryMassG: number, volumeL: number, gas: LiftGas = 'helium'): number {
  const mGas = gas === 'helium' ? M_HE : M_H2;
  const displacement = 1 - mGas / M_AIR;
  const rhoFloat = dryMassG / 1000 / ((volumeL / 1000) * displacement);
  // Density falls monotonically with altitude, so bisect for it.
  let lo = 0;
  let hi = 40000;
  for (let i = 0; i < 60; i += 1) {
    const mid = 0.5 * (lo + hi);
    if (airDensity(mid) > rhoFloat) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/**
 * Typical climb rate, m/s.
 *
 * The programme's own figure for these envelopes. It matters more than it looks: the wind the
 * balloon meets on the way up is what decides where it ends up, so a 12 km climb at 5 m/s takes
 * 40 minutes and crosses a different wind layer every few minutes.
 */
export const ASCENT_RATE_MPS = 5;

/**
 * Typical descent rate under the parachute, m/s.
 *
 * Deliberately slow: a balloon that lands hard breaks the tracker, and a tracker that breaks
 * ends the hop. At 0.45 m/s a 12 km descent takes about 7.4 hours.
 */
export const DESCENT_RATE_MPS = 0.45;

/** Minutes to climb to a float altitude at the nominal ascent rate. */
export function ascentMinutes(floatAltitudeM: number, ascentRateMps = ASCENT_RATE_MPS): number {
  return floatAltitudeM / ascentRateMps / 60;
}

/** Hours to descend from a float altitude at the nominal descent rate. */
export function descentHours(floatAltitudeM: number, descentRateMps = DESCENT_RATE_MPS): number {
  return floatAltitudeM / descentRateMps / 3600;
}

/** Everything the HUD needs about one balloon before it is released. */
export interface BalloonPlan {
  /** Payload mass without envelope or rigging, g. */
  payloadG: number;
  envelope: Envelope;
  gas: LiftGas;
  /** Predicted float altitude, metres. */
  floatAltitudeM: number;
  /** Share of full volume at release, 0..1. Roughly a third is normal and correct. */
  fillFraction: number;
  /** Litres of gas put in on the ground. */
  fillVolumeL: number;
  /** Whether the free lift is positive, i.e. the balloon actually goes up. */
  lifts: boolean;
  /** Free lift above neutral, grams of extra lift. The programme's sourced band is 5–8 g. */
  freeLiftG: number;
}

/** The sourced free-lift band, grams. Above 8 g is a burst risk, below 5 g will not climb. */
export const FREE_LIFT_G = { min: 5, nominal: 6, max: 8 } as const;

/**
 * Plan a flight.
 *
 * Free lift is specified as an **absolute mass**, not a percentage: the programme's sourced
 * band is 5–8 g (Traquito 5–7, NIBBB 6–7, desertrats 6–8, Ruthroff "five or six"), and the
 * protocol rejects more than 8 g as a burst risk. The fill volume follows from that: the gas
 * must lift the dry mass plus the free lift.
 *
 * This is why a heavier payload launches *fuller* — it needs more gas — while floating *lower*,
 * because the envelope still only holds 270 L once taut.
 */
export function planFlight(
  payloadG: number,
  envelope: Envelope = YOKOHAMA_32,
  gas: LiftGas = 'helium',
  freeLiftG: number = FREE_LIFT_G.nominal,
): BalloonPlan {
  const dryG = payloadG + envelope.massG + envelope.riggingG;
  const mGas = gas === 'helium' ? M_HE : M_H2;
  const displacement = 1 - mGas / M_AIR;
  // Lift per litre at sea level: air density is kg/m³, so divide by 1000 for litres.
  const liftPerLitre = (airDensity(0) * displacement) / 1000;
  const fillVolumeL = (dryG + freeLiftG) / 1000 / liftPerLitre;
  return {
    payloadG,
    envelope,
    gas,
    floatAltitudeM: floatAltitudeM(dryG, envelope.volumeL, gas),
    fillFraction: fillVolumeL / envelope.volumeL,
    fillVolumeL,
    lifts: freeLiftG > 0,
    freeLiftG,
  };
}

/** A ground station, a boat, or a balloon: anything with an antenna at a height. */
export interface Station {
  id: string;
  /** Height of the antenna above sea level, metres. */
  heightM: number;
  /** Kind, for the map and the HUD. */
  kind: 'summit' | 'boat' | 'shore' | 'balloon';
}

/**
 * Radio horizon in metres for an antenna at a height, using the 4/3-earth model that
 * produces the familiar 4.12·√h rule. Above ~450 km the sea itself is the obstacle, not
 * the power budget.
 */
export function radioHorizonM(heightM: number): number {
  const k = 4 / 3;
  const rEarth = 6371000;
  const h = Math.max(0, heightM);
  return Math.sqrt(2 * rEarth * k * h + h * h);
}

/**
 * Furthest a balloon at float can sit from a station and still be heard, metres.
 * This is a single link: the balloon talks to one ground end.
 */
export function linkRangeM(station: Station, floatAltitudeM: number): number {
  return radioHorizonM(station.heightM) + radioHorizonM(floatAltitudeM);
}

/**
 * Furthest apart two ground stations can be while one balloon relays between them, metres.
 *
 * A balloon is a bent pipe: it receives from one station and transmits to the other, so it
 * must see both at once. That gives r_a + 2·r_balloon + r_b — the single-link figure plus one
 * more balloon horizon. This is why a summit mast is worth more than its own view: it adds
 * its horizon to every hop it touches.
 */
export function relaySpanM(a: Station, b: Station, floatAltitudeM: number): number {
  return radioHorizonM(a.heightM) + 2 * radioHorizonM(floatAltitudeM) + radioHorizonM(b.heightM);
}

/** One hop of a planned chain. */
export interface Hop {
  from: string;
  to: string;
  /** Great-circle separation of the two ground ends, metres. */
  distanceM: number;
  /** Relay span available for this pair, metres. */
  spanM: number;
  /** True when the balloon can see both ends at once. */
  closes: boolean;
}

/** A chain of ground stations, in order, with one balloon per gap. */
export interface Chain {
  stations: Station[];
  floatAltitudeM: number;
  hops: Hop[];
  /** True when every hop closes. */
  closes: boolean;
  /** Total distance end to end, metres. */
  distanceM: number;
}

/**
 * Evaluate a chain. Distances must be supplied because this module does no geodesy: the
 * caller has real coordinates and the game has a projection, and neither belongs here.
 */
export function evaluateChain(
  stations: Station[],
  separationsM: number[],
  floatAltitudeM: number,
): Chain {
  const hops: Hop[] = [];
  for (let i = 0; i < stations.length - 1; i += 1) {
    const a = stations[i];
    const b = stations[i + 1];
    const distanceM = separationsM[i] ?? 0;
    const spanM = relaySpanM(a, b, floatAltitudeM);
    hops.push({ from: a.id, to: b.id, distanceM, spanM, closes: distanceM <= spanM });
  }
  return {
    stations,
    floatAltitudeM,
    hops,
    closes: hops.length > 0 && hops.every((hop) => hop.closes),
    distanceM: separationsM.reduce((sum, d) => sum + d, 0),
  };
}

/**
 * Supercapacitor energy in joules: 2 x AVX SCC 3.3 F at 2.7 V in series gives 1.65 F at
 * 5.4 V, which is 24.1 J. That is sized for exactly one transmit burst, which is why the
 * firmware sends by day and sleeps at night.
 */
export function storageEnergyJ(capacitanceF = 1.65, voltageV = 5.4): number {
  return 0.5 * capacitanceF * voltageV * voltageV;
}

/** Whether a balloon is transmitting, given solar time in hours. Daylight only, by design. */
export function transmitsAt(solarHours: number): boolean {
  return solarHours >= 6 && solarHours < 20;
}
