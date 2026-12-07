/**
 * Post-processing: multisampled HDR scene pass, optional ambient occlusion on near geometry,
 * bloom, and a final pass with contrast adaptive sharpening, tone mapping, colour grade,
 * vignette and dithering. Every stage
 * can be switched off per quality tier; a disabled pipeline renders the scene directly.
 * Also home of the scene's tone curve, which the sky layer installs for all tiers.
 */
import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  type Camera,
  CineonToneMapping,
  ColorManagement,
  CustomToneMapping,
  DepthTexture,
  FloatType,
  HalfFloatType,
  LinearToneMapping,
  NearestFilter,
  NeutralToneMapping,
  type PerspectiveCamera,
  RawShaderMaterial,
  RGBFormat,
  RGFormat,
  ReinhardToneMapping,
  type Scene,
  ShaderChunk,
  type Texture,
  ShaderMaterial,
  SRGBTransfer,
  type ToneMapping,
  UnsignedInt101111Type,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { isQuality, type Quality } from '../config';
import type { GpuClass } from './autoQuality';

/** Colour grade applied after tone mapping. */
export interface GradeSettings {
  /** White balance, positive is warmer; about -0.2..0.2. */
  warmth: number;
  /** Strength of the S-curve on the encoded image, 0 = none. */
  contrast: number;
  /** 1 = unchanged. */
  saturation: number;
  /** Darkening of the image corners, 0 = none. */
  vignette: number;
}

/** Bloom on the HDR image. */
export interface BloomSettings {
  strength: number;
  radius: number;
  /** Brightness after exposure above which pixels glow. */
  threshold: number;
}

/** Screen-space ambient occlusion from the scene's own depth, for near geometry only. */
export interface AmbientOcclusionSettings {
  /** Search radius in metres. */
  radiusM: number;
  /** 0 = invisible, 1 = full. */
  intensity: number;
  /** Distance from the camera at which the effect has faded out, metres. */
  rangeM: number;
  /** Depth samples per pixel of the half-resolution occlusion pass. */
  samples: number;
}

/** What the post pipeline does on one quality tier. */
export interface PostSettings {
  /** False renders the scene directly, without any pass. */
  enabled: boolean;
  /** MSAA samples of the scene pass; 0 = no antialiasing. Capped by the GPU. */
  msaaSamples: number;
  /**
   * Contrast adaptive sharpening in the final pass, 0 = off, 1 = strongest. It restores the
   * detail that MSAA resolve and texture filtering soften, and backs off on edges that already
   * have contrast, so it does not ring.
   */
  sharpen: number;
  bloom: BloomSettings | null;
  ambientOcclusion: AmbientOcclusionSettings | null;
  grade: GradeSettings;
}

const GRADE: GradeSettings = { warmth: 0.02, contrast: 0.06, saturation: 1.0, vignette: 0.12 };

/**
 * Post-processing per quality tier. The occlusion pass reads the depth of the scene pass, so
 * it sees every material as drawn (waves, cut-out leaves, billboards) and costs no second
 * scene render. three's GTAOPass is not used: it redraws the scene with one normal material,
 * which ignores the vertex shaders of sea, sky and clouds and blackened the sea.
 */
export const POST_TIERS: Record<Quality, PostSettings> = {
  low: {
    enabled: true,
    msaaSamples: 2,
    sharpen: 0.3,
    bloom: null,
    ambientOcclusion: null,
    grade: GRADE,
  },
  medium: {
    enabled: true,
    msaaSamples: 4,
    sharpen: 0.45,
    bloom: { strength: 0.12, radius: 0.55, threshold: 2.2 },
    ambientOcclusion: { radiusM: 1.1, intensity: 0.8, rangeM: 60, samples: 8 },
    grade: GRADE,
  },
  high: {
    enabled: true,
    msaaSamples: 8,
    sharpen: 0.6,
    bloom: { strength: 0.14, radius: 0.6, threshold: 2.2 },
    ambientOcclusion: { radiusM: 1.4, intensity: 0.85, rangeM: 90, samples: 12 },
    grade: GRADE,
  },
};

/** Most MSAA samples an integrated GPU resolves; 8 costs it about 10 ms a frame, 4 about 7. */
export const INTEGRATED_MSAA_MAX = 2;

