/**
 * Passes of the studio stage (INTRO.md section 6.1): the set renders into an HDR target with a
 * depth texture. The comic pass of the grey office draws thin ink lines from depth
 * (silhouettes and creases, the normals rebuilt from depth) and from luminance, maps the light
 * to a soft grey wash of the palette with only a hint of cel bands, prints faint halftone dots
 * in the deepest shadows and lays paper under it; orange can stay in colour while the rest is
 * grey (keepOrange). COMIC_STYLE holds the strengths: the look is deliberately light, so faces,
 * props and words read cleanly (Felix 2026-11-26: "the comic filter is too much"). Every shot
 * after the office draws through the plain pass instead: one texture read, tone mapping, no
 * filter. The drain carries one into the other inside a shot (the bridge out of the office).
 * Low tier: no depth texture, luminance edges only. The pure functions at the top mirror the
 * shader maths for the tests.
 */
import {
  Color,
  DepthTexture,
  HalfFloatType,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CUSTOM_TONE_GLSL } from '../../render/post';
import { orangeWeight } from './grade';
import type { PaletteId } from './types';

/** Rec. 709 luma weights, as in grade.ts. */
const LUMA: readonly [number, number, number] = [0.2126, 0.7152, 0.0722];

/** Colours of one act, sRGB hex. */
export interface ComicPalette {
  /** Paper under everything and the lightest band. */
  paper: number;
  /** Ink of lines and the deepest dots. */
  ink: number;
  /** Tones from light to dark; 4 steps use all three, 3 steps the mid and the dark one. */
  tones: readonly [number, number, number];
  /** Halftone only in the darkest band: a faint accent, never a screen over the frame. */
  halftone: 'shadows';
  /** Strength of the paper grain, 0..1. */
  grain: number;
}

/** Palettes per act (INTRO.md section 6.2). */
export const PALETTES: Readonly<Record<PaletteId, ComicPalette>> = {
  card: { paper: 0x141414, ink: 0x000000, tones: [0x2a2a2a, 0x202020, 0x181818],
    halftone: 'shadows', grain: 0.5 },
  noir: { paper: 0xefebe3, ink: 0x141414, tones: [0xb9b6af, 0x85827c, 0x4a4844],
    halftone: 'shadows', grain: 0.35 },
  pack: { paper: 0xefebe3, ink: 0x141414, tones: [0xb9b6af, 0x85827c, 0x4a4844],
    halftone: 'shadows', grain: 0.35 },
  gate: { paper: 0xe9edf0, ink: 0x161a1e, tones: [0xb3bcc4, 0x7d8a96, 0x4e5d6c],
    halftone: 'shadows', grain: 0.3 },
  zine: { paper: 0xf2efe6, ink: 0x1a1a1a, tones: [0xc8c4ba, 0x8c8880, 0x4c4a46],
    halftone: 'shadows', grain: 0.45 },
  flight: { paper: 0xf4f1ea, ink: 0x141414, tones: [0xc9c4b8, 0x8f897d, 0x4f4a42],
    halftone: 'shadows', grain: 0.25 },
  madeira: { paper: 0xfff6e5, ink: 0x161210, tones: [0xd8cdb8, 0x9c8f78, 0x5a4e3e],
    halftone: 'shadows', grain: 0.2 },
};

/**
 * Strengths of the comic look, each 0..1 of the heavy v2 look (2026-11-22: all 1, halftone in
 * two bands): how dark the ink lines print, how much of the cel bands shows over the smooth
 * wash, how dark the shadow dots print, and how much paper grain. Light on purpose.
 */
export const COMIC_STYLE: ComicStyle = { ink: 0.7, cel: 0.25, dots: 0.25, grain: 0.4 };

/** The same look at full strength, for comparison in tests. */
export const HEAVY_STYLE: ComicStyle = { ink: 1, cel: 1, dots: 1, grain: 1 };

/** Strengths of one comic look. */
export interface ComicStyle {
  readonly ink: number;
  readonly cel: number;
  readonly dots: number;
  readonly grain: number;
}

