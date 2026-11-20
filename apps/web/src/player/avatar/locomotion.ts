/** Blend weights of the three locomotion clips; they sum to 1. */
export interface ClipWeights {
  idle: number;
  walk: number;
  run: number;
}

/** Speeds that shape the idle, walk and run blend, m/s. */
export interface BlendSpeeds {
  /** Standing below this speed. */
  idle: number;
  /** Walk clip alone from this speed on. */
  walkFull: number;
  /** Walk clip alone up to this speed, then run blends in. */
  walk: number;
  /** Run clip alone from this speed on. */
  sprint: number;
}

/** One foot at one instant of a clip, character space: z forwards, y up, metres. */
export interface FootSample {
  y: number;
  z: number;
}

/** Natural timing of a looping locomotion clip. */
export interface Gait {
  /** Length of one cycle, seconds. */
  duration: number;
  /** Ground speed at which the feet do not slide at rate 1, m/s. */
  speed: number;
}

/** Playback rates for the walk and run clips. */
export interface GaitRates {
  walk: number;
  run: number;
  /** Actual speed over the natural speed of the blend; 1 without locomotion. */
  common: number;
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(angle: number): number {
  const turn = Math.PI * 2;
  const wrapped = ((((angle + Math.PI) % turn) + turn) % turn) - Math.PI;
  return wrapped === -Math.PI ? Math.PI : wrapped;
}

/** Ease an angle towards a target along the shorter arc; rate in 1/s. */
export function turnTowards(current: number, target: number, rate: number, dt: number): number {
  return current + wrapAngle(target - current) * (1 - Math.exp(-rate * Math.max(dt, 0)));
}

/**
 * Blend speeds that follow the clips themselves: walk up to a brisk walk, run from a slow jog
 * on. Keeps the playback rate near 1 when the game's speeds do not match the clips.
 */
export function naturalBlendSpeeds(walkMps: number, runMps: number, idle: number): BlendSpeeds {
  const walk = Math.max(walkMps * 1.25, idle * 2);
  return {
    idle,
    walkFull: Math.max(walkMps * 0.5, idle * 1.5),
    walk,
    sprint: Math.max(runMps * 0.8, walk + 0.5),
  };
}

/** Target clip weights for a ground speed in m/s. */
export function locomotionWeights(speed: number, speeds: BlendSpeeds): ClipWeights {
  const v = Number.isFinite(speed) ? Math.abs(speed) : 0;
  if (v <= speeds.idle) return { idle: 1, walk: 0, run: 0 };
  if (v < speeds.walk) {
    const t = clamp01((v - speeds.idle) / Math.max(speeds.walkFull - speeds.idle, 1e-6));
    const walk = t * t * (3 - 2 * t);
    return { idle: 1 - walk, walk, run: 0 };
  }
  const run = clamp01((v - speeds.walk) / Math.max(speeds.sprint - speeds.walk, 1e-6));
  return { idle: 0, walk: 1 - run, run };
}

/** Move weights towards their targets at rate 1/s and renormalise them. */
export function easeWeights(
  current: ClipWeights,
  target: ClipWeights,
  rate: number,
  dt: number,
): ClipWeights {
  const k = 1 - Math.exp(-rate * Math.max(dt, 0));
  const idle = current.idle + (target.idle - current.idle) * k;
  const walk = current.walk + (target.walk - current.walk) * k;
  const run = current.run + (target.run - current.run) * k;
  const sum = idle + walk + run;
  if (sum <= 1e-6) return { ...target };
  return { idle: idle / sum, walk: walk / sum, run: run / sum };
}

/** Name of the clip with the largest weight. */
export function dominantClip(weights: ClipWeights): keyof ClipWeights {
  if (weights.run >= weights.walk && weights.run >= weights.idle) return 'run';
  return weights.walk >= weights.idle ? 'walk' : 'idle';
}

/**
 * Playback rates that keep the feet planted: the blended stride covers the actual speed and
 * both clips advance through their cycle in step. The common rate is clamped to the limits.
 */
export function gaitRates(
  speed: number,
  walkWeight: number,
  runWeight: number,
  walk: Gait,
  run: Gait,
  rateMin: number,
  rateMax: number,
): GaitRates {
  const total = walkWeight + runWeight;
  if (total <= 1e-4) return { walk: 1, run: 1, common: 1 };
  const a = runWeight / total;
  const duration = walk.duration + (run.duration - walk.duration) * a;
  const walkStride = walk.speed * walk.duration;
  const stride = walkStride + (run.speed * run.duration - walkStride) * a;
  if (duration <= 1e-6 || stride <= 1e-6) return { walk: 1, run: 1, common: 1 };
  const natural = stride / duration;
  const rate = Math.min(Math.max(Math.abs(speed) / natural, rateMin), rateMax);
  return {
    walk: (rate * walk.duration) / duration,
    run: (rate * run.duration) / duration,
    common: rate,
  };
}

/** Height band above the lowest sample in which a foot counts as planted, metres. */
const PLANTED_BAND_M = 0.02;

/**
 * Natural ground speed of a looping clip: median backward speed of the lower foot while it is
 * planted (within a narrow band above the lowest sample), which leaves out landing, lift-off
 * and flight. Without enough planted samples: upper quartile over the lower foot of all poses.
 * Samples are evenly spaced over one cycle of the given duration, without the end pose. Sample
 * the ball of the foot if the rig has one: the ankle rolls forwards over it during stance.
 */
export function groundSpeed(
  left: readonly FootSample[],
  right: readonly FootSample[],
  duration: number,
): number {
  const n = Math.min(left.length, right.length);
  if (n < 4 || duration <= 0) return 0;
  const step = duration / n;
  let floor = Infinity;
  for (let i = 0; i < n; i += 1) floor = Math.min(floor, left[i].y, right[i].y);
  const speeds: number[] = [];
  const planted: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const foot = left[i].y <= right[i].y ? left : right;
    const before = foot[(i - 1 + n) % n];
    const after = foot[(i + 1) % n];
    const speed = -(after.z - before.z) / (2 * step);
    speeds.push(speed);
    const band = floor + PLANTED_BAND_M;
    if (foot[i].y <= band && before.y <= band && after.y <= band) planted.push(speed);
  }
  if (planted.length >= Math.max(4, n / 8)) {
    planted.sort((p, q) => p - q);
    return Math.max(planted[Math.floor(planted.length / 2)], 0);
  }
  speeds.sort((p, q) => p - q);
  return Math.max(speeds[Math.min(Math.floor(n * 0.75), n - 1)], 0);
}

/** Phase 0..1 of the cycle at which the value peaks, e.g. a foot reaching furthest forward. */
export function peakPhase(values: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < values.length; i += 1) if (values[i] > values[best]) best = i;
  return values.length > 0 ? best / values.length : 0;
}