/**
 * Post settings of a tier on a class of GPU. Discrete and unknown GPUs get the tier as it is;
 * integrated ones a multisample count they can afford.
 */
export function postSettingsFor(quality: Quality, gpu: GpuClass): PostSettings {
  const tier = POST_TIERS[quality];
  if (gpu !== 'integrated' && gpu !== 'software') return tier;
  return { ...tier, msaaSamples: Math.min(tier.msaaSamples, INTEGRATED_MSAA_MAX) };
}

/** Settings for a quality tier name, or the given settings unchanged. */
export function resolvePostSettings(settings: Quality | PostSettings): PostSettings {
  return isQuality(settings) ? POST_TIERS[settings] : settings;
}

/** RGB gains of a white balance shift; green stays 1. */
export function warmthGains(warmth: number): [number, number, number] {
  const w = Math.min(Math.max(warmth, -0.5), 0.5);
  return [1 + w, 1, 1 - w];
}

/**
 * Peak negative lobe of contrast adaptive sharpening (AMD FidelityFX CAS) for a strength 0..1:
 * -1/8 at 0 up to -1/5 at 1; 0 switches the pass off.
 */
export function sharpenPeak(strength: number): number {
  const s = Math.min(Math.max(strength, 0), 1);
  return s <= 0 ? 0 : -1 / (8 + (5 - 8) * s);
}

/**
 * Sharpening strength for a render scale: the tier's own at full size, stronger the more the
 * final pass has to enlarge the image (0.4 more at half size), so an upscaled frame keeps its
 * edges. A tier without sharpening stays without.
 */
export function sharpenForScale(strength: number, renderScale: number): number {
  if (strength <= 0) return 0;
  const enlarge = 1 - Math.min(Math.max(renderScale, 0), 1);
  return Math.min(1, strength + 0.8 * enlarge);
}

/** Bloom threshold in scene units for a threshold given after exposure. */
export function bloomThresholdForExposure(threshold: number, exposure: number): number {
  return threshold / Math.max(exposure, 1e-3);
}

/** Contrast of the tone curve's look: power on the encoded image, 1 = plain AgX. */
export const TONE_LOOK_POWER = 1.3;
/** Saturation of the tone curve's look, 1 = plain AgX. */
export const TONE_LOOK_SATURATION = 1.3;

const CUSTOM_TONE_STUB = 'vec3 CustomToneMapping( vec3 color ) { return color; }';

/**
 * AgX with a mild look: open shadows, a long shoulder that keeps white walls from clipping
 * and highlights that fade to white instead of shifting hue. Constants as in three's AgX.
 */
