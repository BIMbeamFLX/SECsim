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
  minScale: number;
  maxScale: number;
  /** Grid of the render scale: every change reallocates the scene targets. */
  quantum: number;
  /** Length of the frame interval window, seconds. */
  windowS: number;
  /** Quantile used to estimate sustained load while ignoring isolated stalls. */
  loadQuantile: number;
  /** Shortest filled window a decision needs, seconds. */
  minWindowS: number;
  /**
   * Growth per second of the remembered shortest frame interval (the display slot behind
   * vsync), so it follows a display that changes its rate.
   */
  slotDriftPerS: number;
  /** Load (frame time / target) above which the scale goes down. */
  downAt: number;
  /** A step up must predict a load below this. */
  upBelow: number;
  /**
   * Frame-time load below which the display is clearly not holding the frames back, so the
   * frame time itself shows the headroom. At or above it (60 Hz with vsync reads 1.0 whatever
   * the cost) the headroom is unknown and a step up is a try.
   */
  uncappedBelow: number;
  /** Seconds after a change before the next one. */
  cooldownS: number;
  /** Seconds the load must allow a step up before it is taken. */
  upHoldS: number;
  /** Longest hold before a scale that keeps failing is tried again: each try may stutter. */
  upHoldMaxS: number;
  /** Seconds after a start or a tier switch in which frames are averaged but nothing moves. */
  warmupS: number;
  /** A step down this soon after a step up counts as a failed step up, seconds. */
  failWindowS: number;
  /** No step up this soon after a step down, seconds: the sharpness does not pump. */
  afterDownS: number;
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
   * this share of what it was when the step failed: the scene got lighter.
   */
  lighterBelow: number;
  /**
   * Check that a step down made the frames faster, and go back if not: the frames then wait for
   * the CPU (streaming after a teleport), not for the pixels. Off where vsync can hide a real
   * gain (a 28 ms and a 22 ms frame both show as 33 ms), that is on integrated GPUs.
   */
  judgeDown: boolean;
  /** Share of the predicted drop of the frame time a step down must deliver to count. */
  judgeShare: number;
  /** While the load stays below this multiple of the load a step down did not help, no new one. */
  stuckBand: number;
  /** Seconds after which a step down that did not help may be tried again. */
  stuckForS: number;
}

export const AUTO_QUALITY: AutoQualityConfig = {
  targetMs: 1000 / 60,
  minScale: 0.5,
  maxScale: 1,
  quantum: 0.05,
  windowS: 0.8,
  loadQuantile: 0.5,
  minWindowS: 0.4,
  slotDriftPerS: 0.05,
  downAt: 1.06,
  upBelow: 0.94,
  uncappedBelow: 0.9,
  cooldownS: 0.6,
  upHoldS: 2,
  upHoldMaxS: 64,
  warmupS: 2,
  failWindowS: 4,
  afterDownS: 3,
  tierDownAfterS: 6,
  tierUpAfterS: 30,
  tierUpBelow: 0.4,
  hitchFactor: 6,
  fixedShare: 0.35,
  clearBelow: 0.8,
  lighterBelow: 0.75,
  judgeDown: false,
  judgeShare: 0.5,
  stuckBand: 1.25,
  stuckForS: 15,
};

/**
 * Repeated long frames on integrated graphics can be hidden by a fast median. Discrete GPUs
 * keep a sharper floor and check whether a smaller scene actually reduced frame time.
 */
export function autoQualityFor(gpu: GpuClass): AutoQualityConfig {
  if (gpu === 'integrated') return { ...AUTO_QUALITY, loadQuantile: 0.9 };
  return gpu === 'discrete' ? { ...AUTO_QUALITY, minScale: 0.85, judgeDown: true } : AUTO_QUALITY;
}

/** State of the automatic quality between frames. */
export interface AutoQualityState {
  /** Render scale in use, on the quantum grid. */
  scale: number;
  /** Estimated sustained frame interval, milliseconds; 0 while the window is empty. */
  frameMs: number;
  /** Recent frame intervals at this scale, oldest first, milliseconds. */
  window: number[];
  /** Sum of window, milliseconds. */
  windowMs: number;
  /** Shortest recent frame interval, kept across scale changes, milliseconds; 0 = none yet. */
  slotMs: number;
  /** Seconds since the last scale change. */
  sinceChangeS: number;
  /** +1 if the last change went up, -1 down, 0 none yet (or the undo of a useless step down). */
  lastChange: number;
  /** Seconds the load has allowed a step up without a break. */
  upReadyS: number;
  /** Current hold before the ceiling is tried again, seconds. */
  upHoldS: number;
  /** Scale the last step up came from; a failed step returns exactly there. */
  fallback: number;
  /** Scale that failed last (a step up to it missed the target); 0 = none. */
  ceiling: number;
  /** Scale of a failed step up whose cause is not judged yet; 0 = none. */
  suspect: number;
  /** Load predicted for the last step up when it was taken; 0 if it was a blind try. */
  triedLoad: number;
  /** triedLoad of the step that failed at the ceiling. */
  failedLoad: number;
  /** Seconds over budget at the smallest scale. */
  floorS: number;
  /** Seconds with large headroom at the largest scale. */
  headroomS: number;
  /** Scale a step down came from while its effect is not judged yet; 0 = none. */
  downFrom: number;
  /** Load just before that step down. */
  downLoad: number;
  /** Load at which a step down did not make the frames faster; 0 = none. */
  stuckLoad: number;
  /** Seconds since stuckLoad was set. */
  stuckS: number;
}

