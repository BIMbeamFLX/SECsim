/** Figures for intro sets: seated or standing, with an optional extra head pose. */
import { AnimationMixer, type Bone, type Object3D, Quaternion, Vector3 } from 'three';
import { BUILDER_FILE } from '../../../assets';
import type { CastMember } from '../../../npc/cast';
import { buildRidePose, type RidePose } from '../../../player/avatar/pose';
import {
  type CharacterModel,
  type CharacterTint,
  loadCharacterModel,
  tintCharacter,
} from '../../../player/avatar/model';

/** Body height of intro figures, metres. */
export const FIGURE_HEIGHT_M = 1.75;

/** A posed figure; call update every frame, then apply head turns. */
export interface Figure {
  readonly model: CharacterModel;
  readonly object: Object3D;
  /** Hip joint height above the object origin, metres (seated poses only, else 0). */
  readonly hipHeightM: number;
  /** Hip joint in object space, metres (seated poses only, else the origin). */
  readonly hip: Vector3;
  /** Advance the animation; extra head and spine turns are applied after the clip. */
  update(dt: number): void;
  /** Extra rotation of the head about world axes after the clip, radians. */
  setHeadTurn(yaw: number, roll: number, pitch?: number): void;
  /** Raise one arm towards the sky, 0 (clip pose) to 1 (hand up), after the clip. */
  setArmRaise(side: 'left' | 'right', amount: number): void;
  dispose(): void;
}

const UP = new Vector3(0, 1, 0);

/** Rotate a bone by a world-space rotation, keeping its parent. */
function rotateBoneWorld(bone: Bone, delta: Quaternion): void {
  const parent = bone.parent;
  if (!parent) return;
  const parentWorld = parent.getWorldQuaternion(new Quaternion());
  const world = bone.getWorldQuaternion(new Quaternion());
  bone.quaternion.copy(parentWorld.invert().multiply(delta.multiply(world))).normalize();
}

/** Remembers a bone's clip pose and the turned pose written on top of it. */
function boneMemo(bone: Bone): { save(): void; mark(): void; restore(): void } {
  const base = bone.quaternion.clone();
  const turned = new Quaternion(Number.NaN, 0, 0, 0);
  return {
    save: () => void base.copy(bone.quaternion),
    mark: () => void turned.copy(bone.quaternion),
    restore: () => {
      if (bone.quaternion.equals(turned)) bone.quaternion.copy(base);
    },
  };
}

/**
 * Pose of an intro figure: 'stand' plays idle, 'ride' holds the seated pose built from the
 * skeleton (as on the scooter), 'sit' plays the file's own sit clip (desk typing for the office
 * cast), falling back to 'ride' when the file has none; a PoseBuilder holds the pose it builds.
 */
export type FigurePose = 'stand' | 'ride' | 'sit' | PoseBuilder;

/** A set's own seated pose, built from the skeleton in its idle pose (e.g. cabin/sit.ts). */
export type PoseBuilder = (model: CharacterModel) => RidePose;