export const CUSTOM_TONE_GLSL = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  const mat3 secInset = mat3(
    vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
    vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
    vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
  );
  const mat3 secOutset = mat3(
    vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
    vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
    vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
  );
  const float secMinEv = - 12.47393;
  const float secMaxEv = 4.026069;
  color *= toneMappingExposure;
  color = secInset * ( LINEAR_SRGB_TO_LINEAR_REC2020 * color );
  color = log2( max( color, 1e-10 ) );
  color = clamp( ( color - secMinEv ) / ( secMaxEv - secMinEv ), 0.0, 1.0 );
  color = agxDefaultContrastApprox( color );
  color = pow( color, vec3( ${TONE_LOOK_POWER.toFixed(3)} ) );
  float secLuma = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  float secLook = mix( 1.0, ${TONE_LOOK_SATURATION.toFixed(3)}, smoothstep( 0.1, 0.45, secLuma ) );
  color = secLuma + secLook * ( color - secLuma );
  color = secOutset * color;
  color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
  color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
  return clamp( color, 0.0, 1.0 );
}
`;

let toneChunkBackup: string | null = null;

/** True while the scene tone curve is patched into three's shader chunks. */
export function isSceneToneMappingInstalled(): boolean {
  return toneChunkBackup !== null;
}

/**
 * Patch the scene tone curve into three's CustomToneMapping and return the tone mapping to
 * set on the renderer. Call before materials compile; idempotent.
 */
export function installSceneToneMapping(): ToneMapping {
  if (toneChunkBackup === null) {
    const chunk = ShaderChunk.tonemapping_pars_fragment;
    if (!chunk.includes(CUSTOM_TONE_STUB)) return ACESFilmicToneMapping;
    toneChunkBackup = chunk;
    ShaderChunk.tonemapping_pars_fragment = chunk.replace(CUSTOM_TONE_STUB, CUSTOM_TONE_GLSL);
  }
  return CustomToneMapping;
}

/** Restore three's shader chunk; materials compiled meanwhile keep the curve. */
export function uninstallSceneToneMapping(): void {
  if (toneChunkBackup === null) return;
  ShaderChunk.tonemapping_pars_fragment = toneChunkBackup;
  toneChunkBackup = null;
}

const RE_DIRECT =
  'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, ' +
  'geometryClearcoatNormal, material, reflectedLight );';
let lightChunkBackup: string | null = null;

/** lights_fragment_begin with the BRDF of point and spot lights skipped where they add nothing. */
export function skipDarkLights(chunk: string): string {
  const [head, ...loops] = chunk.split('#pragma unroll_loop_start');
  const guard = 'if ( directLight.visible ) {';
  const patched = loops.map((loop) =>
    /(pointLight|spotLight) = /.test(loop) && !loop.includes(guard)
      ? loop.replace(RE_DIRECT, `${guard}\n\t\t\t${RE_DIRECT}\n\t\t}`)
      : loop,
  );
  return [head, ...patched].join('#pragma unroll_loop_start');
}

/**
 * Patch three's light loop so a point or spot light whose colour is zero at a pixel (a street
 * lamp by day, a pixel outside the cone or the range) skips its BRDF. three evaluates it and
 * multiplies by zero; on an integrated GPU the dark lamps cost 2 to 9 ms per frame that way.
 * The image is unchanged. Call before materials compile; idempotent.
 */
export function installDarkLightSkip(): boolean {
  if (lightChunkBackup !== null) return true;
  const chunk = ShaderChunk.lights_fragment_begin;
  const patched = skipDarkLights(chunk);
  if (patched === chunk) return false;
  lightChunkBackup = chunk;
  ShaderChunk.lights_fragment_begin = patched;
  return true;
}

/** Restore three's light loop; materials compiled meanwhile keep the skip. */
export function uninstallDarkLightSkip(): void {
  if (lightChunkBackup === null) return;
  ShaderChunk.lights_fragment_begin = lightChunkBackup;
  lightChunkBackup = null;
}

/** Brightest scene value kept for the passes; the sun disc is above it. */
const MAX_SCENE_VALUE = 96;

const TONE_MAPPING_DEFINES = new Map<ToneMapping, string>([
  [LinearToneMapping, 'LINEAR_TONE_MAPPING'],
  [ReinhardToneMapping, 'REINHARD_TONE_MAPPING'],
  [CineonToneMapping, 'CINEON_TONE_MAPPING'],
  [ACESFilmicToneMapping, 'ACES_FILMIC_TONE_MAPPING'],
  [AgXToneMapping, 'AGX_TONE_MAPPING'],
  [NeutralToneMapping, 'NEUTRAL_TONE_MAPPING'],
  [CustomToneMapping, 'CUSTOM_TONE_MAPPING'],
]);

const FINAL_VERTEX = /* glsl */ `
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
attribute vec3 position;
attribute vec2 uv;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FINAL_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform vec3 uGains;
uniform float uContrast;
uniform float uSaturation;
uniform float uVignette;
uniform float uAspect;
uniform vec2 uTexel;
uniform float uSharpPeak;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;

float secDither(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z) - 0.5;
}

