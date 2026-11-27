/**
 * The player on the closed suitcase (end of s10): the seated pose of the figure reaches for a
 * handlebar; here the hands come down to rest on the knees, and the figure breathes and looks
 * about a little. Applied after the figure's own update, from the remembered clip pose, so it
 * never adds up from frame to frame.
 */
import { type Bone, Quaternion, Vector3 } from 'three';
import type { Figure } from '../office/figure';

/** Where the arms point in the figure's own frame (x to its left, z forward), left arm. */
const UPPER = new Vector3(0.2, -0.9, 0.38).normalize();
const FORE = new Vector3(-0.22, -0.5, 0.84).normalize();

/** Period of one breath and how far the chest moves, radians. */
const BREATH = { periodS: 3.6, rad: 0.018 } as const;

/** Rests the arms of a seated figure and gives it a little life; call update after figure.update. */
export interface SitPose {
  update(timeS: number): void;
}

/** Turn bone so that the line to child points along target (world space). */
function aim(bone: Bone, child: Bone, target: Vector3): void {
  const parent = bone.parent;
  if (!parent) return;
  const from = bone.getWorldPosition(new Vector3());
  const current = child.getWorldPosition(new Vector3()).sub(from).normalize();
  const delta = new Quaternion().setFromUnitVectors(current, target);
  const parentWorld = parent.getWorldQuaternion(new Quaternion());
  const world = bone.getWorldQuaternion(new Quaternion());
  bone.quaternion.copy(parentWorld.invert().multiply(delta.multiply(world))).normalize();
  bone.updateMatrixWorld(true);
}

/** Create the resting pose for a seated figure (its clip pose must be applied already). */
export function createSitPose(figure: Figure, reducedMotion: boolean): SitPose {
  const { joints, object } = figure.model;
  const sides = (['left', 'right'] as const).map((side) => ({
    sign: side === 'left' ? 1 : -1,
    upper: joints[`${side}UpperArm`],
    fore: joints[`${side}ForeArm`],
    hand: joints[`${side}Hand`],
  }));
  const spine = joints.spine;
  const posed = [...sides.flatMap((s) => [s.upper, s.fore]), spine].filter((b): b is Bone => !!b);
  const base = posed.map((bone) => bone.quaternion.clone());
  return {
    update(timeS: number): void {
      posed.forEach((bone, i) => {
        const saved = base[i];
        if (saved) bone.quaternion.copy(saved);
      });
      object.updateMatrixWorld(true);
      const frame = object.getWorldQuaternion(new Quaternion());
      const breath = reducedMotion ? 0 : Math.sin((timeS / BREATH.periodS) * Math.PI * 2);
      if (spine) {
        spine.quaternion.multiply(
          new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), breath * BREATH.rad),
        );
        spine.updateMatrixWorld(true);
      }
      for (const { sign, upper, fore, hand } of sides) {
        if (!upper || !fore || !hand) continue;
        aim(upper, fore, new Vector3(UPPER.x * sign, UPPER.y, UPPER.z).applyQuaternion(frame));
        aim(fore, hand, new Vector3(FORE.x * sign, FORE.y, FORE.z).applyQuaternion(frame));
      }
      if (!reducedMotion) {
        figure.setHeadTurn(0.16 * Math.sin(timeS * 0.9), 0, 0.05 + 0.03 * Math.sin(timeS * 1.7));
      }
    },
  };
}
