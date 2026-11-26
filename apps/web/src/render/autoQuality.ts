/**
 * Automatic quality: the start tier from the GPU's name, a dynamic render scale that holds the
 * frame time, and a tier step when the scale runs out of range. Pure functions and plain state;
 * game.ts feeds frame times in and applies what comes out.
 */
import type { Quality } from '../config';

/** What kind of GPU renders the page, as far as its name tells. */
export type GpuClass = 'integrated' | 'discrete' | 'software' | 'unknown';

/** Integrated and mobile GPUs by the name WEBGL_debug_renderer_info reports. */
const INTEGRATED = [
  /\bintel\b(?!.*\barc\b.*\b[ab]\d{3})/, // UHD, HD, Iris, Iris Xe, Arc integrated ("Arc Graphics")
  /\bradeon\b.*\b(graphics|vega \d+|r[3579] graphics|\d{3}m)\b(?!.*\brx\b)/,
  /\bamd\b.*\bradeon\(tm\) graphics\b/,
  /\b(adreno|mali|powervr|videocore|tegra)\b/,
  /\bapple\b(?!.*\b(m\d+ (pro|max|ultra)))/, // Apple GPU, M1 .. M4 base, A-series
];
const DISCRETE = [
  /\b(geforce|rtx|gtx|quadro|nvidia)\b/,
  /\bradeon\b.*\b(rx|pro w|hd \d{4})\b/,
  /\barc\b.*\b[ab]\d{3}/,
  /\bapple\b.*\bm\d+ (pro|max|ultra)\b/,
];
const SOFTWARE = [/\b(swiftshader|llvmpipe|softpipe|software|basic render)\b/];

/** Class of a GPU from its unmasked renderer string; unknown names stay 'unknown'. */
export function classifyGpu(renderer: string | null | undefined): GpuClass {
  const name = (renderer ?? '').toLowerCase();
  if (name.trim() === '') return 'unknown';
  if (SOFTWARE.some((pattern) => pattern.test(name))) return 'software';
  if (DISCRETE.some((pattern) => pattern.test(name))) return 'discrete';
  if (INTEGRATED.some((pattern) => pattern.test(name))) return 'integrated';
  return 'unknown';
}

/** Tier a GPU class starts on when the player has chosen none. */
export function startTier(gpu: GpuClass, fallback: Quality): Quality {
  return gpu === 'integrated' || gpu === 'software' ? 'low' : fallback;
}

/**
 * Tier the automatic quality starts on: the one it settled on last time on the same class of
 * GPU (stored as "class:tier"), else the class's start tier. A note from another GPU is ignored:
 * the browser may have moved the page from the discrete to the integrated one.
 */
export function autoStartTier(gpu: GpuClass, stored: string | null, fallback: Quality): Quality {
  const [storedGpu, tier] = (stored ?? '').split(':');
  if (storedGpu === gpu && (tier === 'low' || tier === 'medium' || tier === 'high')) return tier;
  return startTier(gpu, fallback);
}

/** Tiers from cheapest to most expensive. */
export const TIER_ORDER: readonly Quality[] = ['low', 'medium', 'high'];

