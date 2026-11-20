/**
 * Arm gestures on top of the animation clips: reach a hand towards a world point with a weight
 * (throw, catch, point, lift, pat). Uses the two-joint reach of the scooter rider.
 */
import { type Object3D, Quaternion, Vector3 } from 'three';
import { findJoints, type JointKey } from '../../../player/avatar/joints';
import { reachTwoJoints } from '../../../vehicles/rider';

/** Arm overrides for one rigged figure. */
export interface ArmGestures {
  /** Put back what the last reach changed; call before the figure's animation tick. */
  restore(): void;
  /** Move one hand towards target (world space) with weight 0 to 1; call after the tick. */
  reach(side: 'left' | 'right', target: Vector3, weight: number): void;
  /** World position of a hand joint, or null before the model has loaded. */
  hand(side: 'left' | 'right', out: Vector3): Vector3 | null;
  /** World position of a shoulder joint, or null before the model has loaded. */
  shoulder(side: 'left' | 'right', out: Vector3): Vector3 | null;
}

/** Create the gesture helper; it finds the joints once the model is inside figure. */
export function createArmGestures(figure: Object3D): ArmGestures {
  let joints: Partial<Record<JointKey, Object3D>> | null = null;
  const saved = new Map<Object3D, Quaternion>();
  const before = new Quaternion();
  const beforeMiddle = new Quaternion();

  function rig(): Partial<Record<JointKey, Object3D>> | null {
    if (joints) return joints;
    const byName = new Map<string, Object3D>();
    figure.traverse((object) => {
      if ((object as { isBone?: boolean }).isBone && !byName.has(object.name)) {
        byName.set(object.name, object);
      }
    });
    if (byName.size === 0) return null;
    const found: Partial<Record<JointKey, Object3D>> = {};
    for (const [key, name] of Object.entries(findJoints([...byName.keys()]))) {
      found[key as JointKey] = byName.get(name);
    }
    joints = found;
    return joints;
  }

  function limb(side: 'left' | 'right'): [Object3D, Object3D, Object3D] | null {
    const found = rig();
    const upper = found?.[`${side}UpperArm`];
    const middle = found?.[`${side}ForeArm`];
    const end = found?.[`${side}Hand`];
    return upper && middle && end ? [upper, middle, end] : null;
  }

  return {
    restore(): void {
      for (const [joint, quaternion] of saved) joint.quaternion.copy(quaternion);
      saved.clear();
    },
    reach(side, target, weight): void {
      const w = Math.min(Math.max(weight, 0), 1);
      const parts = limb(side);
      if (!parts || w <= 0) return;
      const [upper, middle, end] = parts;
      for (const joint of parts) if (!saved.has(joint)) saved.set(joint, joint.quaternion.clone());
      before.copy(upper.quaternion);
      beforeMiddle.copy(middle.quaternion);
      reachTwoJoints(upper, middle, end, target);
      if (w < 1) {
        upper.quaternion.slerpQuaternions(before, upper.quaternion.clone(), w);
        middle.quaternion.slerpQuaternions(beforeMiddle, middle.quaternion.clone(), w);
        upper.updateWorldMatrix(false, true);
      }
    },
    hand(side, out): Vector3 | null {
      const parts = limb(side);
      if (!parts) return null;
      parts[2].updateWorldMatrix(true, false);
      return parts[2].getWorldPosition(out);
    },
    shoulder(side, out): Vector3 | null {
      const parts = limb(side);
      if (!parts) return null;
      parts[0].updateWorldMatrix(true, false);
      return parts[0].getWorldPosition(out);
    },
  };
}
