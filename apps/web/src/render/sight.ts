/**
 * Line of sight for world labels. The depth test already cuts a label where a wall covers it;
 * this decides whether the label shows at all: a label whose anchor is behind the static world
 * fades out whole instead of being drawn half, and it does not flicker at an edge.
 */

/** A point in local metres. */
export interface SightPoint {
  x: number;
  y: number;
  z: number;
}

/** Whether the static world blocks the straight line between two points. */
export type SightTest = (from: SightPoint, to: SightPoint) => boolean;

/** Timing of the hysteresis. */
export interface SightSettings {
  /** A shown label hides once its line of sight was blocked for this long, seconds. */
  hideAfterS: number;
  /** A hidden label shows once its line of sight was free for this long, seconds. */
  showAfterS: number;
  /** Duration of the fade between shown and hidden, seconds. */
  fadeS: number;
}

/** Defaults for name plates: quick to hide, a little slower to come back. */
export const LABEL_SIGHT: SightSettings = { hideAfterS: 0.12, showAfterS: 0.3, fadeS: 0.18 };

/** How many sight lines the place labels test per frame; the rest keep their last reading. */
export const SIGHT_TESTS_PER_FRAME = 4;

/** The line of sight stops this far before the label, so the roof it stands on never blocks. */
export const SIGHT_MARGIN_M = 1;

/** Sight state of one label. */
export interface SightState {
  /** The settled decision: true while the label counts as in view. */
  shown: boolean;
  /** Last reading of the sight test. */
  blocked: boolean;
  /** How long the last reading has contradicted the decision, seconds. */
  heldS: number;
  /** Drawn strength, 0..1. */
  opacity: number;
}

/** A fresh state; labels start hidden so nothing flashes through a wall on the first frame. */
export function createSightState(shown = false): SightState {
  return { shown, blocked: !shown, heldS: 0, opacity: shown ? 1 : 0 };
}

/**
 * Advance a label's sight state by dt. blocked is this frame's reading, or null when the label
 * was not tested this frame (its last reading counts on). Returns the opacity, 0..1.
 */
export function stepSight(
  state: SightState,
  blocked: boolean | null,
  dt: number,
  cfg: SightSettings = LABEL_SIGHT,
): number {
  if (blocked !== null) state.blocked = blocked;
  if (state.blocked === state.shown) {
    state.heldS += dt;
    if (state.heldS >= (state.shown ? cfg.hideAfterS : cfg.showAfterS)) {
      state.shown = !state.shown;
      state.heldS = 0;
    }
  } else state.heldS = 0;
  const step = cfg.fadeS > 0 ? dt / cfg.fadeS : 1;
  state.opacity = state.shown
    ? Math.min(1, state.opacity + step)
    : Math.max(0, state.opacity - step);
  return state.opacity;
}

/**
 * Which of count labels to test this frame: up to perFrame of the candidates, taken in turn
 * starting after cursor. Returns the indices and the cursor for the next frame.
 */
export function pickSightTests(
  candidates: readonly boolean[],
  cursor: number,
  perFrame = SIGHT_TESTS_PER_FRAME,
): { picked: number[]; cursor: number } {
  const count = candidates.length;
  const picked: number[] = [];
  let last = cursor;
  for (let k = 1; k <= count && picked.length < perFrame; k += 1) {
    const i = (((cursor + k) % count) + count) % count;
    if (!candidates[i]) continue;
    picked.push(i);
    last = i;
  }
  return { picked, cursor: last };
}