/** Tunables of the automatic quality. */
export interface AutoQualityConfig {
  /** Frame interval to hold, milliseconds (60 fps). */
  targetMs: number;
  /** GPU time per frame that still makes the target, milliseconds; the rest is the browser. */
  gpuBudgetMs: number;
  minScale: number;
  maxScale: number;
  /** Grid of the render scale: every change reallocates the scene targets. */
  quantum: number;
  /** Time constant of the frame time average, seconds. */
  smoothingS: number;
  /** Load (frame time / target) above which the scale goes down. */
  downAt: number;
  /** A step up must predict a load below this. */
  upBelow: number;
  /** Frame-time load below which the display is clearly not holding the frames back. */
  uncappedBelow: number;
  /** Seconds after a change before the next one. */
  cooldownS: number;
  /** Seconds the load must allow a step up before it is taken; doubles after a failed one. */
  upHoldS: number;
  /** Longest hold before a scale that keeps failing is tried again: each try may stutter. */
  upHoldMaxS: number;
  /** Seconds after a start or a tier switch in which frames are averaged but nothing moves. */
  warmupS: number;
  /** A step down this soon after a step up counts as a failed step up, seconds. */
  failWindowS: number;
  /** Seconds at the smallest scale over budget before the tier steps down. */
  tierDownAfterS: number;
  /** Seconds at the largest scale with load below tierUpBelow before the tier steps up. */
  tierUpAfterS: number;
  tierUpBelow: number;
  /** Frames longer than this many targets are hitches (loading, GC), not load. */
  hitchFactor: number;
  /**
   * Cost that does not shrink with the scale (vertices, shadow pass, CPU) relative to the
   * per-pixel cost at scale 1; measured about 7 ms to 18 ms on the Intel UHD. Used to predict
   * the load one step up.
   */
  fixedShare: number;
  /** A predicted load below this leaves room for two steps up at once. */
  clearBelow: number;
  /**
   * A scale that failed is tried again without the long hold once the predicted load is below
   * this share of what it was when the step failed: the scene got lighter. A reading that is
   * simply wrong (a GPU timer that reads low) never drops against itself, so it cannot fool it.
   */
  lighterBelow: number;
}

export const AUTO_QUALITY: AutoQualityConfig = {
  targetMs: 1000 / 60,
  gpuBudgetMs: 11.5,
  minScale: 0.5,
  maxScale: 1,
  quantum: 0.05,
  smoothingS: 0.4,
  downAt: 1.06,
  upBelow: 0.94,
  uncappedBelow: 0.9,
  cooldownS: 0.6,
  upHoldS: 2,
  upHoldMaxS: 64,
  warmupS: 2,
  failWindowS: 4,
  tierDownAfterS: 6,
  tierUpAfterS: 30,
  tierUpBelow: 0.4,
  hitchFactor: 6,
  fixedShare: 0.35,
  clearBelow: 0.8,
  lighterBelow: 0.75,
};

/** State of the automatic quality between frames. */
export interface AutoQualityState {
  /** Render scale in use, on the quantum grid. */
  scale: number;
  /** Smoothed frame interval, milliseconds; 0 until the first sample. */
  frameMs: number;
  /** Smoothed GPU time per frame, milliseconds; 0 while unknown. */
  gpuMs: number;
  /** Seconds since the last scale change. */
  sinceChangeS: number;
  /** +1 if the last change went up, -1 down, 0 none yet. */
  lastChange: number;
  /** Seconds the load has allowed a step up without a break. */
  upReadyS: number;
  /** Current hold before a blind step up to the ceiling, seconds. */
  upHoldS: number;
  /** Scale the last step up came from; a failed step returns exactly there. */
  fallback: number;
  /** Scale that failed last (a step up to it missed the target); 0 = none. */
  ceiling: number;
  /** Load predicted for the last step up when it was taken; 0 if it was a blind try. */
  triedLoad: number;
  /** triedLoad of the step that failed at the ceiling. */
  failedLoad: number;
  /** Seconds over budget at the smallest scale. */
  floorS: number;
  /** Seconds with large headroom at the largest scale. */
  headroomS: number;
}

/** One measured frame. */
export interface FrameSample {
  /** Interval to the previous frame, milliseconds. */
  frameMs: number;
  /** GPU time of a recent frame, milliseconds; null or undefined if not measured. */
  gpuMs?: number | null;
}

/** What the caller should do after a frame. */
export interface AutoQualityStep {
  state: AutoQualityState;
  /** True if state.scale differs from the scale passed in. */
  scaleChanged: boolean;
  /** 'down' or 'up' asks for the neighbouring tier; the caller decides if there is one. */
  tier: 'down' | 'up' | null;
}

