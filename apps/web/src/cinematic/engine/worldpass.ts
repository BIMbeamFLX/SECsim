/**
 * The comic look of the world shots (INTRO.md section 6.6) as a pass of its own inside the
 * intro: once the game has drawn a frame to the canvas, the frame is copied into a texture and
 * drawn back as a comic panel. Ink from luminance edges, the light in cel bands of the scene's
 * own colours, halftone dots in the shadows, paper grain, and for Madeira a warm, vivid grade
 * that lifts the haze (jury 2026-11-22: the island read as a grey photo with a paper rim).
 * render/post.ts stays untouched: the pass wraps the game renderer's draw to the canvas only
 * while a comic world shot runs and unwraps at the handover, so the game renders exactly as
 * with ?intro=0 afterwards. The grade maths at the top is pure, mirrored by the tests.
 */
import {
  type Camera,
  FramebufferTexture,
  Mesh,
  type Object3D,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { DOT_CELL_PX, DOT_MAX_R, PALETTES } from './comic';
import type { PaletteId } from './types';

/** Rec. 709 luma weights. */
const LUMA: readonly [number, number, number] = [0.2126, 0.7152, 0.0722];

/** How much warmth and vividness each palette adds to the world (0 none, 1 full Madeira). */
export const WORLD_WARMTH: Readonly<Partial<Record<PaletteId, number>>> = {
  flight: 0.45,
  madeira: 1,
};

/**
 * Strength of the grade at warmth 1: saturation gain, warm tint, haze lift, contrast, and the
 * floor the shadows are lifted to (a comic prints a dark road grey, not black).
 */
export const WORLD_GRADE = {
  vivid: 0.3,
  tint: [1.08, 1, 0.86],
  haze: 0.03,
  contrast: 0.18,
  floor: 0.012,
};

/**
 * The warm comic grade of one display-linear colour (mirror of the shader): more saturation,
 * a warm tint, the haze lifted off and a little contrast, scaled by warmth 0..1.
 */
export function worldGrade(
  rgb: readonly [number, number, number],
  warmth: number,
): [number, number, number] {
  const w = Math.min(Math.max(warmth, 0), 1);
  const l = rgb[0] * LUMA[0] + rgb[1] * LUMA[1] + rgb[2] * LUMA[2];
  const gain = 1 + WORLD_GRADE.vivid * w;
  // The warm tint goes on greys and haze; strong colours (the orange suitcase) keep their hue.
  const max = Math.max(...rgb);
  const sat = max > 1e-4 ? (max - Math.min(...rgb)) / max : 0;
  const s = Math.min(Math.max((sat - 0.25) / 0.35, 0), 1);
  const tintW = w * (1 - s * s * (3 - 2 * s));
  return rgb.map((v, i) => {
    const vivid = l + (v - l) * gain;
    const tinted = vivid * (1 + (WORLD_GRADE.tint[i] - 1) * tintW);
    const lifted = (tinted - WORLD_GRADE.haze * w) * (1 + WORLD_GRADE.contrast * w);
    const floored = lifted * (1 - WORLD_GRADE.floor * w * 3) + WORLD_GRADE.floor * w;
    return Math.min(Math.max(floored, 0), 1);
  }) as [number, number, number];
}

/** Light levels the world snaps to (cel steps): four, five on the high tier. */
export const WORLD_LEVELS: Readonly<Record<3 | 4, number>> = { 3: 4, 4: 5 };
/** Below this perceptual lightness the shadows get halftone dots. */
export const WORLD_SHADOW = 0.3;
/** How dark the dots print (0 none, 1 solid ink). */
export const WORLD_DOT_INK = 0.5;
/** Ink lines start at this edge strength (Sobel of the picture's lightness) and are full here. */
export const WORLD_INK_EDGE: readonly [number, number] = [0.24, 0.5];
/** Display-linear colour of the island's sea haze, lifted off a telephoto view (s15). */
export const WORLD_HAZE: readonly [number, number, number] = [0.42, 0.52, 0.6];
/** White balance that turns the lifted haze's blue back to afternoon warmth (at full lift). */
export const WORLD_HAZE_BALANCE: readonly [number, number, number] = [1.3, 1, 0.74];

/**
 * Lift a share of the sea haze off a display-linear colour (mirror of the shader): the haze
 * colour is taken out and the rest stretched back, so a town 3 km away keeps its colours.
 */
export function dehaze(
  rgb: readonly [number, number, number],
  amount: number,
): [number, number, number] {
  const k = Math.min(Math.max(amount, 0), 0.9);
  const balance = Math.min(k * 2.4, 1);
  return rgb.map((v, i) => {
    const lifted = (v - k * WORLD_HAZE[i]) / (1 - k);
    const warm = lifted * (1 + (WORLD_HAZE_BALANCE[i] - 1) * balance);
    return Math.min(Math.max(warm, 0), 1);
  }) as [number, number, number];
}

/**
 * Cel step of a perceptual lightness (mirror of the shader): it snaps to `levels` steps with a
 * soft riser between them, so a colour keeps its hue and only its light is printed in steps.
 */
export function worldStep(lp: number, levels: number): number {
  const q = Math.min(Math.max(lp, 0), 1) * levels;
  const k = Math.floor(q);
  const f = q - k;
  const t = Math.min(Math.max((f - 0.3) / 0.4, 0), 1);
  const soft = t * t * (3 - 2 * t);
  return Math.min(Math.max((k + soft) / levels, 0), 1);
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tFrame;
uniform vec2 uTexel;
uniform float uPx;
uniform float uComic;
uniform float uWarm;
uniform float uLevels;
uniform vec3 uInk;
uniform float uGrain;
uniform vec3 uTint;
uniform vec4 uGrade;
uniform float uDehaze;
varying vec2 vUv;

const vec3 LUMA = vec3(${LUMA.join(', ')});

vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

vec3 frameColour(vec2 uv) {
  return toLinear(texture2D(tFrame, uv).rgb);
}

float lightOf(vec3 c) {
  return pow(clamp(dot(c, LUMA), 0.0, 1.0), 1.0 / 2.2);
}

vec3 grade(vec3 c) {
  c = (c - uDehaze * vec3(${WORLD_HAZE.join(', ')})) / (1.0 - uDehaze);
  float balance = clamp(uDehaze * 2.4, 0.0, 1.0);
  c = clamp(c * mix(vec3(1.0), vec3(${WORLD_HAZE_BALANCE.join(', ')}), balance), 0.0, 1.0);
  float l = dot(c, LUMA);
  vec3 vivid = vec3(l) + (c - vec3(l)) * (1.0 + uGrade.x * uWarm);
  float top = max(c.r, max(c.g, c.b));
  float sat = top > 1e-4 ? (top - min(c.r, min(c.g, c.b))) / top : 0.0;
  float tintW = uWarm * (1.0 - smoothstep(0.25, 0.6, sat));
  vec3 tinted = vivid * (vec3(1.0) + (uTint - vec3(1.0)) * tintW);
  vec3 lifted = clamp((tinted - uGrade.y * uWarm) * (1.0 + uGrade.z * uWarm), 0.0, 1.0);
  return lifted * (1.0 - uGrade.w * uWarm * 3.0) + uGrade.w * uWarm;
}

// Bitcoin orange (the suitcase, the scooter): it keeps its own colour through the pass.
float orange(vec3 c) {
  float maxc = max(c.r, max(c.g, c.b));
  if (maxc <= 1e-4 || c.r < c.g || c.g < c.b) return 0.0;
  float chroma = (maxc - min(c.r, min(c.g, c.b))) / maxc;
  float ratio = c.g / c.r;
  return smoothstep(0.62, 0.85, chroma) * smoothstep(0.06, 0.16, ratio)
    * (1.0 - smoothstep(0.6, 0.8, ratio));
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec3 plain = frameColour(vUv);
  vec3 c = grade(plain);
  float l = dot(c, LUMA);
  float lp = lightOf(c);

  // Cel steps of the light; the colour keeps its own hue (Madeira stays Madeira).
  float q = lp * uLevels;
  float k = floor(q);
  float soft = smoothstep(0.3, 0.7, q - k);
  float lq = clamp((k + soft) / uLevels, 0.0, 1.0);
  float target = pow(lq, 2.2);
  vec3 comic = clamp(c * (target / max(l, 0.002)), 0.0, 1.0);
  // Halftone dots of ink in the shadows, printed: they never move with the camera.
  float dark = clamp((${WORLD_SHADOW.toFixed(2)} - lp) / ${WORLD_SHADOW.toFixed(2)}, 0.0, 1.0);
  float cell = ${DOT_CELL_PX.toFixed(1)} * uPx;
  vec2 rot = vec2(px.x - px.y, px.x + px.y) * 0.70710678 / cell;
  vec2 f = rot - floor(rot + 0.5);
  float r = ${DOT_MAX_R.toFixed(2)} * sqrt(dark);
  float aa = 1.2 / cell;
  float inDot = dark > 0.0 ? 1.0 - smoothstep(r - aa, r + aa, length(f)) : 0.0;
  comic = mix(comic, uInk, inDot * ${WORLD_DOT_INK.toFixed(2)});
  comic = mix(comic, plain, orange(plain) * 0.85);

  // Ink: edges of the picture's own lightness, sampled 2 px wide so fine texture (cobbles,
  // leaves) stays quiet and silhouettes get the line.
  float w = 2.0 * max(1.0, uPx);
  vec2 dx = vec2(uTexel.x * w, 0.0);
  vec2 dy = vec2(0.0, uTexel.y * w);
  float tl = lightOf(frameColour(vUv - dx + dy));
  float tc = lightOf(frameColour(vUv + dy));
  float tr = lightOf(frameColour(vUv + dx + dy));
  float ml = lightOf(frameColour(vUv - dx));
  float mr = lightOf(frameColour(vUv + dx));
  float bl = lightOf(frameColour(vUv - dx - dy));
  float bc = lightOf(frameColour(vUv - dy));
  float br = lightOf(frameColour(vUv + dx - dy));
  float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
  float gy = (tl + 2.0 * tc + tr) - (bl + 2.0 * bc + br);
  float edge = length(vec2(gx, gy));
  float ink = smoothstep(
    ${WORLD_INK_EDGE[0].toFixed(2)}, ${WORLD_INK_EDGE[1].toFixed(2)}, edge
  ) * 0.85;
  comic = mix(comic, uInk, ink);

  // Paper grain, printed: it never moves.
  float grain = (hash(floor(px)) - 0.5) * 0.06;
  comic *= 1.0 + grain * uGrain * 2.0;

  gl_FragColor = vec4(mix(plain, comic, uComic), 1.0);
  #include <colorspace_fragment>
}`;

/** The comic pass of the world stage. */
export interface WorldPass {
  /**
   * Strength 0..1, palette and the share of sea haze to lift (0..0.9) of the coming frames; an
   * amount of 0 takes the pass off the frame.
   */
  set(amount: number, palette: PaletteId, haze?: number): void;
  /** Link the pass's program without blocking (before the first world shot). */
  compile(): Promise<void>;
  /** True after the pass drew the last frame. */
  readonly drew: boolean;
  /** Unwrap the renderer and free the pass (the handover). */
  dispose(): void;
}

/** Options of createWorldPass. */
export interface WorldPassOptions {
  /** Four tone steps (high tier) instead of three. */
  steps: 3 | 4;
}

/**
 * Create the world pass on the game renderer. While its amount is above 0, every draw of a
 * scene to the canvas is followed by the comic redraw of that canvas.
 */
export function createWorldPass(renderer: WebGLRenderer, options: WorldPassOptions): WorldPass {
  const original = renderer.render;
  let texture = new FramebufferTexture(1, 1);
  const material = new ShaderMaterial({
    name: 'cinematic-world-comic',
    uniforms: {
      tFrame: { value: texture },
      uTexel: { value: new Vector2(1, 1) },
      uPx: { value: 1 },
      uComic: { value: 1 },
      uWarm: { value: 1 },
      uLevels: { value: WORLD_LEVELS[options.steps] },
      uInk: { value: new Vector3() },
      uGrain: { value: 0.2 },
      uTint: { value: new Vector3(...WORLD_GRADE.tint) },
      uGrade: {
        value: new Vector4(
          WORLD_GRADE.vivid,
          WORLD_GRADE.haze,
          WORLD_GRADE.contrast,
          WORLD_GRADE.floor,
        ),
      },
      uDehaze: { value: 0 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new Vector2();
  let amount = 0;
  let palette: PaletteId | null = null;
  let inside = false;
  let drew = false;
  let disposed = false;

  function preparePalette(id: PaletteId): void {
    if (palette === id) return;
    palette = id;
    const u = material.uniforms;
    const ink = PALETTES[id].ink;
    (u.uInk.value as Vector3).set(
      ((ink >> 16) & 255) / 255,
      ((ink >> 8) & 255) / 255,
      (ink & 255) / 255,
    );
    u.uGrain.value = PALETTES[id].grain;
    u.uWarm.value = WORLD_WARMTH[id] ?? 0;
  }

  /** Redraw the canvas through the comic look. */
  function redraw(): void {
    renderer.getDrawingBufferSize(size);
    if (size.x < 2 || size.y < 2) return;
    if (texture.image.width !== size.x || texture.image.height !== size.y) {
      texture.dispose();
      texture = new FramebufferTexture(size.x, size.y);
      material.uniforms.tFrame.value = texture;
    }
    renderer.copyFramebufferToTexture(texture);
    const u = material.uniforms;
    (u.uTexel.value as Vector2).set(1 / size.x, 1 / size.y);
    u.uPx.value = Math.max(size.y / 720, 0.75);
    u.uComic.value = amount;
    const autoClear = renderer.autoClear;
    const ratio = renderer.getPixelRatio();
    renderer.autoClear = false;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, size.x / ratio, size.y / ratio);
    original.call(renderer, scene, camera);
    renderer.autoClear = autoClear;
    drew = true;
  }

  const wrapped = (target: Object3D, eye: Camera): void => {
    original.call(renderer, target, eye);
    if (inside || amount <= 0 || renderer.getRenderTarget() !== null) return;
    inside = true;
    try {
      redraw();
    } finally {
      inside = false;
    }
  };
  renderer.render = wrapped;

  return {
    get drew(): boolean {
      return drew;
    },
    set(value: number, id: PaletteId, haze = 0): void {
      amount = disposed ? 0 : Math.min(Math.max(value, 0), 1);
      if (amount > 0) preparePalette(id);
      else drew = false;
      material.uniforms.uDehaze.value = Math.min(Math.max(haze, 0), 0.9) * amount;
    },
    async compile(): Promise<void> {
      preparePalette('madeira');
      await renderer.compileAsync(scene, camera).catch(() => undefined);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      amount = 0;
      // Only unwrap what is still ours (another wrapper may sit on top).
      if (renderer.render === wrapped) renderer.render = original;
      texture.dispose();
      material.dispose();
      quad.geometry.dispose();
    },
  };
}
