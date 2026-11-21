/**
 * Grey-to-colour grade of the studio stage: the set renders into an HDR target, a full-screen
 * pass desaturates it, optionally keeps warm orange (the phone in act 1), then tone maps.
 */
import {
  HalfFloatType,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Rec. 709 luma weights, as in render/post.ts. */
const LUMA: [number, number, number] = [0.2126, 0.7152, 0.0722];

/** Smooth Hermite step, as in GLSL. */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

/** How strongly a linear RGB colour counts as warm orange, 0..1 (mirrors the shader). */
export function orangeWeight(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  if (max <= 1e-4 || r < g || g < b) return 0;
  const chroma = (max - Math.min(r, g, b)) / max;
  const ratio = g / r;
  return (
    smoothstep(0.7, 0.9, chroma) *
    smoothstep(0.08, 0.18, ratio) *
    (1 - smoothstep(0.6, 0.8, ratio))
  );
}

/** Saturation actually applied to a colour: the frame's, or more for orange when keep is 1. */
export function keyedSaturation(
  r: number,
  g: number,
  b: number,
  saturation: number,
  keep: number,
): number {
  return Math.max(saturation, keep * orangeWeight(r, g, b));
}

/** Desaturate a linear RGB colour like the shader does. */
export function gradeColour(
  rgb: readonly [number, number, number],
  saturation: number,
  keep = 0,
): [number, number, number] {
  const [r, g, b] = rgb;
  const luma = r * LUMA[0] + g * LUMA[1] + b * LUMA[2];
  const s = keyedSaturation(r, g, b, saturation, keep);
  return [luma + (r - luma) * s, luma + (g - luma) * s, luma + (b - luma) * s];
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uSaturation;
uniform float uKeep;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float luma = dot(c, vec3(${LUMA.join(', ')}));
  float maxc = max(c.r, max(c.g, c.b));
  float orange = 0.0;
  if (maxc > 1e-4 && c.r >= c.g && c.g >= c.b) {
    float chroma = (maxc - min(c.r, min(c.g, c.b))) / maxc;
    float ratio = c.g / c.r;
    orange = smoothstep(0.7, 0.9, chroma) * smoothstep(0.08, 0.18, ratio)
      * (1.0 - smoothstep(0.6, 0.8, ratio));
  }
  float s = max(uSaturation, uKeep * orange);
  gl_FragColor = vec4(mix(vec3(luma), c, s), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Render pass of the studio stage with a saturation control. */
export interface StudioGrade {
  render(scene: Scene, camera: PerspectiveCamera, saturation: number, keepOrange: boolean): void;
  /** Link the programs of a scene for this pass's target, so its first frame does not stall. */
  compile(scene: Scene, camera: PerspectiveCamera): Promise<void>;
  dispose(): void;
}

/** Create the grade for a renderer; msaa is the sample count of the scene target. */
export function createStudioGrade(renderer: WebGLRenderer, msaa: number): StudioGrade {
  const size = renderer.getDrawingBufferSize(new Vector2());
  const target = new WebGLRenderTarget(size.x, size.y, {
    type: HalfFloatType,
    samples: Math.min(msaa, renderer.capabilities.maxSamples),
  });
  const material = new ShaderMaterial({
    name: 'cinematic-grade',
    uniforms: {
      tDiffuse: { value: target.texture },
      uSaturation: { value: 1 },
      uKeep: { value: 0 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(material);
  const current = new Vector2();
  return {
    render(scene, camera, saturation, keepOrange): void {
      renderer.getDrawingBufferSize(current);
      if (current.x !== target.width || current.y !== target.height) {
        target.setSize(current.x, current.y);
      }
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      material.uniforms.uSaturation.value = saturation;
      material.uniforms.uKeep.value = keepOrange ? 1 : 0;
      quad.render(renderer);
    },
    async compile(scene, camera): Promise<void> {
      const previous = renderer.getRenderTarget();
      let pending: Promise<unknown>;
      try {
        renderer.setRenderTarget(target);
        pending = renderer.compileAsync(scene, camera);
      } finally {
        renderer.setRenderTarget(previous);
      }
      await pending;
    },
    dispose(): void {
      target.dispose();
      material.dispose();
      quad.dispose();
    },
  };
}
