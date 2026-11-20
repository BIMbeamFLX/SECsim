/** Sun, moon and star positions for the sky; pure functions, no three. */
import { type Direction, sunDirection } from '../../sun';

const DEG = Math.PI / 180;
const OBLIQUITY_DEG = 23.44;
const SYNODIC_MONTH_DAYS = 29.530588;
/** Day of year (fractional, UTC) of the new moon on 18 January 2026; approximate. */
const NEW_MOON_DAY_2026 = 18.83;

/** Calendar and place the sky is computed for. */
export interface SkyDate {
  /** Day of the year, 1..365. */
  dayOfYear: number;
  latitudeDeg: number;
  longitudeDeg: number;
  /** Offset of the wall clock to UTC, hours (Madeira in summer: 1). */
  utcOffsetHours: number;
}

/** Default date: 28 May, a waxing gibbous moon lights the evening and most of the night. */
export const DEFAULT_SKY_DATE: SkyDate = {
  dayOfYear: 148,
  latitudeDeg: 32.65,
  longitudeDeg: -16.91,
  utcOffsetHours: 1,
};

/** Solar declination for a day of the year, degrees (Cooper's formula). */
export function solarDeclinationDeg(dayOfYear: number): number {
  return OBLIQUITY_DEG * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365);
}

/** Equation of time for a day of the year, minutes (apparent minus mean solar time). */
export function equationOfTimeMinutes(dayOfYear: number): number {
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

/** Local solar time for a wall clock time, hours 0..24. */
export function solarHoursFromClock(clockHours: number, date: SkyDate): number {
  const meridianDeg = date.utcOffsetHours * 15;
  const offsetH =
    (date.longitudeDeg - meridianDeg) / 15 + equationOfTimeMinutes(date.dayOfYear) / 60;
  return (((clockHours + offsetH) % 24) + 24) % 24;
}

/** Direction towards the sun for a local solar time on a given date. */
export function sunDirectionAt(solarHours: number, date: SkyDate): Direction {
  return sunDirection(solarHours, date.latitudeDeg, solarDeclinationDeg(date.dayOfYear));
}

/** Moon phase 0..1 for a day of 2026 and solar time: 0 new, 0.5 full. Approximate. */
export function moonPhase(dayOfYear: number, solarHours = 0): number {
  const age = (dayOfYear + solarHours / 24 - NEW_MOON_DAY_2026) / SYNODIC_MONTH_DAYS;
  return age - Math.floor(age);
}

/** Lit fraction of the moon disc for a phase, 0..1. */
export function moonIllumination(phase: number): number {
  return 0.5 * (1 - Math.cos(2 * Math.PI * phase));
}

/** Moon position and phase. */
export interface MoonState {
  direction: Direction;
  phase: number;
  /** Lit fraction of the disc, 0..1. */
  illumination: number;
}

/** Moon for a local solar time: on the ecliptic, the phase angle ahead of the sun. */
export function moonState(solarHours: number, date: SkyDate): MoonState {
  const phase = moonPhase(date.dayOfYear, solarHours);
  const sunLongitude = (2 * Math.PI * (date.dayOfYear - 80)) / 365;
  const moonLongitude = sunLongitude + 2 * Math.PI * phase;
  const declinationDeg =
    Math.asin(Math.sin(OBLIQUITY_DEG * DEG) * Math.sin(moonLongitude)) / DEG;
  const direction = sunDirection(solarHours - phase * 24, date.latitudeDeg, declinationDeg);
  return { direction, phase, illumination: moonIllumination(phase) };
}

/** Rotation angle of the star field around the celestial pole, radians. */
export function siderealAngle(solarHours: number, dayOfYear: number): number {
  const turns = (dayOfYear + solarHours / 24) / 365.2422 + solarHours / 24;
  return 2 * Math.PI * (turns - Math.floor(turns));
}

/** Unit vector to the celestial north pole in the local frame (x east, y up, z south). */
export function celestialPole(latitudeDeg: number): Direction {
  const lat = latitudeDeg * DEG;
  return { x: 0, y: Math.sin(lat), z: -Math.cos(lat) };
}