/**
 * Width of the front of the drain, in shares of the distance to the farthest corner: a thin
 * line, so the colour comes in behind a clear edge and not as a soft blob.
 */
export const DRAIN_EDGE = 0.018;

/** How far the front wobbles in and out (same unit): an edge of wet ink, not a ruler line. */
export const DRAIN_WOBBLE = 0.03;

/**
 * Tone curve of the real look: the game's own scene curve (render/post.ts), under another name
 * so it never collides with the copy the game patches into three's shader chunk.
 */
const SCENE_TONE_GLSL = CUSTOM_TONE_GLSL.replace('CustomToneMapping', 'secSceneTone');

/**
 * Exposure gain of the real look on the studio stage: the sets are lit for ACES at their own
 * exposure; the game's curve is darker in the mids, this brings them to the same level.
 */
export const REAL_GAIN = 1.9;

/** Brightest the warm rim on the front of the drain gets (added light, 0..1): no flash. */
export const DRAIN_RIM = 0.15;

/**
 * Share of the comic left at a pixel while it drains into the real look (mirror of the
 * shader): `d` is the pixel's distance from the centre in shares of the farthest corner. The
 * front moves outwards with the progress (the shader also wobbles it by up to DRAIN_WOBBLE);
 * under reduced motion (radial false) the whole picture fades at once. 1 everywhere at
 * progress 0, 0 everywhere at progress 1.
 */
export function drainMask(d: number, progress: number, radial = true): number {
  const p = Math.min(Math.max(progress, 0), 1);
  if (p <= 0) return 1;
  if (!radial) return 1 - p;
  const r = p * (1 + DRAIN_EDGE + DRAIN_WOBBLE);
  const t = Math.min(Math.max((d - (r - DRAIN_EDGE)) / DRAIN_EDGE, 0), 1);
  return t * t * (3 - 2 * t);
}

/** Bitcoin orange, the only colour of act 1. */
export const BITCOIN_ORANGE = 0xf7931a;

/** Band thresholds on perceptual lightness (0 dark, 1 light) for 3 and 4 steps. */
export const BAND_EDGES: Readonly<Record<3 | 4, readonly number[]>> = {
  3: [0.2, 0.44],
  4: [0.16, 0.32, 0.52],
};

/** Halftone cell in pixels at 720 lines; dots never move with the camera. */
export const DOT_CELL_PX = 6;
/** Largest dot radius in cells (covers about the whole cell at the bottom of a band). */
export const DOT_MAX_R = 0.5;

/** Perceptual lightness of a display-linear colour (luma, gamma 2.2). */
export function lightness(r: number, g: number, b: number): number {
  const l = r * LUMA[0] + g * LUMA[1] + b * LUMA[2];
  return Math.min(Math.max(l, 0), 1) ** (1 / 2.2);
}

/** Band of a lightness and the position inside it (0 at its dark edge, 1 at its light edge). */
export function toneBand(lp: number, steps: 3 | 4): { band: number; t: number } {
  const edges = BAND_EDGES[steps];
  let band = 0;
  while (band < edges.length && lp >= edges[band]) band += 1;
  const lo = band === 0 ? 0 : edges[band - 1];
  const hi = band === edges.length ? 1 : edges[band];
  return { band, t: Math.min(Math.max((lp - lo) / Math.max(hi - lo, 1e-6), 0), 1) };
}

/** Dot radius in cells for a band position: largest at the band's dark edge, 0 at its top. */
export function dotRadius(t: number): number {
  return DOT_MAX_R * Math.sqrt(Math.min(Math.max(1 - t, 0), 1));
}

/**
 * True if a pixel lies inside a halftone dot: a grid rotated 45 degrees in screen space, so the
 * pattern is printed on the page, not projected onto the set.
 */
export function inDot(x: number, y: number, radius: number, cellPx: number): boolean {
  const c = Math.SQRT1_2;
  const u = (x * c - y * c) / cellPx;
  const v = (x * c + y * c) / cellPx;
  const du = u - Math.round(u);
  const dv = v - Math.round(v);
  return Math.hypot(du, dv) < radius;
}

