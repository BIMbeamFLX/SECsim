/**
 * Single-axle trailer towed by a scooter: hitch geometry, follow-the-leader kinematics, a
 * collision-aware settle step and an object follower. The trailer never blocks the scooter;
 * it swings around the hitch to a free pose instead (see settleTrailer).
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
  /** Seconds a jammed trailer holds a reversing scooter before it gives way. */
  yieldAfterS: 1,
  /** Seconds the HUD shows that the trailer jammed a reversing scooter. */
  jamHintS: 2,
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
 * trailer around the hitch, first towards straight behind the tow vehicle (the track it just
 * drove), then to the other side, never past maxAngleRad. Returns the wanted pose when no
 * yaw is free, so the scooter is never held by its trailer.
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
  for (const side of [towards, -towards]) {
    for (let i = 1; i <= steps; i += 1) {
      const bend = start + side * i * stepRad;
      if (Math.abs(bend) > maxAngleRad + 1e-9) break;
      const candidate = atBend(tow, bend);
      if (!blocked(candidate)) return candidate;
    }
  }
  return wanted;
}

/** Centre, yaw and half extents of the trailer collision box on the ground plane. */
export function trailerBox(state: TrailerState): {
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
    halfWidthM,
    halfLengthM: (frontZ - rearZ) / 2,
  };
}

/** Corners of the trailer collision box on the ground plane, counter-clockwise. */
export function trailerCorners(state: TrailerState): { x: number; z: number }[] {
  const box = trailerBox(state);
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
