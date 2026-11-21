/**
 * Texture registry. Layers ask for a set by name; where the pixels come from is hidden here.
 * Without downloaded assets every set is generated (texgen.ts). With the manifest written by
 * `tools/assets` (assets/textures/manifest.json) the listed names come from PBR files instead.
 *
 * File sets never block: get() returns at once with small stand-in pixels, the files of the
 * quality tier load in the background and replace the image of the very same Texture objects.
 * Materials that reference the textures update by themselves; code that copies pixels or clones
 * a texture has to wait for `set.ready`. If a file fails the set falls back to the generator.
 *
 * Sets are shared and owned by the registry: never dispose them in a layer. UVs are expected in
 * tiles (metres / repeatMeters). For a different repeat use texture.clone() after `ready`.
 */
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  Texture,
  UnsignedByteType,
} from 'three';
import { CONFIG, type Quality } from '../config';
import {
  FILE_TEXTURE_SIZE,
  fetchTextureManifest,
  isFlippedBitmap,
  loadTextureBitmap,
  pickTextureFiles,
  type TextureFileEntry,
  type TextureManifest,
} from './texfiles';
import {
  generateTexturePixels,
  isTextureName,
  TEXTURE_NAMES,
  type TextureName,
  type TexturePixels,
} from './texgen';
import { canGenerateOffThread, generateTexturePixelsAsync } from './texgenPool';

export { TEXTURE_NAMES, type TextureName } from './texgen';
export { FILE_TEXTURE_SIZE, type TextureFileEntry, type TextureManifest } from './texfiles';

/** One PBR texture set, ready for MeshStandardMaterial. */
export interface TextureSet {
  name: string;
  /** Base colour, sRGB. */
  map: Texture;
  /** Tangent space normal map, OpenGL convention. */
  normalMap: Texture;
  /** Roughness in the green channel. */
  roughnessMap: Texture;
  /** Ambient occlusion in the red channel, or null if the set has none. */
  aoMap: Texture | null;
  /** Metalness in the blue channel (same image as roughnessMap), or null if the set has none. */
  metalnessMap: Texture | null;
  /** World size of one tile, metres. Fixed from the first get(), also while files load. */
  repeatMeters: number;
  /** Where the pixels shown right now come from; turns to 'file' once the files are in. */
  source: 'procedural' | 'file';
  /** Mean base colour, linear RGB, for file sets whose manifest entry has one. */
  meanColor: [number, number, number] | null;
  /** Resolves when the final pixels are in place (files or generated fallback); never rejects. */
  ready: Promise<void>;
}

/** Cache of texture sets by name and quality. */
export interface TextureRegistry {
  /** Shared set for a name; created on first use, then cached. Throws for unknown names. */
  get(name: TextureName | (string & {}), quality?: Quality): TextureSet;
  /** Whether a name can be resolved. */
  has(name: string): boolean;
  /** All resolvable names. */
  names(): string[];
  /** Replace a name by a ready set for all qualities; the registry takes ownership. */
  override(name: string, set: TextureSet): void;
  /** Read manifest.json below baseUrl (no images yet); returns the names files exist for. */
  loadOverrides(baseUrl: string): Promise<string[]>;
  /** Resolves when no file set is loading any more. */
  whenIdle(): Promise<void>;
  /** Upper bound of anisotropic filtering, from the renderer capabilities. */
  setMaxAnisotropy(max: number): void;
  /** Quality used when get() is called without one. */
  setDefaultQuality(quality: Quality): void;
  /** Free sets of all other qualities, e.g. after a quality switch. */
  releaseExcept(quality: Quality): void;
  /** Free all GPU memory; the registry stays usable and regenerates on demand. */
  dispose(): void;
}

/** Edge length of the generated stand-in shown while files load, texels. */
const STAND_IN_SIZE = 64;
const NEUTRAL_NORMAL = [128, 128, 255] as const;
const NEUTRAL_ARM = [255, 235, 0] as const;
const DEFAULT_MEAN = [128, 128, 128] as const;

function configure(texture: Texture, colour: boolean, anisotropy: number): void {
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  texture.needsUpdate = true;
}

function dataTexture(
  pixels: Uint8Array<ArrayBuffer>,
  size: number,
  colour: boolean,
  anisotropy: number,
): DataTexture {
  const texture = new DataTexture(pixels, size, size, RGBAFormat, UnsignedByteType);
  configure(texture, colour, anisotropy);
  return texture;
}

/**
 * 2D context of a stand-in canvas, kept in main memory: the terrain reads these canvases
 * back, and reading a GPU canvas stalls for tens of milliseconds each time.
 */
function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  return canvas.getContext('2d', { willReadFrequently: true });
}

