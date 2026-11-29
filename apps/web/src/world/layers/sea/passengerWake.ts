import { Vector4, type Scene } from 'three';

/** The ferry and liner use the harbour entrance at different times. */
export function createPassengerWake() {
  return { pose: new Vector4(), hull: new Vector4(), sternTrail: new Vector4() };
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
uniform vec4 uPassengerHull; // length, beam, wake strength and optional bow shoulder / length
uniform vec4 uPassengerSternTrail; // two previous stern positions, halfway and farthest aft
float sternWash(vec2 world, vec2 start, vec2 end, float progress, float beam, float feather) {
  vec2 segment = end - start;
  float fraction = clamp(dot(world - start, segment) / max(dot(segment, segment), 0.001), 0.0, 1.0);
  float along = progress + 0.25 * fraction;
  float distanceM = length(world - start - segment * fraction);
  return (1.0 - smoothstep(0.06, 0.34 + 0.15 * along, distanceM / beam + feather))
    * (1.0 - smoothstep(0.0, 1.0, along));
}
float passengerFoam(vec2 world, vec2 ripple) {
  float strength = uPassengerHull.z;
  if (strength <= 0.001) return 0.0;
  vec2 delta = world - uPassengerPose.xy;
  float lengthM = uPassengerHull.x, beam = uPassengerHull.y;
  if (dot(delta, delta) > 2.56 * lengthM * lengthM) return 0.0;
  float aft = 0.49 - dot(delta, uPassengerPose.zw) / lengthM;
  float across = abs(dot(delta, vec2(uPassengerPose.w, -uPassengerPose.z))) / beam;
  float feather = ripple.x * 0.055 + ripple.y * 0.035;
  float crest = 0.05 + sqrt(max(aft, 0.0)) * 0.56 + aft * 0.28;
  float bow = 1.0 - smoothstep(0.02, 0.12, abs(across - crest + feather));
  bow *= smoothstep(0.0, 0.09, aft) * (1.0 - smoothstep(0.60, 1.9, aft));
  float lip = 0.0;
  if (uPassengerHull.w > 0.0 && aft < 0.55) {
    // The stem is 61 m forward of the liner origin. Water climbs the curved shoulder
    // before peeling away. Keep a thin connected edge inside the broken outer wash.
    float shoulder = clamp((aft - 0.012) / uPassengerHull.w, 0.0, 1.0);
    float hullEdge = 0.49 * shoulder * (2.0 - shoulder);
    float offset = across - hullEdge - 0.025 - 0.075 * max(aft, 0.0) + 0.32 * feather;
    float fade = smoothstep(-0.001, 0.018, aft) * (1.0 - smoothstep(0.24, 0.55, aft));
    lip = (1.0 - smoothstep(0.012, 0.047, abs(offset))) * fade;
    float outer = 1.0 - smoothstep(0.018, 0.065, abs(offset - 0.09 - 0.28 * shoulder));
    bow = mix(bow, max(0.52 * outer, lip), fade);
  }
  vec2 stern = uPassengerPose.xy - uPassengerPose.zw * (0.5 * lengthM);
  // Subdivide the quadratic through all three stern positions so the wash rounds the bend.
  vec2 mid = uPassengerSternTrail.xy, tail = uPassengerSternTrail.zw;
  vec2 bend = 0.25 * (mid - 0.5 * (stern + tail));
  vec2 first = 0.5 * (stern + mid) + bend, last = 0.5 * (mid + tail) + bend;
  float wash = max(max(sternWash(world, stern, first, 0.0, beam, feather),
    sternWash(world, first, mid, 0.25, beam, feather)),
    max(sternWash(world, mid, last, 0.5, beam, feather),
    sternWash(world, last, tail, 0.75, beam, feather)));
  float cover = max(bow, wash);
  if (cover <= 0.0) return 0.0;
  float broken = secNoise2(world * 0.33 + ripple * 0.7);
  float bubbles = smoothstep(0.18, 0.78, broken + 0.25 * ripple.y);
  return strength * max(cover * bubbles * 0.70, lip * (0.42 + 0.36 * bubbles));
}
`;
