/** Sky dome: atmosphere table lookup, sun, moon, stars and a procedural cloud layer. */
import {
  BackSide,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  DataUtils,
  HalfFloatType,
  IcosahedronGeometry,
  LessEqualDepth,
  LinearFilter,
  Matrix3,
  Mesh,
  RGBAFormat,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  type IUniform,
} from 'three';
import type { Quality } from '../../../config';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import {
  MIE_G,
  MULTI_SCATTER,
  SKY_LUT_HEIGHT,
  SKY_LUT_WIDTH,
  type SkyLut,
} from './atmosphere';

/** Angular radius of the drawn sun disc, radians (larger than the real 0.267 degrees). */
const SUN_DISC_RAD = 0.0068;
/** Angular radius of the drawn moon disc, radians (about twice the real size). */
const MOON_DISC_RAD = 0.0105;

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 clip = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = clip.xyww;
}
`;

const FRAGMENT = /* glsl */ `
#define SEC_PI 3.141592653589793
uniform sampler2D uRayleigh;
uniform sampler2D uMie;
uniform vec3 uSunDir;
uniform vec3 uSunE;
uniform vec3 uSunDisc;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform vec3 uNightZenith;
uniform vec3 uNightHorizon;
uniform mat3 uStarRot;
uniform float uStarIntensity;
uniform float uTime;
uniform vec2 uCloudOffset;
uniform float uCloudCover;
uniform float uAfterglow;
uniform vec3 uCloudLight;
uniform vec3 uCloudAmbient;
uniform vec3 uKeyDir;
uniform float uEnv;
uniform vec3 uGround;
uniform vec3 uCityGlow;
uniform vec2 uCityBearing;
#ifdef SEC_ENV
uniform float uFillGain;
uniform float uFillWhiten;
uniform sampler2D uHdriDayMap;
uniform sampler2D uHdriGoldenMap;
uniform vec3 uHdriDay;
uniform vec3 uHdriGolden;
#endif
varying vec3 vDir;
${NOISE_GLSL}

// Warm light towards the sun and a narrow mauve belt across the bay. Track the sun
// even when the moon becomes the key light for the street and its shadows.
vec3 secAfterglow(vec3 dir) {
  float facing = clamp(0.5 + 0.5 * dot(dir, uSunDir), 0.0, 1.0);
  return mix(vec3(0.055, 0.016, 0.046), vec3(0.28, 0.082, 0.025),
    facing * facing) * uAfterglow;
}

vec3 secSky(vec3 dir, vec3 afterglow) {
  float elevation = asin(clamp(dir.y, 0.0, 1.0));
  float v = sqrt(max(elevation, 0.0) / (0.5 * SEC_PI));
  vec2 flat_ = normalize(dir.xz + vec2(1e-6, 0.0));
  vec2 sun = normalize(uSunDir.xz + vec2(1e-6, 0.0));
  float azimuth = acos(clamp(dot(flat_, sun), -1.0, 1.0)) / SEC_PI;
  vec3 rayleigh = texture2D(uRayleigh, vec2(azimuth, v)).rgb;
  vec3 mie = texture2D(uMie, vec2(azimuth, v)).rgb;
  float c = dot(dir, uSunDir);
  float pr = 0.0596831 * (1.0 + c * c) + ${MULTI_SCATTER.toFixed(4)};
  float g = ${MIE_G.toFixed(3)};
  float pm = 0.1193662 * ((1.0 - g * g) * (1.0 + c * c))
    / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * c, 1.5)) + ${MULTI_SCATTER.toFixed(4)};
  vec3 night = mix(uNightHorizon, uNightZenith, pow(clamp(dir.y, 0.0, 1.0), 0.45));
  float town = 0.5 + 0.5 * dot(flat_, uCityBearing);
  night += uCityGlow * town * town * exp(-max(dir.y, 0.0) * 5.0);
  // Deepen the clear upper sky, preserving the LUT's horizon colour at the waterline.
  float clearSky = smoothstep(0.03, 0.52, dir.y) * smoothstep(0.04, 0.45, uSunDir.y);
  vec3 day = uSunE * (rayleigh * pr + mie * min(pm, 6.0));
  float belt = smoothstep(0.0, 0.08, dir.y) * (1.0 - smoothstep(0.08, 0.40, dir.y));
  return day * (1.0 - vec3(0.24, 0.11, 0.025) * clearSky) + night + afterglow * belt;
}

