/** Binds the hands and feet of a rigged rider to the grips and the footboard of a scooter. */
import { Quaternion, Vector3, type Object3D } from 'three';
import { findJoints, type JointKey } from '../player/avatar/joints';
import { SCOOTER } from './config';
import { SCOOTER_NODES } from './model';

const upperPosition = new Vector3();
const middlePosition = new Vector3();
const endPosition = new Vector3();
const toMiddle = new Vector3();
const toEnd = new Vector3();
const toTarget = new Vector3();
const axis = new Vector3();
const swing = new Quaternion();
const worldRotation = new Quaternion();
const parentRotation = new Quaternion();
const translation = new Vector3();
const scale = new Vector3();

/** Turn a joint in world space. The reach solver has already updated its chain. */
function rotateWorld(joint: Object3D, rotation: Quaternion): void {
  joint.matrixWorld.decompose(translation, worldRotation, scale);
  worldRotation.premultiply(rotation);
  if (joint.parent) {
    joint.parent.matrixWorld.decompose(translation, parentRotation, scale);
    worldRotation.premultiply(parentRotation.invert());
  }
  joint.quaternion.copy(worldRotation).normalize();
}

/**
 * Two-joint reach: bend `middle` and swing `upper` so that `end` lands on `target` (world
 * space). The limb keeps the plane it is bent in; a target out of reach is approached.
 */
export function reachTwoJoints(
  upper: Object3D,
  middle: Object3D,
  end: Object3D,
  target: Vector3,
): void {
  // Updating the tip also updates the full chain, including any intermediate twist bones.
  end.updateWorldMatrix(true, false);
  upperPosition.setFromMatrixPosition(upper.matrixWorld);
  middlePosition.setFromMatrixPosition(middle.matrixWorld);
  endPosition.setFromMatrixPosition(end.matrixWorld);
  const upperLength = upperPosition.distanceTo(middlePosition);
  const lowerLength = middlePosition.distanceTo(endPosition);
  if (!(upperLength > 1e-6) || !(lowerLength > 1e-6)) return;
  const reach = Math.min(
    Math.max(upperPosition.distanceTo(target), Math.abs(upperLength - lowerLength) + 1e-4),
    (upperLength + lowerLength) * 0.999,
  );

  toMiddle.copy(upperPosition).sub(middlePosition).normalize();
  toEnd.copy(endPosition).sub(middlePosition).normalize();
  const bend = Math.acos(Math.min(Math.max(toMiddle.dot(toEnd), -1), 1));
  const cosWanted =
    (upperLength * upperLength + lowerLength * lowerLength - reach * reach) /
    (2 * upperLength * lowerLength);
  const wanted = Math.acos(Math.min(Math.max(cosWanted, -1), 1));
  axis.copy(toMiddle).cross(toEnd);
  if (axis.lengthSq() < 1e-10) axis.set(1, 0, 0);
  rotateWorld(middle, swing.setFromAxisAngle(axis.normalize(), wanted - bend));

  end.getWorldPosition(endPosition);
  toEnd.copy(endPosition).sub(upperPosition).normalize();
  toTarget.copy(target).sub(upperPosition).normalize();
  rotateWorld(upper, swing.setFromUnitVectors(toEnd, toTarget));
  upper.updateWorldMatrix(false, true);
}

/** Holds a rider's limbs on a scooter; create one per figure. */
export interface RiderRig {
  /** Put the hands on the grips and the feet on the footboard of the scooter object. */
  apply(scooter: Object3D): void;
  /** Undo the last apply, so the animation system finds its own values again. */
  restore(): void;
}

type Limb = readonly [JointKey, JointKey, JointKey];
const ARMS: readonly (readonly [Limb, string])[] = [
  [['leftUpperArm', 'leftForeArm', 'leftHand'], SCOOTER_NODES.gripLeft],
  [['rightUpperArm', 'rightForeArm', 'rightHand'], SCOOTER_NODES.gripRight],
];
const LEGS: readonly (readonly [Limb, string])[] = [
  [['leftThigh', 'leftShin', 'leftFoot'], SCOOTER_NODES.footLeft],
  [['rightThigh', 'rightShin', 'rightFoot'], SCOOTER_NODES.footRight],
];

/** Create the limb rig for a figure; it finds the joints once the model is in the object. */
export function createRiderRig(figure: Object3D): RiderRig {
  let joints: Partial<Record<JointKey, Object3D>> | null = null;
  const saved = new Map<Object3D, Quaternion>();
  const target = new Vector3();
  const footRotation = new Quaternion();

  function findRig(): Partial<Record<JointKey, Object3D>> | null {
    if (joints) return joints;
    const byName = new Map<string, Object3D>();
    figure.traverse((object) => {
      if ((object as { isBone?: boolean }).isBone && !byName.has(object.name)) {
        byName.set(object.name, object);
      }
    });
    if (byName.size === 0) return null;
    const names = findJoints([...byName.keys()]);
    joints = {};
    for (const [key, name] of Object.entries(names)) joints[key as JointKey] = byName.get(name);
    return joints;
  }

  function reach(limb: Limb, anchor: Object3D | undefined, lift: number, back: number): void {
    const rig = joints;
    if (!rig || !anchor) return;
    const [upper, middle, end] = limb.map((key) => rig[key]);
    if (!upper || !middle || !end) return;
    for (const joint of [upper, middle, end]) {
      if (!saved.has(joint)) saved.set(joint, joint.quaternion.clone());
    }
    target.set(0, lift, -back);
    anchor.localToWorld(target);
    const isFoot = limb === LEGS[0][0] || limb === LEGS[1][0];
    if (isFoot) end.getWorldQuaternion(footRotation);
    reachTwoJoints(upper, middle, end, target);
    if (isFoot) {
      if (end.parent) {
        end.parent.matrixWorld.decompose(translation, parentRotation, scale);
        end.quaternion.copy(parentRotation.invert().multiply(footRotation)).normalize();
      } else {
        end.quaternion.copy(footRotation);
      }
    }
  }

  return {
    apply(scooter: Object3D): void {
      if (!findRig()) return;
      const cfg = SCOOTER.rider;
      for (const [limb, node] of LEGS) {
        reach(limb, scooter.getObjectByName(node), cfg.ankleHeightM, 0);
      }
      for (const [limb, node] of ARMS) {
        reach(limb, scooter.getObjectByName(node), cfg.wristAboveGripM, cfg.wristBehindGripM);
      }
    },
    restore(): void {
      for (const [joint, quaternion] of saved) joint.quaternion.copy(quaternion);
      saved.clear();
    },
  };
}
