/**
 * Shading inputs of the island material per raster node: the baked openness, curvature and
 * rock maps packed into one RGBA texture, and the heights as a half-float texture for the
 * per-pixel ridge shadows and the cloud bank's soft contact with the slopes.
 */
import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RGBAFormat,
} from 'three';
import type { CollageMaps } from './collage';
import type { BackdropGrid } from './format';

/** Neutral shade without baked maps: open sky, flat, no bare rock. */
export const NEUTRAL_SHADE = { ao: 230, curvature: 128, rock: 0 } as const;
/** Sea nodes are lowered this far in the height texture, like the backdrop mesh, metres. */
export const HEIGHT_SEABED_SINK_M = 12;

/**
 * RGBA8 pixels, one per node: R openness, G curvature, B rock, A 255 where baked maps exist
 * and 0 where the neutral stand-in is used.
 */
export function buildShadePixels(count: number, maps: CollageMaps | null): Uint8Array {
  const pixels = new Uint8Array(count * 4);
  const usable =
    maps && maps.ao.length === count && maps.curvature.length === count &&
    maps.rock.length === count;
  for (let i = 0; i < count; i += 1) {
    const o = i * 4;
    if (usable) {
      pixels[o] = maps.ao[i];
      pixels[o + 1] = maps.curvature[i];
      pixels[o + 2] = maps.rock[i];
      pixels[o + 3] = 255;
    } else {
      pixels[o] = NEUTRAL_SHADE.ao;
      pixels[o + 1] = NEUTRAL_SHADE.curvature;
      pixels[o + 2] = NEUTRAL_SHADE.rock;
    }
  }
  return pixels;
}

/** Half-float heights per node, sea lowered below the water like the backdrop surface. */
export function buildHeightHalf(grid: BackdropGrid): Uint16Array {
  const out = new Uint16Array(grid.heights.length);
  for (let i = 0; i < out.length; i += 1) {
    const h = grid.heights[i];
    out[i] = DataUtils.toHalfFloat(h > grid.seaLevel ? h : grid.seaLevel - HEIGHT_SEABED_SINK_M);
  }
  return out;
}

/** Texture of buildShadePixels output. */
export function createShadeTexture(pixels: Uint8Array, grid: BackdropGrid): DataTexture {
  const texture = new DataTexture(pixels, grid.cols, grid.rows, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Linear-filtered half-float height texture (no mipmaps: it is traced, not shown). */
export function createHeightTexture(grid: BackdropGrid): DataTexture {
  const texture = new DataTexture(
    buildHeightHalf(grid),
    grid.cols,
    grid.rows,
    RedFormat,
    HalfFloatType,
  );
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.unpackAlignment = 2;
  texture.needsUpdate = true;
  return texture;
}
