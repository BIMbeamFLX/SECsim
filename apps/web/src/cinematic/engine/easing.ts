/** Easing curves on [0, 1]; every curve maps 0 to 0 and 1 to 1. */
import type { EaseName } from './types';

/** Clamp to [0, 1]; NaN becomes 0. */
export function clamp01(value: number): number {
  if (!(value > 0)) return 0;
  return value < 1 ? value : 1;
}

const CURVES: Record<EaseName, (t: number) => number> = {
  linear: (t) => t,
  step: (t) => (t < 1 ? 0 : 1),
  smooth: (t) => t * t * (3 - 2 * t),
  inQuad: (t) => t * t,
  outQuad: (t) => t * (2 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - 4 * (1 - t) ** 3),
  inOutSine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
};

/** Names of all easing curves. */
export const EASE_NAMES = Object.keys(CURVES) as EaseName[];

/** Apply an easing curve to a clamped parameter. */
export function ease(name: EaseName | undefined, t: number): number {
  return CURVES[name ?? 'inOutSine'](clamp01(t));
}

/** Linear interpolation. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