/** One measured frame. */
export interface FrameSample {
  /** Interval to the previous frame, milliseconds. */
  frameMs: number;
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
    window: [],
    windowMs: 0,
    slotMs: 0,
    sinceChangeS: config.cooldownS - config.warmupS,
    lastChange: 0,
    upReadyS: 0,
    upHoldS: config.upHoldS,
    fallback: quantizeScale(scale, config),
    ceiling: 0,
    suspect: 0,
    triedLoad: 0,
    failedLoad: 0,
    floorS: 0,
    headroomS: 0,
    downFrom: 0,
    downLoad: 0,
    stuckLoad: 0,
    stuckS: 0,
  };
}

/** A kilometre-scale camera cut replaces the visible world. Start with the measured harbour
 * scale on integrated graphics and let fresh samples describe the new shot. */
export function afterCinematicCut(
  state: AutoQualityState,
  distanceSq: number,
  config: AutoQualityConfig,
): AutoQualityState {
  if (!(distanceSq >= 1000 ** 2)) return state;
  const next = createAutoQualityState(Math.min(state.scale, 0.7), config);
  next.sinceChangeS = config.cooldownS;
  return next;
}

/** Snap a scale to the grid and the allowed range. */
export function quantizeScale(scale: number, config: AutoQualityConfig = AUTO_QUALITY): number {
  const clamped = Math.min(Math.max(scale, config.minScale), config.maxScale);
  const steps = Math.round((clamped - config.minScale) / config.quantum);
  return Math.min(config.maxScale, +(config.minScale + steps * config.quantum).toFixed(4));
}

/** Shortest frame interval taken as a display slot, ms: no display refreshes above 360 Hz. */
const MIN_SLOT_MS = 2.5;

/** Interpolated frame interval at a quantile of the non-empty sample window. */
function frameQuantile(values: readonly number[], quantile: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * quantile;
  const lower = Math.floor(index);
  return sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower);
}

