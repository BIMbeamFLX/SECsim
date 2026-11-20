import { describe, expect, it } from 'vitest';
import { findJoints, normaliseJointName } from '../src/player/avatar/joints';
import {
  dominantClip,
  easeWeights,
  type FootSample,
  gaitRates,
  groundSpeed,
  locomotionWeights,
  naturalBlendSpeeds,
  peakPhase,
  turnTowards,
  wrapAngle,
} from '../src/player/avatar/locomotion';
import { AVATAR } from '../src/player/avatar/settings';

const SPEEDS = { idle: 0.15, walkFull: 1.6, walk: 4, sprint: 8 };

describe('locomotionWeights', () => {
  it('stands when slow or given nonsense', () => {
    expect(locomotionWeights(0, SPEEDS)).toEqual({ idle: 1, walk: 0, run: 0 });
    expect(locomotionWeights(0.1, SPEEDS)).toEqual({ idle: 1, walk: 0, run: 0 });
    expect(locomotionWeights(Number.NaN, SPEEDS)).toEqual({ idle: 1, walk: 0, run: 0 });
  });

  it('walks at the walk speed and runs at the sprint speed', () => {
    expect(locomotionWeights(4, SPEEDS)).toEqual({ idle: 0, walk: 1, run: 0 });
    expect(locomotionWeights(8, SPEEDS)).toEqual({ idle: 0, walk: 0, run: 1 });
    expect(locomotionWeights(20, SPEEDS)).toEqual({ idle: 0, walk: 0, run: 1 });
    expect(locomotionWeights(6, SPEEDS)).toEqual({ idle: 0, walk: 0.5, run: 0.5 });
  });

  it('blends idle into walk and is pure walk from walkFull on', () => {
    const slow = locomotionWeights(0.8, SPEEDS);
    expect(slow.idle).toBeGreaterThan(0);
    expect(slow.walk).toBeGreaterThan(0);
    expect(slow.run).toBe(0);
    expect(locomotionWeights(1.6, SPEEDS)).toEqual({ idle: 0, walk: 1, run: 0 });
    expect(locomotionWeights(3, SPEEDS)).toEqual({ idle: 0, walk: 1, run: 0 });
  });

  it('always sums to one and never goes negative', () => {
    for (let v = 0; v <= 10; v += 0.05) {
      const w = locomotionWeights(v, SPEEDS);
      expect(w.idle + w.walk + w.run).toBeCloseTo(1, 9);
      expect(Math.min(w.idle, w.walk, w.run)).toBeGreaterThanOrEqual(0);
    }
  });

  it('uses the thresholds of the configuration', () => {
    expect(AVATAR.walkSpeedMps).toBe(4);
    expect(AVATAR.sprintSpeedMps).toBe(8);
  });
});

describe('naturalBlendSpeeds', () => {
  it('shows a 4 m/s walk as a jog and keeps the rates moderate', () => {
    const walk = { duration: 1.04, speed: 1.43 };
    const run = { duration: 0.67, speed: 4.5 };
    const speeds = naturalBlendSpeeds(walk.speed, run.speed, 0.15);
    expect(speeds.idle).toBeLessThan(speeds.walkFull);
    expect(speeds.walkFull).toBeLessThan(speeds.walk);
    expect(speeds.walk).toBeLessThan(speeds.sprint);
    expect(locomotionWeights(1.43, speeds)).toEqual({ idle: 0, walk: 1, run: 0 });
    for (const v of [4, 8]) {
      const w = locomotionWeights(v, speeds);
      expect(w.run).toBe(1);
      const rate = gaitRates(v, w.walk, w.run, walk, run, 0.1, 10).run;
      expect(rate).toBeCloseTo(v / 4.5, 9);
      expect(rate).toBeLessThan(2);
    }
  });

  it('stays ordered for degenerate clips', () => {
    const speeds = naturalBlendSpeeds(0, 0, 0.15);
    expect(speeds.walkFull).toBeGreaterThan(speeds.idle);
    expect(speeds.walk).toBeGreaterThan(speeds.walkFull);
    expect(speeds.sprint).toBeGreaterThan(speeds.walk);
  });
});

