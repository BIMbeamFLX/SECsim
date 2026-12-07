/**
 * Downloaded PBR texture files: the manifest written by `tools/assets` and how to pick and load
 * the files of a quality tier. Parsing and picking are pure and run in tests.
 */
import type { Quality } from '../config';

/** Files of one texture set at one size, relative to the manifest. */
export interface TextureFiles {
  /** Base colour, sRGB. */
  map: string;
  /** Tangent space normal map, OpenGL convention. */
  normalMap: string;
  /** Packed data map: ambient occlusion in R, roughness in G, metalness in B. */
  arm: string;
}

/** One texture set of assets/textures/manifest.json. */
export interface TextureFileEntry {
  /** World size of one tile, metres. */
  repeatMeters: number;
  /** Mean base colour as sRGB bytes, or null if the manifest has none. */
  mean: [number, number, number] | null;
  /** Edge length in texels -> files, every size the tool derived. */
  sizes: Record<number, TextureFiles>;
  license: string;
  source: string;
  asset: string;
}

/** assets/textures/manifest.json */
export interface TextureManifest {
  textures: Record<string, TextureFileEntry>;
}

/** Edge length of file textures per quality tier, texels. */
export const FILE_TEXTURE_SIZE: Record<Quality, number> = { low: 512, medium: 1024, high: 2048 };

const NAME_RE = /^[a-z0-9_]+$/;
const PATH_RE = /^[a-z0-9_]+\/[a-z0-9_]+\.(jpg|png)$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseFiles(value: unknown): TextureFiles | null {
  if (!isRecord(value)) return null;
  const { map, normalMap, arm } = value;
  for (const path of [map, normalMap, arm]) {
    if (typeof path !== 'string' || !PATH_RE.test(path)) return null;
  }
  return { map: map as string, normalMap: normalMap as string, arm: arm as string };
}

function parseMean(value: unknown): [number, number, number] | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  if (!value.every((v) => typeof v === 'number' && v >= 0 && v <= 255)) return null;
  return [value[0], value[1], value[2]];
}

function parseEntry(value: unknown): TextureFileEntry | null {
  if (!isRecord(value) || !isRecord(value.sizes)) return null;
  const repeatMeters = value.repeatMeters;
  if (typeof repeatMeters !== 'number' || !(repeatMeters > 0) || !Number.isFinite(repeatMeters)) {
    return null;
  }
  const sizes: Record<number, TextureFiles> = {};
  for (const [key, raw] of Object.entries(value.sizes)) {
    const size = Number(key);
    const files = parseFiles(raw);
    if (Number.isInteger(size) && size > 0 && size <= 8192 && files) sizes[size] = files;
  }
  if (Object.keys(sizes).length === 0) return null;
  const text = (v: unknown): string => (typeof v === 'string' ? v : '');
  return {
    repeatMeters,
    mean: parseMean(value.mean),
    sizes,
    license: text(value.license),
    source: text(value.source),
    asset: text(value.asset),
  };
}

/** Validate a parsed manifest; malformed sets are dropped, null means unusable. */
export function parseTextureManifest(value: unknown): TextureManifest | null {
  if (!isRecord(value) || !isRecord(value.textures)) return null;
  const textures: Record<string, TextureFileEntry> = {};
  for (const [name, raw] of Object.entries(value.textures)) {
    const entry = NAME_RE.test(name) ? parseEntry(raw) : null;
    if (entry) textures[name] = entry;
  }
  return { textures };
}

/** Files of the largest size not above `wanted` texels, else of the smallest size offered. */
export function pickTextureFiles(
  entry: TextureFileEntry,
  wanted: number,
): { size: number; files: TextureFiles } {
  const sizes = Object.keys(entry.sizes)
    .map(Number)
    .sort((a, b) => b - a);
  const size = sizes.find((candidate) => candidate <= wanted) ?? sizes[sizes.length - 1];
  return { size, files: entry.sizes[size] };
}

/** Fetch and validate manifest.json below root (ends with "/"); null if absent or broken. */
export async function fetchTextureManifest(root: string): Promise<TextureManifest | null> {
  try {
    const response = await fetch(`${root}manifest.json`);
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !type.includes('json')) return null;
    return parseTextureManifest(await response.json());
  } catch {
    return null;
  }
}

/** Load and decode an image off the main thread; rejects if it is missing or broken. */
export async function loadTextureImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  // Before src: WebGL rejects a cross-origin picture (CDN asset base) loaded without CORS.
  image.crossOrigin = 'anonymous';
  image.decoding = 'async';
  image.src = url;
  await image.decode();
  return image;
}

/** True for an ImageBitmap, which this module decodes with its rows already flipped. */
export function isFlippedBitmap(image: unknown): image is ImageBitmap {
  return typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap;
}

/**
 * Load a texture file as an ImageBitmap decoded off the main thread, rows flipped for WebGL
 * (texture.flipY must then be false) and colours untouched. It uploads two to three times
 * faster than an image element. Falls back to loadTextureImage without createImageBitmap.
 */
export async function loadTextureBitmap(url: string): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'undefined') return loadTextureImage(url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return createImageBitmap(await response.blob(), {
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
}
