/**
 * Flight of the intro plane in the bay frame (x east, z south, metres), as pure functions.
 *
 * Staged route (not an official procedure): from the south-east at 1800 m along the open sea
 * towards Câmara de Lobos, a wide left turn over the sea (Atlantic, the Desertas, then the
 * island in the left windows), east along the coast past Funchal at about 350 m, a downwind
 * leg 2 km off the airport, a left 180 degree turn over the sea off Machico and a 3 degree
 * final onto runway 23, over the deck on columns. Touchdown 400 m past the threshold, rollout.
 * Runway direction and heights come from airport.json (see airport.ts RunwayFrame).
 */
import { CatmullRomCurve3, Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { AIRLINER } from '../../assets/airliner';
import type { RunwayFrame } from './airport';

/** Runway from the airport bake of 2026-11-20 (bay frame), used until airport.json loads. */
export const DEFAULT_RUNWAY: RunwayFrame = {
  start: [12196.12, -3535.09],
  end: [14148.81, -5506.45],
  widthM: 45,
  profileStepM: 100,
  profile: [
    42.49, 43.69, 44.89, 46.09, 47.29, 48.49, 49.69, 50.89, 52.09, 53.29, 54.45, 55.57, 56.66,
    57.69, 58.61, 59.4, 60.06, 60.62, 60.56, 60.56, 60.56, 60.56, 60.56, 60.56, 60.56, 60.56,
    60.56, 60.56, 60.56,
  ],
  threshold23M: 2626.6,
  deckFromM: 1811.1,
  deckToM: 2774.1,
  deckEndM: 2813.1,
};

/** Tunables of the staged flight. */
export const FLIGHT = {
  /** Glide path angle, degrees, and threshold crossing height, metres. */
  glideDeg: 3,
  thresholdCrossingM: 15,
  /** Touchdown this far past the threshold, metres. */
  touchdownAfterM: 400,
  /** Length of the straight final, metres from the threshold. */
  finalM: 3500,
  /** Downwind offset to the south-east of the runway axis and base turn radius, metres. */
  downwindOffsetM: 2000,
  /** Radius of the first turn over the sea, metres. */
  seaTurnRadiusM: 1600,
  /** Deceleration on the runway and taxi speed, m/s^2 and m/s. */
  brakingMps2: 2.2,
  taxiMps: 12,
  /** Crosswind on final from the left (sea breeze), m/s; the plane crabs into it. */
  crosswindMps: 7,
  /** Gravity for the bank angle, m/s^2. */
  gravity: 9.81,
  /** Path sample spacing, metres. */
  stepM: 5,
} as const;

/** One moment of the flight. */
export interface FlightPose {
  /** Origin of the airliner model, bay frame. */
  position: Vector3;
  quaternion: Quaternion;
  /** Main gear contact point (the path point), bay frame. */
  contact: Vector3;
  speedMps: number;
  /** Direction of travel, radians clockwise from north. */
  trackRad: number;
  pitchRad: number;
  /** Positive: right wing down. */
  bankRad: number;
  /** Gear extension 0..1. */
  gear: number;
  onGround: boolean;
  wheelSpinRad: number;
  landingLights: boolean;
  /** Seconds and metres since the start of the route. */
  pathTimeS: number;
  distanceM: number;
}

/** A camera pose for a cabin window. */
export interface WindowView {
  position: Vector3;
  quaternion: Quaternion;
  fov: number;
}

/** Path times of notable moments, seconds. */
export interface FlightMarks {
  seaTurnStartS: number;
  /** The turn over the sea ends; the plane heads east-north-east for the coast. */
  seaTurnEndS: number;
  coastPassS: number;
  finalStartS: number;
  /** The plane passes over the seaward end of the deck. */
  deckEndS: number;
  thresholdS: number;
  touchdownS: number;
  stopS: number;
}

/** The sampled flight. */
export interface Flight {
  readonly runway: RunwayFrame;
  readonly lengthM: number;
  readonly durationS: number;
  readonly marks: FlightMarks;
  /** Pose at a path time (clamped to the route). */
  poseAt(pathTimeS: number, out?: FlightPose): FlightPose;
  /** Path time for a shot id and seconds into the shot; null if the shot is not on the route. */
  pathTimeForShot(shotId: string, localS: number): number | null;
  /** Pose for a shot (route shots and the climb of shot 12); null for other shots. */
  poseForShot(shotId: string, localS: number, out?: FlightPose): FlightPose | null;
  /** Eye of a window seat looking out of the given side, for the cabin set. */
  windowView(pose: FlightPose, side: 'left' | 'right', out?: WindowView): WindowView;
}

/** Shots on the route: start of the shot relative to a mark and playback rate. */
export interface RouteShot {
  mark: keyof FlightMarks;
  /** Seconds of path time from the mark to the start of the shot. */
  offsetS: number;
  /** Path seconds per shot second; above 1 compresses a slow turn. */
  rate: number;
}

/** Shots of docs/INTRO.md act 3 on the route. Cabin shots use them through poseForShot. */
export const ROUTE_SHOTS: Readonly<Record<string, RouteShot>> = {
  s13: { mark: 'seaTurnStartS', offsetS: -40, rate: 1 },
  s14: { mark: 'seaTurnEndS', offsetS: -12, rate: 1.6 },
  s15: { mark: 'coastPassS', offsetS: -5, rate: 1 },
  // Cabin shot in the middle of the base turn: the island switch hides in it (island.ts).
  s16: { mark: 'finalStartS', offsetS: -22, rate: 1 },
  s17: { mark: 'deckEndS', offsetS: -6.5, rate: 1 },
  s18: { mark: 'touchdownS', offsetS: -1.3, rate: 1 },
  s19: { mark: 'touchdownS', offsetS: 0.6, rate: 1 },
};

/** Climb through the cloud deck of shot 12, far south-west of the island (staged). */
export const CLIMB = {
  start: new Vector3(-26000, 835, 24000),
  headingDeg: 225,
  speedMps: 80,
  climbMps: 12,
  pitchDeg: 10,
} as const;

/** Point on the horizontal plane in a compass direction (radians clockwise from north). */
function dir(headingRad: number): [number, number] {
  return [Math.sin(headingRad), -Math.cos(headingRad)];
}

const deg = MathUtils.degToRad;
/** Indices of the first and last key of the turn over the sea in routeKeys(). */
const SEA_TURN_FIRST_KEY = 3;
const SEA_TURN_LAST_KEY = 14;

/** Runway surface height at a station (clamped). */
export function runwaySurface(runway: RunwayFrame, station: number): number {
  const f = MathUtils.clamp(station / runway.profileStepM, 0, runway.profile.length - 1);
  const i = Math.min(Math.floor(f), runway.profile.length - 2);
  const t = f - i;
  return runway.profile[i] * (1 - t) + runway.profile[i + 1] * t;
}

/** Unit vectors of the runway: along (south-west to north-east) and to its left. */
export function runwayAxes(runway: RunwayFrame): { u: [number, number]; left: [number, number] } {
  const dx = runway.end[0] - runway.start[0];
  const dz = runway.end[1] - runway.start[1];
  const length = Math.hypot(dx, dz);
  const u: [number, number] = [dx / length, dz / length];
  return { u, left: [u[1], -u[0]] };
}

/** Height above the threshold on the glide path, then the flare to touchdown, metres. */
export function glideHeight(distanceFromThresholdM: number): number {
  const slope = Math.tan(deg(FLIGHT.glideDeg));
  if (distanceFromThresholdM >= 0) {
    return FLIGHT.thresholdCrossingM + distanceFromThresholdM * slope;
  }
  const span = FLIGHT.touchdownAfterM;
  const q = MathUtils.clamp(-distanceFromThresholdM / span, 0, 1);
  // Cubic Hermite from (15 m, glide slope) to (0 m, about 1 m/s sink at 68 m/s).
  const m0 = -span * slope;
  const m1 = -span * (1.0 / 68);
  const q2 = q * q;
  const q3 = q2 * q;
  return (
    (2 * q3 - 3 * q2 + 1) * FLIGHT.thresholdCrossingM +
    (q3 - 2 * q2 + q) * m0 +
    (q3 - q2) * m1
  );
}

interface Key {
  x: number;
  z: number;
  alt: number;
  speed: number;
}

/** Control points of the route with altitude and speed keys. */
export function routeKeys(runway: RunwayFrame): { keys: Key[]; finalIndex: number } {
  const { u, left } = runwayAxes(runway);
  const at = (s: number, d: number): [number, number] => [
    runway.start[0] + u[0] * s + left[0] * d,
    runway.start[1] + u[1] * s + left[1] * d,
  ];
  const keys: Key[] = [];
  const push = (p: [number, number], alt: number, speed: number): void => {
    keys.push({ x: p[0], z: p[1], alt, speed });
  };
  // Inbound leg heading 290 and the left turn of 220 degrees over the sea.
  const turnStart: [number, number] = [-7000, 1680];
  const inbound = dir(deg(110));
  for (const k of [20000, 12000, 5000]) {
    push([turnStart[0] + inbound[0] * k, turnStart[1] + inbound[1] * k], 1700 + k * 0.006, 118);
  }
  const r1 = FLIGHT.seaTurnRadiusM;
  const c1 = dir(deg(200));
  const centre: [number, number] = [turnStart[0] + c1[0] * r1, turnStart[1] + c1[1] * r1];
  for (let h = 290; h >= 70; h -= 20) {
    const p = dir(deg(h + 90));
    const share = (290 - h) / 220;
    push([centre[0] + p[0] * r1, centre[1] + p[1] * r1], 1500 - 600 * share, 104 - 12 * share);
  }
  // East along the coast past Funchal, then a gentle left turn onto the downwind leg.
  push([-3240, 3320], 480, 88);
  push([0, 2720], 240, 82);
  push([3000, 2640], 260, 80);
  push([6000, 2950], 300, 79);
  push([8200, 2380], 320, 78);
  const offset = -FLIGHT.downwindOffsetM;
  const turnAt = runway.threshold23M + FLIGHT.finalM;
  for (const s of [-5000, -2000, 1000, 4000, turnAt]) push(at(s, offset), 320, 78);
  // Base turn of 180 degrees to the left over the sea, onto the extended centre line.
  const rb = FLIGHT.downwindOffsetM / 2;
  const glideTop = runwaySurface(runway, runway.threshold23M) + glideHeight(FLIGHT.finalM);
  for (let k = 1; k < 6; k += 1) {
    const phi = (k / 6) * Math.PI;
    const s = turnAt + rb * Math.sin(phi);
    const d = offset + rb - rb * Math.cos(phi);
    push(at(s, d), 320 + (glideTop - 320) * (k / 6), 76);
  }
  const finalIndex = keys.length;
  const t23 = runway.threshold23M;
  const td = t23 - FLIGHT.touchdownAfterM;
  for (const s of [turnAt, turnAt - 1200, t23, td, td - 1000, 600]) push(at(s, 0), 0, 70);
  return { keys, finalIndex };
}

function smooth(values: Float64Array, sigmaSamples: number, from = 0, to = values.length): void {
  const radius = Math.ceil(sigmaSamples * 3);
  const weights: number[] = [];
  for (let k = -radius; k <= radius; k += 1) weights.push(Math.exp(-0.5 * (k / sigmaSamples) ** 2));
  const copy = values.slice();
  for (let i = from; i < to; i += 1) {
    let sum = 0;
    let weight = 0;
    for (let k = -radius; k <= radius; k += 1) {
      const j = i + k;
      if (j < from || j >= to) continue;
      sum += copy[j] * weights[k + radius];
      weight += weights[k + radius];
    }
    values[i] = sum / weight;
  }
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Sample the route into dense arrays and wrap them in the Flight interface. */
export function createFlight(runway: RunwayFrame = DEFAULT_RUNWAY): Flight {
  const { keys, finalIndex } = routeKeys(runway);
  const curve = new CatmullRomCurve3(
    keys.map((k) => new Vector3(k.x, 0, k.z)),
    false,
    'centripetal',
  );
  const total = curve.getLength();
  curve.arcLengthDivisions = Math.ceil(total / 2);
  curve.updateArcLengths();
  const count = Math.ceil(total / FLIGHT.stepM) + 1;
  const xs = new Float64Array(count);
  const zs = new Float64Array(count);
  const dist = new Float64Array(count);
  const point = new Vector3();
  for (let i = 0; i < count; i += 1) {
    curve.getPointAt(Math.min(i / (count - 1), 1), point);
    xs[i] = point.x;
    zs[i] = point.z;
    if (i > 0) dist[i] = dist[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  }
  // Distance of each key along the samples (nearest sample after the previous key).
  const keyDist: number[] = [];
  let cursor = 0;
  for (const key of keys) {
    let best = cursor;
    let bestD = Infinity;
    for (let i = cursor; i < Math.min(count, cursor + Math.ceil(30000 / FLIGHT.stepM)); i += 1) {
      const d = (xs[i] - key.x) ** 2 + (zs[i] - key.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    keyDist.push(dist[best]);
    cursor = best;
  }
  const interp = (d: number, pick: (k: Key) => number): number => {
    if (d <= keyDist[0]) return pick(keys[0]);
    for (let k = 1; k < keys.length; k += 1) {
      if (d <= keyDist[k]) {
        const t = (d - keyDist[k - 1]) / Math.max(keyDist[k] - keyDist[k - 1], 1e-6);
        return pick(keys[k - 1]) + (pick(keys[k]) - pick(keys[k - 1])) * t;
      }
    }
    return pick(keys[keys.length - 1]);
  };

  const { u } = runwayAxes(runway);
  const stationOf = (x: number, z: number): number =>
    (x - runway.start[0]) * u[0] + (z - runway.start[1]) * u[1];
  const finalStartD = keyDist[finalIndex];
  const t23 = runway.threshold23M;
  const tdStation = t23 - FLIGHT.touchdownAfterM;
  const ys = new Float64Array(count);
  const speeds = new Float64Array(count);
  let touchdownIndex = count - 1;
  for (let i = 0; i < count; i += 1) {
    ys[i] = interp(dist[i], (k) => k.alt);
    speeds[i] = interp(dist[i], (k) => k.speed);
  }
  const finalStart = Math.round(finalStartD / FLIGHT.stepM);
  smooth(ys, 800 / FLIGHT.stepM, 0, finalStart);
  smooth(speeds, 600 / FLIGHT.stepM, 0, finalStart);
  for (let i = finalStart; i < count; i += 1) {
    const s = stationOf(xs[i], zs[i]);
    const ground = runwaySurface(runway, s);
    ys[i] = s > tdStation ? ground + glideHeight(s - t23) : ground;
    if (s > tdStation) touchdownIndex = i + 1;
  }
  touchdownIndex = Math.min(touchdownIndex, count - 1);
  // Blend the end of the base turn into the glide path.
  const blend = Math.round(400 / FLIGHT.stepM);
  for (let k = 1; k <= blend; k += 1) {
    const i = finalStart - k;
    if (i < 0) break;
    const w = k / blend;
    ys[i] = ys[i] * w + ys[finalStart] * (1 - w);
  }
  // Speed: 72 m/s on final, 70 over the threshold, 68 at touchdown, then braking to taxi.
  const tdDist = dist[touchdownIndex];
  for (let i = finalStart; i < count; i += 1) {
    if (i < touchdownIndex) {
      const s = stationOf(xs[i], zs[i]);
      speeds[i] = 68 + 4 * MathUtils.clamp((s - tdStation) / FLIGHT.finalM, 0, 1);
    } else {
      const v2 = 68 * 68 - 2 * FLIGHT.brakingMps2 * (dist[i] - tdDist);
      speeds[i] = Math.max(Math.sqrt(Math.max(v2, 0)), FLIGHT.taxiMps);
    }
  }
  const times = new Float64Array(count);
  for (let i = 1; i < count; i += 1) {
    times[i] = times[i - 1] + (dist[i] - dist[i - 1]) / ((speeds[i] + speeds[i - 1]) / 2);
  }
  // Attitude from the sampled path.
  const track = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = Math.max(i - 1, 0);
    const b = Math.min(i + 1, count - 1);
    track[i] = Math.atan2(xs[b] - xs[a], -(zs[b] - zs[a]));
  }
  const bank = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = Math.max(i - 2, 0);
    const b = Math.min(i + 2, count - 1);
    const curvature = wrapAngle(track[b] - track[a]) / Math.max(dist[b] - dist[a], 1e-6);
    bank[i] = i >= touchdownIndex ? 0 : Math.atan((speeds[i] ** 2 * curvature) / FLIGHT.gravity);
    bank[i] = MathUtils.clamp(bank[i], deg(-30), deg(30));
  }
  smooth(bank, 150 / FLIGHT.stepM, 0, touchdownIndex);
  const pitch = new Float64Array(count);
  const crab = new Float64Array(count);
  const coastIndex = Math.round(keyDist[keys.findIndex((k) => k.x === 0 && k.z === 2720)] /
    FLIGHT.stepM);
  for (let i = 0; i < count; i += 1) {
    const a = Math.max(i - 4, 0);
    const b = Math.min(i + 4, count - 1);
    const gamma = Math.atan2(ys[b] - ys[a], Math.max(dist[b] - dist[a], 1e-6));
    if (i >= touchdownIndex) {
      const after = (dist[i] - tdDist) / 180;
      pitch[i] = deg(6) * Math.max(0, 1 - after) ** 2;
      continue;
    }
    const s = stationOf(xs[i], zs[i]);
    const flare = i >= finalStart ? MathUtils.smoothstep(s, tdStation, t23 + 150) : 1;
    const flaps = MathUtils.smoothstep(i, coastIndex - 400, coastIndex);
    const alpha = deg(2.5 + 1.5 * flaps);
    pitch[i] = gamma + alpha + deg(4.5) * (1 - flare);
    if (i >= finalStart) {
      const inFinal = MathUtils.smoothstep(i, finalStart, finalStart + 80);
      const decrab = MathUtils.smoothstep(s, tdStation + 30, t23 - 120);
      crab[i] = Math.asin(FLIGHT.crosswindMps / speeds[i]) * inFinal * decrab;
    }
  }
  smooth(pitch, 60 / FLIGHT.stepM, 0, count);
  const gearIndex = Math.round((keyDist[finalIndex] - 9000) / FLIGHT.stepM);
  const duration = times[count - 1];

  const findTime = (predicate: (i: number) => boolean, from = 0): number => {
    for (let i = from; i < count; i += 1) if (predicate(i)) return times[i];
    return duration;
  };
  const seaTurnIndex = Math.round(keyDist[SEA_TURN_FIRST_KEY] / FLIGHT.stepM);
  const seaTurnEnd = Math.round(keyDist[SEA_TURN_LAST_KEY] / FLIGHT.stepM);
  const marks: FlightMarks = {
    seaTurnStartS: times[Math.min(seaTurnIndex, count - 1)],
    seaTurnEndS: times[Math.min(seaTurnEnd, count - 1)],
    coastPassS: times[Math.min(coastIndex, count - 1)],
    finalStartS: times[Math.min(finalStart, count - 1)],
    deckEndS: findTime((i) => stationOf(xs[i], zs[i]) <= runway.deckEndM, finalStart),
    thresholdS: findTime((i) => stationOf(xs[i], zs[i]) <= t23, finalStart),
    touchdownS: times[touchdownIndex],
    stopS: duration,
  };

  const euler = new Euler(0, 0, 0, 'YXZ');
  const contactOffset = AIRLINER.mainGearContact;
  const windowEye = AIRLINER.leftWindowEye;

  function poseAt(pathTimeS: number, out?: FlightPose): FlightPose {
    const pose: FlightPose = out ?? {
      position: new Vector3(),
      quaternion: new Quaternion(),
      contact: new Vector3(),
      speedMps: 0,
      trackRad: 0,
      pitchRad: 0,
      bankRad: 0,
      gear: 1,
      onGround: false,
      wheelSpinRad: 0,
      landingLights: false,
      pathTimeS: 0,
      distanceM: 0,
    };
    const t = MathUtils.clamp(pathTimeS, 0, duration);
    let lo = 0;
    let hi = count - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (times[mid] <= t) lo = mid;
      else hi = mid;
    }
    const f = (t - times[lo]) / Math.max(times[hi] - times[lo], 1e-9);
    const mix = (a: Float64Array): number => a[lo] + (a[hi] - a[lo]) * f;
    const trk = track[lo] + wrapAngle(track[hi] - track[lo]) * f;
    pose.contact.set(mix(xs), mix(ys), mix(zs));
    pose.speedMps = mix(speeds);
    pose.trackRad = trk;
    pose.pitchRad = mix(pitch);
    pose.bankRad = mix(bank);
    pose.distanceM = mix(dist);
    pose.pathTimeS = t;
    pose.onGround = lo >= touchdownIndex;
    const gearShare = (pose.distanceM - dist[Math.max(gearIndex, 0)]) / 900;
    pose.gear = MathUtils.clamp(gearShare, 0, 1);
    pose.landingLights = pose.gear > 0.5;
    pose.wheelSpinRad = pose.onGround ? -(pose.distanceM - tdDist) / 0.58 : 0;
    const heading = trk - mix(crab);
    euler.set(pose.pitchRad, -heading, -pose.bankRad, 'YXZ');
    pose.quaternion.setFromEuler(euler);
    pose.position.copy(contactOffset).applyQuaternion(pose.quaternion).negate().add(pose.contact);
    return pose;
  }

  function pathTimeForShot(shotId: string, localS: number): number | null {
    const shot = ROUTE_SHOTS[shotId];
    if (!shot) return null;
    return marks[shot.mark] + shot.offsetS + localS * shot.rate;
  }

  function climbPose(localS: number, out?: FlightPose): FlightPose {
    const pose = poseAt(0, out);
    const heading = deg(CLIMB.headingDeg);
    const [dx, dz] = dir(heading);
    pose.contact.set(
      CLIMB.start.x + dx * CLIMB.speedMps * localS,
      CLIMB.start.y + CLIMB.climbMps * localS,
      CLIMB.start.z + dz * CLIMB.speedMps * localS,
    );
    pose.speedMps = CLIMB.speedMps;
    pose.trackRad = heading;
    pose.pitchRad = deg(CLIMB.pitchDeg);
    pose.bankRad = deg(1.5) * Math.sin(localS * 0.6);
    pose.gear = 0;
    pose.onGround = false;
    pose.landingLights = false;
    pose.wheelSpinRad = 0;
    euler.set(pose.pitchRad, -heading, -pose.bankRad, 'YXZ');
    pose.quaternion.setFromEuler(euler);
    pose.position.copy(contactOffset).applyQuaternion(pose.quaternion).negate().add(pose.contact);
    return pose;
  }

  return {
    runway,
    lengthM: dist[count - 1],
    durationS: duration,
    marks,
    poseAt,
    pathTimeForShot,
    poseForShot(shotId: string, localS: number, out?: FlightPose): FlightPose | null {
      if (shotId === 's12') return climbPose(localS, out);
      const t = pathTimeForShot(shotId, localS);
      return t === null ? null : poseAt(t, out);
    },
    windowView(pose: FlightPose, side: 'left' | 'right', out?: WindowView): WindowView {
      const view: WindowView = out ?? {
        position: new Vector3(),
        quaternion: new Quaternion(),
        fov: 55,
      };
      const sign = side === 'left' ? 1 : -1;
      view.position
        .set(windowEye.x * sign, windowEye.y, windowEye.z)
        .applyQuaternion(pose.quaternion)
        .add(pose.position);
      // Look out sideways, a little forward and down, with the cabin's roll.
      const look = new Vector3(-sign, -0.12, -0.2).normalize();
      const yaw = Math.atan2(-look.x, -look.z);
      const tilt = Math.asin(look.y);
      euler.set(tilt, yaw, 0, 'YXZ');
      view.quaternion.setFromEuler(euler).premultiply(pose.quaternion);
      view.fov = 55;
      return view;
    },
  };
}

/** Left of the landing direction of runway 23 (the sea side), bay frame unit vector. */
export function seaSide(runway: RunwayFrame): [number, number] {
  const { left } = runwayAxes(runway);
  return [-left[0], -left[1]];
}