#ifdef SEC_ENV
// Photographed sky: x = gain times share, y = turn towards the sun, z = share.
vec3 secHdri(sampler2D map, vec3 dir, vec3 params) {
  float u = (atan(dir.z, dir.x) + params.y) / (2.0 * SEC_PI) + 0.5;
  float v = asin(clamp(dir.y, 0.0, 1.0)) / (0.5 * SEC_PI);
  return texture2D(map, vec2(u, v)).rgb * params.x;
}
#endif

float secAngle(vec3 a, vec3 b) {
  return dot(a, b) > 0.0 ? asin(min(length(cross(a, b)), 1.0)) : SEC_PI;
}

vec3 secStars(vec3 dir) {
  vec3 d = uStarRot * dir;
  vec3 a = abs(d);
  float major = max(a.x, max(a.y, a.z));
  vec3 face = step(vec3(major), a);
  vec2 uv = face.x > 0.5 ? d.yz / d.x : (face.y > 0.5 ? d.xz / d.y : d.xy / d.z);
  float faceId = dot(face, vec3(1.0, 2.0, 3.0)) * (dot(d, face) > 0.0 ? 1.0 : -1.0);
  const float cells = 56.0;
  vec2 grid = uv * cells;
  vec2 cell = floor(grid);
  vec3 key = vec3(cell, faceId * 7.0);
  float pick = secHash13(key);
  vec3 colour = vec3(0.0);
  if (pick < 0.22) {
    vec2 centre = cell + 0.2 + 0.6 * vec2(secHash13(key + 11.0), secHash13(key + 23.0));
    float dist = length(grid - centre) / cells;
    float magnitude = pow(secHash13(key + 37.0), 7.0);
    float size = 0.00055 + 0.0007 * magnitude;
    float twinkle = 0.8 + 0.2 * sin(uTime * (2.0 + 5.0 * pick * 3.0) + pick * 90.0);
    float tint = secHash13(key + 51.0);
    vec3 hue = mix(vec3(1.0, 0.82, 0.62), vec3(0.72, 0.84, 1.0), tint);
    colour = hue * exp(-dist * dist / (size * size)) * (0.35 + 6.0 * magnitude) * twinkle;
  }
  float latitude = dot(d, normalize(vec3(0.42, 0.25, 0.87)));
  if (abs(latitude) < 0.46) {
    float dust = secFbm3(d * 5.0 + 3.0);
    float envelope = 1.0 - smoothstep(0.04, 0.46, abs(latitude));
    float spine = latitude + (dust - 0.5) * 0.24;
    float rift = smoothstep(0.012, 0.08, abs(spine));
    colour += vec3(0.62, 0.68, 0.8) * envelope * dust * dust * mix(0.035, 0.15, rift);
  }
  return colour;
}

vec3 secMoon(vec3 dir, out float disc) {
  float angle = secAngle(dir, uMoonDir);
  float radius = ${MOON_DISC_RAD.toFixed(5)};
  disc = 1.0 - smoothstep(radius * 0.94, radius * 1.02, angle);
  vec3 halo = uMoonColor * 0.012 * exp(-angle * 22.0);
  if (disc <= 0.0) return halo;
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir));
  vec3 up = cross(uMoonDir, right);
  vec2 p = vec2(dot(dir, right), dot(dir, up)) / sin(radius);
  float z = sqrt(max(1.0 - dot(p, p), 0.0));
  vec3 normal = normalize(right * p.x + up * p.y - uMoonDir * z);
  float lit = pow(max(dot(normal, uSunDir), 0.0), 0.7);
  float maria = secFbm2(p * 2.6 + 4.0);
  float albedo = mix(0.55, 1.0, smoothstep(0.38, 0.62, maria));
  return halo + uMoonColor * (lit * albedo + 0.012) * disc;
}

#ifdef SEC_CLOUDS
float secCloudField(vec2 uv) {
  float base = secFbm2(uv * 0.5);
  float detail = secFbm2(uv * 2.6 + 31.7);
  float fine = secNoise2(uv * 9.0 + 7.3);
  return base * 0.66 + detail * 0.28 + fine * 0.06;
}

