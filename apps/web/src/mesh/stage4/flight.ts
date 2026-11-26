/**
 * Balloon flight physics and reach: the arithmetic the W5 test balloon and the W6 finale both
 * need. Pure: no three.js, no DOM, tested in node. Written by felix-bot (PR #1, #3, #5),
 * integrated into the one mesh tree in round 16.
 *
 * - Envelope, rigging, free lift, rates and power come from ./rules.data.ts (his measurements).
 * - Atmosphere is ISA (ISO 2533) up to 11 km and the 216.65 K isothermal layer above it. The
 *   altitude is geopotential height; at 12 to 14 km it differs from geometric by 23 to 33 m.
 * - Reach is the radio horizon of ../sight.ts on the effective earth k = sight.earthK, the same
 *   formula as the sea links of stage 3. Spans at grazing incidence are a geometric ceiling, not
 *   a link figure: on a 450 km leg, 0.6 of the first Fresnel zone is about 118 m.
 */
import { radioHorizonM } from '../sight';
import { STAGE4_RULES as R } from './rules.data';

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
/** Molar masses, g/mol: dry air, helium, hydrogen. */
const M_AIR = 28.9647;
const M_HE = 4.0026;
const M_H2 = 2.01588;

/** Lifting gas. */
export type LiftGas = 'helium' | 'hydrogen';

/** Envelope geometry and mass. */
export interface Envelope {
  /** Film mass, g. */
  massG: number;
  /** Volume when taut, litres. */
  volumeL: number;
  /** Rigging (spars, flight train, antenna mast), g. */
  riggingG: number;
}

/** The envelope the programme flies, from the data file. */
export function envelope(): Envelope {
  return {
    massG: R['envelope.massG'].value,
    volumeL: R['envelope.volumeL'].value,
    riggingG: R['envelope.riggingG'].value,
  };
}

/** The sourced free-lift band, grams, from the data file. */
export function freeLiftBand(): { min: number; nominal: number; max: number } {
  return {
    min: R['lift.freeMinG'].value,
    nominal: R['lift.freeNominalG'].value,
    max: R['lift.freeMaxG'].value,
  };
}

/** Air density at a geopotential height, kg/m³. ISA below the tropopause, isothermal above. */
export function airDensity(altitudeM: number): number {
  const h = Math.max(0, altitudeM);
  if (h <= H_TROPOPAUSE) {
    const t = T0 - LAPSE * h;
    const p = P0 * (t / T0) ** (G0 / (R_AIR * LAPSE));
    return p / (R_AIR * t);
  }
  const t = T_TROPOPAUSE;
  const pTrop = P0 * (t / T0) ** (G0 / (R_AIR * LAPSE));
  const p = pTrop * Math.exp((-G0 * (h - H_TROPOPAUSE)) / (R_AIR * t));
  return p / (R_AIR * t);
}

function displacement(gas: LiftGas): number {
  return 1 - (gas === 'helium' ? M_HE : M_H2) / M_AIR;
}

/**
 * Float altitude in metres for a dry mass and a taut volume, in the zero-superpressure limit:
 * the gas has settled to ambient and its own mass is neglected. Free lift adds gas mass and
 * lowers the float a little (6 g of free lift: about 0.96 g of helium, 70 to 105 m lower).
 */
