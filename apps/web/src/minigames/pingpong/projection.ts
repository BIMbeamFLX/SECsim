/**
 * Pinhole view of the table from behind the player's end, for the 2D canvas. Pure.
 * Table frame as in logic.ts; h is the height above the table top, metres.
 */
import { RULES, TABLE } from './logic';

/** Camera distance behind the player's end of the table, metres (y = -lengthM/2 - this). */
const CAMERA_BACK_M = 3;
/** Camera height above the table top, metres. */
const CAMERA_UP_M = 2.2;
/** Table y that lands on the lower and upper fit lines. */
const FIT_NEAR_Y = -RULES.paddleLineM - 0.25;
const FIT_FAR_Y = RULES.paddleLineM + 0.25;
/** Screen share (from the top) of the two fit lines. */
const FIT_NEAR_SHARE = 0.86;
const FIT_FAR_SHARE = 0.24;

/** A point on screen with the perspective scale there, pixels per metre. */
export interface ScreenPoint {
  x: number;
  y: number;
  scale: number;
}

/** Projection for one canvas size. */
export interface TableProjection {
  readonly width: number;
  readonly height: number;
  toScreen(x: number, y: number, h?: number): ScreenPoint;
  /** Table x under a screen x on the given table line y (at paddle height). */
  tableX(screenX: number, y: number): number;
}

/** Fit the view so that both paddle lines are on screen. */
export function createTableProjection(width: number, height: number): TableProjection {
  const camY = -TABLE.lengthM / 2 - CAMERA_BACK_M;
  const inv = (y: number): number => 1 / Math.max(y - camY, 0.05);
  // Both fit lines solve sy = horizon + CAMERA_UP_M * focal / depth.
  const span = CAMERA_UP_M * (inv(FIT_NEAR_Y) - inv(FIT_FAR_Y));
  const focal = ((FIT_NEAR_SHARE - FIT_FAR_SHARE) * height) / span;
  // The view must not be wider than the canvas either.
  const widthFocal = (width * .96) / ((RULES.reachM + RULES.paddleHalfM) * 2 * inv(-RULES.paddleLineM));
  const f = Math.min(focal, widthFocal);
  // Centre the fitted playfield even when a tall phone limits it by width.
  const centreY = height * (FIT_NEAR_SHARE + FIT_FAR_SHARE) / 2;
  const horizon = centreY - CAMERA_UP_M * f * (inv(FIT_NEAR_Y) + inv(FIT_FAR_Y)) / 2;
  const cx = width / 2;
  return {
    width,
    height,
    toScreen(x: number, y: number, h = 0): ScreenPoint {
      const s = f * inv(y);
      return { x: cx + x * s, y: horizon + (CAMERA_UP_M - h) * s, scale: s };
    },
    tableX(screenX: number, y: number): number {
      return (screenX - cx) / (f * inv(y));
    },
  };
}