vec4 secClouds(vec3 dir, vec3 sky, vec3 afterglow) {
  if (dir.y < 0.004 || uCloudCover < 0.005) return vec4(0.0);
  const float planet = 6360000.0;
  const float layer = 2400.0;
  float b = planet * dir.y;
  float distance_ = -b + sqrt(b * b + 2.0 * planet * layer + layer * layer);
  vec2 position = dir.xz * distance_;
  vec2 uv = position / 2600.0 + uCloudOffset;
  float north = 1.0 - smoothstep(-14000.0, 2000.0, position.y);
  // Leave scattered trade-wind clouds over the Atlantic and a denser bank inland.
  float cover = clamp(uCloudCover * (0.88 + 0.54 * north), 0.0, 1.0);
  float threshold = mix(0.69, 0.3, cover);
  float density = smoothstep(threshold, threshold + 0.13, secCloudField(uv));
  if (density <= 0.001) return vec4(0.0);
  vec2 toLight = normalize(uKeyDir.xz + vec2(1e-5, 0.0)) * (0.22 + 0.5 * (1.0 - uKeyDir.y));
  #ifdef SEC_CLOUD_SHADING
  // Only broad lobes cast soft shadows. Skip four fine noise samples on this tap.
  vec2 probe = uv + toLight * 0.3;
  float shade = secFbm2(probe * 0.5) * 0.66 + secNoise2(probe * 2.6 + 31.7) * 0.28;
  float towards = smoothstep(threshold, threshold + 0.13, shade + 0.03);
  #else
  float towards = density * 0.6;
  #endif
  float lit = exp(-2.2 * towards) * (0.55 + 0.45 * (1.0 - density));
  float forward = pow(max(dot(dir, uKeyDir), 0.0), 10.0) * (1.0 - density * 0.7);
  // The dense base picks up skylight while the thin sunward edge catches the key.
  vec3 colour = uCloudLight * (0.23 + 1.02 * lit + 1.8 * forward)
    + uCloudAmbient * (1.07 - 0.27 * density);
  // Thin edges catch the last orange light. The town lights up the denser base.
  colour += afterglow * (1.45 - 1.05 * density) + uCityGlow * (0.14 * density);
  float haze = 1.0 - exp(-distance_ / 45000.0);
  colour = mix(colour, sky, haze);
  float alpha = density * exp(-distance_ / 120000.0) * smoothstep(0.004, 0.05, dir.y);
  return vec4(colour, alpha);
}

vec4 secCirrus(vec3 dir, vec3 sky, vec3 afterglow) {
  if (dir.y < 0.02 || uCloudCover < 0.005) return vec4(0.0);
  float distance_ = 9000.0 / (dir.y + 0.05);
  vec2 uv = dir.xz * distance_ / 9000.0 + uCloudOffset * 0.35;
  float streaks = secFbm2(vec2(uv.x * 0.5 + uv.y * 0.25, uv.y * 1.6 - uv.x * 0.3));
  float alpha = smoothstep(0.6, 0.86, streaks) * 0.13 * smoothstep(0.02, 0.2, dir.y);
  alpha *= clamp(0.4 + uCloudCover * 1.5, 0.0, 1.0);
  vec3 colour = uCloudLight * 0.8 + uCloudAmbient * 0.8 + afterglow * 1.8;
  return vec4(mix(colour, sky, 0.3), alpha);
}
#endif