/** Draw RGBA rows (first row = v 0) into a canvas, which keeps its first row at the top. */
function drawPixels(canvas: HTMLCanvasElement, pixels: Uint8Array, size: number): void {
  canvas.width = size;
  canvas.height = size;
  const flipped = new Uint8ClampedArray(pixels.length);
  const row = size * 4;
  for (let y = 0; y < size; y += 1) {
    flipped.set(pixels.subarray(y * row, (y + 1) * row), (size - 1 - y) * row);
  }
  context2d(canvas)?.putImageData(new ImageData(flipped, size, size), 0, 0);
}

function fillCanvas(canvas: HTMLCanvasElement, rgb: readonly number[]): void {
  canvas.width = 4;
  canvas.height = 4;
  const g = context2d(canvas);
  if (!g) return;
  g.fillStyle = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  g.fillRect(0, 0, 4, 4);
}

/**
 * Give a texture a new image of another size: the old GPU storage cannot be resized. An
 * ImageBitmap arrives with its rows flipped already, so the texture does not flip it again.
 */
function replaceImage(
  texture: Texture,
  image: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
): void {
  texture.dispose();
  texture.image = image;
  texture.flipY = !isFlippedBitmap(image);
  texture.needsUpdate = true;
}

function disposeSet(set: TextureSet): void {
  set.map.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
  set.aoMap?.dispose();
}