describe('easeWeights and dominantClip', () => {
  it('approaches the target smoothly and stays normalised', () => {
    let weights = { idle: 1, walk: 0, run: 0 };
    const target = { idle: 0, walk: 0, run: 1 };
    const first = easeWeights(weights, target, 10, 1 / 60);
    expect(first.run).toBeGreaterThan(0);
    expect(first.run).toBeLessThan(0.3);
    for (let i = 0; i < 120; i += 1) weights = easeWeights(weights, target, 10, 1 / 60);
    expect(weights.run).toBeGreaterThan(0.999);
    expect(weights.idle + weights.walk + weights.run).toBeCloseTo(1, 9);
    expect(easeWeights(first, target, 10, 0)).toEqual(first);
  });

  it('names the heaviest clip', () => {
    expect(dominantClip({ idle: 0.6, walk: 0.4, run: 0 })).toBe('idle');
    expect(dominantClip({ idle: 0.2, walk: 0.5, run: 0.3 })).toBe('walk');
    expect(dominantClip({ idle: 0, walk: 0.4, run: 0.6 })).toBe('run');
  });
});

describe('gaitRates', () => {
  const walk = { duration: 1, speed: 1.5 };
  const run = { duration: 0.6, speed: 4 };

  it('scales a single clip so its natural speed matches the ground speed', () => {
    expect(gaitRates(1.5, 1, 0, walk, run, 0.1, 10).walk).toBeCloseTo(1, 9);
    expect(gaitRates(3, 1, 0, walk, run, 0.1, 10).walk).toBeCloseTo(2, 9);
    expect(gaitRates(8, 0, 1, walk, run, 0.1, 10).run).toBeCloseTo(2, 9);
  });

  it('keeps both clips in phase while blending', () => {
    const rates = gaitRates(6, 0.5, 0.5, walk, run, 0.1, 10);
    expect(rates.walk / walk.duration).toBeCloseTo(rates.run / run.duration, 9);
    const stride = (1.5 * 1 + 4 * 0.6) / 2;
    expect((rates.walk / walk.duration) * stride).toBeCloseTo(6, 9);
    expect(rates.common).toBeCloseTo(6 / (stride / 0.8), 9);
  });

  it('clamps the rate and is neutral without locomotion', () => {
    expect(gaitRates(100, 1, 0, walk, run, 0.5, 2).walk).toBe(2);
    expect(gaitRates(0.01, 1, 0, walk, run, 0.5, 2).walk).toBe(0.5);
    expect(gaitRates(5, 0, 0, walk, run, 0.5, 2)).toEqual({ walk: 1, run: 1, common: 1 });
    expect(gaitRates(5, 1, 0, { duration: 0, speed: 0 }, run, 0.5, 2).common).toBe(1);
  });
});

/** Synthetic gait: each foot is planted for half the cycle and slides back at `speed`. */
function syntheticFeet(
  speed: number,
  duration: number,
  n: number,
): { left: FootSample[]; right: FootSample[] } {
  const foot = (phase: number): FootSample => {
    const p = ((phase % 1) + 1) % 1;
    const half = (speed * duration) / 4;
    if (p < 0.5) return { y: 0, z: half - speed * duration * p };
    const swing = (p - 0.5) / 0.5;
    return { y: 0.1 * Math.sin(Math.PI * swing) + 0.001, z: -half + 2 * half * swing };
  };
  const left: FootSample[] = [];
  const right: FootSample[] = [];
  for (let i = 0; i < n; i += 1) {
    left.push(foot(i / n));
    right.push(foot(i / n + 0.5));
  }
  return { left, right };
}