#ifdef SEC_SHARPEN
// The normalized sharpening kernel also works on the complement of compressed radiance:
// 1 - x/(1+x) = 1/(1+x). Each HDR tap needs just a reciprocal after exposure.
vec3 secComplement(vec3 c) { return 1.0 / (1.0 + c); }
vec3 secTap(vec2 uv) { return max(texture2D(tDiffuse, uv).rgb, vec3(0.0)); }
vec3 secSharpen(vec3 centre) {
  float k = toneMappingExposure;
  vec3 c = secComplement(centre * k);
  vec3 n = secComplement(secTap(vUv + vec2(0.0, uTexel.y)) * k);
  vec3 s = secComplement(secTap(vUv - vec2(0.0, uTexel.y)) * k);
  vec3 e = secComplement(secTap(vUv + vec2(uTexel.x, 0.0)) * k);
  vec3 w = secComplement(secTap(vUv - vec2(uTexel.x, 0.0)) * k);
  vec3 lo = min(c, min(min(n, s), min(e, w)));
  vec3 hi = max(c, max(max(n, s), max(e, w)));
  vec3 amp = sqrt(clamp(min(lo, 1.0 - hi) / max(1.0 - lo, vec3(1e-4)), 0.0, 1.0));
  vec3 lobe = amp * uSharpPeak;
  vec3 sharp = (c + lobe * (n + s + e + w)) / (1.0 + 4.0 * lobe);
  sharp = clamp(sharp, lo, hi);
  return (1.0 - sharp) / max(sharp, vec3(1e-3)) / max(k, 1e-3);
}
#endif

void main() {
  gl_FragColor = max(texture2D(tDiffuse, vUv), vec4(0.0));
  #ifdef SEC_SHARPEN
    gl_FragColor.rgb = secSharpen(gl_FragColor.rgb);
  #endif
  #ifdef LINEAR_TONE_MAPPING
    gl_FragColor.rgb = LinearToneMapping(gl_FragColor.rgb);
  #elif defined(REINHARD_TONE_MAPPING)
    gl_FragColor.rgb = ReinhardToneMapping(gl_FragColor.rgb);
  #elif defined(CINEON_TONE_MAPPING)
    gl_FragColor.rgb = CineonToneMapping(gl_FragColor.rgb);
  #elif defined(ACES_FILMIC_TONE_MAPPING)
    gl_FragColor.rgb = ACESFilmicToneMapping(gl_FragColor.rgb);
  #elif defined(AGX_TONE_MAPPING)
    gl_FragColor.rgb = AgXToneMapping(gl_FragColor.rgb);
  #elif defined(NEUTRAL_TONE_MAPPING)
    gl_FragColor.rgb = NeutralToneMapping(gl_FragColor.rgb);
  #elif defined(CUSTOM_TONE_MAPPING)
    gl_FragColor.rgb = CustomToneMapping(gl_FragColor.rgb);
  #endif
  vec2 centred = (vUv - 0.5) * vec2(min(uAspect, 1.8), 1.0);
  float corner = smoothstep(0.35, 1.0, length(centred));
  vec3 colour = clamp(gl_FragColor.rgb * uGains * (1.0 - uVignette * corner), 0.0, 1.0);
  #ifdef SRGB_TRANSFER
    colour = sRGBTransferOETF(vec4(colour, 1.0)).rgb;
  #endif
  colour = mix(colour, colour * colour * (3.0 - 2.0 * colour), uContrast);
  float luma = dot(colour, vec3(0.2126, 0.7152, 0.0722));
  colour = mix(vec3(luma), colour, uSaturation);
  colour += secDither(gl_FragCoord.xy) / 255.0;
  gl_FragColor = vec4(clamp(colour, 0.0, 1.0), 1.0);
}
`;

const COPY_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Both standalone bloom and the AO composite need a finite HDR input. */
const SAFE_HDR = /* glsl */ `
vec4 secSceneColour(sampler2D source, vec2 uv) {
  vec3 colour = texture2D(source, uv).rgb;
  if (any(isnan(colour)) || any(isinf(colour))) colour = vec3(0.0);
  return vec4(clamp(colour, vec3(0.0), vec3(${MAX_SCENE_VALUE.toFixed(1)})), 1.0);
}
`;

const COPY_FRAGMENT = /* glsl */ `
${SAFE_HDR}
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
  gl_FragColor = secSceneColour(tDiffuse, vUv);
}
`;

/** View distance from a depth sample; needs uNearFar and the SEC_REVERSED_DEPTH define. */
const DEPTH_GLSL = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uNearFar;
uniform vec2 uProj;
float secViewZ(vec2 uv) {
  float d = textureLod(tDepth, uv, 0.0).x;
  #ifdef SEC_REVERSED_DEPTH
  return uNearFar.x * uNearFar.y / (d * (uNearFar.y - uNearFar.x) + uNearFar.x);
  #else
  return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x));
  #endif
}
vec3 secViewPos(vec2 uv) {
  float z = secViewZ(uv);
  return vec3((uv * 2.0 - 1.0) * uProj * z, -z);
}
`;