/** Palette band colours (display-linear) from dark to light, and the dot colour per band. */
export function bandColours(
  palette: ComicPalette,
  steps: 3 | 4,
): { bands: [number, number, number][]; dots: [number, number, number][] } {
  const lin = (hex: number): [number, number, number] => {
    const c = new Color(hex);
    return [c.r, c.g, c.b];
  };
  const [light, mid, dark] = palette.tones.map(lin);
  const paper = lin(palette.paper);
  const bands = steps === 4 ? [dark, mid, light, paper] : [mid, light, paper];
  const ink = lin(palette.ink);
  const dots = steps === 4 ? [ink, dark, mid, light] : [ink, mid, light];
  return { bands, dots };
}

function mix3(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  k: number,
): [number, number, number] {
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as [number, number, number];
}

/** Lightness range the smooth wash spreads from the dark tone to the paper. */
export const WASH_RANGE: readonly [number, number] = [0.03, 0.82];
/** The wash starts a little under the palette's dark tone, so blacks stay dark, not fog. */
export const WASH_DARK = 0.7;

/**
 * The smooth grey wash of a lightness (mirror of the shader): from the palette's dark tone to
 * its paper without steps, so a face keeps its shading instead of breaking into bands.
 */
export function washColour(lp: number, palette: ComicPalette): [number, number, number] {
  const dark = new Color(palette.tones[2]).multiplyScalar(WASH_DARK);
  const paper = new Color(palette.paper);
  const t = Math.min(Math.max((lp - WASH_RANGE[0]) / (WASH_RANGE[1] - WASH_RANGE[0]), 0), 1);
  const k = t * t * (3 - 2 * t);
  return mix3([dark.r, dark.g, dark.b], [paper.r, paper.g, paper.b], k);
}

/**
 * Colour of one pixel without ink and paper grain (mirror of the shader): the band colour of
 * the palette, blended towards the scene colour scaled to the band's lightness by the
 * saturation, which keepOrange raises to 1 on warm orange. `dot` says whether the pixel lies in
 * a halftone dot.
 */
