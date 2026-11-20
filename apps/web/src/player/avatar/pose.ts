import {
  AnimationClip,
  type Bone,
  MathUtils,
  type Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
} from 'three';
import type { JointKey } from './joints';
import type { CharacterModel } from './model';
import { AVATAR } from './settings';

/** Result of building the seated pose. */
export interface RidePose {
  clip: AnimationClip;
  /** False if leg joints were missing and the clip only freezes the standing pose. */
  seated: boolean;
  /** Height of the hip joint above the model origin while seated, metres. */
  hipHeightM: number;
}

const X_AXIS = new Vector3(1, 0, 0);

function about(deg: number): Quaternion {
  return new Quaternion().setFromAxisAngle(X_AXIS, MathUtils.degToRad(deg));
}

/** Orientation of an object in the space of the character root. */
function orientationIn(root: Object3D, object: Object3D): Quaternion {
  const rootInverse = root.getWorldQuaternion(new Quaternion()).invert();
  return rootInverse.multiply(object.getWorldQuaternion(new Quaternion()));
}

/**
 * Build a one-pose clip from the skeleton's current pose (set it to the idle pose first):
 * hips and knees bent, trunk leaning slightly, arms reaching forwards to a handlebar, hips
 * lowered so the soles stay on y = 0. Without thigh and shin joints the pose is kept as is.
 * The bones are put back afterwards: a mixer only rewrites values that change.
 */
export function buildRidePose(model: CharacterModel): RidePose {
  const { joints, bones, object } = model;
  const angles = AVATAR.ride;
  const deltas = new Map<Bone, Quaternion>();
  const assign = (keys: JointKey[], deg: number): void => {
    for (const key of keys) {
      const bone = joints[key];
      if (bone) deltas.set(bone, about(deg));
    }
  };
  const hasLegs =
    !!joints.leftThigh && !!joints.rightThigh && !!joints.leftShin && !!joints.rightShin;
  const seated = hasLegs && !!joints.hips;
  if (seated) {
    assign(['leftThigh', 'rightThigh'], angles.thighDeg);
    assign(['leftShin', 'rightShin'], angles.shinDeg);
    assign(['leftFoot', 'rightFoot'], angles.footDeg);
    assign(['spine'], angles.spineDeg);
    assign(['leftUpperArm', 'rightUpperArm'], angles.upperArmDeg);
    assign(['leftForeArm', 'rightForeArm'], angles.foreArmDeg);
  }

  const before = bones.map((bone) => ({
    bone,
    quaternion: bone.quaternion.clone(),
    position: bone.position.clone(),
  }));
  object.updateMatrixWorld(true);
  const footBefore = joints.leftFoot?.getWorldPosition(new Vector3()).y ?? 0;
  const original = new Map<Object3D, Quaternion>();
  for (const bone of bones) original.set(bone, orientationIn(object, bone));
  const posed = new Map<Object3D, Quaternion>();
  const visit = (bone: Bone, parentDelta: Quaternion | null): void => {
    const delta = deltas.get(bone) ?? parentDelta;
    const standing = original.get(bone);
    const parent = bone.parent;
    if (standing && parent) {
      const world = delta ? delta.clone().multiply(standing) : standing.clone();
      posed.set(bone, world);
      const parentWorld = posed.get(parent) ?? orientationIn(object, parent);
      bone.quaternion.copy(parentWorld.clone().invert().multiply(world)).normalize();
    }
    for (const child of bone.children) {
      if ((child as Bone).isBone) visit(child as Bone, delta);
    }
  };
  for (const bone of bones) {
    if (!bone.parent || !(bone.parent as Bone).isBone) visit(bone, null);
  }

  let hipHeightM = 0;
  const hips = joints.hips;
  if (hips) {
    object.updateMatrixWorld(true);
    if (seated && joints.leftFoot && hips.parent) {
      const lowered = hips.getWorldPosition(new Vector3());
      lowered.y -= joints.leftFoot.getWorldPosition(new Vector3()).y - footBefore;
      hips.position.copy(hips.parent.worldToLocal(lowered));
      object.updateMatrixWorld(true);
    }
    hipHeightM = object.worldToLocal(hips.getWorldPosition(new Vector3())).y;
  }

  const times = [0, 1];
  const twice = (values: number[]): number[] => [...values, ...values];
  const tracks = bones.flatMap((bone) => [
    new QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, twice(bone.quaternion.toArray())),
    new VectorKeyframeTrack(`${bone.name}.position`, times, twice(bone.position.toArray())),
  ]);
  for (const saved of before) {
    saved.bone.quaternion.copy(saved.quaternion);
    saved.bone.position.copy(saved.position);
  }
  object.updateMatrixWorld(true);
  return { clip: new AnimationClip('ride', 1, tracks), seated, hipHeightM };
}