/** Fresh state at a given scale. */
export function createAutoQualityState(
  scale = AUTO_QUALITY.maxScale,
  config: AutoQualityConfig = AUTO_QUALITY,
): AutoQualityState {
  return {
    scale: quantizeScale(scale, config),
    frameMs: 0,
    gpuMs: 0,
    sinceChangeS: config.cooldownS - config.warmupS,
    lastChange: 0,
    upReadyS: 0,
    upHoldS: config.upHoldS,
    fallback: quantizeScale(scale, config),
    ceiling: 0,
    triedLoad: 0,
    failedLoad: 0,
    floorS: 0,
    headroomS: 0,
  };
}

/** Snap a scale to the grid and the allowed range. */
export function quantizeScale(scale: number, config: AutoQualityConfig = AUTO_QUALITY): number {
  const clamped = Math.min(Math.max(scale, config.minScale), config.maxScale);
  const steps = Math.round((clamped - config.minScale) / config.quantum);
  return Math.min(config.maxScale, +(config.minScale + steps * config.quantum).toFixed(4));
}

/**
 * Feed one frame. The scale goes down as soon as the smoothed frame time misses the target and
 * up only after the load has left room for the larger image for a while: by the frame time
 * where the display does not cap it, by the GPU time where it is known, else by trying, with a
 * hold that doubles each time a try fails. The dead band between the two keeps it from swinging.
 */
export function stepAutoQuality(
  previous: AutoQualityState,
  sample: FrameSample,
  config: AutoQualityConfig = AUTO_QUALITY,
): AutoQualityStep {
  const state = { ...previous };
  const raw = sample.frameMs;
  if (!(raw > 0) || raw > config.targetMs * config.hitchFactor) {
    return { state, scaleChanged: false, tier: null };
  }
  const dt = raw / 1000;
  const blend = state.frameMs === 0 ? 1 : 1 - Math.exp(-dt / config.smoothingS);
  state.frameMs += (raw - state.frameMs) * blend;
  if (sample.gpuMs !== null && sample.gpuMs !== undefined && sample.gpuMs > 0) {
    state.gpuMs += (sample.gpuMs - state.gpuMs) * (state.gpuMs === 0 ? 1 : blend);
  }
  state.sinceChangeS += dt;

  const frameLoad = state.frameMs / config.targetMs;
  const gpuLoad = state.gpuMs > 0 ? state.gpuMs / config.gpuBudgetMs : null;
  const over = frameLoad > config.downAt;
  // Room to grow: the frame time itself where nothing caps it, else the GPU time, else unknown.
  const uncapped = frameLoad < config.uncappedBelow;
  const load = uncapped ? frameLoad : (gpuLoad ?? null);
  const atMin = state.scale <= config.minScale + 1e-6;
  const atMax = state.scale >= config.maxScale - 1e-6;

  state.floorS = over && atMin ? state.floorS + dt : 0;
  const roomy = atMax && !over && load !== null && load < config.tierUpBelow;
  state.headroomS = roomy ? state.headroomS + dt : 0;
  let tier: 'down' | 'up' | null = null;
  if (state.floorS >= config.tierDownAfterS) {
    tier = 'down';
    state.floorS = 0;
  } else if (state.headroomS >= config.tierUpAfterS) {
    tier = 'up';
    state.headroomS = 0;
  }

  let next = state.scale;
  if (state.sinceChangeS >= config.cooldownS) {
    if (over && !atMin) {
      if (state.lastChange > 0 && state.sinceChangeS < config.failWindowS) {
        // The step up was too much: back to where it came from, whatever the display's
        // frame pacing made of the miss (behind vsync a near miss reads as half the rate).
        next = state.fallback;
      } else {
        // Cost follows the pixel count only in part, so this lands a little low: on purpose.
        next = quantizeScale(state.scale * Math.max(0.8, Math.sqrt(1 / frameLoad)) - 1e-6, config);
      }
      if (next >= state.scale) next = quantizeScale(state.scale - config.quantum, config);
    } else if (!over && !atMax) {
      const grow = (to: number): number =>
        (config.fixedShare + to * to) / (config.fixedShare + state.scale ** 2);
      let up = quantizeScale(state.scale + config.quantum, config);
      // Two steps at once where even that leaves clear headroom: fewer reallocations.
      const up2 = quantizeScale(state.scale + 2 * config.quantum, config);
      if (load !== null && load * grow(up2) < config.clearBelow) up = up2;
      const predicted = load === null ? null : load * grow(up);
      // Without a reading of the headroom (display-capped, no GPU timer) a step is a try.
      const allowed = predicted === null ? frameLoad < 1.03 : predicted < config.upBelow;
      state.upReadyS = allowed ? state.upReadyS + dt : 0;
      // A scale that failed before is tried again only after the doubled hold, unless the
      // load has dropped so far that the old failure says nothing any more.
      const lighter =
        predicted !== null &&
        state.failedLoad > 0 &&
        predicted < state.failedLoad * config.lighterBelow;
      const retry = state.ceiling > 0 && up >= state.ceiling - 1e-6 && !lighter;
      if (state.upReadyS >= (retry ? state.upHoldS : config.upHoldS)) {
        next = up;
        state.triedLoad = predicted ?? 0;
      }
    }
  }
  if (over || atMax) state.upReadyS = 0;
  // The scale that failed holds now: forget the failure.
  const held = state.lastChange > 0 && !over && state.sinceChangeS >= config.failWindowS;
  if (held && state.ceiling > 0 && state.scale >= state.ceiling - 1e-6) {
    state.ceiling = 0;
    state.upHoldS = config.upHoldS;
  }

  const scaleChanged = next !== state.scale;
  if (scaleChanged) {
    const wentUp = next > state.scale;
    if (!wentUp && state.lastChange > 0 && state.sinceChangeS < config.failWindowS) {
      // The same scale failing again is the machine's limit (or the display's frame pacing):
      // wait twice as long. A miss at another scale was a passing load: start over.
      const again = Math.abs(state.ceiling - state.scale) < 1e-6;
      state.upHoldS = again ? Math.min(state.upHoldS * 2, config.upHoldMaxS) : config.upHoldS * 2;
      state.ceiling = state.scale;
      state.failedLoad = state.triedLoad;
    }
    if (wentUp) state.fallback = state.scale;
    state.lastChange = wentUp ? 1 : -1;
    state.scale = next;
    state.sinceChangeS = 0;
    state.upReadyS = 0;
    // The averages belong to the old scale; restart them so the next decision sees the new one.
    state.frameMs = 0;
    state.gpuMs = 0;
  }
  return { state, scaleChanged, tier };
}