/** Half-resolution occlusion: r = light kept, g = view distance for the depth-aware blur. */
const OCCLUSION_FRAGMENT = /* glsl */ `
${DEPTH_GLSL}
uniform vec2 uTexel;
uniform float uRadius;
uniform float uRange;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  vec3 p = secViewPos(vUv);
  float z = -p.z;
  if (z >= uRange) {
    gl_FragColor = vec4(1.0, z, 0.0, 1.0);
    return;
  }
  vec3 px = secViewPos(vUv + vec2(uTexel.x, 0.0)) - p;
  vec3 nx = p - secViewPos(vUv - vec2(uTexel.x, 0.0));
  vec3 py = secViewPos(vUv + vec2(0.0, uTexel.y)) - p;
  vec3 ny = p - secViewPos(vUv - vec2(0.0, uTexel.y));
  vec3 dx = abs(px.z) < abs(nx.z) ? px : nx;
  vec3 dy = abs(py.z) < abs(ny.z) ? py : ny;
  vec3 n = normalize(cross(dx, dy));
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 radius = min(0.5 * uRadius / (z * uProj), vec2(0.1));
  float occlusion = 0.0;
  for (int i = 0; i < SEC_AO_SAMPLES; i++) {
    float t = (float(i) + 0.5) / float(SEC_AO_SAMPLES);
    float angle = float(i) * 2.3999632 + noise * 6.2831853;
    vec3 v = secViewPos(vUv + vec2(cos(angle), sin(angle)) * sqrt(t) * radius) - p;
    float d2 = dot(v, v);
    float reach = clamp(1.0 - d2 / (uRadius * uRadius), 0.0, 1.0);
    occlusion += max(dot(n, v) * inversesqrt(d2 + 1e-6) - 0.14, 0.0) * reach;
  }
  float kept = 1.0 - uIntensity * occlusion * (5.0 / float(SEC_AO_SAMPLES));
  gl_FragColor = vec4(clamp(kept, 0.0, 1.0), z, 0.0, 1.0);
}
`;

/** Blurs the occlusion along surfaces and multiplies it into the scene, less where it is lit. */
const OCCLUSION_BLEND_FRAGMENT = /* glsl */ `
${DEPTH_GLSL}
${SAFE_HDR}
uniform sampler2D tDiffuse;
uniform sampler2D tOcclusion;
uniform vec2 uOcclusionTexel;
uniform float uRange;
uniform float uExposure;
varying vec2 vUv;
void main() {
  vec4 colour = secSceneColour(tDiffuse, vUv);
  float z = secViewZ(vUv);
  if (z >= uRange) {
    gl_FragColor = colour;
    return;
  }
  float sum = 0.0;
  float weight = 0.0;
  for (int y = 0; y < 4; y++) {
    for (int x = 0; x < 4; x++) {
      vec2 offset = (vec2(float(x), float(y)) - 1.5) * uOcclusionTexel;
      vec2 tap = textureLod(tOcclusion, vUv + offset, 0.0).rg;
      float w = max(1.0 - abs(tap.g - z) / (0.04 * z + 0.04), 0.0) + 1e-3;
      sum += tap.r * w;
      weight += w;
    }
  }
  float fade = 1.0 - smoothstep(0.5 * uRange, uRange, z);
  float lit = smoothstep(0.3, 1.5, dot(colour.rgb, vec3(0.2126, 0.7152, 0.0722)) * uExposure);
  float kept = mix(1.0, sum / weight, fade * (1.0 - 0.5 * lit));
  gl_FragColor = vec4(colour.rgb * kept, colour.a);
}
`;

/** Renders the scene into a multisampled HDR target and hands the result to the composer. */
class ScenePass extends Pass {
  /** Depth of the scene as drawn; null unless requested. */
  readonly depth: DepthTexture | null;
  /**
   * True hands the resolved scene straight to the next pass (see texture) instead of copying
   * it into the composer's buffer: one full-screen pass less where no bloom reads it.
   */
  direct = false;
  private readonly target: WebGLRenderTarget;
  private readonly copy: FullScreenQuad;
  private readonly copyMaterial: ShaderMaterial;

