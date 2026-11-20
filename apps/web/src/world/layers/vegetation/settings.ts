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
  /** Radius of the ground tufts around the player, metres. */
  tuftRadiusM: number;
  /** Spacing of the tuft lattice, metres. */
  tuftSpacingM: number;
  /** Edge of one leaf atlas tile, texels. */
  atlasTilePx: number;
  /** Edge of one billboard atlas cell, texels. */
  impostorCellPx: number;
  /** Triangles the layer may submit per frame. */
  triangleBudget: number;
  /** Instances per model for the near and the simplified levels. */
  capacity: [number, number];
}

/** Budgets per tier. Medium is tuned for at most 500 k triangles in view. */
export const VEGETATION_SETTINGS: Record<Quality, VegetationSettings> = {
  low: {
    density: 0.5,
    maxPlants: 60000,
    nearM: 38,
    realNearM: 12,
    midM: 150,
    farPerMetre: 180,
    tuftRadiusM: 14,
    tuftSpacingM: 1,
    atlasTilePx: 128,
    impostorCellPx: 64,
    triangleBudget: 130000,
    capacity: [400, 2500],
  },
  medium: {
    density: 1,
    maxPlants: 190000,
    nearM: 70,
    realNearM: 24,
    midM: 270,
    farPerMetre: 260,
    tuftRadiusM: 30,
    tuftSpacingM: 0.6,
    atlasTilePx: 256,
    impostorCellPx: 128,
    triangleBudget: 470000,
    capacity: [900, 6000],
  },
  high: {
    density: 1.35,
    maxPlants: 300000,
    nearM: 110,
    realNearM: 40,
    midM: 460,
    farPerMetre: 340,
    tuftRadiusM: 42,
    tuftSpacingM: 0.5,
    atlasTilePx: 256,
    impostorCellPx: 256,
    triangleBudget: 1100000,
    capacity: [2000, 14000],
  },
};
