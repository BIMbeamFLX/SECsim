/**
 * Pixel work for the terrain texture arrays: reading sets of the registry at a common size and
 * packing them. The packing functions are pure; only readTexturePixels needs a canvas.
 */
import type { Texture } from 'three';
import { srgbByteToLinear } from './layers';

interface PixelImage {
  data?: ArrayBufferView | null;
  width: number;
  height: number;
}

const LINEAR = Float32Array.from({ length: 256 }, (_, byte) => srgbByteToLinear(byte));

/** Flip RGBA rows in place, so the first row becomes the last. */
export function flipRows(pixels: Uint8Array, size: number): void {
  const row = size * 4;
  const swap = new Uint8Array(row);
  for (let y = 0; y < size >> 1; y += 1) {
    const top = y * row;
    const bottom = (size - 1 - y) * row;
    swap.set(pixels.subarray(top, top + row));
    pixels.copyWithin(top, bottom, bottom + row);
    pixels.set(swap, bottom);
  }
}

/** RGBA8 pixels of a texture at size x size, first row = v 0; resamples through a canvas. */
export function readTexturePixels(texture: Texture, size: number): Uint8Array {
  const image = texture.image as PixelImage & CanvasImageSource;
  const raw = image.data;
  if (raw && image.width === size && image.height === size) {
    return new Uint8Array(raw.buffer, raw.byteOffset, size * size * 4).slice();
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('2D canvas is not available');
  if (raw) {
    const source = document.createElement('canvas');
    source.width = image.width;
    source.height = image.height;
    const bytes = new Uint8ClampedArray(image.width * image.height * 4);
    bytes.set(new Uint8Array(raw.buffer, raw.byteOffset, bytes.length));
    source.getContext('2d')?.putImageData(new ImageData(bytes, image.width, image.height), 0, 0);
    g.drawImage(source, 0, 0, size, size);
    return new Uint8Array(g.getImageData(0, 0, size, size).data.buffer);
  }
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, 0, 0, size, size);
  const pixels = new Uint8Array(g.getImageData(0, 0, size, size).data.buffer);
  // Image elements and canvases keep their top row first; texture bitmaps come flipped.
  if (texture.flipY) flipRows(pixels, size);
  return pixels;
}

/** Mean colour of sRGB RGBA8 pixels in linear light. */
export function measureMeanLinear(pixels: Uint8Array): [number, number, number] {
  const sum = [0, 0, 0];
  const step = 4 * 7;
  let count = 0;
  for (let i = 0; i + 2 < pixels.length; i += step) {
    for (let k = 0; k < 3; k += 1) sum[k] += LINEAR[pixels[i + k]];
    count += 1;
  }
  const n = Math.max(count, 1);
  return [sum[0] / n, sum[1] / n, sum[2] / n];
}

/**
 * Write a height estimate into the alpha channel of colour pixels: luminance, spread to the
 * range mean +- 2 sigma. Bright blades and stones stand proud, which drives the layer blend.
 */
export function writeHeightAlpha(pixels: Uint8Array): void {
  const count = pixels.length / 4;
  let sum = 0;
  let squares = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const luma = 0.3 * pixels[i] + 0.59 * pixels[i + 1] + 0.11 * pixels[i + 2];
    sum += luma;
    squares += luma * luma;
  }
  const mean = sum / Math.max(count, 1);
  const sigma = Math.sqrt(Math.max(squares / Math.max(count, 1) - mean * mean, 1));
  const low = mean - 2 * sigma;
  const scale = 255 / (4 * sigma);
  for (let i = 0; i < pixels.length; i += 4) {
    const luma = 0.3 * pixels[i] + 0.59 * pixels[i + 1] + 0.11 * pixels[i + 2];
    pixels[i + 3] = Math.min(Math.max(Math.round((luma - low) * scale), 0), 255);
  }
}

/** Pack normal xy (RG), roughness (B) and ambient occlusion (A) from a normal and an arm map. */
export function packNormalRoughAo(normal: Uint8Array, arm: Uint8Array): Uint8Array {
  const out = new Uint8Array(normal.length);
  for (let i = 0; i < normal.length; i += 4) {
    out[i] = normal[i];
    out[i + 1] = normal[i + 1];
    out[i + 2] = arm[i + 1];
    out[i + 3] = arm[i];
  }
  return out;
}
