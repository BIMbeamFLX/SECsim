/**
 * Ocean surface: a polar grid that follows the camera to the horizon and one shader that is
 * also used, with fewer features, for pools and ponds on land.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ShaderMaterial,
  type Texture,
  UniformsLib,
  UniformsUtils,
  Vector3,
  Vector4,
} from 'three';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { lampsOn } from '../sky/lighting';
import { DEPTH_GLSL } from './depth';
import { SHELTER } from './shelter';
import { WATERFRONT_GLSL } from './waterfront';
import { PASSENGER_WAKE_GLSL, type createPassengerWake } from './passengerWake';
import { QUAY_GLINTS, QUAY_LIGHT_GLSL } from './quayLights';
import { FULL_SWELL_DEPTH_M, SHORE_SWELL, wavesGlsl } from './waves';

/** Shape of the polar grid. */
export interface OceanGridOptions {
  /** Vertices around each ring. */
  segments: number;
  /** Rings with constant spacing around the camera. */
  innerRings: number;
  /** Spacing of the inner rings, metres. */
  innerSpacingM: number;
  /** Rings with geometrically growing spacing out to the horizon. */
  outerRings: number;
  /** Radius of the last ring, metres. */
  horizonM: number;
}

/** Ring radii of a polar grid: constant spacing inside, geometric growth outside. */
export function oceanRingRadii(options: OceanGridOptions): number[] {
  const radii: number[] = [];
  for (let i = 1; i <= options.innerRings; i += 1) radii.push(i * options.innerSpacingM);
  const inner = options.innerRings * options.innerSpacingM;
  const growth = (options.horizonM / inner) ** (1 / options.outerRings);
  for (let i = 1; i <= options.outerRings; i += 1) radii.push(inner * growth ** i);
  return radii;
}

/** Flat polar grid in the xz plane around the origin, facing up. */
export function buildOceanGrid(options: OceanGridOptions): {
  positions: Float32Array;
  indices: Uint32Array;
} {
  const radii = oceanRingRadii(options);
  const n = options.segments;
  const positions = new Float32Array((1 + radii.length * n) * 3);
  const indices = new Uint32Array((n + (radii.length - 1) * n * 2) * 3);
  radii.forEach((radius, ring) => {
    for (let s = 0; s < n; s += 1) {
      const angle = ((s + (ring % 2) * 0.5) / n) * Math.PI * 2;
      const o = (1 + ring * n + s) * 3;
      positions[o] = Math.cos(angle) * radius;
      positions[o + 2] = Math.sin(angle) * radius;
    }
  });
  let cursor = 0;
  for (let s = 0; s < n; s += 1) {
    indices[cursor] = 0;
    indices[cursor + 1] = 1 + ((s + 1) % n);
    indices[cursor + 2] = 1 + s;
    cursor += 3;
  }
  for (let ring = 0; ring < radii.length - 1; ring += 1) {
    const a0 = 1 + ring * n;
    const b0 = a0 + n;
    for (let s = 0; s < n; s += 1) {
      const next = (s + 1) % n;
      const a = a0 + s;
      const b = a0 + next;
      const c = b0 + s;
      const d = b0 + next;
      if (ring % 2 === 0) {
        indices.set([a, b, c, b, d, c], cursor);
      } else {
        indices.set([a, d, c, a, b, d], cursor);
      }
      cursor += 6;
    }
  }
  return { positions, indices };
}

/** Geometry for buildOceanGrid; never frustum culled, so no bounds are needed. */
export function createOceanGeometry(options: OceanGridOptions): BufferGeometry {
  const { positions, indices } = buildOceanGrid(options);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  return geometry;
}

/** What the water shader needs from outside. */
export interface WaterMaterialOptions {
  /** 'ocean': waves, depth colour, foam. 'still': flat water tinted by vertex colour. */
  mode: 'ocean' | 'still';
  wake?: ReturnType<typeof createPassengerWake>;
  /** Tangent space ripple normals, tiling. */
  normalMap: Texture;
  /** Depth texture of the world; ocean mode only. */
  depthMap?: Texture;
  /** Authored waterfront elevations for the ocean. */
  waterfront?: Texture | null;
  quayLights?: boolean;
  /** World size (x, z) in metres and grid size (cols, rows) of the depth texture. */
  depthGrid?: Vector4;
  /** Grid shape, to leave out waves the mesh cannot resolve; ocean mode only. */
  grid?: OceanGridOptions;
}