void main() {
  vec3 dir = normalize(vDir);
  vec3 afterglow = secAfterglow(dir);
  vec3 colour = secSky(dir, afterglow);
  float moonDisc = 0.0;
  vec3 moon = secMoon(dir, moonDisc);
  float aboveHorizon = smoothstep(-0.01, 0.01, dir.y);
  if (uStarIntensity > 0.001 && uEnv < 0.5) {
    float extinction = smoothstep(0.0, 0.25, dir.y);
    colour += secStars(dir) * uStarIntensity * (1.0 - moonDisc) * extinction;
  }
  colour += moon * aboveHorizon;
  float sunAngle = secAngle(dir, uSunDir);
  float sunRadius = ${SUN_DISC_RAD.toFixed(5)};
  float sunDisc = 1.0 - smoothstep(sunRadius * 0.9, sunRadius * 1.04, sunAngle);
  float limb = sqrt(max(1.0 - pow(sunAngle / sunRadius, 2.0), 0.0));
  vec3 sun = uSunDisc * sunDisc * (0.45 + 0.55 * limb) * aboveHorizon;
  #ifdef SEC_CLOUDS
  vec4 cirrus = secCirrus(dir, colour, afterglow);
  sun *= 1.0 - cirrus.a;
  colour = mix(colour + sun, cirrus.rgb, cirrus.a);
  vec4 clouds = secClouds(dir, colour, afterglow);
  colour = mix(colour, clouds.rgb, clouds.a);
  #else
  colour += sun;
  #endif
  #ifdef SEC_ENV
  float grey = dot(colour, vec3(0.2126, 0.7152, 0.0722));
  colour = mix(colour, vec3(grey), uFillWhiten) * uFillGain;
  colour *= 1.0 - uHdriDay.z - uHdriGolden.z;
  if (uHdriDay.z > 0.0) colour += secHdri(uHdriDayMap, dir, uHdriDay);
  if (uHdriGolden.z > 0.0) colour += secHdri(uHdriGoldenMap, dir, uHdriGolden);
  #endif
  if (dir.y < 0.0) {
    float below = smoothstep(0.0, 0.12, -dir.y);
    colour = mix(colour, uGround, below * mix(0.35, 1.0, uEnv));
  }
  gl_FragColor = vec4(colour, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (secHash12(gl_FragCoord.xy) - 0.5) / 255.0;
}
`;

function lutTexture(): DataTexture {
  const data = new Uint16Array(SKY_LUT_WIDTH * SKY_LUT_HEIGHT * 4);
  const texture = new DataTexture(data, SKY_LUT_WIDTH, SKY_LUT_HEIGHT, RGBAFormat, HalfFloatType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  return texture;
}

function fillLutTexture(texture: DataTexture, source: Float32Array): void {
  const data = texture.image.data as Uint16Array;
  const texels = data.length / 4;
  for (let i = 0; i < texels; i += 1) {
    data[i * 4] = DataUtils.toHalfFloat(source[i * 3]);
    data[i * 4 + 1] = DataUtils.toHalfFloat(source[i * 3 + 1]);
    data[i * 4 + 2] = DataUtils.toHalfFloat(source[i * 3 + 2]);
    data[i * 4 + 3] = DataUtils.toHalfFloat(1);
  }
  texture.needsUpdate = true;
}

/** Values the sky layer writes into the dome each frame. */
export interface SkyUniforms {
  sunDir: Vector3;
  /** Sun irradiance above the atmosphere times the sky gain. */
  sunE: Color;
  /** Radiance of the sun disc. */
  sunDisc: Color;
  moonDir: Vector3;
  moonColor: Color;
  nightZenith: Color;
  nightHorizon: Color;
  starRotation: Matrix3;
  starIntensity: { value: number };
  time: { value: number };
  cloudOffset: Vector2;
  cloudCover: { value: number };
  afterglow: { value: number };
  cloudLight: Color;
  cloudAmbient: Color;
  /** Direction to the light that shades the clouds: sun by day, moon at night. */
  keyDir: Vector3;
  /** Colour below the horizon; the environment pass shows it in full. */
  ground: Color;
  /** Warm glow of the town's lights low in the night sky. */
  cityGlow: Color;
  cityBearing: Vector2;
  /** Factor on the sky in the environment pass only. */
  fillGain: { value: number };
  /** Pull of the environment sky towards grey, 0..1. */
  fillWhiten: { value: number };
  /** Photographed skies for the environment pass; null keeps the model alone. */
  hdriDayMap: { value: Texture | null };
  hdriGoldenMap: { value: Texture | null };
  /** Per photographed sky: gain times share, turn towards the sun in radians, share. */
  hdriDay: Vector3;
  hdriGolden: Vector3;
}

/** The dome mesh, its twin for the environment capture and the shared uniform values. */
export interface SkyDome {
  mesh: Mesh<IcosahedronGeometry, ShaderMaterial>;
  /** Same sky without sun disc and stars, for the environment map. */
  envMesh: Mesh<IcosahedronGeometry, ShaderMaterial>;
  uniforms: SkyUniforms;
  /** Upload new in-scattering tables. */
  setLut(lut: SkyLut): void;
  dispose(): void;
}

/** Build the sky dome; scale and position are set by the caller. */
export function createSkyDome(quality: Quality): SkyDome {
  const rayleigh = lutTexture();
  const mie = lutTexture();
  const values: SkyUniforms = {
    sunDir: new Vector3(0, 1, 0),
    sunE: new Color(1, 1, 1),
    sunDisc: new Color(0, 0, 0),
    moonDir: new Vector3(0, -1, 0),
    moonColor: new Color(0, 0, 0),
    nightZenith: new Color(0, 0, 0),
    nightHorizon: new Color(0, 0, 0),
    starRotation: new Matrix3(),
    starIntensity: { value: 0 },
    time: { value: 0 },
    cloudOffset: new Vector2(),
    cloudCover: { value: 0 },
    afterglow: { value: 0 },
    cloudLight: new Color(0, 0, 0),
    cloudAmbient: new Color(0, 0, 0),
    keyDir: new Vector3(0, 1, 0),
    ground: new Color(0, 0, 0),
    cityGlow: new Color(0, 0, 0),
    cityBearing: new Vector2(),
    fillGain: { value: 1 },
    fillWhiten: { value: 0 },
    hdriDayMap: { value: null },
    hdriGoldenMap: { value: null },
    hdriDay: new Vector3(),
    hdriGolden: new Vector3(),
  };
  const noSunDisc = new Color(0, 0, 0);
  function uniforms(env: boolean): Record<string, IUniform> {
    return {
      uRayleigh: { value: rayleigh },
      uMie: { value: mie },
      uSunDir: { value: values.sunDir },
      uSunE: { value: values.sunE },
      uSunDisc: { value: env ? noSunDisc : values.sunDisc },
      uMoonDir: { value: values.moonDir },
      uMoonColor: { value: values.moonColor },
      uNightZenith: { value: values.nightZenith },
      uNightHorizon: { value: values.nightHorizon },
      uStarRot: { value: values.starRotation },
      uStarIntensity: values.starIntensity,
      uTime: values.time,
      uCloudOffset: { value: values.cloudOffset },
      uCloudCover: values.cloudCover,
      uAfterglow: values.afterglow,
      uCloudLight: { value: values.cloudLight },
      uCloudAmbient: { value: values.cloudAmbient },
      uKeyDir: { value: values.keyDir },
      uEnv: { value: env ? 1 : 0 },
      uGround: { value: values.ground },
      uCityGlow: { value: values.cityGlow },
      uCityBearing: { value: values.cityBearing },
      uFillGain: values.fillGain,
      uFillWhiten: values.fillWhiten,
      uHdriDayMap: values.hdriDayMap,
      uHdriGoldenMap: values.hdriGoldenMap,
      uHdriDay: { value: values.hdriDay },
      uHdriGolden: { value: values.hdriGolden },
    };
  }
  function material(env: boolean): ShaderMaterial {
    const defines: Record<string, string> = { SEC_CLOUDS: '' };
    if (quality !== 'low' && !env) defines.SEC_CLOUD_SHADING = '';
    if (env) defines.SEC_ENV = '';
    return new ShaderMaterial({
      name: env ? 'sky-env' : 'sky',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: uniforms(env),
      defines,
      side: BackSide,
      depthWrite: false,
      depthFunc: LessEqualDepth,
      fog: false,
    });
  }
  const geometry = new IcosahedronGeometry(1, quality === 'low' ? 3 : 4);
  const mesh = new Mesh(geometry, material(false));
  mesh.name = 'sky-dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000;
  const envMesh = new Mesh(geometry, material(true));
  envMesh.name = 'sky-dome-env';
  envMesh.frustumCulled = false;
  return {
    mesh,
    envMesh,
    uniforms: values,
    setLut(lut: SkyLut): void {
      fillLutTexture(rayleigh, lut.rayleigh);
      fillLutTexture(mie, lut.mie);
    },
    dispose(): void {
      geometry.dispose();
      mesh.material.dispose();
      envMesh.material.dispose();
      rayleigh.dispose();
      mie.dispose();
    },
  };
}