/** Load a figure file (a path below the asset base) at a body height. */
export async function loadFigure(
  baseUrl: string,
  file: string,
  heightM: number,
  pose: FigurePose,
  tint?: CharacterTint,
  phase = 0,
): Promise<Figure> {
  const model = await loadCharacterModel(`${baseUrl}${file}`, heightM);
  if (tint) tintCharacter(model.object, tint);
  const mixer = new AnimationMixer(model.object);
  const idleClip = model.clips.find((c) => c.name === 'idle') ?? model.clips[0];
  const sitClip = pose === 'sit' ? model.clips.find((c) => c.name === 'sit') : undefined;
  let hipHeightM = 0;
  const hip = new Vector3();
  if (sitClip) {
    mixer.clipAction(sitClip).play();
    mixer.setTime(phase % sitClip.duration);
    model.object.updateMatrixWorld(true);
    model.joints.hips?.getWorldPosition(hip);
    model.object.worldToLocal(hip);
    hipHeightM = hip.y;
  } else if (idleClip) {
    const idle = mixer.clipAction(idleClip);
    idle.play();
    mixer.setTime(phase);
    if (pose !== 'stand') {
      const ride = typeof pose === 'function' ? pose(model) : buildRidePose(model);
      idle.stop();
      mixer.clipAction(ride.clip).play();
      hipHeightM = ride.hipHeightM;
      hip.set(0, hipHeightM, 0);
      mixer.update(0);
    }
  }
  let yaw = 0;
  let roll = 0;
  let pitch = 0;
  let raiseSide: 'left' | 'right' = 'right';
  let raise = 0;
  const head = model.joints.head;
  const spine = model.joints.spine;
  const arms = [
    model.joints.leftUpperArm,
    model.joints.leftForeArm,
    model.joints.rightUpperArm,
    model.joints.rightForeArm,
  ];
  const memos = [head, spine, ...arms].filter((b): b is Bone => !!b).map(boneMemo);
  const right = new Vector3();

  /** Turn upper arm and forearm so the arm points up (slightly forward), by amount. */
  function aimArm(side: 'left' | 'right', amount: number): void {
    const upper = model.joints[`${side}UpperArm`];
    const fore = model.joints[`${side}ForeArm`];
    const hand = model.joints[`${side}Hand`];
    if (!upper || !fore || !hand) return;
    model.object.updateMatrixWorld(true);
    const forward = new Vector3(0, 0, 1).applyQuaternion(
      model.object.getWorldQuaternion(new Quaternion()),
    );
    const target = new Vector3(0, 1, 0).addScaledVector(forward, 0.2).normalize();
    const turn = (bone: Bone, child: Bone): void => {
      const a = bone.getWorldPosition(new Vector3());
      const b = child.getWorldPosition(new Vector3());
      const current = b.sub(a).normalize();
      const full = new Quaternion().setFromUnitVectors(current, target);
      rotateBoneWorld(bone, new Quaternion().slerp(full, amount));
      bone.updateMatrixWorld(true);
    };
    turn(upper, fore);
    turn(fore, hand);
  }

  return {
    model,
    object: model.object,
    hipHeightM,
    hip,
    update(dt: number): void {
      mixer.update(dt);
      // The mixer skips writes of unchanged values: undo last frame's turn before a new one.
      for (const memo of memos) memo.restore();
      const turning = !!head && (yaw !== 0 || roll !== 0 || pitch !== 0);
      if (!turning && raise <= 0) return;
      for (const memo of memos) memo.save();
      if (raise > 0) aimArm(raiseSide, raise);
      if (!turning || !head) {
        for (const memo of memos) memo.mark();
        return;
      }
      model.object.updateMatrixWorld(true);
      const forward = new Vector3(0, 0, 1).applyQuaternion(
        model.object.getWorldQuaternion(new Quaternion()),
      );
      right.crossVectors(UP, forward).normalize();
      // Spread the turn over spine and head so the neck does not snap.
      if (spine) {
        rotateBoneWorld(spine, new Quaternion().setFromAxisAngle(forward, roll * 0.35));
        spine.updateMatrixWorld(true);
      }
      const q = new Quaternion().setFromAxisAngle(UP, yaw);
      q.multiply(new Quaternion().setFromAxisAngle(forward, roll * 0.65));
      q.multiply(new Quaternion().setFromAxisAngle(right, pitch));
      rotateBoneWorld(head, q);
      for (const memo of memos) memo.mark();
    },
    setHeadTurn(nextYaw: number, nextRoll: number, nextPitch = 0): void {
      yaw = nextYaw;
      roll = nextRoll;
      pitch = nextPitch;
    },
    setArmRaise(side: 'left' | 'right', amount: number): void {
      raiseSide = side;
      raise = Math.min(Math.max(amount, 0), 1);
    },
    dispose(): void {
      mixer.stopAllAction();
      mixer.uncacheRoot(model.object);
      model.dispose();
    },
  };
}

/** Load the Builder figure; seated adds the seated pose, otherwise the idle clip plays. */
export function loadBuilder(
  baseUrl: string,
  seated: boolean,
  tint?: CharacterTint,
  phase = 0,
): Promise<Figure> {
  const pose = seated ? 'ride' : 'stand';
  return loadFigure(baseUrl, BUILDER_FILE, FIGURE_HEIGHT_M, pose, tint, phase);
}

/** Load a cast figure at its own height, standing (idle) or seated in its sit clip. */
export function loadCastFigure(
  baseUrl: string,
  member: CastMember,
  pose: 'stand' | 'sit',
  phase = 0,
): Promise<Figure> {
  return loadFigure(baseUrl, member.file, member.heightM, pose, undefined, phase);
}