/** The neighbouring tier in a direction, or null at the end of the list. */
export function neighbourTier(quality: Quality, direction: 'down' | 'up'): Quality | null {
  const index = TIER_ORDER.indexOf(quality) + (direction === 'up' ? 1 : -1);
  return TIER_ORDER[index] ?? null;
}

/**
 * Tier the automatic quality may switch to, or null. A tier that was left because it was too
 * slow is not tried again in the same session (no flip-flop between two rebuilds).
 */
export function nextAutoTier(
  quality: Quality,
  direction: 'down' | 'up',
  tooSlow: ReadonlySet<Quality>,
): Quality | null {
  const next = neighbourTier(quality, direction);
  if (next === null) return null;
  return direction === 'up' && tooSlow.has(next) ? null : next;
}

/**
 * Device pixel ratio to render at: the display's, capped by the tier and, on integrated GPUs,
 * by a pixel budget (a 4K laptop panel is not shaded at 8 megapixels).
 */
export function pixelRatioFor(
  devicePixelRatio: number,
  tierMax: number,
  cssWidth: number,
  cssHeight: number,
  maxPixels: number | null,
): number {
  let ratio = Math.min(devicePixelRatio > 0 ? devicePixelRatio : 1, tierMax);
  const cssPixels = Math.max(cssWidth * cssHeight, 1);
  if (maxPixels !== null && cssPixels * ratio * ratio > maxPixels) {
    ratio = Math.sqrt(maxPixels / cssPixels);
  }
  return Math.max(ratio, 0.3);
}
