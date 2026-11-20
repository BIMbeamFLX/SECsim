import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  type Bone,
  Quaternion,
  Vector3,
} from 'three';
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

/** Body stance: on foot, or seated on a vehicle. */
export type Stance = 'stand' | 'ride';

/** What the animator reports for debugging. */
export interface AnimatorInfo {
  /** Dominant clip: idle, walk, run or ride. */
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
  update(dt: number, speed: number): void;
  /** Switch stance; immediate skips the blend. */
  setStance(stance: Stance, immediate?: boolean): void;
  /** Extra head turn about the vertical axis, radians; positive turns towards +x. */
  setHeadYaw(yaw: number): void;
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

/** Create the animator for a loaded model; missing clips are simply never played. */
export function createAnimator(model: CharacterModel): Animator {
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

  function applyWeights(): void {
    const body = 1 - rideWeight;
    idle?.setEffectiveWeight(weights.idle * body);
    walk?.setEffectiveWeight(weights.walk * body);
    run?.setEffectiveWeight(weights.run * body);
    ride?.setEffectiveWeight(rideWeight);
  }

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
    update(dt: number, speed: number): void {
      const moving = stance === 'ride' ? 0 : speed;
      weights = easeWeights(weights, locomotionWeights(moving, speeds), AVATAR.blendRate, dt);
      const k = 1 - Math.exp(-AVATAR.blendRate * Math.max(dt, 0));
      rideWeight += ((stance === 'ride' ? 1 : 0) - rideWeight) * k;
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
      // The mixer only rewrites values that change, so take last frame's head turn back out.
      if (head && headTurned) head.quaternion.copy(headAnimated);
      headTurned = false;
      mixer.update(dt);
      applyHeadYaw();
    },
    setStance(next: Stance, immediate = false): void {
      stance = next;
      if (!immediate) return;
      rideWeight = next === 'ride' ? 1 : 0;
      applyWeights();
      mixer.update(0);
    },
    setHeadYaw(yaw: number): void {
      headYaw = Number.isFinite(yaw) ? yaw : 0;
    },
    info(): AnimatorInfo {
      return {
        clip: rideWeight > 0.5 ? 'ride' : dominantClip(weights),
        rate,
        walkMps: walkGait.speed,
        runMps: runGait.speed,
        rideSeated: ridePose.seated,
        rideHipHeightM: ridePose.hipHeightM,
      };
    },
    dispose(): void {
      mixer.stopAllAction();
      mixer.uncacheRoot(model.scene);
    },
  };
  applyWeights();
  mixer.update(0);
  return animator;
}
