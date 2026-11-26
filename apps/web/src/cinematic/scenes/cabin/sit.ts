/**
 * A proper seat pose for a rigged figure, posed on the skeleton: thighs on the cushion, shins
 * down, the back against the reclined seat, hands on the lap or on the tray. Built by aiming
 * bones (two-bone reach for arms and legs), so it works for any rig whose joints are known. The
 * clip breathes: a slow sway of the trunk between two poses.
 */
import {
  AnimationClip,
  type Bone,
  type Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
} from 'three';
import type { CharacterModel } from '../../../player/avatar/model';
import type { RidePose } from '../../../player/avatar/pose';

/** Where the hands rest. */
export type HandRest = 'lap' | 'tray';

/** Options of the seat pose. */
export interface SitOptions {
  hands: HandRest;
  /** Lean of the trunk against the seat back, radians. */
  reclineRad?: number;
  /** Length of the breathing loop, seconds. */
  breathS?: number;
  /** How far each knee leans out per metre of thigh (0: straight ahead; below 0: inwards). */
  kneeSpread?: number;
}

/** Rotate a bone by a world-space rotation, keeping its parent. */
export function rotateBoneWorld(bone: Object3D, delta: Quaternion): void {
  const parent = bone.parent;
  if (!parent) return;
  const parentWorld = parent.getWorldQuaternion(new Quaternion());
  const world = bone.getWorldQuaternion(new Quaternion());
  bone.quaternion.copy(parentWorld.invert().multiply(delta.clone().multiply(world))).normalize();
  bone.updateMatrixWorld(true);
}

/** Turn `bone` so the line to `child` points along `direction` (world space). */
export function aimBone(bone: Object3D, child: Object3D, direction: Vector3): void {
  const from = child.getWorldPosition(new Vector3()).sub(bone.getWorldPosition(new Vector3()));
  if (from.lengthSq() < 1e-12 || direction.lengthSq() < 1e-12) return;
  rotateBoneWorld(
    bone,
    new Quaternion().setFromUnitVectors(from.normalize(), direction.clone().normalize()),
  );
}

/**
 * Two-bone reach: put `end` at `target` (world space; pulled in if out of reach), the middle
 * joint bending towards `pole` (a world direction).
 */
export function reach(
  upper: Object3D,
  lower: Object3D,
  end: Object3D,
  target: Vector3,
  pole: Vector3,
): void {
  const root = upper.getWorldPosition(new Vector3());
  const mid = lower.getWorldPosition(new Vector3());
  const tip = end.getWorldPosition(new Vector3());
  const l1 = mid.distanceTo(root);
  const l2 = tip.distanceTo(mid);
  const to = target.clone().sub(root);
  const d = Math.min(Math.max(to.length(), Math.abs(l1 - l2) + 1e-4), (l1 + l2) * 0.999);
  to.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(l1 * l1 - along * along, 0));
  const bend = pole.clone().addScaledVector(to, -pole.dot(to));
  if (bend.lengthSq() < 1e-10) bend.set(0, -1, 0).addScaledVector(to, to.y);
  bend.normalize();
  const elbow = root.clone().addScaledVector(to, along).addScaledVector(bend, off);
  aimBone(upper, lower, elbow.clone().sub(root));
  const reached = root.clone().addScaledVector(to, d);
  aimBone(lower, end, reached.sub(lower.getWorldPosition(new Vector3())));
}

/**
 * Build the seat pose as a looping clip from the skeleton's current pose (set idle first). The
 * figure looks towards +z, feet on y = 0; the hips are lowered so the soles stay on the floor.
 * Without leg joints the pose is kept and `seated` is false. The bones are put back afterwards.
 */
