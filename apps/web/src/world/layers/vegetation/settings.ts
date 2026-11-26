import type { Quality } from '../../../config';

/** Vegetation budget of one quality tier. */
export interface VegetationSettings {
  /** Plants per area relative to medium. */
  density: number;
  /** Upper bound for placed plants. */
  maxPlants: number;
  /** Full detail inside this distance, metres. */
  nearM: number;
  /** Real plant sets show their finest of three levels inside this distance, metres. */
  realNearM: number;
  /** Simplified meshes up to this distance, billboards beyond, metres. */
  midM: number;
  /** Billboards are visible up to this many metres per metre of plant height. */
  farPerMetre: number;
  /**
   * Billboard chunks beyond this distance draw one camera-facing quad per plant instead of
   * two crossed ones; metres in the reference view (render/screenLod), scaled with the view.
   */
  facingM: number;
  /** Radius of the ground tufts around the player, metres. */
  tuftRadiusM: number;
  /** Spacing of the tuft lattice, metres. */
  tuftSpacingM: number;
  /** Edge of one leaf atlas tile, texels. */
  atlasTilePx: number;
  /** Edge of one billboard atlas cell, texels. */
  impostorCellPx: number;
  /** Instances per model for the near and the simplified levels. */
  capacity: [number, number];
}

/** Density and detail per tier; the triangle budget is CONFIG.quality[tier].layerTriangles. */
export const VEGETATION_SETTINGS: Record<Quality, VegetationSettings> = {
  low: {
    density: 0.5,
    maxPlants: 60000,
    nearM: 38,
    realNearM: 12,
    midM: 150,
    farPerMetre: 180,
    facingM: 450,
    tuftRadiusM: 14,
    tuftSpacingM: 1,
    atlasTilePx: 128,
    impostorCellPx: 64,
    capacity: [400, 2500],
  },
  medium: {
    density: 1,
    maxPlants: 190000,
    nearM: 70,
    realNearM: 24,
    midM: 270,
    farPerMetre: 260,
    facingM: 650,
    tuftRadiusM: 30,
    tuftSpacingM: 0.6,
    atlasTilePx: 256,
    impostorCellPx: 128,
    capacity: [900, 6000],
  },
  high: {
    density: 1.35,
    maxPlants: 300000,
    nearM: 110,
    realNearM: 40,
    midM: 460,
    farPerMetre: 340,
    facingM: 1500,
    tuftRadiusM: 42,
    tuftSpacingM: 0.5,
    atlasTilePx: 256,
    impostorCellPx: 256,
    capacity: [2000, 14000],
  },
};

/**
 * A plant hands over from its mesh to its billboard this many metres away per metre of its
 * height, at least HANDOVER_MIN_M and at most midM of the tier: a tree of 9 m and more keeps
 * its mesh as far as before, a shrub of 4 m becomes a billboard at 120 m, where it is still
 * 40 px tall in the reference view (render/screenLod).
 */
export const HANDOVER_PER_METRE = 30;
export const HANDOVER_MIN_M = 90;

/** Distance at which a plant model of a height gives way to its billboard, metres. */
export function handoverM(heightM: number, midM: number): number {
  return Math.min(midM, Math.max(HANDOVER_MIN_M, heightM * HANDOVER_PER_METRE));
}
