/**
 * Real bark for the procedural trunks: a downloaded bark photo replaces the painted bark tiles
 * of the leaf atlas, as grey values so that the vertex colours still set the hue per species.
 */
import type { DataTexture } from 'three';
import { ATLAS_GRID, Tile, type TileId } from './atlas';

/** Bark photo below the asset base URL (CC0, fetched by tools/assets). */
export const BARK_URL = 'assets/textures/palm_bark/diff.jpg';

/** Mean brightness of a bark tile, sRGB 0..1; vertex colours multiply it. */
const BARK_TONE = 0.74;

/** Factor on the contrast of the photo, which is rather flat. */
const BARK_CONTRAST = 1.7;

/**
 * Write a square RGBA photo of tilePx texels into one tile of the atlas pixels as warm grey
 * around the bark tone. The tile becomes opaque.
 */
export function writeBarkTile(
  pixels: Uint8Array,
  tilePx: number,
  tile: TileId,
  photo: ArrayLike<number>,
): void {
  const size = tilePx * ATLAS_GRID;
  const count = tilePx * tilePx;
  let mean = 0;
  for (let i = 0; i < count; i += 1) {
    mean += photo[i * 4] + photo[i * 4 + 1] + photo[i * 4 + 2];
  }
  mean = Math.max(mean / (count * 3), 1);
  const col = tile % ATLAS_GRID;
  const row = Math.floor(tile / ATLAS_GRID);
  for (let y = 0; y < tilePx; y += 1) {
    for (let x = 0; x < tilePx; x += 1) {
      const i = (y * tilePx + x) * 4;
      const lum = (photo[i] + photo[i + 1] + photo[i + 2]) / 3 / mean;
      const tone = Math.min(Math.max(BARK_TONE * (1 + (lum - 1) * BARK_CONTRAST), 0.2), 1) * 255;
      const o = ((row * tilePx + y) * size + col * tilePx + x) * 4;
      pixels[o] = Math.round(tone);
      pixels[o + 1] = Math.round(tone * 0.98);
      pixels[o + 2] = Math.round(tone * 0.95);
      pixels[o + 3] = 255;
    }
  }
}

async function loadPhoto(url: string, tilePx: number): Promise<Uint8ClampedArray | null> {
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = tilePx;
    canvas.height = tilePx;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0, tilePx, tilePx);
    return context.getImageData(0, 0, tilePx, tilePx).data;
  } catch {
    return null;
  }
}

/** Put the bark photo into the bark tiles of the atlas. False (atlas untouched) if it fails. */
export async function applyRealBark(
  atlas: DataTexture,
  tilePx: number,
  url: string,
): Promise<boolean> {
  const photo = await loadPhoto(url, tilePx);
  const pixels = atlas.image.data;
  if (!photo || !(pixels instanceof Uint8Array)) return false;
  writeBarkTile(pixels, tilePx, Tile.Bark, photo);
  writeBarkTile(pixels, tilePx, Tile.PalmTrunk, photo);
  atlas.needsUpdate = true;
  return true;
}
