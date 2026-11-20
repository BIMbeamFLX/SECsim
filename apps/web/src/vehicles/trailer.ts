/**
 * Single-axle trailer towed by a scooter: hitch geometry, follow-the-leader kinematics and an
 * object follower. Visual only, the trailer has no collider (assumption: it is short enough).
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
  /** Largest angle between drawbar and scooter heading before the trailer is dragged along. */
  maxAngleRad: 1.35,
  /** Largest pitch of the drawbar, so a step in the ground does not flip the trailer. */
  maxPitchRad: 0.45,
} as const;

/** Ground point and heading of a towing vehicle; heading 0 looks towards +z, PI / 2 to +x. */
export interface TowPose {
  x: number;
  /** Height of the ground under the tow vehicle origin. */
  y: number;
  z: number;
  heading: number;
}

/** Axle centre and heading of the trailer (same convention as TowPose). */
export interface TrailerState {
  x: number;
  z: number;
  yaw: number;
}

function wrap(angle: number): number {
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

/** Trailer standing straight behind the tow vehicle. */
export function straightBehind(tow: TowPose, drawbarM: number = TRAILER.drawbarM): TrailerState {
  const hitch = hitchPoint(tow);
  return {
    x: hitch.x - Math.sin(tow.heading) * drawbarM,
    z: hitch.z - Math.cos(tow.heading) * drawbarM,
    yaw: tow.heading,
  };
}

/**
 * Follow-the-leader step: the axle is pulled onto the line towards the hitch, the drawbar
 * keeps its length. The angle to the tow heading is clamped to maxAngleRad (no jackknife).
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
  let yaw = Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dx, dz) : state.yaw;
  const bend = wrap(yaw - tow.heading);
  if (Math.abs(bend) > maxAngleRad) yaw = tow.heading + Math.sign(bend) * maxAngleRad;
  return {
    x: hitch.x - Math.sin(yaw) * drawbarM,
    z: hitch.z - Math.cos(yaw) * drawbarM,
    yaw: wrap(yaw),
  };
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
 * hitch, hitch ball at TRAILER.hitchHeightM. heightAt gives the ground height.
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
      state = straightBehind(tow);
      pose(tow);
    },
    update(tow: TowPose): void {
      const next = followHitch(state, tow);
      const dx = next.x - state.x;
      const dz = next.z - state.z;
      const moved = dx * Math.sin(next.yaw) + dz * Math.cos(next.yaw);
      spin = (spin + moved / TRAILER.wheelRadiusM) % (Math.PI * 2);
      state = next;
      pose(tow);
    },
  };
}
