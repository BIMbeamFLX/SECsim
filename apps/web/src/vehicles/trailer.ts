/**
 * Single-axle trailer towed by a scooter: hitch geometry, follow-the-leader kinematics, a
 * collision-aware settle step, the soft pull onto the hitch and an object follower. The
 * trailer swings around the hitch to a free pose (see settleTrailer); where none is free it
 * takes the pose that overlaps least (see settleLeastBlocked).
 */
import type { Object3D } from 'three';

/** Shared measurements of hitch and trailer, metres and radians. */
export const TRAILER = {
  /** Hitch ball behind the scooter origin (between the wheels), along -heading. */
  hitchBackM: 0.98,
  /** Height of the hitch ball above the ground under the scooter. */
  hitchHeightM: 0.38,
  /** Distance from the hitch ball to the trailer axle. */
  drawbarM: 1.45,
  wheelRadiusM: 0.2,
  /** Distance between the wheel centres. */
  trackM: 1.2,
  /** Largest angle between drawbar and scooter heading (60 degrees): no jackknife. */
  maxAngleRad: Math.PI / 3,
  /** Largest pitch of the drawbar, so a step in the ground does not flip the trailer. */
  maxPitchRad: 0.45,
  /** Collision box of bed and wheels in the trailer frame (+z towards the hitch), metres. */
  box: { halfWidthM: 0.6, rearZ: -0.6, frontZ: 0.7, bottomM: 0.3, topM: 1.1 },
  /** How fast a pushed trailer lines up with the scooter, per drawbar length of push. */
  reverseAlign: 1.5,
  /** Yaw step of the settle search, radians. */
  settleStepRad: Math.PI / 36,
  /**
   * Fractions of that step tried first: a trailer touching a wall is often free a hair to the
   * side, which the coarse step would miss (it then held its scooter for nothing).
   */
  settleFineSteps: [1 / 16, 1 / 8, 1 / 4, 1 / 2],
  /** Seconds a jammed trailer must hold a reversing scooter before the HUD says so. */
  jamHintAfterS: 2,
  /**
   * Net seconds of a held forward drive after which the scooter drags a stuck box along a
   * wall for dragM metres instead of standing: no spot can trap the rig.
   */
  dragAfterS: 1.2,
  dragM: 2.5,
  /** Seconds the jam hint stays up after the scooter got free again. */
  jamHintS: 1.5,
  /**
   * Shrink factors of the collision box for the fallback search: where no pose of the full box
   * is free, the trailer takes the first pose whose smaller box is (the least overlap).
   */
  shrinkSteps: [0.85, 0.7, 0.5],
  /** Fastest the trailer closes the gap to the hitch when hitched up, m/s. */
  pullMaxMps: 2,
  /** Easing of that pull near the hitch, 1/s, and the speed it keeps at the end, m/s. */
  pullRate: 5,
  pullMinMps: 0.25,
  /** Largest angle between scooter heading and trailer for hitching up: back up to it. */
  hitchAlignRad: 1.4,
  /** Largest distance between scooter hitch and trailer tongue for hitching up, metres. */
  hitchReachM: 2.5,
} as const;

/** Ground point and heading of a towing vehicle; heading 0 looks towards +z, PI / 2 to +x. */
export interface TowPose {
  x: number;
  /** Height of the ground under the tow vehicle origin. */
  y: number;
  z: number;
  heading: number;
  /**
   * Trailer pose computed by the vehicles (with collision); a follower adopts it instead of
   * running its own follow step. Absent for a plain tow pose.
   */
  trailer?: TrailerState;
  /** False while the trailer stands unhitched; the pose then marks its resting tongue. */
  hitched?: boolean;
}

/** Axle centre and heading of the trailer (same convention as TowPose). */
export interface TrailerState {
  x: number;
  z: number;
  yaw: number;
}

/** Wrap an angle to [-PI, PI). */
export function wrapAngle(angle: number): number {
  const turn = Math.PI * 2;
  return angle - turn * Math.floor((angle + Math.PI) / turn);
}

/** Hitch ball position on the ground plane for a tow pose. */
export function hitchPoint(tow: TowPose, backM: number = TRAILER.hitchBackM): {
  x: number;
  z: number;
} {
  return { x: tow.x - Math.sin(tow.heading) * backM, z: tow.z - Math.cos(tow.heading) * backM };
}

/** Tip of the drawbar (where the hitch ball sits when hitched) for a trailer pose. */
export function tonguePoint(state: TrailerState, drawbarM: number = TRAILER.drawbarM): {
  x: number;
  z: number;
} {
  return {
    x: state.x + Math.sin(state.yaw) * drawbarM,
    z: state.z + Math.cos(state.yaw) * drawbarM,
  };
}

/** Tow pose whose hitch ball sits on the tongue of a resting trailer, facing along it. */
export function restingTow(state: TrailerState, y: number): TowPose {
  const tongue = tonguePoint(state);
  return {
    x: tongue.x + Math.sin(state.yaw) * TRAILER.hitchBackM,
    y,
    z: tongue.z + Math.cos(state.yaw) * TRAILER.hitchBackM,
    heading: state.yaw,
  };
}

