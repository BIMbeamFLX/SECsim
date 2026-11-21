/**
 * Photographed skies (equirectangular .hdr) as a source of fill light: the sun is cut out,
 * the sky is reduced to a small table of its upper half and measured, so the sky layer can
 * turn it towards the sun and scale it to the light level of its own atmosphere model.
 */
import {
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  FloatType,
  HalfFloatType,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
} from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { Rgb } from './atmosphere';

/** Pixels brighter than this many times the median sky are the sun and its glare. */
const SUN_CUT_FACTOR = 10;

/** Upper half of a sky panorama, sun removed. */
export interface SkyHdriTable {
  /** RGBA per texel, row 0 at the horizon, last row at the zenith; column 0 at azimuth -pi. */
  data: Float32Array;
  width: number;
  height: number;
  /** Azimuth of the sun in the panorama, radians, atan2(z, x) of the table's own frame. */
  sunAzimuth: number;
  /** Elevation of the sun in the panorama, radians. */
  sunElevation: number;
  /** Irradiance of the table on a level surface, sun excluded. */
  irradiance: Rgb;
}

function luma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Reduce an equirectangular panorama (rows top to bottom, `channels` floats per pixel) to a
 * table of its upper half that is targetWidth wide. Returns null for unusable input.
 */
export function prepareSkyHdri(
  source: ArrayLike<number>,
  width: number,
  height: number,
  channels: number,
  targetWidth: number,
): SkyHdriTable | null {
  const step = Math.max(1, Math.floor(width / targetWidth));
  const outWidth = Math.floor(width / step);
  const outHeight = Math.floor(height / 2 / step);
  if (outWidth < 4 || outHeight < 2 || source.length < width * height * channels) return null;

  const blocks = new Float32Array(outWidth * outHeight);
  let sunBlock = 0;
  for (let j = 0; j < outHeight; j += 1) {
    for (let i = 0; i < outWidth; i += 1) {
      let sum = 0;
      for (let y = 0; y < step; y += 1) {
        const row = (outHeight - 1 - j) * step + y;
        for (let x = 0; x < step; x += 1) {
          const at = (row * width + i * step + x) * channels;
          sum += luma(source[at], source[at + 1], source[at + 2]);
        }
      }
      const index = j * outWidth + i;
      blocks[index] = sum / (step * step);
      if (blocks[index] > blocks[sunBlock]) sunBlock = index;
    }
  }
  const sorted = Float32Array.from(blocks).sort();
  const median = sorted[sorted.length >> 1];
  if (!(median > 0) || !Number.isFinite(blocks[sunBlock])) return null;
  const cut = median * SUN_CUT_FACTOR;

  const data = new Float32Array(outWidth * outHeight * 4);
  const irradiance: Rgb = [0, 0, 0];
  const solid = ((2 * Math.PI) / outWidth) * (Math.PI / 2 / outHeight);
  for (let j = 0; j < outHeight; j += 1) {
    const elevation = ((j + 0.5) / outHeight) * (Math.PI / 2);
    const weight = Math.sin(elevation) * Math.cos(elevation) * solid;
    for (let i = 0; i < outWidth; i += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let y = 0; y < step; y += 1) {
        const row = (outHeight - 1 - j) * step + y;
        for (let x = 0; x < step; x += 1) {
          const at = (row * width + i * step + x) * channels;
          const value = luma(source[at], source[at + 1], source[at + 2]);
          const scale = value > cut ? cut / value : 1;
          r += source[at] * scale;
          g += source[at + 1] * scale;
          b += source[at + 2] * scale;
        }
      }
      const count = step * step;
      const out = (j * outWidth + i) * 4;
      data[out] = r / count;
      data[out + 1] = g / count;
      data[out + 2] = b / count;
      data[out + 3] = 1;
      irradiance[0] += data[out] * weight;
      irradiance[1] += data[out + 1] * weight;
      irradiance[2] += data[out + 2] * weight;
    }
  }
  const sunColumn = sunBlock % outWidth;
  const sunRow = Math.floor(sunBlock / outWidth);
  return {
    data,
    width: outWidth,
    height: outHeight,
    sunAzimuth: ((sunColumn + 0.5) / outWidth) * 2 * Math.PI - Math.PI,
    sunElevation: ((sunRow + 0.5) / outHeight) * (Math.PI / 2),
    irradiance,
  };
}

/** A prepared sky on the GPU. */
export interface SkyHdri {
  texture: DataTexture;
  sunAzimuth: number;
  irradiance: Rgb;
}

/** Upload a prepared table as a half-float texture that wraps around the horizon. */
export function createSkyHdriTexture(table: SkyHdriTable): DataTexture {
  const half = new Uint16Array(table.data.length);
  for (let i = 0; i < half.length; i += 1) {
    half[i] = DataUtils.toHalfFloat(Math.min(table.data[i], 65000));
  }
  const texture = new DataTexture(half, table.width, table.height, RGBAFormat, HalfFloatType);
  texture.name = 'sky-hdri';
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** True if the bytes start like a Radiance .hdr file. */
export function isRadianceFile(bytes: Uint8Array): boolean {
  return bytes.length > 10 && bytes[0] === 0x23 && bytes[1] === 0x3f;
}

/**
 * Fetch and prepare one sky; null if the file is missing or not a Radiance picture, so the
 * caller keeps its procedural light.
 */
export async function loadSkyHdri(url: string, targetWidth: number): Promise<SkyHdri | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    if (!isRadianceFile(new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 16)))) return null;
    const parsed = new HDRLoader().setDataType(FloatType).parse(buffer) as {
      width: number;
      height: number;
      data: Float32Array;
    };
    const channels = Math.round(parsed.data.length / (parsed.width * parsed.height));
    const table = prepareSkyHdri(parsed.data, parsed.width, parsed.height, channels, targetWidth);
    if (!table) return null;
    return {
      texture: createSkyHdriTexture(table),
      sunAzimuth: table.sunAzimuth,
      irradiance: table.irradiance,
    };
  } catch {
    return null;
  }
}

/** Files to try for a sky at a width: the copy tools/assets derived, then the original. */
export function skyHdriUrls(base: string, name: string, width: number): string[] {
  return [`${base}${name}_${width}.hdr`, `${base}${name}.hdr`];
}

/** Load the first of urls that is a usable sky; null if none is. */
export async function loadFirstSkyHdri(
  urls: readonly string[],
  targetWidth: number,
): Promise<SkyHdri | null> {
  for (const url of urls) {
    const sky = await loadSkyHdri(url, targetWidth);
    if (sky) return sky;
  }
  return null;
}
