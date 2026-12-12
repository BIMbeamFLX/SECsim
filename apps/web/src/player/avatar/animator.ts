import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  AnimationUtils,
  type Bone,
  type Object3D,
  PropertyBinding,
  Quaternion,
  Vector3,
} from 'three';
import type { AvatarPose } from '../avatar';
import { createFootMotion } from './footMotion';
import {
  type BlendSpeeds,
  type ClipWeights,
  dominantClip,
  easeWeights,
  type FootSample,
  type Gait,
  gaitRates,
  groundSpeed,
  locomotionWeights,
  naturalBlendSpeeds,
  peakPhase,
} from './locomotion';
import type { CharacterModel } from './model';
import { buildRidePose } from './pose';
import { AVATAR } from './settings';

/**
 * Body stance: on foot, seated on a vehicle, standing on a kick (the idle pose, no steps), or
 * seated on a seat (setSeat gives the pose).
 */
export type Stance = 'stand' | 'ride' | 'kick' | 'sit';

/** What the animator reports for debugging. */
export interface AnimatorInfo {
  /** Dominant clip: idle, walk, run, ride or seat. */
  clip: string;
  /** Actual speed over the natural speed of the clip blend; 1 means no stretching. */
  rate: number;
  /** Natural ground speed of the walk and run clips at rate 1, m/s. */
  walkMps: number;
  runMps: number;
  /** True if the seated pose bends the legs; false if the joints were not found. */
  rideSeated: boolean;
  /** Height of the hip joint above the origin while seated, metres. */
  rideHipHeightM: number;
}

/** Drives the clips of one character. */
export interface Animator {
  /** Advance by dt seconds at the given ground speed, m/s. */
  update(dt: number, speed: number, pose?: AvatarPose): void;
  /** Switch stance; immediate skips the blend. */
  setStance(stance: Stance, immediate?: boolean): void;
  /** Extra head turn about the vertical axis, radians; positive turns towards +x. */
  setHeadYaw(yaw: number): void;
  /** Accent a spoken line once, layered on the standing pose. */
  gesture(): void;
  /**
   * The seated pose the stance 'sit' holds (npc/seatPose.ts), or null; the idle's upper-body
   * motion plays on top of it where the idle moves at all.
   */
  setSeat(clip: AnimationClip | null): void;
  /** Run build on the skeleton in its plain idle pose, then go back to the current blend. */
  withIdlePose<T>(build: () => T): T;
  info(): AnimatorInfo;
  dispose(): void;
}

interface MeasuredGait extends Gait {
  /** Phase at which the left foot is furthest forward. */
  leftLeadPhase: number;
}

const UP = new Vector3(0, 1, 0);

function findClip(clips: readonly AnimationClip[], name: string): AnimationClip | null {
  return clips.find((clip) => clip.name.toLowerCase() === name) ?? null;
}

/** An idle shorter than this holds one pose: it has no motion to keep while seated, seconds. */
const STILL_IDLE_S = 0.5;

/**
 * The idle's motion of the upper body (the lowest spine joint and everything above it) as an
 * additive clip, to play over a seated pose; null if the idle holds still or there is no spine.
 * The arms keep the seated pose: the hands rest on a table or the thighs.
 */
function upperBodyLife(model: CharacterModel, idle: AnimationClip | null): AnimationClip | null {
  const { spine, head, leftUpperArm, rightUpperArm } = model.joints;
  if (!idle || !spine || idle.duration < STILL_IDLE_S) return null;
  const upper = new Set<Object3D>();
  spine.traverse((node) => {
    if ((node as Bone).isBone) upper.add(node);
  });
  // The trunk runs from the spine up to the head; each arm hangs off it at its shoulder.
  const trunk = new Set<Object3D>([spine]);
  for (let node = head?.parent ?? null; node && upper.has(node); node = node.parent) {
    trunk.add(node);
  }
  for (const arm of [leftUpperArm, rightUpperArm]) {
    let root: Object3D | undefined = arm;
    while (head && root?.parent && upper.has(root.parent) && !trunk.has(root.parent)) {
      root = root.parent;
    }
    root?.traverse((node) => upper.delete(node));
  }
  const moving = new Set([...upper].map((node) => node.name));
  const life = AnimationUtils.makeClipAdditive(idle.clone());
  life.name = 'seat-life';
  life.tracks = life.tracks.filter((track) => {
    const { nodeName, propertyName } = PropertyBinding.parseTrackName(track.name);
    return moving.has(nodeName) && propertyName === 'quaternion';
  });
  return life.tracks.length > 0 ? life : null;
}