/** Water material plus the uniforms the layer updates every frame. */
export interface WaterMaterial {
  material: ShaderMaterial;
  /** Copy time, sun and sky into the uniforms. */
  update(state: WaterLightState): void;
}

/** Per-frame input of the water shader. */
export interface WaterLightState {
  elapsed: number;
  sunDirection: Vector3;
  moonDirection: Vector3;
  moonlight: number;
  sunColor: Color;
  /** 0 at night, 1 by day. */
  daylight: number;
  horizonColor: Color;
  /** Environment cube map (e.g. PMREM), or null for the analytic sky. */
  envMap: Texture | null;
}

const SWELL_FULL = FULL_SWELL_DEPTH_M.toFixed(1);
const CALM_SWELL_CUT = SHELTER.swellCut.toFixed(2);
const SWELL_GLSL = `mix(${SHORE_SWELL.toFixed(2)}, 1.0, smoothstep(0.0, ${SWELL_FULL}, depth))`;

const VERTEX = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform float uTime;
uniform vec3 uGridShape;
varying vec3 vWorld;
#ifdef SEC_OCEAN
varying float vOpenHeight;
${DEPTH_GLSL}
${wavesGlsl()}
#else
attribute vec3 color;
varying vec3 vTint;
#endif
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  #ifdef SEC_OCEAN
    float r = length(position.xz);
    float inner = uGridShape.x * uGridShape.y;
    float spacing = r < inner
      ? max(uGridShape.y, r * 6.2832 / uGridShape.z)
      : r * max(0.1, 6.2832 / uGridShape.z);
    vec2 profile = secSeaProfile(world.xz);
    float depth = profile.x;
    float swell = ${SWELL_GLSL} * (1.0 - ${CALM_SWELL_CUT} * profile.y);
    vec3 wave = secWaveDisplace(world.xz, uTime, spacing);
    // The incident crest still carries energy where shallow water damps the geometry.
    vOpenHeight = wave.y;
    world.xyz += wave * swell;
  #else
    vTint = color;
  #endif
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

/** At eight metres the transmitted colour weight is below float32 precision at alpha 1. */
export const OPAQUE_WATER_DEPTH_M = 8;

/** Populate depth before the expensive submerged terrain is shaded. Both passes share waves. */
export function createDeepWaterDepth(ocean: ShaderMaterial): ShaderMaterial {
  return new ShaderMaterial({
    name: 'deep-water-depth',
    uniforms: ocean.uniforms,
    defines: { SEC_OCEAN: '' },
    vertexShader: VERTEX,
    fragmentShader: `
      varying vec3 vWorld;
      ${DEPTH_GLSL}
      void main() {
        if (secSeaProfile(vWorld.xz).x < ${OPAQUE_WATER_DEPTH_M.toFixed(1)}) discard;
        gl_FragColor = vec4(0.0);
      }`,
    colorWrite: false,
    polygonOffset: ocean.polygonOffset,
    polygonOffsetFactor: ocean.polygonOffsetFactor,
    polygonOffsetUnits: ocean.polygonOffsetUnits,
  });
}

const FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#ifdef SEC_ENV_CUBE
  uniform samplerCube uEnvMap;
#endif
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uMoonDir;
uniform float uDaylight;
uniform float uMoonlight;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uShallow;
uniform vec3 uHarbour;
uniform vec3 uDeep;
uniform float uLight;
uniform sampler2D uRipples;
varying vec3 vWorld;
${NOISE_GLSL}
#ifdef SEC_PASSENGER_WAKE
${PASSENGER_WAKE_GLSL}
#endif
#ifdef SEC_OCEAN
varying float vOpenHeight;
${DEPTH_GLSL}
${wavesGlsl()}
#else
varying vec3 vTint;
#endif

#ifdef SEC_WATERFRONT
${WATERFRONT_GLSL}
#endif
#ifdef SEC_QUAY_LIGHTS
${QUAY_LIGHT_GLSL}
#endif