/** Trailer standing straight behind the tow vehicle. */
export function straightBehind(tow: TowPose, drawbarM: number = TRAILER.drawbarM): TrailerState {
  const hitch = hitchPoint(tow);
  return {
    x: hitch.x - Math.sin(tow.heading) * drawbarM,
    z: hitch.z - Math.cos(tow.heading) * drawbarM,
    yaw: tow.heading,
  };
}

/** Trailer hanging on the hitch of tow at a bend (yaw minus tow heading), radians. */
export function atBend(
  tow: TowPose,
  bend: number,
  drawbarM: number = TRAILER.drawbarM,
): TrailerState {
  const hitch = hitchPoint(tow);
  const yaw = wrapAngle(tow.heading + bend);
  return { x: hitch.x - Math.sin(yaw) * drawbarM, z: hitch.z - Math.cos(yaw) * drawbarM, yaw };
}

/**
 * Follow-the-leader step: the axle is pulled onto the line towards the hitch, the drawbar
 * keeps its length. Pushed backwards, the trailer lines up with the tow heading instead. The
 * angle to the tow heading is clamped to maxAngleRad (no jackknife).
 */
export function followHitch(
  state: TrailerState,
  tow: TowPose,
  drawbarM: number = TRAILER.drawbarM,
  maxAngleRad: number = TRAILER.maxAngleRad,
): TrailerState {
  const hitch = hitchPoint(tow);
  const dx = hitch.x - state.x;
  const dz = hitch.z - state.z;
  const reach = Math.hypot(dx, dz);
  let yaw = reach > 1e-6 ? Math.atan2(dx, dz) : state.yaw;
  const pushed = drawbarM - reach;
  if (pushed > 0) {
    // Reversing: an arcade trailer lines up behind the scooter instead of jackknifing.
    const blend = Math.min((pushed / drawbarM) * TRAILER.reverseAlign, 1);
    yaw = state.yaw + wrapAngle(tow.heading - state.yaw) * blend;
  }
  const bend = wrapAngle(yaw - tow.heading);
  const clamped = Math.abs(bend) > maxAngleRad ? Math.sign(bend) * maxAngleRad : bend;
  return atBend(tow, clamped, drawbarM);
}

/**
 * Collision step after followHitch: keep the wanted pose if it is free, otherwise swing the
 * trailer around the hitch (a hair first, then in whole steps), first towards straight behind
 * the tow vehicle (the track it just drove), then to the other side, never past maxAngleRad.
 * Returns the wanted pose when no yaw is free; the vehicles then limit the scooter instead.
 */
export function settleTrailer(
  wanted: TrailerState,
  tow: TowPose,
  blocked: (state: TrailerState) => boolean,
  maxAngleRad: number = TRAILER.maxAngleRad,
  stepRad: number = TRAILER.settleStepRad,
): TrailerState {
  if (!blocked(wanted)) return wanted;
  const start = wrapAngle(wanted.yaw - tow.heading);
  const towards = start > 0 ? -1 : 1;
  const steps = Math.ceil((2 * maxAngleRad) / stepRad);
  const offsets: number[] = TRAILER.settleFineSteps.map((share) => share * stepRad);
  for (let i = 1; i <= steps; i += 1) offsets.push(i * stepRad);
  for (const side of [towards, -towards]) {
    for (const offset of offsets) {
      const bend = start + side * offset;
      if (Math.abs(bend) > maxAngleRad + 1e-9) break;
      const candidate = atBend(tow, bend);
      if (!blocked(candidate)) return candidate;
    }
  }
  return wanted;
}

/**
 * settleTrailer with the full box first; where no pose is free, again with the box shrunk by
 * each of TRAILER.shrinkSteps, so the trailer overlaps a wall as little as it can. blocked
 * takes the shrink factor (1 = full box). Returns the wanted pose when nothing is free.
 */
export function settleLeastBlocked(
  wanted: TrailerState,
  tow: TowPose,
  blocked: (state: TrailerState, scale: number) => boolean,
  scales: readonly number[] = [1, ...TRAILER.shrinkSteps],
): TrailerState {
  for (const scale of scales) {
    const test = (state: TrailerState): boolean => blocked(state, scale);
    const settled = settleTrailer(wanted, tow, test);
    if (!test(settled)) return settled;
  }
  return wanted;
}

/**
 * How deep a trailer pose sits in a wall: 0 when the full box is free, i when only the box
 * shrunk by scales[i] is free, scales.length when even the smallest box overlaps.
 */
export function blockDepth(
  state: TrailerState,
  blocked: (state: TrailerState, scale: number) => boolean,
  scales: readonly number[] = [1, ...TRAILER.shrinkSteps],
): number {
  const free = scales.findIndex((scale) => !blocked(state, scale));
  return free < 0 ? scales.length : free;
}