/**
 * Feed one frame. The load is a frame interval quantile of a short window. The scale goes down
 * as soon as it misses the target, and up only after the load has left room for the larger
 * image for a while: by the frame time where the display does not cap it, else by trying. A
 * step up that misses goes straight back. If the old scale then holds, the step was the cause:
 * that scale becomes the ceiling and is tried again after a hold that doubles with every miss
 * (the limit of the machine, or a display whose frame pacing turns a near miss into half the
 * rate). If the old scale misses too, another program took the GPU: nothing is learnt from it.
 * Where judgeDown is on, a step down that does not make the frames faster is undone, and no new
 * one is tried while the load stays where it was. The dead band between downAt and upBelow and
 * the pause after a step down keep the scale from swinging.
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
  const window = [...previous.window, raw];
  let windowMs = previous.windowMs + raw;
  while (window.length > 1 && windowMs - window[0] >= config.windowS * 1000) {
    windowMs -= window.shift() ?? 0;
  }
  state.window = window;
  state.windowMs = windowMs;
  state.frameMs = frameQuantile(window, config.loadQuantile);
  // Two callbacks in one display slot (after a long task) are no slot of their own.
  if (raw >= MIN_SLOT_MS) {
    const drifted = state.slotMs * (1 + dt * config.slotDriftPerS);
    state.slotMs = state.slotMs === 0 ? raw : Math.min(raw, drifted);
  }
  state.sinceChangeS += dt;

  const frameLoad = state.frameMs / config.targetMs;
  const filled = windowMs >= config.minWindowS * 1000;
  const over = filled && frameLoad > config.downAt;
  // Room to grow is known only where nothing caps the frame time.
  const load = filled && frameLoad < config.uncappedBelow ? frameLoad : null;
  const atMin = state.scale <= config.minScale + 1e-6;
  const atMax = state.scale >= config.maxScale - 1e-6;
  const cost = (scale: number): number => config.fixedShare + scale * scale;

  state.floorS = over && atMin ? state.floorS + dt : 0;
  const roomy = atMax && load !== null && load < config.tierUpBelow;
  state.headroomS = roomy ? state.headroomS + dt : 0;
  let tier: 'down' | 'up' | null = null;
  if (state.floorS >= config.tierDownAfterS) {
    tier = 'down';
    state.floorS = 0;
  } else if (state.headroomS >= config.tierUpAfterS) {
    tier = 'up';
    state.headroomS = 0;
  }

  if (state.stuckLoad > 0) {
    state.stuckS += dt;
    const recovered = filled && !over;
    const heavier = filled && frameLoad > state.stuckLoad * config.stuckBand;
    if (recovered || heavier || state.stuckS >= config.stuckForS) {
      state.stuckLoad = 0;
      state.stuckS = 0;
    }
  }

  const settled = state.sinceChangeS >= config.cooldownS && filled;
  if (settled && state.suspect > 0) {
    if (over) {
      // Back at the scale that held before and still too slow: the load came from outside.
      state.upHoldS = config.upHoldS;
    } else {
      // The same scale failing again is the limit: wait twice as long before the next try.
      const again = Math.abs(state.ceiling - state.suspect) < 1e-6;
      state.upHoldS = again ? Math.min(state.upHoldS * 2, config.upHoldMaxS) : config.upHoldS * 2;
      state.ceiling = state.suspect;
      state.failedLoad = state.triedLoad;
    }
    state.suspect = 0;
  }

  let next = state.scale;
  let failed = false;
  let undone = false;
  if (settled && state.downFrom > 0) {
    // Did the smaller image make the frames faster? Less than half the expected gain: no.
    const gain = 1 - frameLoad / state.downLoad;
    const expected = 1 - cost(state.scale) / cost(state.downFrom);
    if (gain < config.judgeShare * expected) {
      next = state.downFrom;
      undone = true;
      state.stuckLoad = state.downLoad;
      state.stuckS = 0;
    }
    state.downFrom = 0;
  }
  if (settled && !undone) {
    if (over && !atMin && state.stuckLoad === 0) {
      failed = state.lastChange > 0 && state.sinceChangeS < config.failWindowS;
      // A failed step goes back to where it came from, whatever the frame pacing made of the
      // miss. Otherwise by the load; cost follows the pixels only in part, so this lands low.
      // Behind vsync a frame of k display slots only says it cost more than k - 1 of them:
      // a 33 ms median at 60 Hz is a near miss, worth one step, not a fifth of the pixels.
      const slots = state.slotMs > 0 ? state.frameMs / state.slotMs : 0;
      const k = Math.round(slots);
      const quantised = k >= 2 && k <= 4 && Math.abs(slots - k) < 0.04 * k;
      const known = quantised ? ((k - 1) * state.slotMs) / config.targetMs : frameLoad;
      const factor = Math.max(0.8, Math.sqrt(1 / Math.max(known, 1)));
      next = failed ? state.fallback : quantizeScale(state.scale * factor - 1e-6, config);
      if (next >= state.scale) next = quantizeScale(state.scale - config.quantum, config);
    } else if (!over && !atMax) {
      const grow = (to: number): number => cost(to) / cost(state.scale);
      let up = quantizeScale(state.scale + config.quantum, config);
      // Two steps at once where even that leaves clear headroom: fewer reallocations.
      const up2 = quantizeScale(state.scale + 2 * config.quantum, config);
      if (load !== null && load * grow(up2) < config.clearBelow) up = up2;
      const predicted = load === null ? null : load * grow(up);
      // Without a reading of the headroom a step is a try; it needs a steady frame time.
      const allowed = predicted === null ? frameLoad < 1.03 : predicted < config.upBelow;
      const calm = state.lastChange >= 0 || state.sinceChangeS >= config.afterDownS;
      state.upReadyS = allowed && calm ? state.upReadyS + dt : 0;
      // The ceiling is tried again only after its hold, unless the load has dropped so far
      // that the old failure says nothing any more.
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
    state.failedLoad = 0;
    state.upHoldS = config.upHoldS;
  }

  const scaleChanged = next !== state.scale;
  if (scaleChanged) {
    const wentUp = next > state.scale;
    if (failed) state.suspect = state.scale;
    if (wentUp && !undone) state.fallback = state.scale;
    if (!wentUp && !failed && config.judgeDown) {
      state.downFrom = state.scale;
      state.downLoad = frameLoad;
    }
    state.lastChange = undone ? 0 : wentUp ? 1 : -1;
    state.scale = next;
    state.sinceChangeS = 0;
    state.upReadyS = 0;
    // The window belongs to the old scale; restart it so the next decision sees the new one.
    state.window = [];
    state.windowMs = 0;
    state.frameMs = 0;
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