describe('groundSpeed and peakPhase', () => {
  it('recovers the speed of the planted foot', () => {
    for (const speed of [1.2, 4.5]) {
      const { left, right } = syntheticFeet(speed, 0.9, 48);
      expect(groundSpeed(left, right, 0.9)).toBeCloseTo(speed, 1);
    }
  });

  it('is not diluted by the flight phase of a run', () => {
    const n = 48;
    const duration = 0.6;
    const foot = (phase: number): FootSample => {
      const p = ((phase % 1) + 1) % 1;
      if (p < 0.3) return { y: 0, z: 0.4 - (0.8 * p) / 0.3 };
      const swing = (p - 0.3) / 0.7;
      return { y: 0.05 + 0.5 * Math.sin(Math.PI * swing), z: -0.4 + 0.8 * swing };
    };
    const left = Array.from({ length: n }, (_, i) => foot(i / n));
    const right = Array.from({ length: n }, (_, i) => foot(i / n + 0.5));
    expect(groundSpeed(left, right, duration)).toBeCloseTo(0.8 / (0.3 * duration), 1);
  });

  it('returns zero for too little data', () => {
    expect(groundSpeed([], [], 1)).toBe(0);
    const { left, right } = syntheticFeet(2, 1, 48);
    expect(groundSpeed(left, right, 0)).toBe(0);
  });

  it('finds where a foot reaches furthest forward', () => {
    const { left, right } = syntheticFeet(2, 1, 40);
    expect(peakPhase(left.map((s) => s.z))).toBeCloseTo(0, 1);
    expect(peakPhase(right.map((s) => s.z))).toBeCloseTo(0.5, 1);
    expect(peakPhase([])).toBe(0);
  });
});

describe('angles', () => {
  it('wraps to (-PI, PI]', () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(Math.PI * 3)).toBeCloseTo(Math.PI, 9);
    expect(wrapAngle(-Math.PI * 1.5)).toBeCloseTo(Math.PI / 2, 9);
  });

  it('turns along the shorter arc', () => {
    const next = turnTowards(3, -3, 5, 0.1);
    expect(next).toBeGreaterThan(3);
    expect(turnTowards(1, 2, 5, 0)).toBe(1);
    expect(turnTowards(1, 2, 1000, 1)).toBeCloseTo(2, 6);
  });
});

describe('findJoints', () => {
  it('maps the joints of the Street-of-SEC rigs', () => {
    const names = [
      'Hips',
      'LeftUpLeg',
      'LeftLeg',
      'LeftFoot',
      'LeftToeBase',
      'RightUpLeg',
      'RightLeg',
      'RightFoot',
      'RightToeBase',
      'Spine02',
      'Spine01',
      'Spine',
      'LeftShoulder',
      'LeftArm',
      'LeftForeArm',
      'LeftHand',
      'RightShoulder',
      'RightArm',
      'RightForeArm',
      'RightHand',
      'neck',
      'Head',
      'head_end',
      'headfront',
    ];
    expect(findJoints(names)).toEqual({
      hips: 'Hips',
      spine: 'Spine02',
      head: 'Head',
      leftThigh: 'LeftUpLeg',
      rightThigh: 'RightUpLeg',
      leftShin: 'LeftLeg',
      rightShin: 'RightLeg',
      leftFoot: 'LeftFoot',
      rightFoot: 'RightFoot',
      leftToe: 'LeftToeBase',
      rightToe: 'RightToeBase',
      leftUpperArm: 'LeftArm',
      rightUpperArm: 'RightArm',
      leftForeArm: 'LeftForeArm',
      rightForeArm: 'RightForeArm',
      leftHand: 'LeftHand',
      rightHand: 'RightHand',
    });
  });

  it('strips rig prefixes and finds nothing in foreign names', () => {
    expect(normaliseJointName('mixamorig:LeftUpLeg')).toBe('leftupleg');
    expect(normaliseJointName('Armature|mixamorig1_Right_Fore.Arm')).toBe('rightforearm');
    expect(findJoints(['mixamorig:LeftUpLeg']).leftThigh).toBe('mixamorig:LeftUpLeg');
    expect(findJoints(['Bone', 'Bone.001', 'root', 'leg'])).toEqual({});
  });
});