/** Gap between two trailer poses: axle distance plus the yaw difference as arc at the tongue. */
export function poseGap(a: TrailerState, b: TrailerState): number {
  return Math.hypot(a.x - b.x, a.z - b.z) + Math.abs(wrapAngle(a.yaw - b.yaw)) * TRAILER.drawbarM;
}

/**
 * One step of the soft pull onto the hitch: the gap between the trailer and its rigid pose
 * at the hitch shrinks at most at TRAILER.pullMaxMps, eased near the end. done is true once
 * the trailer sits on the rigid pose.
 */
export function pullToHitch(
  current: TrailerState,
  rigid: TrailerState,
  dt: number,
): { state: TrailerState; done: boolean } {
  const gap = poseGap(current, rigid);
  const speed = Math.min(TRAILER.pullMaxMps, TRAILER.pullRate * gap + TRAILER.pullMinMps);
  const left = gap - Math.max(dt, 0) * speed;
  if (!(left > 1e-3) || !(gap > 0)) return { state: { ...rigid }, done: true };
  const keep = left / gap;
  return {
    state: {
      x: rigid.x + (current.x - rigid.x) * keep,
      z: rigid.z + (current.z - rigid.z) * keep,
      yaw: wrapAngle(rigid.yaw + wrapAngle(current.yaw - rigid.yaw) * keep),
    },
    done: false,
  };
}

/** Centre, yaw and half extents of the trailer collision box (shrunk by scale). */
export function trailerBox(
  state: TrailerState,
  scale = 1,
): {
  x: number;
  z: number;
  yaw: number;
  halfWidthM: number;
  halfLengthM: number;
} {
  const { halfWidthM, rearZ, frontZ } = TRAILER.box;
  const mid = (rearZ + frontZ) / 2;
  return {
    x: state.x + Math.sin(state.yaw) * mid,
    z: state.z + Math.cos(state.yaw) * mid,
    yaw: state.yaw,
    halfWidthM: halfWidthM * scale,
    halfLengthM: ((frontZ - rearZ) / 2) * scale,
  };
}

/** Corners of the trailer collision box (shrunk by scale) on the ground, counter-clockwise. */
export function trailerCorners(state: TrailerState, scale = 1): { x: number; z: number }[] {
  const box = trailerBox(state, scale);
  const ax = Math.sin(box.yaw);
  const az = Math.cos(box.yaw);
  const corners: { x: number; z: number }[] = [];
  for (const [side, along] of [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ]) {
    const s = side * box.halfWidthM;
    const a = along * box.halfLengthM;
    corners.push({ x: box.x + ax * a + az * s, z: box.z + az * a - ax * s });
  }
  return corners;
}

/** Keeps a trailer object behind a tow vehicle. */
export interface TrailerFollower {
  readonly object: Object3D;
  readonly state: TrailerState;
  /** Put the trailer straight behind the tow pose, wheels at rest. */
  place(tow: TowPose): void;
  /** Follow the tow pose; call once per frame after the tow vehicle moved. */
  update(tow: TowPose): void;
}

/** Nodes of a trailer object the follower animates; all optional. */
export interface TrailerNodes {
  wheels?: readonly Object3D[];
}

/**
 * Follower for an object whose origin is on the ground under the axle centre, +z towards the
 * hitch, hitch ball at TRAILER.hitchHeightM. heightAt gives the ground height. A tow pose
 * that carries a trailer state is adopted as it is.
 */
export function createTrailerFollower(
  object: Object3D,
  heightAt: (x: number, z: number) => number,
  nodes: TrailerNodes = {},
): TrailerFollower {
  object.rotation.order = 'YXZ';
  let state: TrailerState = { x: object.position.x, z: object.position.z, yaw: 0 };
  let spin = 0;

  function pose(tow: TowPose): void {
    const ground = heightAt(state.x, state.z);
    const hitchY = tow.y + TRAILER.hitchHeightM;
    const rise = (hitchY - (ground + TRAILER.hitchHeightM)) / TRAILER.drawbarM;
    const pitch = Math.asin(Math.min(Math.max(rise, -1), 1));
    const clamped = Math.min(Math.max(pitch, -TRAILER.maxPitchRad), TRAILER.maxPitchRad);
    object.position.set(state.x, ground, state.z);
    object.rotation.set(-clamped, state.yaw, 0);
    for (const wheel of nodes.wheels ?? []) wheel.rotation.x = spin;
  }

  return {
    object,
    get state(): TrailerState {
      return { ...state };
    },
    place(tow: TowPose): void {
      state = tow.trailer ? { ...tow.trailer } : straightBehind(tow);
      pose(tow);
    },
    update(tow: TowPose): void {
      const next = tow.trailer ? { ...tow.trailer } : followHitch(state, tow);
      const dx = next.x - state.x;
      const dz = next.z - state.z;
      const moved = dx * Math.sin(next.yaw) + dz * Math.cos(next.yaw);
      spin = (spin + moved / TRAILER.wheelRadiusM) % (Math.PI * 2);
      state = next;
      pose(tow);
    },
  };
}
