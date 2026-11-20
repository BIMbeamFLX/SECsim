/**
 * Post-processing: multisampled HDR scene pass, optional ambient occlusion, bloom, and a final
 * pass with tone mapping, colour grade, vignette and dithering. Every stage can be switched
 * off per quality tier; a disabled pipeline renders the scene directly.
 */
import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  type Camera,
  CineonToneMapping,
  ColorManagement,
  CustomToneMapping,
  HalfFloatType,
  LinearToneMapping,
  NeutralToneMapping,
  RawShaderMaterial,
  ReinhardToneMapping,
  type Scene,
  ShaderMaterial,
  SRGBTransfer,
  type ToneMapping,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { isQuality, type Quality } from '../config';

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

/** Screen-space ambient occlusion (GTAO). */
export interface AmbientOcclusionSettings {
  /** Search radius in metres. */
  radiusM: number;
  /** 0 = invisible, 1 = full. */
  intensity: number;
}

/** What the post pipeline does on one quality tier. */
export interface PostSettings {
  /** False renders the scene directly, without any pass. */
  enabled: boolean;
  /** MSAA samples of the scene pass; 0 = no antialiasing. */
  msaaSamples: number;
  bloom: BloomSettings | null;
  ambientOcclusion: AmbientOcclusionSettings | null;
  grade: GradeSettings;
}

const GRADE: GradeSettings = { warmth: 0.035, contrast: 0.1, saturation: 1.04, vignette: 0.12 };

/**
 * Post-processing per quality tier. Ambient occlusion is off on every tier: its normal pass
 * overrides the custom materials (sea, foliage, cloud billboards), which darkens the sea and
 * greys distant slopes, and it renders the whole scene a second time.
 */
export const POST_TIERS: Record<Quality, PostSettings> = {
  low: { enabled: false, msaaSamples: 0, bloom: null, ambientOcclusion: null, grade: GRADE },
  medium: {
    enabled: true,
    msaaSamples: 4,
    bloom: { strength: 0.16, radius: 0.55, threshold: 1.25 },
    ambientOcclusion: null,
    grade: GRADE,
  },
  high: {
    enabled: true,
    msaaSamples: 4,
    bloom: { strength: 0.18, radius: 0.6, threshold: 1.25 },
    ambientOcclusion: null,
    grade: GRADE,
  },
};

/** Settings for a quality tier name, or the given settings unchanged. */
export function resolvePostSettings(settings: Quality | PostSettings): PostSettings {
  return isQuality(settings) ? POST_TIERS[settings] : settings;
}

/** RGB gains of a white balance shift; green stays 1. */
export function warmthGains(warmth: number): [number, number, number] {
  const w = Math.min(Math.max(warmth, -0.5), 0.5);
  return [1 + w, 1, 1 - w];
}

/** Bloom threshold in scene units for a threshold given after exposure. */
export function bloomThresholdForExposure(threshold: number, exposure: number): number {
  return threshold / Math.max(exposure, 1e-3);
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
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;

float secDither(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z) - 0.5;
}

void main() {
  gl_FragColor = texture2D(tDiffuse, vUv);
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

/** Copies the scene and removes NaN, negative and extreme values that would poison the bloom. */
const COPY_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
  vec3 colour = texture2D(tDiffuse, vUv).rgb;
  if (any(isnan(colour)) || any(isinf(colour))) colour = vec3(0.0);
  gl_FragColor = vec4(min(vec3(${MAX_SCENE_VALUE.toFixed(1)}), max(vec3(0.0), colour)), 1.0);
}
`;

/** Renders the scene into a multisampled HDR target and hands the result to the composer. */
class ScenePass extends Pass {
  private readonly target: WebGLRenderTarget;
  private readonly copy: FullScreenQuad;
  private readonly copyMaterial: ShaderMaterial;

  constructor(
    private readonly scene: Scene,
    private readonly camera: Camera,
    samples: number,
  ) {
    super();
    this.target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples });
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

  override setSize(width: number, height: number): void {
    this.target.setSize(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)));
  }

  override render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget): void {
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.copy.render(renderer);
  }

  override dispose(): void {
    this.target.dispose();
    this.copyMaterial.dispose();
    this.copy.dispose();
  }
}

/** Tone mapping, grade, vignette, output transfer and dithering in one pass. */
class FinalPass extends Pass {
  private readonly material: RawShaderMaterial;
  private readonly quad: FullScreenQuad;
  private toneMapping: ToneMapping | null = null;
  private colorSpace: string | null = null;

  constructor(grade: GradeSettings) {
    super();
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
  }

  override render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
  ): void {
    const uniforms = this.material.uniforms;
    uniforms.tDiffuse.value = readBuffer.texture;
    uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    if (
      this.toneMapping !== renderer.toneMapping ||
      this.colorSpace !== renderer.outputColorSpace
    ) {
      this.toneMapping = renderer.toneMapping;
      this.colorSpace = renderer.outputColorSpace;
      const defines: Record<string, string> = {};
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
  dispose(): void;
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
      dispose(): void {},
    };
  }

  const size = renderer.getDrawingBufferSize(new Vector2());
  const samples = Math.min(resolved.msaaSamples, renderer.capabilities.maxSamples);
  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, depthBuffer: false }),
  );
  composer.setPixelRatio(1);
  composer.addPass(new ScenePass(scene, camera, samples));
  if (resolved.ambientOcclusion) {
    const ao = new GTAOPass(scene, camera, size.x, size.y);
    ao.updateGtaoMaterial({
      radius: resolved.ambientOcclusion.radiusM,
      distanceExponent: 1,
      thickness: 1,
      scale: 1,
      samples: 12,
      screenSpaceRadius: false,
    });
    ao.blendIntensity = resolved.ambientOcclusion.intensity;
    composer.addPass(ao);
  }
  let bloom: UnrealBloomPass | null = null;
  if (resolved.bloom) {
    bloom = new UnrealBloomPass(
      size.clone(),
      resolved.bloom.strength,
      resolved.bloom.radius,
      resolved.bloom.threshold,
    );
    composer.addPass(bloom);
  }
  composer.addPass(new FinalPass(resolved.grade));

  const current = new Vector2();
  return {
    enabled: true,
    settings: resolved,
    render(deltaTime?: number): void {
      renderer.getDrawingBufferSize(current);
      if (current.x !== size.x || current.y !== size.y) {
        size.copy(current);
        composer.setSize(size.x, size.y);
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
    dispose(): void {
      for (const pass of composer.passes) pass.dispose();
      composer.dispose();
    },
  };
}