export function buildSitPose(model: CharacterModel, options: SitOptions): RidePose {
  const { joints, bones, object } = model;
  const recline = options.reclineRad ?? 0.12;
  const breathS = options.breathS ?? 4.2;
  const spread = options.kneeSpread ?? 0.07;
  const before = bones.map((bone) => ({
    bone,
    quaternion: bone.quaternion.clone(),
    position: bone.position.clone(),
  }));
  object.updateMatrixWorld(true);
  const toWorld = (v: Vector3): Vector3 => v.clone().transformDirection(object.matrixWorld);
  const forward = toWorld(new Vector3(0, 0, 1));
  const up = toWorld(new Vector3(0, 1, 0));
  const right = toWorld(new Vector3(1, 0, 0));
  const dir = (x: number, y: number, z: number): Vector3 =>
    new Vector3().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(forward, z);
  const hips = joints.hips;
  const seated =
    !!hips &&
    !!joints.leftThigh &&
    !!joints.rightThigh &&
    !!joints.leftShin &&
    !!joints.rightShin &&
    !!joints.leftFoot &&
    !!joints.rightFoot;
  let hipHeightM = 0;
  const snapshot = (): { q: number[][]; p: number[][] } => ({
    q: bones.map((bone) => bone.quaternion.toArray()),
    p: bones.map((bone) => bone.position.toArray()),
  });
  let rest = snapshot();
  let breath = rest;
  if (seated && hips) {
    const footBefore = (joints.leftFoot as Bone).getWorldPosition(new Vector3());
    for (const side of ['left', 'right'] as const) {
      const sx = side === 'left' ? 1 : -1;
      const thigh = joints[`${side}Thigh`] as Bone;
      const shin = joints[`${side}Shin`] as Bone;
      const foot = joints[`${side}Foot`] as Bone;
      const toe = joints[`${side}Toe`];
      const sole = toe
        ? toe.getWorldPosition(new Vector3()).sub(foot.getWorldPosition(new Vector3()))
        : null;
      // Which side a leg is on comes from where its hip joint sits, not from its name.
      const offset = thigh.getWorldPosition(new Vector3()).sub(hips.getWorldPosition(new Vector3()));
      const out = Math.sign(offset.dot(right)) || sx;
      aimBone(thigh, shin, dir(out * spread, -0.05, 1));
      aimBone(shin, foot, dir(0, -1, 0.1));
      // Keep the sole flat: put the foot back to where it pointed while standing.
      if (toe && sole) aimBone(foot, toe, sole);
    }
    if (joints.spine) rotateBoneWorld(joints.spine, new Quaternion().setFromAxisAngle(right, -recline));
    // Soles back on the floor.
    object.updateMatrixWorld(true);
    const footAfter = (joints.leftFoot as Bone).getWorldPosition(new Vector3());
    if (hips.parent) {
      const lowered = hips.getWorldPosition(new Vector3());
      lowered.addScaledVector(up, -(footAfter.clone().sub(footBefore).dot(up)));
      hips.position.copy(hips.parent.worldToLocal(lowered));
      object.updateMatrixWorld(true);
    }
    const hipWorld = hips.getWorldPosition(new Vector3());
    hipHeightM = object.worldToLocal(hipWorld.clone()).y;
    for (const side of ['left', 'right'] as const) {
      const upper = joints[`${side}UpperArm`];
      const fore = joints[`${side}ForeArm`];
      const hand = joints[`${side}Hand`];
      if (!upper || !fore || !hand) continue;
      const offset = upper.getWorldPosition(new Vector3()).sub(hipWorld);
      const out = Math.sign(offset.dot(right)) || 1;
      const target = hipWorld
        .clone()
        .add(options.hands === 'tray' ? dir(out * 0.17, 0.2, 0.36) : dir(out * 0.12, 0.1, 0.3));
      reach(upper, fore, hand, target, dir(out * 0.9, -0.5, -0.5));
    }
    rest = snapshot();
    // Breathing: the trunk rocks a little; the head keeps level.
    if (joints.spine) {
      rotateBoneWorld(joints.spine, new Quaternion().setFromAxisAngle(right, -0.014));
      if (joints.head) {
        rotateBoneWorld(joints.head, new Quaternion().setFromAxisAngle(right, 0.02));
      }
    }
    breath = snapshot();
  }
  const times = [0, breathS / 2, breathS];
  const tracks = bones.flatMap((bone, i) => [
    new QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, [
      ...rest.q[i],
      ...breath.q[i],
      ...rest.q[i],
    ]),
    new VectorKeyframeTrack(`${bone.name}.position`, times, [
      ...rest.p[i],
      ...rest.p[i],
      ...rest.p[i],
    ]),
  ]);
  for (const saved of before) {
    saved.bone.quaternion.copy(saved.quaternion);
    saved.bone.position.copy(saved.position);
  }
  object.updateMatrixWorld(true);
  return { clip: new AnimationClip('cabin-sit', breathS, tracks), seated, hipHeightM };
}
