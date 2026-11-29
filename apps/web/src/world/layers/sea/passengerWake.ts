import { Vector4, type Scene } from 'three';

/** The ferry and liner use the harbour entrance at different times. */
export function createPassengerWake() {
  return { pose: new Vector4(), hull: new Vector4() };
}

const wakes = new WeakMap<Scene, ReturnType<typeof createPassengerWake>>();

export function passengerWakeFor(scene: Scene) {
  let wake = wakes.get(scene);
  if (!wake) {
    wake = createPassengerWake();
    wakes.set(scene, wake);
  }
  return wake;
}

export const PASSENGER_WAKE_GLSL = /* glsl */ `
uniform vec4 uPassengerPose; // xz origin and forward direction
uniform vec4 uPassengerHull; // length, beam and wake strength
float passengerFoam(vec2 world, vec2 ripple) {
  float strength = uPassengerHull.z;
  if (strength <= 0.001) return 0.0;
  vec2 delta = world - uPassengerPose.xy;
  float lengthM = uPassengerHull.x, beam = uPassengerHull.y;
  float aft = 0.49 - dot(delta, uPassengerPose.zw) / lengthM;
  if (aft <= 0.0 || aft >= 2.0) return 0.0;
  float across = abs(dot(delta, vec2(uPassengerPose.w, -uPassengerPose.z))) / beam;
  if (across > 1.6) return 0.0;
  float feather = ripple.x * 0.055 + ripple.y * 0.035;
  float crest = 0.05 + sqrt(aft) * 0.56 + aft * 0.28;
  float bow = 1.0 - smoothstep(0.02, 0.12, abs(across - crest + feather));
  bow *= smoothstep(0.0, 0.09, aft) * (1.0 - smoothstep(0.60, 1.9, aft));
  float wash = smoothstep(0.91, 1.02, aft) * (1.0 - smoothstep(1.0, 2.0, aft));
  wash *= 1.0 - smoothstep(0.04, 0.30 + 0.16 * aft, across + feather);
  float cover = max(bow, wash);
  if (cover <= 0.0) return 0.0;
  float broken = secNoise2(world * 0.33 + ripple * 0.7);
  return strength * cover * smoothstep(0.18, 0.78, broken + 0.25 * ripple.y) * 0.70;
}
`;
