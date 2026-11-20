/**
 * Texture registry. Layers ask for a set by name; where the pixels come from is hidden here.
 * Today every set is generated (texgen.ts). A manifest under assets/textures/ can replace any
 * name with downloaded PBR files without touching a layer.
 *
 * Sets are shared and owned by the registry: never dispose them in a layer. UVs are expected in
 * tiles (metres / repeatMeters). For a different repeat use texture.clone(), which shares the
 * GPU upload.
 */
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  TextureLoader,
  UnsignedByteType,
  type Texture,
} from 'three';
import { CONFIG, type Quality } from '../config';
import { generateTexturePixels, isTextureName, TEXTURE_NAMES, type TextureName } from './texgen';

export { TEXTURE_NAMES, type TextureName } from './texgen';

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
  /** World size of one tile, metres. */
  repeatMeters: number;
  source: 'procedural' | 'file';
}

/** Entry of assets/textures/manifest.json; paths are relative to the manifest. */
export interface TextureFileEntry {
  map: string;
  normalMap: string;
  roughnessMap: string;
  aoMap?: string;
  repeatMeters: number;
}

/** assets/textures/manifest.json */
export interface TextureManifest {
  textures: Record<string, TextureFileEntry>;
}

/** Cache of texture sets by name and quality. */
export interface TextureRegistry {
  /** Shared set for a name; generated on first use, then cached. Throws for unknown names. */
  get(name: TextureName | (string & {}), quality?: Quality): TextureSet;
  /** Whether a name can be resolved. */
  has(name: string): boolean;
  /** All resolvable names. */
  names(): string[];
  /** Replace a name by a ready set for all qualities; the registry takes ownership. */
  override(name: string, set: TextureSet): void;
  /** Load manifest.json below baseUrl and override the listed names; returns those names. */
  loadOverrides(baseUrl: string): Promise<string[]>;
  /** Upper bound of anisotropic filtering, from the renderer capabilities. */
  setMaxAnisotropy(max: number): void;
  /** Quality used when get() is called without one. */
  setDefaultQuality(quality: Quality): void;
  /** Free generated sets of all other qualities, e.g. after a quality switch. */
  releaseExcept(quality: Quality): void;
  /** Free all GPU memory; the registry stays usable and regenerates on demand. */
  dispose(): void;
}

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

function disposeSet(set: TextureSet): void {
  set.map.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
  set.aoMap?.dispose();
}

function isManifest(value: unknown): value is TextureManifest {
  if (typeof value !== 'object' || value === null) return false;
  const textures = (value as { textures?: unknown }).textures;
  return typeof textures === 'object' && textures !== null;
}

/** Create an empty registry. */
export function createTextureRegistry(): TextureRegistry {
  const cache = new Map<string, TextureSet>();
  const overrides = new Map<string, TextureSet>();
  let maxAnisotropy = 1;
  let defaultQuality: Quality = CONFIG.defaultQuality;

  function generate(name: TextureName, quality: Quality): TextureSet {
    const settings = CONFIG.quality[quality];
    const anisotropy = Math.max(1, Math.min(settings.anisotropy, maxAnisotropy));
    const pixels = generateTexturePixels(name, settings.textureSize);
    const orm = dataTexture(pixels.orm, pixels.size, false, anisotropy);
    return {
      name,
      map: dataTexture(pixels.albedo, pixels.size, true, anisotropy),
      normalMap: dataTexture(pixels.normal, pixels.size, false, anisotropy),
      roughnessMap: orm,
      aoMap: orm,
      repeatMeters: pixels.repeatMeters,
      source: 'procedural',
    };
  }

  const registry: TextureRegistry = {
    get(name, quality = defaultQuality) {
      const replaced = overrides.get(name);
      if (replaced) return replaced;
      if (!isTextureName(name)) throw new Error(`Unknown texture set "${name}"`);
      const key = `${name}@${quality}`;
      let set = cache.get(key);
      if (!set) {
        set = generate(name, quality);
        cache.set(key, set);
      }
      return set;
    },
    has: (name) => overrides.has(name) || isTextureName(name),
    names: () => [...new Set<string>([...TEXTURE_NAMES, ...overrides.keys()])],
    override(name, set) {
      const previous = overrides.get(name);
      if (previous && previous !== set) disposeSet(previous);
      overrides.set(name, set);
    },
    async loadOverrides(baseUrl) {
      const root = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
      let manifest: unknown;
      try {
        const response = await fetch(`${root}manifest.json`);
        const type = response.headers.get('content-type') ?? '';
        if (!response.ok || !type.includes('json')) return [];
        manifest = await response.json();
      } catch {
        return [];
      }
      if (!isManifest(manifest)) return [];
      const loader = new TextureLoader();
      const anisotropy = Math.max(1, Math.min(CONFIG.quality.high.anisotropy, maxAnisotropy));
      const load = async (path: string, colour: boolean): Promise<Texture> => {
        const texture = await loader.loadAsync(`${root}${path}`);
        configure(texture, colour, anisotropy);
        if (!colour) texture.colorSpace = LinearSRGBColorSpace;
        return texture;
      };
      const loaded: string[] = [];
      for (const [name, entry] of Object.entries(manifest.textures)) {
        const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
          load(entry.map, true),
          load(entry.normalMap, false),
          load(entry.roughnessMap, false),
          entry.aoMap ? load(entry.aoMap, false) : Promise.resolve(null),
        ]);
        registry.override(name, {
          name,
          map,
          normalMap,
          roughnessMap,
          aoMap,
          repeatMeters: entry.repeatMeters,
          source: 'file',
        });
        loaded.push(name);
      }
      return loaded;
    },
    setMaxAnisotropy(max) {
      maxAnisotropy = Math.max(1, max);
    },
    setDefaultQuality(quality) {
      defaultQuality = quality;
    },
    releaseExcept(quality) {
      for (const [key, set] of cache) {
        if (key.endsWith(`@${quality}`)) continue;
        disposeSet(set);
        cache.delete(key);
      }
    },
    dispose() {
      for (const set of cache.values()) disposeSet(set);
      for (const set of overrides.values()) disposeSet(set);
      cache.clear();
      overrides.clear();
    },
  };
  return registry;
}

/** The registry shared by the whole app; also available as ctx.textures. */
export const textures: TextureRegistry = createTextureRegistry();

/** Shared texture set by name and quality from the app registry. */
export function getTextureSet(name: TextureName | (string & {}), quality?: Quality): TextureSet {
  return textures.get(name, quality);
}