function srgbToLinear(byte: number): number {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

const DONE: Promise<void> = Promise.resolve();

/** Create an empty registry. */
export function createTextureRegistry(): TextureRegistry {
  const cache = new Map<string, TextureSet>();
  const overrides = new Map<string, TextureSet>();
  const loading = new Set<Promise<void>>();
  const released = new WeakSet<TextureSet>();
  let manifest: TextureManifest | null = null;
  let manifestRoot = '';
  let maxAnisotropy = 1;
  let defaultQuality: Quality = CONFIG.defaultQuality;

  const anisotropyOf = (quality: Quality): number =>
    Math.max(1, Math.min(CONFIG.quality[quality].anisotropy, maxAnisotropy));

  function generate(name: TextureName, quality: Quality): TextureSet {
    const anisotropy = anisotropyOf(quality);
    const size = CONFIG.quality[quality].textureSize;
    if (size > STAND_IN_SIZE && canGenerateOffThread()) return generateLater(name, quality);
    const pixels = generateTexturePixels(name, size);
    const orm = dataTexture(pixels.orm, pixels.size, false, anisotropy);
    return {
      name,
      map: dataTexture(pixels.albedo, pixels.size, true, anisotropy),
      normalMap: dataTexture(pixels.normal, pixels.size, false, anisotropy),
      roughnessMap: orm,
      aoMap: orm,
      metalnessMap: orm,
      repeatMeters: pixels.repeatMeters,
      source: 'procedural',
      meanColor: null,
      ready: DONE,
    };
  }

  /**
   * A built-in set whose full pixels a worker generates while get() returns with a stand-in,
   * like a file set: canvases that are drawn again once the pixels arrive.
   */
  function generateLater(name: TextureName, quality: Quality): TextureSet {
    const anisotropy = anisotropyOf(quality);
    const small = generateTexturePixels(name, STAND_IN_SIZE);
    const canvases = [small.albedo, small.normal, small.orm].map((data) => {
      const canvas = document.createElement('canvas');
      drawPixels(canvas, data, small.size);
      return canvas;
    });
    const [map, normalMap, orm] = canvases.map((canvas, index) => {
      const texture = new Texture(canvas);
      configure(texture, index === 0, anisotropy);
      return texture;
    });
    const set: TextureSet = {
      name,
      map,
      normalMap,
      roughnessMap: orm,
      aoMap: orm,
      metalnessMap: orm,
      repeatMeters: small.repeatMeters,
      source: 'procedural',
      meanColor: null,
      ready: DONE,
    };
    const size = CONFIG.quality[quality].textureSize;
    const draw = (pixels: TexturePixels): void => {
      if (released.has(set)) return;
      [pixels.albedo, pixels.normal, pixels.orm].forEach((data, index) => {
        drawPixels(canvases[index], data, pixels.size);
      });
      replaceImage(map, canvases[0]);
      replaceImage(normalMap, canvases[1]);
      replaceImage(orm, canvases[2]);
    };
    const pending = generateTexturePixelsAsync(name, size)
      .catch(() => generateTexturePixels(name, size))
      .then(draw)
      .finally(() => loading.delete(pending));
    loading.add(pending);
    set.ready = pending;
    return set;
  }

  /** Load the files of a set and swap them in; on failure generate the set instead. */
  async function fill(
    set: TextureSet,
    entry: TextureFileEntry,
    quality: Quality,
    canvases: HTMLCanvasElement[],
  ): Promise<void> {
    const { files } = pickTextureFiles(entry, FILE_TEXTURE_SIZE[quality]);
    try {
      const images = await Promise.all(
        [files.map, files.normalMap, files.arm].map((path) =>
          loadTextureBitmap(`${manifestRoot}${path}`),
        ),
      );
      if (released.has(set)) return;
      replaceImage(set.map, images[0]);
      replaceImage(set.normalMap, images[1]);
      replaceImage(set.roughnessMap, images[2]);
      set.source = 'file';
    } catch {
      if (released.has(set) || !isTextureName(set.name)) return;
      const pixels = generateTexturePixels(set.name, CONFIG.quality[quality].textureSize);
      [pixels.albedo, pixels.normal, pixels.orm].forEach((data, index) => {
        drawPixels(canvases[index], data, pixels.size);
      });
      replaceImage(set.map, canvases[0]);
      replaceImage(set.normalMap, canvases[1]);
      replaceImage(set.roughnessMap, canvases[2]);
    }
  }

  function fromFiles(name: string, entry: TextureFileEntry, quality: Quality): TextureSet {
    const anisotropy = anisotropyOf(quality);
    const canvases = [0, 1, 2].map(() => document.createElement('canvas'));
    if (isTextureName(name)) {
      const pixels = generateTexturePixels(name, STAND_IN_SIZE);
      [pixels.albedo, pixels.normal, pixels.orm].forEach((data, index) => {
        drawPixels(canvases[index], data, pixels.size);
      });
    } else {
      fillCanvas(canvases[0], entry.mean ?? DEFAULT_MEAN);
      fillCanvas(canvases[1], NEUTRAL_NORMAL);
      fillCanvas(canvases[2], NEUTRAL_ARM);
    }
    const [map, normalMap, arm] = canvases.map((canvas, index) => {
      const texture = new Texture(canvas);
      configure(texture, index === 0, anisotropy);
      return texture;
    });
    const mean = entry.mean;
    const linear = srgbToLinear;
    const set: TextureSet = {
      name,
      map,
      normalMap,
      roughnessMap: arm,
      aoMap: arm,
      metalnessMap: arm,
      repeatMeters: entry.repeatMeters,
      source: 'procedural',
      meanColor: mean ? [linear(mean[0]), linear(mean[1]), linear(mean[2])] : null,
      ready: DONE,
    };
    const pending = fill(set, entry, quality, canvases).finally(() => loading.delete(pending));
    loading.add(pending);
    set.ready = pending;
    return set;
  }

  function release(key: string, set: TextureSet): void {
    released.add(set);
    disposeSet(set);
    cache.delete(key);
  }

  const registry: TextureRegistry = {
    get(name, quality = defaultQuality) {
      const replaced = overrides.get(name);
      if (replaced) return replaced;
      const key = `${name}@${quality}`;
      let set = cache.get(key);
      if (set) return set;
      const entry = typeof document === 'undefined' ? undefined : manifest?.textures[name];
      if (entry) set = fromFiles(name, entry, quality);
      else if (isTextureName(name)) set = generate(name, quality);
      else throw new Error(`Unknown texture set "${name}"`);
      cache.set(key, set);
      return set;
    },
    has: (name) => overrides.has(name) || isTextureName(name) || !!manifest?.textures[name],
    names: () => [
      ...new Set<string>([
        ...TEXTURE_NAMES,
        ...Object.keys(manifest?.textures ?? {}),
        ...overrides.keys(),
      ]),
    ],
    override(name, set) {
      const previous = overrides.get(name);
      if (previous && previous !== set) disposeSet(previous);
      overrides.set(name, set);
    },
    async loadOverrides(baseUrl) {
      const root = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
      const loaded = await fetchTextureManifest(root);
      if (!loaded) return [];
      const names = Object.keys(loaded.textures);
      for (const [key, set] of cache) {
        if (names.includes(set.name) && set.source === 'procedural') release(key, set);
      }
      manifest = loaded;
      manifestRoot = root;
      return names;
    },
    async whenIdle() {
      while (loading.size > 0) await Promise.all(loading);
    },
    setMaxAnisotropy(max) {
      maxAnisotropy = Math.max(1, max);
    },
    setDefaultQuality(quality) {
      defaultQuality = quality;
    },
    releaseExcept(quality) {
      for (const [key, set] of cache) {
        if (!key.endsWith(`@${quality}`)) release(key, set);
      }
    },
    dispose() {
      for (const [key, set] of cache) release(key, set);
      for (const set of overrides.values()) disposeSet(set);
      overrides.clear();
    },
  };
  return registry;
}

/** The registry shared by the whole app; also available as ctx.textures. */
export const textures: TextureRegistry = createTextureRegistry();

/** Shared set for a name and quality from the app registry. */
export function getTextureSet(name: TextureName | (string & {}), quality?: Quality): TextureSet {
  return textures.get(name, quality);
}
