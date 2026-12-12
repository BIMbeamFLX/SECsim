/** Posture in the vehicle frame. Positive roll leans right, positive yaw looks left. */
import { KICK, SCOOTER } from './config';
import { maxSteerAngle, type ScooterState } from './dynamics';

export interface RiderMotion {
  hipX: number;
  hipY: number;
  hipZ: number;
  spinePitch: number;
  spineYaw: number;
  spineRoll: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
}

const signed = (n: number): number => Math.max(-1, Math.min(1, n));

/** The player shifts their weight before the bike finishes banking. Never feeds back into physics. */
export function createRiderMotion() {
  const pose: RiderMotion = {
    hipX: 0, hipY: 0, hipZ: 0,
    spinePitch: 0, spineYaw: 0, spineRoll: 0,
    headPitch: 0, headYaw: 0, headRoll: 0,
  };
  let previous: ScooterState | null = null;
  let wasJumping = false;
  let compression = 0;
  let effort = 0;
  let flight = 0;
  let turn = 0;
  let breath = 0;

  return {
    reset(): void {
      previous = null;
      wasJumping = false;
      compression = effort = flight = turn = breath = 0;
    },
    update(
      dt: number, state: ScooterState, kick: boolean, jumping: boolean, barAngle: number,
    ): RiderMotion {
      const h = Math.min(0.1, Math.max(0, dt));
      const tuning = kick ? KICK : SCOOTER;
      const { speed, steer, lean, pitch } = state;
      const pace = Math.min(Math.abs(speed) / tuning.drive.maxSpeedMps, 1);
      const response = 1 - Math.exp(-10 * h);
      const last = previous ?? state;
      if (h > 0) {
        const acceleration = (speed - last.speed) / h;
        const load = acceleration / (acceleration > 0 ? tuning.drive.accelMps2 : tuning.drive.brakeMps2);
        effort += ((jumping ? 0 : signed(load)) - effort) * response;
        // The steering angle gets smaller with speed. Look through the corner even at speed.
        turn += (signed(steer / maxSteerAngle(speed, tuning)) - turn) * (1 - Math.exp(-14 * h));
        // Moving up a constant grade is not a bump. Respond to abrupt changes and landings.
        flight += ((jumping ? 1 : 0) - flight) * response;
        const rise = previous ? (state.y - last.y) / h - speed * Math.tan(pitch) : 0;
        const bump = jumping ? 0 :
          Math.min(1, Math.abs(rise) * 0.28 + Math.abs(pitch - last.pitch) / h * 0.12);
        if (!jumping && wasJumping) compression = 1;
        else compression += (bump - compression) * (1 - Math.exp(-(bump > compression ? 22 : 7) * h));
        breath += h * (2.2 + pace * 0.45);
      }
      previous = state;
      wasJumping = jumping;
      const brake = Math.max(-effort, 0);
      const drive = Math.max(effort, 0);
      const bank = signed(lean / tuning.drive.leanMaxRad);
      const brace = 0.6 * brake + 0.3 * Math.abs(bank) + compression;
      // The seat carries the pelvis. On the kick, both knees take the load over a staggered stance.
      pose.hipX = -bank * (kick ? 0.031 : 0.018);
      pose.hipY = kick ? -0.058 - 0.068 * brace - 0.024 * drive : -0.017 * compression;
      pose.hipZ = kick ? -0.071 - 0.055 * brake + 0.016 * drive : 0.016 * brake;
      const tuck = 0.086 * pace + 0.095 * drive - 0.046 * brake +
        0.09 * compression + flight * 0.12;
      pose.spinePitch = (kick ? 0.115 : 0.055) + tuck +
        Math.abs(barAngle) * (kick ? 0.16 : 0.28) + 0.014 * Math.sin(breath);
      pose.spineYaw = -0.53 * barAngle - 0.09 * turn;
      pose.spineRoll = 0.07 * turn - (kick ? 0.35 : 0.14) * lean;
      // Keep eyes near the horizon while the shoulders follow the bar and the road pitches.
      pose.headPitch = (kick ? -0.065 : -0.19) - pose.spinePitch * 0.75 + 0.55 * pitch;
      pose.headYaw = -0.28 * turn - 0.08 * bank;
      pose.headRoll = -0.52 * lean - pose.spineRoll * 0.72;
      return pose;
    },
  };
}