export function comicColour(
  rgb: readonly [number, number, number],
  linear: readonly [number, number, number],
  palette: ComicPalette,
  steps: 3 | 4,
  saturation: number,
  keep: number,
  dot: boolean,
  style: ComicStyle = COMIC_STYLE,
): [number, number, number] {
  const { bands, dots } = bandColours(palette, steps);
  const lp = lightness(rgb[0], rgb[1], rgb[2]);
  const { band, t } = toneBand(lp, steps);
  const dotted = band < 1 && dot && dotRadius(t) > 0;
  const flat = bands[band];
  const printed = dotted ? mix3(flat, dots[band], style.dots) : flat;
  const grey = mix3(washColour(lp, palette), printed, style.cel);
  const kept = keep * orangeWeight(linear[0], linear[1], linear[2]);
  const s = Math.max(saturation, kept);
  const target = lightness(grey[0], grey[1], grey[2]) ** 2.2;
  const l = Math.max(rgb[0] * LUMA[0] + rgb[1] * LUMA[1] + rgb[2] * LUMA[2], 0.02);
  const k = target / l;
  // Kept orange keeps its own lightness: Bitcoin orange stays orange, it does not go yellow.
  const colour = rgb.map((v) => {
    const banded = Math.min(Math.max(v * k, 0), 1);
    return banded + (v - banded) * kept;
  }) as [number, number, number];
  return [0, 1, 2].map((i) => grey[i] + (colour[i] - grey[i]) * s) as [number, number, number];
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform float uHasDepth;
uniform float uNear;
uniform float uFar;
uniform vec2 uTexel;
uniform vec4 uViewport;
uniform float uPx;
uniform float uSaturation;
uniform float uKeep;
uniform float uComic;
uniform float uSteps;
uniform vec3 uBand[4];
uniform vec3 uDot[4];
uniform vec3 uEdges;
uniform float uDotBands;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform float uGrain;
uniform float uRound;
uniform vec3 uDark;
uniform vec4 uStyle;
uniform vec4 uDrain;
uniform float uDrainR;
uniform float uGain;
varying vec2 vUv;

const vec3 LUMA = vec3(${LUMA.join(', ')});

#ifdef TONE_MAPPING
${SCENE_TONE_GLSL}
#endif

/** The real look of a pixel: the game's tone curve, as the plain pass draws it. */
vec3 realColour(vec3 hdr) {
  #ifdef TONE_MAPPING
  return secSceneTone(hdr * uGain);
  #else
  return clamp(hdr, 0.0, 1.0);
  #endif
}

vec3 sceneColour(vec2 uv) {
  vec3 c = texture2D(tColor, uv).rgb;
  #ifdef TONE_MAPPING
  c = toneMapping(c);
  #endif
  return clamp(c, 0.0, 1.0);
}

float lightOf(vec3 c) {
  return pow(clamp(dot(c, LUMA), 0.0, 1.0), 1.0 / 2.2);
}

float viewZ(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return uNear * uFar / (uFar - d * (uFar - uNear));
}

vec3 viewPos(vec2 uv, float z) {
  vec2 ndc = uv * 2.0 - 1.0;
  return vec3(ndc * z, -z);
}

float orange(vec3 c) {
  float maxc = max(c.r, max(c.g, c.b));
  if (maxc <= 1e-4 || c.r < c.g || c.g < c.b) return 0.0;
  float chroma = (maxc - min(c.r, min(c.g, c.b))) / maxc;
  float ratio = c.g / c.r;
  return smoothstep(0.7, 0.9, chroma) * smoothstep(0.08, 0.18, ratio)
    * (1.0 - smoothstep(0.6, 0.8, ratio));
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec3 hdr = texture2D(tColor, vUv).rgb;
  vec3 c = sceneColour(vUv);
  float l = dot(c, LUMA);
  // The drain: share of the comic left here (1 comic, 0 the real look), and its warm front.
  float left = 1.0;
  float rim = 0.0;
  if (uDrain.x > 0.0) {
    if (uDrain.y > 0.5) {
      float d = length(px - uDrain.zw) / uDrainR;
      // The front wobbles like wet ink running off; no wobble at the very start (no pop).
      float wob = (noise(px * 0.006 / uPx) - 0.5) * 1.6 + (noise(px * 0.02 / uPx) - 0.5) * 0.4;
      d += wob * ${DRAIN_WOBBLE.toFixed(2)} * smoothstep(0.0, 0.12, uDrain.x);
      float r = uDrain.x * ${(1 + DRAIN_EDGE + DRAIN_WOBBLE).toFixed(2)};
      left = smoothstep(r - ${DRAIN_EDGE.toFixed(2)}, r, d);
      rim = left * (1.0 - left) * 4.0 * (1.0 - uDrain.x);
    } else {
      left = 1.0 - uDrain.x;
    }
  }
  float keep = uKeep * orange(hdr);
  float s = max(uSaturation, keep);
  vec3 graded = mix(vec3(l), c, s);

  // Cel bands with halftone in the darker ones.
  float lp = lightOf(c);
  float band = 0.0;
  float lo = 0.0;
  float hi = uEdges.x;
  if (lp >= uEdges.x) { band = 1.0; lo = uEdges.x; hi = uEdges.y; }
  if (lp >= uEdges.y) { band = 2.0; lo = uEdges.y; hi = uSteps > 3.5 ? uEdges.z : 1.0; }
  if (uSteps > 3.5 && lp >= uEdges.z) { band = 3.0; lo = uEdges.z; hi = 1.0; }
  float t = clamp((lp - lo) / max(hi - lo, 1e-4), 0.0, 1.0);
  int b = int(band);
  vec3 grey = uBand[0];
  vec3 dotc = uDot[0];
  if (b == 1) { grey = uBand[1]; dotc = uDot[1]; }
  if (b == 2) { grey = uBand[2]; dotc = uDot[2]; }
  if (b == 3) { grey = uBand[3]; dotc = uDot[3]; }
  float cell = ${DOT_CELL_PX.toFixed(1)} * uPx;
  vec2 rot = vec2(px.x - px.y, px.x + px.y) * 0.70710678 / cell;
  vec2 f = rot - floor(rot + 0.5);
  float r = ${DOT_MAX_R.toFixed(2)} * sqrt(clamp(1.0 - t, 0.0, 1.0));
  float aa = 1.2 / cell;
  float inDot = band < uDotBands ? 1.0 - smoothstep(r - aa, r + aa, length(f)) : 0.0;
  vec3 tone = mix(grey, dotc, inDot * uStyle.z);
  // Soft edge between the flat light bands.
  float fw = max(fwidth(lp), 1e-3);
  if (b >= 2) {
    float edge = b == 2 ? uEdges.y : uEdges.z;
    float k = smoothstep(edge - fw, edge + fw, lp);
    tone = mix(b == 2 ? uBand[1] : uBand[2], tone, k);
  }
  // The smooth wash under a hint of the bands: shading stays shading.
  vec3 wash = mix(uDark, uPaper,
    smoothstep(${WASH_RANGE[0].toFixed(2)}, ${WASH_RANGE[1].toFixed(2)}, lp));
  tone = mix(wash, tone, uStyle.y);
  float target = pow(lightOf(tone), 2.2);
  vec3 colour = mix(clamp(c * (target / max(l, 0.02)), 0.0, 1.0), c, keep);
  vec3 comic = mix(tone, colour, s);

  // Ink: depth silhouettes and creases, then luminance edges.
  float w = max(1.0, floor(uPx + 0.25));
  vec2 dx = vec2(uTexel.x * w, 0.0);
  vec2 dy = vec2(0.0, uTexel.y * w);
  float ink = 0.0;
  if (uHasDepth > 0.5) {
    float zc = viewZ(vUv);
    float zl = viewZ(vUv - dx);
    float zr = viewZ(vUv + dx);
    float zd = viewZ(vUv - dy);
    float zu = viewZ(vUv + dy);
    float ic = 1.0 / zc;
    float lap = abs(1.0 / zl + 1.0 / zr - 2.0 * ic) + abs(1.0 / zu + 1.0 / zd - 2.0 * ic);
    float silhouette = smoothstep(0.035, 0.09, lap / ic);
    vec3 pc = viewPos(vUv, zc);
    vec3 nA = normalize(cross(viewPos(vUv + dx, zr) - pc, viewPos(vUv + dy, zu) - pc));
    vec3 nB = normalize(cross(pc - viewPos(vUv - dx, zl), pc - viewPos(vUv - dy, zd)));
    float crease = smoothstep(0.08, 0.3, 1.0 - dot(nA, nB)) * 0.8;
    float far = smoothstep(uFar * 0.6, uFar * 0.95, zc);
    ink = max(silhouette, crease) * (1.0 - far);
  }
  float ll = lightOf(sceneColour(vUv - dx));
  float lr = lightOf(sceneColour(vUv + dx));
  float ld = lightOf(sceneColour(vUv - dy));
  float lu = lightOf(sceneColour(vUv + dy));
  float lumEdge = abs(ll + lr - 2.0 * lp) + abs(lu + ld - 2.0 * lp);
  float lumInk = smoothstep(0.16, 0.34, lumEdge) * (uHasDepth > 0.5 ? 0.55 : 0.85);
  ink = max(ink, lumInk) * (1.0 - keep * 0.6);
  comic = mix(comic, uInk, ink * uStyle.x);

  // Paper grain and faint fibres, printed: they never move.
  float grain = (hash(floor(px)) - 0.5) * 0.07 + (noise(px * vec2(0.012, 0.09)) - 0.5) * 0.05;
  comic *= 1.0 + grain * uGrain * uStyle.w * 2.0;

  vec3 outc = mix(graded, comic, uComic);
  // Behind the front of the drain stands the real look, exactly as the plain pass draws it.
  if (left < 1.0) outc = mix(realColour(hdr), outc, left);
  outc += vec3(1.0, 0.86, 0.62) * rim * ${DRAIN_RIM.toFixed(2)};
  if (uRound > 0.5) {
    vec2 centre = uViewport.xy + uViewport.zw * 0.5;
    float radius = min(uViewport.z, uViewport.w) * 0.5;
    float inside = 1.0 - smoothstep(radius - 1.5, radius + 0.5, length(px - centre));
    outc = mix(uPaper, outc, inside);
  }
  gl_FragColor = vec4(outc, 1.0);
  #include <colorspace_fragment>
}`;

/** The real look: the set as it is, tone mapped, one texture read per pixel. */
const PLAIN_FRAGMENT = /* glsl */ `
uniform sampler2D tColor;
uniform float uGain;
varying vec2 vUv;
#ifdef TONE_MAPPING
${SCENE_TONE_GLSL}
#endif
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  #ifdef TONE_MAPPING
  c = secSceneTone(c * uGain);
  #endif
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/** The drain of a comic draw into the real look. */
export interface DrainParams {
  /** 0 comic .. 1 real. */
  progress: number;
  /** Centre the colour spreads from, device pixels of the canvas, origin bottom left. */
  centre: { x: number; y: number };
  /** False: the whole picture fades at once (reduced motion). */
  radial: boolean;
}

/** Settings of one comic draw. */
export interface ComicParams {
  palette: PaletteId;
  saturation: number;
  keepOrange: boolean;
  /** 1 comic, 0 the plain grade. */
  amount: number;
  round?: boolean;
  drain?: DrainParams | null;
}

/** A pixel rectangle on the canvas, origin at the bottom left (WebGL viewport). */
export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The comic pass with up to two live panels per frame. */
export interface ComicPass {
  /**
   * Start a frame: fill the whole canvas with the paper of a palette (the gutters of a comic
   * page) or, with null, with black (the real look), and reset the pass counters.
   */
  begin(palette: PaletteId | null): void;
  /** Render scene with camera into rect of the canvas, plain: the real look, no filter. */
  renderPlain(scene: Scene, camera: PerspectiveCamera, rect: PixelRect, slot: number): void;
  /** Full-screen passes drawn since begin(): comic (filter) and plain (one read). */
  readonly passes: { comic: number; plain: number };
  /** Render scene with camera into rect of the canvas through the comic look. */
  render(
    scene: Scene,
    camera: PerspectiveCamera,
    rect: PixelRect,
    params: ComicParams,
    slot: number,
  ): void;
  /** Link the programs of a scene for the targets of this pass. */
  compile(scene: Scene, camera: PerspectiveCamera): Promise<void>;
  /**
   * Draw the scene once into a small target: links what compile() leaves to the first frame
   * (the shadow maps' depth programs), so a set's first page does not stall on it.
   */
  warm(scene: Scene, camera: PerspectiveCamera): void;
  /** Link the pass's own program by drawing it once into one pixel. */
  prewarm(): void;
  /** Milliseconds of CPU time the last frame's passes took (draw submission, not GPU). */
  readonly lastMs: number;
  dispose(): void;
}

/** Options of createComicPass. */
export interface ComicOptions {
  /** MSAA samples of the scene target. */
  msaa: number;
  /** Low tier: no depth texture, luminance edges only, 3 steps. */
  low: boolean;
  /** 4 tone steps instead of 3 (high tier). */
  steps: 3 | 4;
}

/** Create the comic pass for a renderer. */
export function createComicPass(renderer: WebGLRenderer, options: ComicOptions): ComicPass {
  const targets: WebGLRenderTarget[] = [];
  const material = new ShaderMaterial({
    name: 'cinematic-comic',
    uniforms: {
      tColor: { value: null },
      tDepth: { value: null },
      uHasDepth: { value: options.low ? 0 : 1 },
      uNear: { value: 0.05 },
      uFar: { value: 80 },
      uTexel: { value: new Vector2(1, 1) },
      uViewport: { value: new Vector4(0, 0, 1, 1) },
      uPx: { value: 1 },
      uSaturation: { value: 0 },
      uKeep: { value: 0 },
      uComic: { value: 1 },
      uSteps: { value: options.steps },
      uBand: { value: [new Vector3(), new Vector3(), new Vector3(), new Vector3()] },
      uDot: { value: [new Vector3(), new Vector3(), new Vector3(), new Vector3()] },
      uEdges: { value: new Vector3() },
      uDotBands: { value: 2 },
      uPaper: { value: new Vector3() },
      uInk: { value: new Vector3() },
      uGrain: { value: 0.3 },
      uRound: { value: 0 },
      uDark: { value: new Vector3() },
      uStyle: {
        value: new Vector4(COMIC_STYLE.ink, COMIC_STYLE.cel, COMIC_STYLE.dots, COMIC_STYLE.grain),
      },
      uDrain: { value: new Vector4(0, 1, 0, 0) },
      uDrainR: { value: 1 },
      uGain: { value: REAL_GAIN },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(material);
  const plainMaterial = new ShaderMaterial({
    name: 'cinematic-plain',
    uniforms: { tColor: { value: null }, uGain: { value: REAL_GAIN } },
    vertexShader: VERTEX,
    fragmentShader: PLAIN_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const plainQuad = new FullScreenQuad(plainMaterial);
  const paperColour = new Color();
  const passes = { comic: 0, plain: 0 };
  let lastMs = 0;
  let palettePrepared: string | null = null;

  function target(slot: number, width: number, height: number): WebGLRenderTarget {
    let t = targets[slot];
    if (!t) {
      t = new WebGLRenderTarget(width, height, {
        type: HalfFloatType,
        samples: Math.min(options.msaa, renderer.capabilities.maxSamples),
      });
      if (!options.low) t.depthTexture = new DepthTexture(width, height);
      targets[slot] = t;
    }
    if (t.width !== width || t.height !== height) t.setSize(width, height);
    return t;
  }

  function preparePalette(id: PaletteId): void {
    const key = `${id}:${options.steps}`;
    if (palettePrepared === key) return;
    palettePrepared = key;
    const palette = PALETTES[id];
    const { bands, dots } = bandColours(palette, options.steps);
    const u = material.uniforms;
    for (let i = 0; i < 4; i += 1) {
      const band = bands[Math.min(i, bands.length - 1)];
      const dot = dots[Math.min(i, dots.length - 1)];
      (u.uBand.value as Vector3[])[i].set(band[0], band[1], band[2]);
      (u.uDot.value as Vector3[])[i].set(dot[0], dot[1], dot[2]);
    }
    const edges = BAND_EDGES[options.steps];
    (u.uEdges.value as Vector3).set(edges[0], edges[1], edges[2] ?? 1);
    u.uDotBands.value = 1;
    const paper = new Color(palette.paper);
    const ink = new Color(palette.ink);
    const dark = new Color(palette.tones[2]).multiplyScalar(WASH_DARK);
    (u.uDark.value as Vector3).set(dark.r, dark.g, dark.b);
    (u.uPaper.value as Vector3).set(paper.r, paper.g, paper.b);
    (u.uInk.value as Vector3).set(ink.r, ink.g, ink.b);
    u.uGrain.value = palette.grain;
  }

  return {
    get lastMs(): number {
      return lastMs;
    },
    get passes(): { comic: number; plain: number } {
      return passes;
    },
    begin(palette: PaletteId | null): void {
      lastMs = 0;
      passes.comic = 0;
      passes.plain = 0;
      renderer.setRenderTarget(null);
      renderer.setScissorTest(false);
      const size = renderer.getSize(new Vector2());
      renderer.setViewport(0, 0, size.x, size.y);
      paperColour.setHex(palette === null ? 0x000000 : PALETTES[palette].paper);
      const previous = renderer.getClearAlpha();
      renderer.setClearColor(paperColour, 1);
      renderer.clear(true, true, false);
      renderer.setClearAlpha(previous);
    },
    render(scene, camera, rect, params, slot): void {
      const started = performance.now();
      const ratio = renderer.getPixelRatio();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const t = target(slot, width, height);
      renderer.setRenderTarget(t);
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      preparePalette(params.palette);
      const u = material.uniforms;
      u.tColor.value = t.texture;
      u.tDepth.value = t.depthTexture ?? null;
      u.uHasDepth.value = t.depthTexture ? 1 : 0;
      u.uNear.value = camera.near;
      u.uFar.value = camera.far;
      (u.uTexel.value as Vector2).set(1 / width, 1 / height);
      (u.uViewport.value as Vector4).set(rect.x, rect.y, rect.width, rect.height);
      const drawing = renderer.getDrawingBufferSize(new Vector2());
      u.uPx.value = Math.max(drawing.y / 720, 0.75);
      u.uSaturation.value = params.saturation;
      u.uKeep.value = params.keepOrange ? 1 : 0;
      u.uComic.value = params.amount;
      u.uRound.value = params.round ? 1 : 0;
      const drain = params.drain ?? null;
      const dv = u.uDrain.value as Vector4;
      if (drain && drain.progress > 0) {
        dv.set(drain.progress, drain.radial ? 1 : 0, drain.centre.x, drain.centre.y);
        // The front reaches the farthest corner of the panel exactly at the end.
        const fx = Math.max(drain.centre.x - rect.x, rect.x + rect.width - drain.centre.x);
        const fy = Math.max(drain.centre.y - rect.y, rect.y + rect.height - drain.centre.y);
        u.uDrainR.value = Math.max(Math.hypot(fx, fy), 1);
      } else {
        dv.set(0, 1, 0, 0);
      }
      passes.comic += 1;
      // Viewport and scissor take CSS pixels in three.js and multiply by the pixel ratio.
      renderer.setViewport(rect.x / ratio, rect.y / ratio, rect.width / ratio, rect.height / ratio);
      renderer.setScissor(rect.x / ratio, rect.y / ratio, rect.width / ratio, rect.height / ratio);
      renderer.setScissorTest(true);
      quad.render(renderer);
      renderer.setScissorTest(false);
      lastMs += performance.now() - started;
    },
    renderPlain(scene, camera, rect, slot): void {
      const started = performance.now();
      const ratio = renderer.getPixelRatio();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const t = target(slot, width, height);
      renderer.setRenderTarget(t);
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      plainMaterial.uniforms.tColor.value = t.texture;
      renderer.setViewport(rect.x / ratio, rect.y / ratio, rect.width / ratio, rect.height / ratio);
      renderer.setScissor(rect.x / ratio, rect.y / ratio, rect.width / ratio, rect.height / ratio);
      renderer.setScissorTest(true);
      plainQuad.render(renderer);
      renderer.setScissorTest(false);
      passes.plain += 1;
      lastMs += performance.now() - started;
    },
    prewarm(): void {
      const t = target(0, 4, 4);
      const u = material.uniforms;
      preparePalette('noir');
      u.tColor.value = t.texture;
      u.tDepth.value = t.depthTexture ?? null;
      renderer.setRenderTarget(null);
      renderer.setViewport(0, 0, 1, 1);
      renderer.setScissor(0, 0, 1, 1);
      renderer.setScissorTest(true);
      quad.render(renderer);
      plainMaterial.uniforms.tColor.value = t.texture;
      plainQuad.render(renderer);
      renderer.setScissorTest(false);
    },
    async compile(scene, camera): Promise<void> {
      const previous = renderer.getRenderTarget();
      let pending: Promise<unknown>;
      try {
        renderer.setRenderTarget(target(0, 64, 64));
        pending = renderer.compileAsync(scene, camera);
      } finally {
        renderer.setRenderTarget(previous);
      }
      await pending;
    },
    warm(scene, camera): void {
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(target(0, 64, 64));
        renderer.render(scene, camera);
      } finally {
        renderer.setRenderTarget(previous);
      }
    },
    dispose(): void {
      for (const t of targets) {
        t.depthTexture?.dispose();
        t.dispose();
      }
      targets.length = 0;
      material.dispose();
      quad.dispose();
      plainMaterial.dispose();
      plainQuad.dispose();
    },
  };
}