  constructor(
    private readonly scene: Scene,
    private readonly camera: Camera,
    samples: number,
    withDepth: boolean,
  ) {
    super();
    this.depth = withDepth ? new DepthTexture(1, 1, FloatType) : null;
    this.target = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      samples,
      // All tiers depth-test the scene. Only the occlusion pass reads its resolved depth.
      resolveDepthBuffer: withDepth,
      ...(this.depth ? { depthTexture: this.depth } : {}),
    });
    this.target.texture.name = 'post-scene';
    this.copyMaterial = new ShaderMaterial({
      name: 'post-scene-copy',
      uniforms: { tDiffuse: { value: this.target.texture } },
      vertexShader: COPY_VERTEX,
      fragmentShader: COPY_FRAGMENT,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    });
    this.copy = new FullScreenQuad(this.copyMaterial);
  }

  /** The resolved scene image, for a pass that reads it directly. */
  get texture(): Texture {
    return this.target.texture;
  }

  override setSize(width: number, height: number): void {
    this.target.setSize(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)));
  }

  override render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget): void {
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    if (this.direct) return;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.copy.render(renderer);
  }

  override dispose(): void {
    this.target.dispose();
    this.depth?.dispose();
    this.copyMaterial.dispose();
    this.copy.dispose();
  }
}

/** Ambient occlusion from the scene depth: contact shade under and between near objects. */
class OcclusionPass extends Pass {
  private readonly target: WebGLRenderTarget;
  private readonly occlusion: ShaderMaterial;
  private readonly blend: ShaderMaterial;
  private readonly quad: FullScreenQuad;

  constructor(
    sceneTexture: Texture,
    depth: DepthTexture,
    private readonly camera: PerspectiveCamera,
    settings: AmbientOcclusionSettings,
    reversedDepth: boolean,
  ) {
    super();
    this.target = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      // The bilateral blend reads only occlusion and view-space depth.
      format: RGFormat,
      depthBuffer: false,
      magFilter: NearestFilter,
      minFilter: NearestFilter,
    });
    this.target.texture.name = 'post-occlusion';
    const defines: Record<string, string | number> = {
      SEC_AO_SAMPLES: Math.max(1, Math.round(settings.samples)),
    };
    if (reversedDepth) defines.SEC_REVERSED_DEPTH = '';
    const shared = {
      tDepth: { value: depth },
      uNearFar: { value: new Vector2(0.1, 1000) },
      uProj: { value: new Vector2(1, 1) },
      uRange: { value: settings.rangeM },
    };
    this.occlusion = new ShaderMaterial({
      name: 'post-occlusion',
      defines,
      uniforms: {
        ...shared,
        uTexel: { value: new Vector2(1, 1) },
        uRadius: { value: settings.radiusM },
        uIntensity: { value: settings.intensity },
      },
      vertexShader: COPY_VERTEX,
      fragmentShader: OCCLUSION_FRAGMENT,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    });
    this.blend = new ShaderMaterial({
      name: 'post-occlusion-blend',
      defines,
      uniforms: {
        ...shared,
        tDiffuse: { value: sceneTexture },
        tOcclusion: { value: this.target.texture },
        uOcclusionTexel: { value: new Vector2(1, 1) },
        uExposure: { value: 1 },
      },
      vertexShader: COPY_VERTEX,
      fragmentShader: OCCLUSION_BLEND_FRAGMENT,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.occlusion);
  }

  override setSize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width / 2));
    const h = Math.max(1, Math.floor(height / 2));
    this.target.setSize(w, h);
    this.occlusion.uniforms.uTexel.value.set(1 / Math.max(width, 1), 1 / Math.max(height, 1));
    this.blend.uniforms.uOcclusionTexel.value.set(1 / w, 1 / h);
  }

  override render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
  ): void {
    const projection = this.camera.projectionMatrix.elements;
    const uniforms = this.occlusion.uniforms;
    uniforms.uNearFar.value.set(this.camera.near, this.camera.far);
    uniforms.uProj.value.set(1 / projection[0], 1 / projection[5]);
    this.blend.uniforms.uExposure.value = renderer.toneMappingExposure;
    this.quad.material = this.occlusion;
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
    this.quad.material = this.blend;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.target.dispose();
    this.occlusion.dispose();
    this.blend.dispose();
    this.quad.dispose();
  }
}