/** Create the animator for a loaded model; missing clips are simply never played. */
export function createAnimator(model: CharacterModel, playerMotion = false): Animator {
  const motion = playerMotion ? createFootMotion(model) : null;
  const mixer = new AnimationMixer(model.scene);
  const { joints, object } = model;
  const play = (clip: AnimationClip | null): AnimationAction | null => {
    if (!clip) return null;
    const action = mixer.clipAction(clip);
    action.setEffectiveWeight(0);
    action.play();
    return action;
  };
  const point = new Vector3();
  const footSample = (bone: Bone): FootSample => {
    object.worldToLocal(bone.getWorldPosition(point));
    return { y: point.y, z: point.z };
  };

  /** Sample one cycle of a clip played alone and measure its natural ground speed. */
  function measureGait(action: AnimationAction | null, fallbackMps: number): MeasuredGait {
    const duration = action?.getClip().duration ?? 1;
    const fallback = { duration, speed: fallbackMps, leftLeadPhase: 0 };
    // The ball of the foot stays put in stance; the ankle rolls forwards over it.
    const leftFoot = joints.leftToe ?? joints.leftFoot;
    const rightFoot = joints.rightToe ?? joints.rightFoot;
    if (!action || !leftFoot || !rightFoot || duration <= 0) return fallback;
    const left: FootSample[] = [];
    const right: FootSample[] = [];
    action.setEffectiveWeight(1);
    for (let i = 0; i < AVATAR.gaitSamples; i += 1) {
      action.time = (i / AVATAR.gaitSamples) * duration;
      mixer.update(0);
      object.updateMatrixWorld(true);
      left.push(footSample(leftFoot));
      right.push(footSample(rightFoot));
    }
    action.time = 0;
    action.setEffectiveWeight(0);
    const speed = groundSpeed(left, right, duration);
    if (!(speed > 0.05)) return fallback;
    return { duration, speed, leftLeadPhase: peakPhase(left.map((sample) => sample.z)) };
  }

  const idle = play(findClip(model.clips, 'idle'));
  const walk = play(findClip(model.clips, 'walk'));
  const run = play(findClip(model.clips, 'run'));
  const walkGait = measureGait(walk, AVATAR.fallbackWalkMps);
  const runGait = measureGait(run, AVATAR.fallbackRunMps);
  if (run) {
    const shift = (((runGait.leftLeadPhase - walkGait.leftLeadPhase) % 1) + 1) % 1;
    run.time = shift * runGait.duration;
  }

  if (idle) {
    idle.setEffectiveWeight(1);
    idle.time = 0;
    mixer.update(0);
  }
  const ridePose = buildRidePose(model);
  const ride = play(ridePose.clip);
  const life = play(upperBodyLife(model, findClip(model.clips, 'idle')));
  let seat: AnimationAction | null = null;

  const speeds: BlendSpeeds =
    AVATAR.blendBy === 'natural'
      ? naturalBlendSpeeds(walkGait.speed, runGait.speed, AVATAR.idleSpeedMps)
      : {
          idle: AVATAR.idleSpeedMps,
          walkFull: AVATAR.walkSpeedMps * AVATAR.walkFullFraction,
          walk: AVATAR.walkSpeedMps,
          sprint: AVATAR.sprintSpeedMps,
        };
  let weights: ClipWeights = { idle: 1, walk: 0, run: 0 };
  let rideWeight = 0;
  let seatWeight = 0;
  let stance: Stance = 'stand';
  let headYaw = 0;
  let rate = 1;
  const head = joints.head ?? null;
  const headAnimated = new Quaternion();
  let headTurned = false;
  const parentWorld = new Quaternion();
  const rootWorld = new Quaternion();
  const turn = new Quaternion();
  const axis = new Vector3();

  // Work in character space so rigs with different bone axes lift the hand forwards.
  const accents = [joints.rightUpperArm, joints.rightForeArm, head];
  const originals = accents.map(() => new Quaternion());
  let gestureT = Infinity;
  let accented = false;

  function restoreGesture(): void {
    if (!accented) return;
    for (const [i, bone] of accents.entries()) bone?.quaternion.copy(originals[i]);
    accented = false;
  }

  function applyGesture(): void {
    if (gestureT >= 1.65 || stance !== 'stand') return;
    const pulse = (start: number, length: number): number => {
      const t = (gestureT - start) / length;
      return t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 2 : 0;
    };
    const lift = pulse(0, 1.65);
    const nod = pulse(0.08, 0.58) - 0.32 * pulse(0.55, 0.75);
    const angles = [-0.25 * lift, -0.58 * lift - 0.14 * pulse(0.3, 0.6), 0.17 * nod];
    object.getWorldQuaternion(rootWorld);
    for (const [i, bone] of accents.entries()) {
      if (!bone) continue;
      originals[i].copy(bone.quaternion);
      if (!bone.parent) continue;
      bone.parent.getWorldQuaternion(parentWorld);
      axis.set(1, 0, 0).applyQuaternion(rootWorld).applyQuaternion(parentWorld.invert());
      bone.quaternion.premultiply(turn.setFromAxisAngle(axis, angles[i]));
    }
    accented = true;
  }

  function applyWeights(): void {
    const body = Math.max(1 - rideWeight - seatWeight, 0);
    idle?.setEffectiveWeight(weights.idle * body);
    walk?.setEffectiveWeight(weights.walk * body);
    run?.setEffectiveWeight(weights.run * body);
    ride?.setEffectiveWeight(rideWeight);
    seat?.setEffectiveWeight(seatWeight);
    life?.setEffectiveWeight(seat ? seatWeight : 0);
  }

  /** Target weight of the seated pose for the stance. */
  const seatTarget = (): number => (stance === 'sit' && seat ? 1 : 0);

  /** Turn the head about the character's vertical axis on top of the animated pose. */
  function applyHeadYaw(): void {
    if (!head?.parent || Math.abs(headYaw) < 1e-4) return;
    headAnimated.copy(head.quaternion);
    headTurned = true;
    head.parent.getWorldQuaternion(parentWorld);
    object.getWorldQuaternion(rootWorld);
    axis.copy(UP).applyQuaternion(rootWorld).applyQuaternion(parentWorld.invert());
    head.quaternion.premultiply(turn.setFromAxisAngle(axis, headYaw));
  }

  const animator: Animator = {
    update(dt: number, speed: number, pose?: AvatarPose): void {
      const moving = stance === 'stand' ? speed : 0;
      weights = easeWeights(weights, locomotionWeights(moving, speeds), AVATAR.blendRate, dt);
      const k = 1 - Math.exp(-AVATAR.blendRate * Math.max(dt, 0));
      rideWeight += ((stance === 'ride' ? 1 : 0) - rideWeight) * k;
      seatWeight += (seatTarget() - seatWeight) * k;
      applyWeights();
      const rates = gaitRates(
        moving,
        weights.walk,
        weights.run,
        walkGait,
        runGait,
        AVATAR.rateMin,
        AVATAR.rateMax,
      );
      walk?.setEffectiveTimeScale(rates.walk);
      run?.setEffectiveTimeScale(rates.run);
      rate = rates.common;
      // Undo the overlays in reverse order. Mixers skip tracks whose values did not change.
      motion?.restore();
      restoreGesture();
      gestureT += dt;
      if (head && headTurned) head.quaternion.copy(headAnimated);
      headTurned = false;
      mixer.update(dt);
      applyHeadYaw();
      applyGesture();
      motion?.apply(dt, stance === 'stand' ? pose : undefined);
    },
    gesture(): void {
      if (stance === 'stand') gestureT = 0;
    },
    setStance(next: Stance, immediate = false): void {
      motion?.reset();
      if (next !== 'stand') {
        restoreGesture();
        gestureT = Infinity;
      }
      stance = next;
      if (!immediate) return;
      rideWeight = next === 'ride' ? 1 : 0;
      seatWeight = seatTarget();
      if (next !== 'stand') weights = { idle: 1, walk: 0, run: 0 };
      applyWeights();
      mixer.update(0);
    },
    setHeadYaw(yaw: number): void {
      headYaw = Number.isFinite(yaw) ? yaw : 0;
    },
    setSeat(clip: AnimationClip | null): void {
      if (seat) {
        const old = seat.getClip();
        seat.stop();
        mixer.uncacheAction(old);
        mixer.uncacheClip(old);
      }
      seat = play(clip);
      if (!seat) seatWeight = 0;
      applyWeights();
    },
    withIdlePose<T>(build: () => T): T {
      motion?.reset();
      restoreGesture();
      if (head && headTurned) head.quaternion.copy(headAnimated);
      headTurned = false;
      for (const action of [walk, run, ride, seat, life]) action?.setEffectiveWeight(0);
      idle?.setEffectiveWeight(1);
      mixer.update(0);
      try {
        return build();
      } finally {
        applyWeights();
        mixer.update(0);
        applyHeadYaw();
        applyGesture();
      }
    },
    info(): AnimatorInfo {
      return {
        clip: rideWeight > 0.5 ? 'ride' : seatWeight > 0.5 ? 'seat' : dominantClip(weights),
        rate,
        walkMps: walkGait.speed,
        runMps: runGait.speed,
        rideSeated: ridePose.seated,
        rideHipHeightM: ridePose.hipHeightM,
      };
    },
    dispose(): void {
      motion?.reset();
      restoreGesture();
      mixer.stopAllAction();
      mixer.uncacheRoot(model.scene);
    },
  };
  applyWeights();
  mixer.update(0);
  return animator;
}
