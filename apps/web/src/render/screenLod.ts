/**
 * Screen-space sizes for level-of-detail decisions. A distance threshold in metres only says
 * how large something is on screen for one viewport and one field of view; these helpers turn
 * pixels into distances for the view at hand, so a small window or a wide lens draws less and
 * a zoomed shot draws more. Pure functions, no three.
 */

/** The view the metre thresholds of the layers were tuned for. */
export const REFERENCE_VIEW = { heightPx: 1080, fovDeg: 50 } as const;

/** Range the view scale is held in, so an odd window or lens never empties or floods a layer. */
export const VIEW_SCALE_RANGE = { min: 0.6, max: 2.5 } as const;

/** Pixels that one metre covers at one metre distance (at the centre of the view). */
export function pixelsPerMetreAt1m(heightPx: number, fovDeg: number): number {
  const half = (Math.min(Math.max(fovDeg, 1), 170) * Math.PI) / 360;
  return Math.max(heightPx, 1) / (2 * Math.tan(half));
}

/** Height on screen, in pixels, of something sizeM tall at distanceM. */
export function projectedPx(
  sizeM: number,
  distanceM: number,
  heightPx: number,
  fovDeg: number,
): number {
  return (sizeM * pixelsPerMetreAt1m(heightPx, fovDeg)) / Math.max(distanceM, 1e-6);
}

/** Distance in metres at which something sizeM tall covers px pixels. */
export function distanceForPx(sizeM: number, px: number, heightPx: number, fovDeg: number): number {
  return (sizeM * pixelsPerMetreAt1m(heightPx, fovDeg)) / Math.max(px, 1e-6);
}

/**
 * Factor on distance thresholds tuned for REFERENCE_VIEW: 1 there, larger for a taller
 * viewport or a narrower lens (things are bigger on screen, so detail must reach further),
 * smaller for a small window or a wide lens. Clamped to VIEW_SCALE_RANGE.
 */
export function viewScale(heightPx: number, fovDeg: number): number {
  const scale =
    pixelsPerMetreAt1m(heightPx, fovDeg) /
    pixelsPerMetreAt1m(REFERENCE_VIEW.heightPx, REFERENCE_VIEW.fovDeg);
  return Math.min(Math.max(scale, VIEW_SCALE_RANGE.min), VIEW_SCALE_RANGE.max);
}

/** Height of the drawing buffer in pixels; the reference height without a canvas (tests). */
export function drawingHeightPx(renderer: { domElement?: { height?: number } }, scale = 1): number {
  const height = renderer.domElement?.height;
  const bufferHeight = typeof height === 'number' && height > 0 ? height : REFERENCE_VIEW.heightPx;
  return Math.max(1, Math.round(bufferHeight * scale));
}

let drawingHeight: number = REFERENCE_VIEW.heightPx;

/** Tell the helpers the height of the drawing buffer; the app calls it on every resize. */
export function setDrawingHeightPx(heightPx: number): void {
  if (heightPx > 0) drawingHeight = heightPx;
}

/** Height of the drawing buffer as last set, for objects that only get the camera. */
export function currentDrawingHeightPx(): number {
  return drawingHeight;
}

/**
 * A view scale that follows the camera without flicker: it moves only once the wanted scale
 * differs by more than the band, so the lens easing while sprinting does not switch levels
 * back and forth.
 */
export function steadyViewScale(current: number, wanted: number, band = 0.08): number {
  if (!(current > 0)) return wanted;
  return Math.abs(wanted / current - 1) > band ? wanted : current;
}

/** Quality tier names, as in config.ts; repeated here so this module stays free of imports. */
export type DetailTier = 'low' | 'medium' | 'high';

let detailTier: DetailTier = 'medium';

/** Tell the helpers the quality tier; the app calls it with every resize and tier change. */
export function setDetailTier(tier: DetailTier): void {
  detailTier = tier;
}

/** The quality tier as last set, for objects that only get the camera. */
export function currentDetailTier(): DetailTier {
  return detailTier;
}