/** Tone mapping, grade, vignette, output transfer and dithering in one pass. */
class FinalPass extends Pass {
  private readonly material: RawShaderMaterial;
  private readonly quad: FullScreenQuad;
  private toneMapping: ToneMapping | null = null;
  private colorSpace: string | null = null;
  private readonly base: number;
  private readonly sharpPeak: number;
  /** Image to grade instead of the composer's read buffer; null reads the buffer. */
  source: Texture | null = null;

  constructor(
    grade: GradeSettings,
    private readonly sharpen = 0,
  ) {
    super();
    this.base = grade.saturation;
    this.sharpPeak = sharpenPeak(sharpen);
    this.material = new RawShaderMaterial({
      name: 'post-final',
      uniforms: {
        tDiffuse: { value: null },
        toneMappingExposure: { value: 1 },
        uGains: { value: new Vector3(...warmthGains(grade.warmth)) },
        uContrast: { value: grade.contrast },
        uSaturation: { value: grade.saturation },
        uVignette: { value: grade.vignette },
        uAspect: { value: 1 },
        uTexel: { value: new Vector2(1, 1) },
        uSharpPeak: { value: this.sharpPeak },
      },
      vertexShader: FINAL_VERTEX,
      fragmentShader: FINAL_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  override setSize(width: number, height: number): void {
    this.material.uniforms.uAspect.value = width / Math.max(height, 1);
    this.material.uniforms.uTexel.value.set(1 / Math.max(width, 1), 1 / Math.max(height, 1));
  }

  /** Follow the render scale: an enlarged image is sharpened more (sharpenForScale). */
  setRenderScale(renderScale: number): void {
    if (this.sharpPeak >= 0) return;
    const peak = sharpenPeak(sharpenForScale(this.sharpen, renderScale));
    this.material.uniforms.uSharpPeak.value = peak;
  }

  /** Scale the grade saturation: 0 grey, 1 the tier's own. */
  setSaturation(value: number): void {
    this.material.uniforms.uSaturation.value = Math.min(Math.max(value, 0), 1) * this.base;
  }

  override render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
  ): void {
    const uniforms = this.material.uniforms;
    uniforms.tDiffuse.value = this.source ?? readBuffer.texture;
    uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    if (
      this.toneMapping !== renderer.toneMapping ||
      this.colorSpace !== renderer.outputColorSpace
    ) {
      this.toneMapping = renderer.toneMapping;
      this.colorSpace = renderer.outputColorSpace;
      const defines: Record<string, string> = {};
      if (this.sharpPeak < 0) defines.SEC_SHARPEN = '';
      if (ColorManagement.getTransfer(this.colorSpace) === SRGBTransfer) {
        defines.SRGB_TRANSFER = '';
      }
      const toneDefine = TONE_MAPPING_DEFINES.get(this.toneMapping);
      if (toneDefine) defines[toneDefine] = '';
      this.material.defines = defines;
      this.material.needsUpdate = true;
    }
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
    this.quad.dispose();
  }
}

/** The post-processing chain of the main view. */
export interface PostPipeline {
  /** False if the tier renders directly. */
  readonly enabled: boolean;
  readonly settings: PostSettings;
  /** Render one frame; replaces renderer.render(scene, camera). Follows renderer resizes. */
  render(deltaTime?: number): void;
  /** Grade saturation, 0 grey .. 1 unchanged; false on the direct tier. */
  setSaturation(value: number): boolean;
  /**
   * Share of the drawing buffer's edge length the scene and its passes render at, 0..1; the
   * final pass scales the image up to the canvas. False on the direct tier (nothing to scale).
   */
  setRenderScale(scale: number): boolean;
  readonly renderScale: number;
  dispose(): void;
}

/** Size of the scene targets for a drawing buffer and a render scale, whole pixels. */
export function scaledSize(width: number, height: number, scale: number): [number, number] {
  const s = Math.min(Math.max(scale, 0.1), 1);
  return [Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s))];
}

