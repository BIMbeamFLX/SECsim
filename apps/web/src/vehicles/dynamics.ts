/**
 * Arcade driving model of the scooter as a pure function: no three.js, no physics engine.
 * Heading follows the player convention: 0 looks towards +z, PI / 2 towards +x.
 */
import { SCOOTER, type VehicleTuning } from './config';

/** Kinematic state of a scooter. Position is the ground point between the wheels. */
export interface ScooterState {
  x: number;
  y: number;
  z: number;
  /** Radians; 0 looks towards +z, PI / 2 towards +x. */
  heading: number;
  /** Signed speed along the heading, m/s; negative while reversing. */
  speed: number;
  /** Steering angle of the front wheel, radians; positive steers right. */
  steer: number;
  /** Roll angle, radians; positive leans to the right of the rider. */
  lean: number;
  /** Pitch angle, radians; positive is nose up. */
  pitch: number;
}

/** Controls for one step. */
export interface ScooterInput {
  /** 1 = full throttle, -1 = brake, then reverse. */
  throttle: number;
  /** -1 = left, 1 = right. */
  steer: number;
  /** More throttle and a higher top speed. */
  boost: boolean;
}

/** What the model needs to know about the world. */
export interface ScooterEnv {
  /**
   * Ground height, metres. With yHint, the surface nearest below a little above that height,
   * so a scooter on a bridge stays on the deck and one under it on the road below.
   */
  heightAt(x: number, z: number, yHint?: number): number;
  /**
   * Whether a vehicle may be at (x, z): inside the world and not in the sea, or on a deck
   * over the water (yHint as in heightAt).
   */
  isWalkable(x: number, z: number, yHint?: number): boolean;
  /** Whether (x, z) is on a road; without it everything counts as road. */
  isRoad?(x: number, z: number): boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function axis(value: number): number {
  return Number.isFinite(value) ? clamp(value, -1, 1) : 0;
}

function wrapAngle(angle: number): number {
  const turn = Math.PI * 2;
  return angle - turn * Math.floor((angle + Math.PI) / turn);
}

/** A scooter at rest at (x, z) on the ground of env. */
export function createScooterState(
  env: ScooterEnv,
  x: number,
  z: number,
  heading = 0,
): ScooterState {
  return { x, y: env.heightAt(x, z), z, heading, speed: 0, steer: 0, lean: 0, pitch: 0 };
}

/** Largest steering angle at a speed, radians: bounded lateral acceleration. */
export function maxSteerAngle(speed: number, tuning: VehicleTuning = SCOOTER): number {
  const { steerMaxRad, lateralAccelMps2 } = tuning.drive;
  const v2 = speed * speed;
  if (!(v2 > 1e-6)) return steerMaxRad;
  return Math.min(steerMaxRad, Math.atan((lateralAccelMps2 * tuning.wheelbaseM) / v2));
}

/** Yaw rate of a held scooter that pivots under throttle, rad/s; positive turns right. */
export function pivotYawRate(steer: number, tuning: VehicleTuning = SCOOTER): number {
  const { shoreCreepMps, steerMaxRad } = tuning.drive;
  const angle = Math.min(Math.abs(steer), steerMaxRad);
  return (shoreCreepMps * Math.tan(angle) * Math.sign(steer)) / tuning.wheelbaseM;
}

/** Top speed on level ground, m/s. */
export function topSpeed(
  boost: boolean,
  onRoad = true,
  tuning: VehicleTuning = SCOOTER,
): number {
  const { maxSpeedMps, boostSpeedMps, offRoadSpeedFactor } = tuning.drive;
  return (boost ? boostSpeedMps : maxSpeedMps) * (onRoad ? 1 : offRoadSpeedFactor);
}

/** Ground heights under the front and the rear wheel; yHint as in ScooterEnv.heightAt. */
export function wheelHeights(
  env: ScooterEnv,
  x: number,
  z: number,
  heading: number,
  yHint?: number,
  tuning: VehicleTuning = SCOOTER,
): { front: number; rear: number } {
  const half = tuning.wheelbaseM / 2;
  const fx = Math.sin(heading) * half;
  const fz = Math.cos(heading) * half;
  return {
    front: env.heightAt(x + fx, z + fz, yHint),
    rear: env.heightAt(x - fx, z - fz, yHint),
  };
}

/** Advance the scooter by dt seconds; returns a new state and never mutates its arguments. */
export function stepScooter(
  state: ScooterState,
  input: ScooterInput,
  dt: number,
  env: ScooterEnv,
  tuning: VehicleTuning = SCOOTER,
): ScooterState {
  const cfg = tuning.drive;
  const length = tuning.wheelbaseM;
  if (!(dt > 0) || !Number.isFinite(dt)) return { ...state };
  const h = Math.min(dt, cfg.maxDtS);
  const throttle = axis(input.throttle);
  const steerInput = axis(input.steer);
  const fx = Math.sin(state.heading);
  const fz = Math.cos(state.heading);

  const before = wheelHeights(env, state.x, state.z, state.heading, state.y, tuning);
  const grade = (before.front - before.rear) / length;
  const slopeSin = grade / Math.hypot(1, grade);
  const onRoad = env.isRoad ? env.isRoad(state.x, state.z) : true;
  const limit = topSpeed(input.boost, onRoad, tuning);

  let speed = state.speed;
  const slopeAccel = -cfg.gravityMps2 * slopeSin * cfg.slopeGain;
  let accel = slopeAccel;
  if (throttle > 0) {
    if (speed < -0.05) accel += cfg.brakeMps2 * throttle;
    else {
      const power = cfg.accelMps2 * (input.boost ? cfg.boostAccelFactor : 1);
      accel += power * throttle * clamp((limit - speed) / (cfg.taper * limit), -1, 1);
    }
  } else if (throttle < 0) {
    if (speed > 0.05) accel += cfg.brakeMps2 * throttle;
    else {
      const reverse = cfg.reverseSpeedMps;
      accel += cfg.reverseAccelMps2 * throttle * clamp((reverse + speed) / reverse, -1, 1);
    }
  } else {
    const roll = cfg.rollMps2 * (onRoad ? 1 : cfg.offRoadRollFactor);
    const drag = roll + cfg.engineBrakeRate * Math.abs(speed);
    const push = Math.max(slopeAccel * Math.sign(speed), 0);
    accel -= Math.sign(speed) * (drag + Math.max(push + cfg.coastMinDecelMps2 - drag, 0));
  }
  if (speed > limit) accel -= (speed - limit) * cfg.overspeedRate;
  if (speed < -cfg.reverseSpeedMps) accel -= (speed + cfg.reverseSpeedMps) * cfg.overspeedRate;
  let next = speed + accel * h;
  if (speed > 0 && next < 0) next = 0;
  if (speed < 0 && next > 0) next = 0;
  if (speed === 0 && Math.sign(next) !== Math.sign(throttle)) next = 0;
  if (throttle === 0 && Math.abs(next) < cfg.holdSpeedMps) next = 0;
  const hardLimit = cfg.boostSpeedMps * 1.3;
  speed = clamp(next, -hardLimit, hardLimit);

  const direction = Math.sign(speed);
  let nearShore = false;
  if (direction !== 0) {
    const look = (cfg.shoreLookM + Math.abs(speed) * cfg.shoreLookS) * direction;
    if (!env.isWalkable(state.x + fx * look, state.z + fz * look, state.y)) {
      nearShore = true;
      const slowed = Math.max(Math.abs(speed) - cfg.shoreBrakeMps2 * h, 0);
      speed = direction * Math.max(slowed, Math.min(Math.abs(speed), cfg.shoreCreepMps));
    }
  }

  let x = state.x + fx * speed * h;
  let z = state.z + fz * speed * h;
  if (!env.isWalkable(x, z, state.y)) {
    x = state.x;
    z = state.z;
    speed = 0;
    nearShore = true;
  }
  /**
   * Speed the steering turns with: a scooter held by the shore or by a slope too steep to
   * climb still pivots under throttle, so it can turn away without reversing.
   */
  const pivoting = throttle > 0 && speed >= 0 && (nearShore || speed === 0);
  const turnSpeed = pivoting ? Math.max(speed, cfg.shoreCreepMps) : speed;

  const steerLimit = maxSteerAngle(speed, tuning);
  const steerBlend = 1 - Math.exp(-cfg.steerRate * h);
  const steer = clamp(
    state.steer + (steerInput * steerLimit - state.steer) * steerBlend,
    -cfg.steerMaxRad,
    cfg.steerMaxRad,
  );
  const yawRate = (turnSpeed * Math.tan(Math.min(Math.abs(steer), steerLimit))) / length;
  const signedYawRate = yawRate * Math.sign(steer);
  const heading = wrapAngle(state.heading - signedYawRate * h);

  const after = wheelHeights(env, x, z, heading, state.y, tuning);
  const pitchTarget = clamp(
    Math.atan((after.front - after.rear) / length),
    -cfg.pitchMaxRad,
    cfg.pitchMaxRad,
  );
  const leanTarget = clamp(
    Math.atan((speed * signedYawRate) / cfg.gravityMps2) * cfg.leanGain,
    -cfg.leanMaxRad,
    cfg.leanMaxRad,
  );
  const result: ScooterState = {
    x,
    y: (after.front + after.rear) / 2,
    z,
    heading,
    speed,
    steer,
    lean: state.lean + (leanTarget - state.lean) * (1 - Math.exp(-cfg.leanRate * h)),
    pitch: state.pitch + (pitchTarget - state.pitch) * (1 - Math.exp(-cfg.pitchRate * h)),
  };
  for (const value of Object.values(result)) {
    if (!Number.isFinite(value)) return { ...state, speed: 0 };
  }
  return result;
}