export function floatAltitudeM(dryMassG: number, volumeL: number, gas: LiftGas = 'helium'): number {
  const rhoFloat = dryMassG / 1000 / ((volumeL / 1000) * displacement(gas));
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

/** Minutes to climb to a float altitude. */
export function ascentMinutes(floatAltitudeM: number, ascentRateMps = R['flight.ascentMps'].value): number {
  return floatAltitudeM / ascentRateMps / 60;
}

/** Hours to descend from a float altitude under the parachute. */
export function descentHours(floatAltitudeM: number, descentRateMps = R['flight.descentMps'].value): number {
  return floatAltitudeM / descentRateMps / 3600;
}

/** Everything known about one balloon before it is released. */
export interface BalloonPlan {
  /** Payload mass without envelope or rigging, g. */
  payloadG: number;
  envelope: Envelope;
  gas: LiftGas;
  floatAltitudeM: number;
  /** Share of full volume at release, 0..1. Roughly a quarter to a third is normal. */
  fillFraction: number;
  /** Litres of gas put in on the ground. */
  fillVolumeL: number;
  /** Whether the free lift is positive, i.e. the balloon goes up. */
  lifts: boolean;
  freeLiftG: number;
}

/**
 * Plan a flight. Free lift is an absolute mass, not a percentage. A heavier payload launches
 * fuller (it needs more gas) while floating lower (the envelope still holds the same once taut).
 */
export function planFlight(
  payloadG: number,
  env: Envelope = envelope(),
  gas: LiftGas = 'helium',
  freeLiftG: number = R['lift.freeNominalG'].value,
): BalloonPlan {
  const dryG = payloadG + env.massG + env.riggingG;
  // Lift per litre at sea level: air density is kg/m³, so divide by 1000 for litres.
  const liftPerLitre = (airDensity(0) * displacement(gas)) / 1000;
  const fillVolumeL = (dryG + freeLiftG) / 1000 / liftPerLitre;
  return {
    payloadG,
    envelope: env,
    gas,
    floatAltitudeM: floatAltitudeM(dryG, env.volumeL, gas),
    fillFraction: fillVolumeL / env.volumeL,
    fillVolumeL,
    lifts: freeLiftG > 0,
    freeLiftG,
  };
}

/** A ground end or a balloon: anything with an antenna at a height above the sea. */
export interface Station {
  id: string;
  heightM: number;
  kind: 'summit' | 'boat' | 'shore' | 'balloon' | 'submarine';
}

/** Furthest a balloon at float can be from a station and still be heard: r_a + r_balloon. */
export function linkRangeM(station: Station, floatAltitudeM: number): number {
  return radioHorizonM(station.heightM) + radioHorizonM(floatAltitudeM);
}

/**
 * Furthest apart two ground ends can be while one balloon relays between them (bent pipe):
 * r_a + 2 r_balloon + r_b. N balloons in a chain need N + 1 ground ends; boats and the
 * submarine are floating ground ends.
 */
export function relaySpanM(a: Station, b: Station, floatAltitudeM: number): number {
  return radioHorizonM(a.heightM) + 2 * radioHorizonM(floatAltitudeM) + radioHorizonM(b.heightM);
}

/**
 * Height a balloon needs so that a ground end at groundM hears it rangeM away, metres; 0 when
 * the ground end alone already sees that far. Inverse of linkRangeM (exact, not 4.12 sqrt h).
 */
export function altitudeForRangeM(rangeM: number, groundM: number): number {
  const need = rangeM - radioHorizonM(groundM);
  if (need <= 0) return 0;
  // sqrt(2 k R h + h^2) = need, solved for h, with k R read back from the horizon of 1 m.
  const kR = (radioHorizonM(1) ** 2 - 1) / 2;
  return -kR + Math.sqrt(kR * kR + need * need);
}

/** Verdict of a single balloon link: in reach, in reach only from the summit, or too far. */
export type BalloonHopVerdict = 'works' | 'needs-summit' | 'too-far';

/** Judge a single link of rangeM from a ground end at groundM; summitM is the best perch. */
export function classifyLink(
  floatAltitudeM: number,
  groundM: number,
  rangeM: number,
  summitM: number,
): BalloonHopVerdict {
  if (rangeM <= linkRangeM({ id: 'ground', heightM: groundM, kind: 'shore' }, floatAltitudeM)) return 'works';
  if (rangeM <= linkRangeM({ id: 'summit', heightM: summitM, kind: 'summit' }, floatAltitudeM)) {
    return 'needs-summit';
  }
  return 'too-far';
}

/** One hop of a planned chain: one balloon between two ground ends. */
export interface Hop {
  from: string;
  to: string;
  /** Great-circle separation of the two ground ends, metres. */
  distanceM: number;
  spanM: number;
  closes: boolean;
}

/** A chain of ground ends, in order, with one balloon per gap. */
export interface Chain {
  stations: Station[];
  floatAltitudeM: number;
  hops: Hop[];
  closes: boolean;
  distanceM: number;
}

/**
 * Evaluate a chain. Distances come from the caller (world/frames.ts realDistanceKm for real
 * places); this module does no geodesy.
 */
export function evaluateChain(stations: Station[], separationsM: number[], floatAltitudeM: number): Chain {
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
 * Span a boat end costs against a summit end, metres (negative: the boat is worse; its value is
 * that it can be where no summit is).
 */
export function boatCostAgainstSummitM(
  boatMastM: number,
  summitM: number,
  floatAltitudeM: number,
  otherEndM = 0,
): number {
  const other: Station = { id: 'other', heightM: otherEndM, kind: 'shore' };
  const boat = relaySpanM({ id: 'boat', heightM: boatMastM, kind: 'boat' }, other, floatAltitudeM);
  const mast = relaySpanM({ id: 'summit', heightM: summitM, kind: 'summit' }, other, floatAltitudeM);
  return boat - mast;
}

/**
 * Energy in the supercapacitor bank, joules: 0.5 C (V^2 - Vcut^2). With the cutoff unknown (0)
 * this is an upper bound; the programme's bank gives 24.1 J.
 */
export function storageEnergyJ(
  capacitanceF = R['power.capacitanceF'].value,
  voltageV = R['power.voltageV'].value,
  cutoffV = R['power.cutoffV'].value,
): number {
  return 0.5 * capacitanceF * (voltageV * voltageV - cutoffV * cutoffV);
}

/** Whether a balloon is transmitting at a solar time in hours: by day only, by design. */
export function transmitsAt(solarHours: number): boolean {
  if (!R['tx.daylightOnly'].value) return true;
  return solarHours >= R['tx.dayStartH'].value && solarHours < R['tx.dayEndH'].value;
}