/**
 * Build the post pipeline for a quality tier (or explicit settings). Call render() once per
 * frame instead of renderer.render(scene, camera); dispose and recreate on a quality switch.
 */
export function createPostPipeline(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  settings: Quality | PostSettings,
): PostPipeline {
  const resolved = resolvePostSettings(settings);
  if (!resolved.enabled) {
    return {
      enabled: false,
      settings: resolved,
      render(): void {
        renderer.render(scene, camera);
      },
      setSaturation: () => false,
      setRenderScale: () => false,
      renderScale: 1,
      dispose(): void {},
    };
  }

  const size = renderer.getDrawingBufferSize(new Vector2());
  let renderScale = 1;
  const samples = Math.min(resolved.msaaSamples, renderer.capabilities.maxSamples);
  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, depthBuffer: false }),
  );
  composer.setPixelRatio(1);
  const perspective = (camera as PerspectiveCamera).isPerspectiveCamera
    ? (camera as PerspectiveCamera)
    : null;
  const occlusion = perspective ? resolved.ambientOcclusion : null;
  const scenePass = new ScenePass(scene, camera, samples, occlusion !== null);
  composer.addPass(scenePass);
  if (occlusion && perspective && scenePass.depth) {
    const reversed = renderer.capabilities.reversedDepthBuffer === true;
    scenePass.direct = true;
    scenePass.needsSwap = false;
    composer.addPass(
      new OcclusionPass(scenePass.texture, scenePass.depth, perspective, occlusion, reversed),
    );
  }
  let bloom: UnrealBloomPass | null = null;
  if (resolved.bloom) {
    bloom = new UnrealBloomPass(
      size.clone(),
      resolved.bloom.strength,
      resolved.bloom.radius,
      resolved.bloom.threshold,
    );
    if (renderer.extensions.has('EXT_color_buffer_float')) {
      // The extraction and blur stages only sample positive RGB radiance. Horizontal mip
      // zero also holds the final composite, whose alpha is added back into the scene.
      for (const target of [
        bloom.renderTargetBright,
        ...bloom.renderTargetsVertical,
        ...bloom.renderTargetsHorizontal.slice(1),
      ]) {
        target.texture.format = RGBFormat;
        target.texture.type = UnsignedInt101111Type;
      }
    }
    composer.addPass(bloom);
  }
  const final = new FinalPass(resolved.grade, resolved.sharpen);
  if (composer.passes.length === 1) {
    // Nothing between the scene and the final pass (the low tier): skip the copy. Its clamp
    // only protects the bloom; the final pass clamps after tone mapping anyway.
    scenePass.direct = true;
    scenePass.needsSwap = false;
    final.source = scenePass.texture;
  }
  composer.addPass(final);

  const current = new Vector2();
  /** True after a scale change until the targets have the new size. */
  let resized = false;
  return {
    enabled: true,
    settings: resolved,
    get renderScale(): number {
      return renderScale;
    },
    setRenderScale(scale: number): boolean {
      const next = Math.min(Math.max(scale, 0.1), 1);
      resized ||= next !== renderScale;
      renderScale = next;
      final.setRenderScale(next);
      return true;
    },
    render(deltaTime?: number): void {
      renderer.getDrawingBufferSize(current);
      if (current.x !== size.x || current.y !== size.y || resized) {
        size.copy(current);
        resized = false;
        composer.setSize(...scaledSize(size.x, size.y, renderScale));
      }
      if (bloom && resolved.bloom) {
        bloom.threshold = bloomThresholdForExposure(
          resolved.bloom.threshold,
          renderer.toneMappingExposure,
        );
      }
      const autoReset = renderer.info.autoReset;
      renderer.info.autoReset = false;
      renderer.info.reset();
      try {
        composer.render(deltaTime);
      } finally {
        renderer.info.autoReset = autoReset;
      }
    },
    setSaturation(value: number): boolean {
      final.setSaturation(value);
      return true;
    },
    dispose(): void {
      for (const pass of composer.passes) pass.dispose();
      composer.dispose();
    },
  };
}
