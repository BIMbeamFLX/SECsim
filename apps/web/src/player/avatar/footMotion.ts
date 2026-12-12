import { type Bone, Euler, MathUtils, Quaternion } from 'three';
import type { AvatarPose } from '../avatar';
import type { CharacterModel } from './model';
import { AVATAR } from './settings';

/** A player-only layer above the hips. The walk and run clips still own both foot contacts. */
export function createFootMotion({ object, joints }: CharacterModel) {
  const { spine, head } = joints;
  if (!spine || !head || !spine.getObjectById(head.id)) return null;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const baseSpine = new Quaternion();
  const baseHead = new Quaternion();
  const root = new Quaternion();
  const frame = new Quaternion();
  const delta = new Quaternion();
  const lean = new Quaternion();
  const gaze = new Quaternion();
  const angles = new Euler(0, 0, 0, 'YXZ');
  let applied = false;
  let last: AvatarPose | undefined;
  let pace = 0;
  let pitch = 0;
  let turn = 0;

  // Character-space rotations also work on files with a rotated skeleton.
  function rotate(bone: Bone, offset: Quaternion): void {
    if (!bone.parent) return;
    bone.parent.getWorldQuaternion(frame).invert().multiply(root);
    delta.copy(frame).multiply(offset).multiply(frame.invert());
    bone.quaternion.premultiply(delta);
  }

  const restore = (): void => {
    if (!applied) return;
    spine.quaternion.copy(baseSpine);
    head.quaternion.copy(baseHead);
    applied = false;
  };

  function reset(): void {
    restore();
    last = undefined;
    pace = pitch = turn = 0;
  }

  return {
    restore,
    reset,
    apply(dt: number, pose?: AvatarPose): void {
      if (!pose?.onGround || reduced?.matches || dt <= 0 || dt > 0.2) {
        reset();
        return;
      }
      const speed = MathUtils.clamp(pose.speed / AVATAR.sprintSpeedMps, 0, 1);
      if (!last || Math.abs(pose.y - last.y) > 0.75 ||
          Math.hypot(pose.x - last.x, pose.z - last.z) > AVATAR.sprintSpeedMps * dt + 0.25) {
        // First frame after a cut or teleport. No braking impulse from the previous scene.
        pace = speed;
        pitch = turn = 0;
      } else {
        // Speed relative to its recent average gives a short, signed push on starts and stops.
        // The sine takes the short arc at +/- pi and ignores a straight reversal.
        pace = MathUtils.damp(pace, speed, 6, dt);
        const rate = Math.sin(pose.heading - last.heading) / dt;
        const corner = MathUtils.clamp(rate / 4, -1, 1)
          * Math.min(speed, last.speed / AVATAR.sprintSpeedMps);
        turn = MathUtils.damp(turn, corner, 13, dt);
        pitch = MathUtils.damp(pitch, 0.09 * speed * speed + 0.25 * (speed - pace), 16, dt);
      }
      if (last) Object.assign(last, pose);
      else last = { ...pose };
      if (Math.abs(pitch) + Math.abs(turn) < 0.0005) return;

      applied = true;
      baseSpine.copy(spine.quaternion);
      baseHead.copy(head.quaternion);
      object.getWorldQuaternion(root);
      lean.setFromEuler(angles.set(pitch, 0.075 * turn, -0.19 * turn));
      rotate(spine, lean);
      // Keep the gaze close to level while the shoulders bank and look into the corner.
      gaze.setFromEuler(angles.set(0.12 * pitch, 0.16 * turn, -0.025 * turn));
      rotate(head, gaze.multiply(lean.invert()));
    },
  };
}