vec3 secSky(vec3 dir) {
  #ifdef SEC_ENV_CUBE
    return textureLod(uEnvMap, dir, 0.0).rgb;
  #else
    vec3 sky = mix(uHorizon, uZenith, pow(dir.y, 0.42));
    float toSun = max(dot(dir, uSunDir), 0.0);
    sky += uSunColor * (0.04 * pow(toSun, 6.0) + 0.2 * pow(toSun, 40.0)) * uDaylight;
    return sky;
  #endif
}

#ifdef SEC_OCEAN
float secShoreBubbles(vec2 p, vec2 drift, float ripple) {
  // The fine breakup already lives in the mip-filtered ripple normal.
  float cells = secNoise2(p * 1.6 + drift * 9.0);
  return smoothstep(0.33, 0.76, cells + 0.22 * ripple);
}
#endif

void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 V = toEye / dist;

  #ifdef SEC_OCEAN
    vec2 profile = secSeaProfile(vWorld.xz);
    float depth = profile.x;
    float shelter = profile.y;
    float swell = ${SWELL_GLSL} * (1.0 - ${CALM_SWELL_CUT} * shelter);
    vec2 slope = secWaveSlope(vWorld.xz, uTime, dist) * swell;
    float rippleGain = mix(0.45, 1.0, swell) * (1.0 - 0.35 * shelter);
  #else
    float shelter = 0.0;
    float depth = 1.4;
    vec2 slope = vec2(0.0);
    float rippleGain = 0.3;
  #endif

  vec2 drift = uTime * vec2(0.021, 0.034);
  vec3 r1 = texture2D(uRipples, vWorld.xz / 5.3 + drift * 2.3).xyz * 2.0 - 1.0;
  vec3 r2 = texture2D(uRipples, vWorld.zx / 13.7 - drift * 1.4).xyz * 2.0 - 1.0;
  vec3 r3 = texture2D(uRipples, vWorld.xz / 41.0 + drift.yx * 0.9).xyz * 2.0 - 1.0;
  vec3 r4 = texture2D(uRipples, vWorld.zx / 173.0 - drift * 0.6).xyz * 2.0 - 1.0;
  float nearFade = 1.0 - smoothstep(40.0, 400.0, dist);
  vec2 ripple = (r1.xy * 0.3 * nearFade + r2.yx * 0.3 + r3.xy * 0.24 + r4.yx * 0.14)
    * rippleGain;
  vec3 N = normalize(vec3(-slope.x - ripple.x, 1.0, -slope.y - ripple.y));

  float far = smoothstep(60.0, 3000.0, dist);
  float ndv = max(dot(N, V), 0.02);
  float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  fresnel = min(fresnel, mix(0.85, 0.5, far));

  vec3 R = reflect(-V, N);
  vec3 skyDir = R;
  skyDir.y = abs(skyDir.y) + mix(0.04, 0.22, far);
  vec3 sky = secSky(normalize(skyDir));
  float waterfrontOcclusion = 0.0;
  #ifdef SEC_WATERFRONT
    sky = secWaterfront(sky, V, R, shelter, waterfrontOcclusion);
  #endif

  #ifdef SEC_OCEAN
    // A clear turquoise shelf falls off into cobalt. Inside the mole the basin
    // stays greener and the long swell loses its backlit edge.
    float through = 1.0 - exp(-max(depth, 0.0) * mix(0.235, 0.37, shelter));
    vec3 shallow = mix(uShallow, uHarbour, shelter);
    vec3 body = mix(shallow, uDeep, through) * uLight;
    float crest = smoothstep(-0.12, 0.35, vOpenHeight);
    float backlit = max(0.0, -dot(V.xz, uSunDir.xz));
    float scatter = crest * (1.0 - shelter) * (0.11 + 0.38 * backlit);
    body += shallow * uDaylight * scatter * (1.0 - through * 0.64);
  #else
    vec3 body = vTint * uLight * (0.9 + 0.2 * secNoise2(vWorld.xz * 1.7 + drift * 6.0));
    fresnel *= mix(0.4, 1.0, smoothstep(0.15, 0.4, max(vTint.g, vTint.b)));
  #endif

  vec3 colour = mix(body, sky, fresnel);
  #ifdef SEC_QUAY_LIGHTS
    colour += secQuayGlints(vWorld.xz, r1.xy + 0.45 * r2.yx, depth) * (1.0 - waterfrontOcclusion);
  #endif

  float shine = mix(420.0, 70.0, far);
  float sunHit = max(dot(R, uSunDir), 0.0);
  float glitter = pow(sunHit, shine) * (shine + 2.0) * 0.02 + pow(sunHit, 14.0) * 0.05;
  colour += uSunColor * glitter * smoothstep(-0.02, 0.06, uSunDir.y) * (1.0 - waterfrontOcclusion);
  float moonHit = max(dot(R, uMoonDir), 0.0);
  colour += vec3(0.55, 0.62, 0.75) * (pow(moonHit, 160.0) * 1.6 + pow(moonHit, 20.0) * 0.03)
    * uMoonlight * (1.0 - waterfrontOcclusion);

  float alpha = 1.0;
  #ifdef SEC_OCEAN
    float see = exp(-max(depth, 0.0) * 2.4);
    alpha = 1.0 - (1.0 - fresnel) * see * 0.75;
    vec2 shoreDx = dFdx(vWorld.xz);
    vec2 shoreDy = dFdy(vWorld.xz);
    // Incoming swell breaks in the last few metres of exposed water. Use
    // the same displacements and filtered normals as the moving surface.
    if (depth > 0.0 && depth < 2.4 && shelter < 1.0 && dist < 280.0) {
      float surf = smoothstep(0.0, 0.38, depth) * (1.0 - smoothstep(0.55, 2.4, depth));
      float broken = 0.42 * r2.y + 0.29 * r1.x + 0.16 * r3.x;
      float cap = smoothstep(0.59, 1.04, crest + broken);
      float spray = cap * surf * (1.0 - shelter) * (1.0 - smoothstep(150.0, 280.0, dist));
      colour = mix(colour, vec3(0.46, 0.69, 0.72) * uLight, spray * 0.59);
    }
    // The wash reaches at most 0.72 m; the outer lip ends at 0.56 * reach + 0.16.
    if (depth > -0.12 && depth < 0.73 && dist < 2500.0) {
      float lapping = clamp(0.16 + 0.84 * crest + 0.18 * r3.y, 0.0, 1.0);
      float reach = 0.16 + 0.56 * lapping;
      float band = 1.0 - smoothstep(0.0, reach, depth);
      // Four stratified positions cover a long, narrow pixel when looking across the water.
      vec2 u = 0.375 * shoreDx + 0.125 * shoreDy;
      vec2 v = 0.125 * shoreDx - 0.375 * shoreDy;
      float bubbles = 0.25 * (secShoreBubbles(vWorld.xz + u, drift, r1.x)
        + secShoreBubbles(vWorld.xz - u, drift, r1.x)
        + secShoreBubbles(vWorld.xz + v, drift, r1.x)
        + secShoreBubbles(vWorld.xz - v, drift, r1.x));
      float lip = 1.0 - smoothstep(0.02, 0.16, abs(depth - reach * 0.56));
      float foam = max(lip * bubbles, band * bubbles * (0.28 + 0.48 * lapping));
      foam *= smoothstep(-0.12, 0.02, depth);
      foam *= 1.0 - 0.85 * shelter;
      vec3 foamColour = vec3(0.9, 0.94, 0.95) * (uLight * 0.6 + 0.02);
      colour = mix(colour, foamColour, foam);
      alpha = max(alpha, foam);
    }
    alpha *= smoothstep(-0.25, -0.05, depth);
    #ifdef SEC_PASSENGER_WAKE
      float wakeFoam = passengerFoam(vWorld.xz, r1.xy + 0.5 * r3.yx);
      colour = mix(colour, vec3(0.78, 0.91, 0.91) * uLight, wakeFoam);
    #endif
  #else
    alpha = 0.96;
  #endif

  gl_FragColor = vec4(colour, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

const ZENITH_DAY = new Color(0.07, 0.2, 0.52);
const ZENITH_NIGHT = new Color(0.006, 0.01, 0.026);
const SHALLOW = new Color(0.021, 0.276, 0.293);
/** Shallow colour inside a marina: darker and greener than the open bay. */
const HARBOUR = new Color(0.017, 0.164, 0.162);
const DEEP = new Color(0.003, 0.032, 0.105);

/** Create the water material for the ocean or for still water on land. */
export function createWaterMaterial(options: WaterMaterialOptions): WaterMaterial {
  const ocean = options.mode === 'ocean';
  const grid = options.grid;
  const baseDefines: Record<string, string> = ocean ? { SEC_OCEAN: '' } : {};
  if (ocean && options.waterfront) baseDefines.SEC_WATERFRONT = '';
  if (ocean && options.quayLights) baseDefines.SEC_QUAY_LIGHTS = '';
  if (ocean && options.wake) baseDefines.SEC_PASSENGER_WAKE = '';
  const uniforms = UniformsUtils.merge([
    UniformsLib.fog,
    {
      uTime: { value: 0 },
      uSunDir: { value: new Vector3(0, 1, 0) },
      uSunColor: { value: new Color(1, 1, 1) },
      uMoonDir: { value: new Vector3(0, -1, 0) },
      uMoonlight: { value: 0 },
      uDaylight: { value: 1 },
      uHorizon: { value: new Color(0.5, 0.65, 0.8) },
      uZenith: { value: ZENITH_DAY.clone() },
      uShallow: { value: SHALLOW.clone() },
      uHarbour: { value: HARBOUR.clone() },
      uDeep: { value: DEEP.clone() },
      uLight: { value: 1 },
      uGridShape: {
        value: new Vector3(grid?.innerRings ?? 1, grid?.innerSpacingM ?? 1, grid?.segments ?? 64),
      },
    },
  ]);
  uniforms.uRipples = { value: options.normalMap };
  if (options.wake) {
    uniforms.uPassengerPose = { value: options.wake.pose };
    uniforms.uPassengerHull = { value: options.wake.hull };
    uniforms.uPassengerSternTrail = { value: options.wake.sternTrail };
    uniforms.uPassengerWashBounds = { value: options.wake.washBounds };
  }
  uniforms.uSecDepthMap = { value: options.depthMap ?? null };
  uniforms.uSecDepthGrid = { value: options.depthGrid ?? new Vector4(1, 1, 2, 2) };
  uniforms.uEnvMap = { value: null };
  if (options.quayLights) {
    uniforms.uQuayCount = { value: 0 };
    uniforms.uQuayFoot = { value: Array.from({ length: QUAY_GLINTS }, () => new Vector4()) };
    uniforms.uQuayTrail = { value: Array.from({ length: QUAY_GLINTS }, () => new Vector4()) };
  }
  if (options.waterfront) {
    uniforms.uWaterfront = { value: options.waterfront };
    uniforms.uRefOrigin = { value: new Vector3() };
    uniforms.uRefAxis = { value: new Vector4() };
    uniforms.uRefFrame = { value: new Vector4() };
    uniforms.uFortLamp = { value: 0 };
    uniforms.uRefWeight = { value: 0 };
  }

  const material = new ShaderMaterial({
    name: ocean ? 'ocean' : 'still-water',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    defines: { ...baseDefines },
    fog: true,
    transparent: true,
    depthWrite: ocean,
    polygonOffset: true,
    polygonOffsetFactor: ocean ? 1 : -1,
    polygonOffsetUnits: ocean ? 4 : -2,
  });

  let envKey: Texture | null = null;
  return {
    material,
    update(state: WaterLightState): void {
      const u = material.uniforms;
      u.uTime.value = state.elapsed;
      (u.uSunDir.value as Vector3).copy(state.sunDirection);
      const day = state.daylight;
      (u.uSunColor.value as Color).copy(state.sunColor);
      u.uDaylight.value = day;
      (u.uHorizon.value as Color).copy(state.horizonColor);
      (u.uZenith.value as Color).copy(ZENITH_NIGHT).lerp(ZENITH_DAY, day);
      if (u.uFortLamp) u.uFortLamp.value = lampsOn(day);
      u.uLight.value = 0.035 + 1.25 * day;
      (u.uMoonDir.value as Vector3).copy(state.moonDirection);
      u.uMoonlight.value = state.moonlight;

      const cube = (state.envMap as (Texture & { isCubeTexture?: boolean }) | null)
        ?.isCubeTexture;
      const env = cube ? state.envMap : null;
      if (env !== envKey) {
        envKey = env;
        u.uEnvMap.value = env;
        material.defines = env ? { ...baseDefines, SEC_ENV_CUBE: '' } : { ...baseDefines };
        material.needsUpdate = true;
      }
    },
  };
}
