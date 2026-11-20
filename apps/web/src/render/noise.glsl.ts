/**
 * GLSL snippets for material.onBeforeCompile. All functions carry the prefix "sec" so they never
 * clash with three's own chunks. Include NOISE_GLSL once per shader stage that needs it.
 */

/** Hashes, value noise and fbm in 2D and 3D. No textures, no uniforms. */
export const NOISE_GLSL = /* glsl */ `
float secHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 secHash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float secHash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float secNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = secHash12(i);
  float b = secHash12(i + vec2(1.0, 0.0));
  float c = secHash12(i + vec2(0.0, 1.0));
  float d = secHash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float secNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = secHash13(i);
  float n100 = secHash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = secHash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = secHash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = secHash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = secHash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = secHash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = secHash13(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}
float secFbm2(vec2 p) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amplitude * secNoise2(p);
    p = p * 2.03 + vec2(17.1, 5.3);
    amplitude *= 0.5;
  }
  return sum / 0.9375;
}
float secFbm3(vec3 p) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amplitude * secNoise3(p);
    p = p * 2.03 + vec3(17.1, 5.3, 9.7);
    amplitude *= 0.5;
  }
  return sum / 0.9375;
}
`;

/**
 * Triplanar sampling by world position and world normal.
 * secTriplanarWeights(n, sharpness) gives the blend weights; scale is 1 / repeatMeters.
 */
export const TRIPLANAR_GLSL = /* glsl */ `
vec3 secTriplanarWeights(vec3 worldNormal, float sharpness) {
  vec3 w = pow(abs(worldNormal), vec3(sharpness));
  return w / max(w.x + w.y + w.z, 1e-5);
}
vec4 secTriplanar(sampler2D tex, vec3 worldPos, vec3 weights, float scale) {
  vec4 x = texture2D(tex, worldPos.zy * scale);
  vec4 y = texture2D(tex, worldPos.xz * scale);
  vec4 z = texture2D(tex, worldPos.xy * scale);
  return x * weights.x + y * weights.y + z * weights.z;
}
vec3 secTriplanarNormal(
  sampler2D tex, vec3 worldPos, vec3 worldNormal, vec3 weights, float scale, float strength
) {
  vec3 tx = texture2D(tex, worldPos.zy * scale).xyz * 2.0 - 1.0;
  vec3 ty = texture2D(tex, worldPos.xz * scale).xyz * 2.0 - 1.0;
  vec3 tz = texture2D(tex, worldPos.xy * scale).xyz * 2.0 - 1.0;
  tx.xy *= strength;
  ty.xy *= strength;
  tz.xy *= strength;
  vec3 s = sign(worldNormal);
  vec3 nx = vec3(tx.z * s.x, tx.y, tx.x);
  vec3 ny = vec3(ty.x, ty.z * s.y, ty.y);
  vec3 nz = vec3(tz.x, tz.y, tz.z * s.z);
  vec3 blended = nx * weights.x + ny * weights.y + nz * weights.z;
  return normalize(blended + worldNormal);
}
`;

/**
 * Breaks up visible texture tiling: blends two samples at different scales by a noise mask.
 * Needs NOISE_GLSL.
 */
export const DETILE_GLSL = /* glsl */ `
vec4 secDetile(sampler2D tex, vec2 uv) {
  float mask = smoothstep(0.35, 0.65, secNoise2(uv * 0.37));
  vec4 a = texture2D(tex, uv);
  vec4 b = texture2D(tex, uv * 0.731 + vec2(0.37, 0.61));
  return mix(a, b, mask);
}
`;

/** Vertex stage: declares and writes vSecWorldPos and vSecWorldNormal. */
export const WORLD_VARYINGS_VERTEX_PARS = /* glsl */ `
varying vec3 vSecWorldPos;
varying vec3 vSecWorldNormal;
`;

/** Vertex stage body, to be placed after <worldpos_vertex> (needs transformedNormal). */
export const WORLD_VARYINGS_VERTEX = /* glsl */ `
{
  vec4 secWorld = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    secWorld = batchingMatrix * secWorld;
  #endif
  #ifdef USE_INSTANCING
    secWorld = instanceMatrix * secWorld;
  #endif
  vSecWorldPos = (modelMatrix * secWorld).xyz;
  vSecWorldNormal = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);
}
`;

/** Fragment stage declarations matching WORLD_VARYINGS_VERTEX_PARS. */
export const WORLD_VARYINGS_FRAGMENT_PARS = /* glsl */ `
varying vec3 vSecWorldPos;
varying vec3 vSecWorldNormal;
`;
