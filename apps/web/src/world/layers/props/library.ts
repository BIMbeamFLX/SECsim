/**
 * Real prop models built by tools/blender/prop_build.py: an index, one manifest per prop and
 * two detail levels as binary glTF. Everything here is optional: a missing or broken file
 * yields null and the caller keeps its procedural model.
 */
import {
  type BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Mesh,
  type MeshStandardMaterial,
  type Texture,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Quality } from '../../../config';

/** Folder of the prop sets below the app base URL. */
export const PROP_ASSET_DIR = 'assets/models/props/';

/** Longest texture edge of a prop per quality tier, pixels. */
export const PROP_TEXTURE_LIMIT: Record<Quality, number> = { low: 512, medium: 1024, high: 2048 };

/** Names of the prop sets the build can produce. */
export const PROP_NAMES = [
  'fisher_boat',
  'fishing_boat',
  'sailboat',
  'ship',
  'street_lamp',
  'street_lamp_b',
  'chair',
  'ping_pong_table',
] as const;
/** Name of a prop set. */
export type PropName = (typeof PROP_NAMES)[number];

type V3 = [number, number, number];

/** manifest.json of one prop set; lengths in metres, frame y up, front towards +z. */
export interface PropManifest {
  name: string;
  title: string;
  author: string;
  source: string;
  license: string;
  sizeM: { x: number; y: number; z: number };
  bounds: { min: V3; max: V3 };
  triangles: [number, number];
  /** Materials drawn with alpha test. */
  alphaMaterials: string[];
  vertexColours: boolean;
  /** Centre of the glowing faces, or null if the prop has none. */
  light: V3 | null;
  /** Highest point. */
  apex: V3;
  /** Mean albedo luminance of the paintable band, or null if the prop takes no paint. */
  paintLuminance: number | null;
  /** Files of the set as listed by the build, e.g. lod0_512.glb (smaller textures). */
  files: string[];
}

/** One draw call of a prop: a primitive of the glTF mesh. */
export interface PropPart {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
}

/** A loaded prop set. Geometries and materials belong to the asset; free them with dispose. */
export interface PropAsset {
  manifest: PropManifest;
  /** Parts of the detailed and of the simplified level; the levels share their materials. */
  lods: [PropPart[], PropPart[]];
  dispose(): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function vector(value: unknown): V3 | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  if (!value.every((item) => typeof item === 'number' && Number.isFinite(item))) return null;
  return [value[0], value[1], value[2]];
}

function positive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Names listed in props/manifest.json; unknown names and malformed input are dropped. */
export function parsePropIndex(raw: unknown): PropName[] {
  const listed = parseIndexNames(raw);
  return PROP_NAMES.filter((name) => listed.includes(name));
}

/** Every name a prop index lists (props or another set folder such as street). */
export function parseIndexNames(raw: unknown): string[] {
  if (!isRecord(raw) || !Array.isArray(raw.props)) return [];
  return raw.props.filter((name): name is string => typeof name === 'string');
}

/** Validated manifest of one prop set, or null if a required field is missing or wrong. */
export function parsePropManifest(raw: unknown): PropManifest | null {
  if (!isRecord(raw) || typeof raw.name !== 'string') return null;
  const size = isRecord(raw.size_m) ? raw.size_m : {};
  const x = positive(size.x);
  const y = positive(size.y);
  const z = positive(size.z);
  const bounds = isRecord(raw.bounds) ? raw.bounds : {};
  const min = vector(bounds.min);
  const max = vector(bounds.max);
  const triangles = isRecord(raw.triangles) ? raw.triangles : {};
  const lod0 = positive(triangles.lod0);
  const lod1 = positive(triangles.lod1);
  const apex = vector(raw.apex);
  if (!x || !y || !z || !min || !max || !lod0 || !lod1 || !apex) return null;
  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  const paint = isRecord(raw.paint) ? positive(raw.paint.luminance) : null;
  return {
    name: raw.name,
    title: text(raw.title),
    author: text(raw.author),
    source: text(raw.source),
    license: text(raw.license),
    sizeM: { x, y, z },
    bounds: { min, max },
    triangles: [lod0, lod1],
    alphaMaterials: Array.isArray(raw.alpha_materials)
      ? raw.alpha_materials.filter((item): item is string => typeof item === 'string')
      : [],
    vertexColours: raw.vertex_colours === true,
    light: vector(raw.light),
    apex,
    paintLuminance: paint,
    files: isRecord(raw.files) ? Object.keys(raw.files) : [],
  };
}

/** Detailed level to load: the copy with textures at the tier limit if the build made one. */
export function pickDetailFile(manifest: PropManifest, quality: Quality): string {
  const tier = `lod0_${PROP_TEXTURE_LIMIT[quality]}.glb`;
  return manifest.files.includes(tier) ? tier : 'lod0.glb';
}

/** Width and height that fit inside limit while keeping the aspect ratio. */
export function fitTextureSize(
  width: number,
  height: number,
  limit: number,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= limit) return { width, height };
  const factor = limit / longest;
  return {
    width: Math.max(1, Math.round(width * factor)),
    height: Math.max(1, Math.round(height * factor)),
  };
}

async function fetchJson(url: string): Promise<unknown> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return JSON.parse(await response.text()) as unknown;
  } catch {
    return null;
  }
}

interface Sized {
  width: number;
  height: number;
}

/** Copy of a texture scaled down to the limit; the original is freed. */
function shrinkTexture(texture: Texture, limit: number): Texture {
  const image = texture.image as (CanvasImageSource & Sized & { close?(): void }) | null;
  if (!image || typeof document === 'undefined') return texture;
  const size = fitTextureSize(image.width, image.height, limit);
  if (size.width === image.width && size.height === image.height) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) return texture;
  context.drawImage(image, 0, 0, size.width, size.height);
  const small = new CanvasTexture(canvas);
  small.name = texture.name;
  small.colorSpace = texture.colorSpace;
  small.flipY = texture.flipY;
  small.wrapS = texture.wrapS;
  small.wrapT = texture.wrapT;
  small.channel = texture.channel;
  texture.dispose();
  image.close?.();
  return small;
}

const TEXTURE_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const;

function prepareMaterial(
  material: MeshStandardMaterial,
  manifest: PropManifest,
  limit: number,
  anisotropy: number,
  shrunk: Map<Texture, Texture>,
): void {
  for (const slot of TEXTURE_SLOTS) {
    const texture = material[slot];
    if (!texture) continue;
    let small = shrunk.get(texture);
    if (!small) {
      small = shrinkTexture(texture, limit);
      small.anisotropy = anisotropy;
      shrunk.set(texture, small);
    }
    material[slot] = small;
  }
  const cutout = manifest.alphaMaterials.includes(material.name);
  material.transparent = false;
  material.depthWrite = true;
  material.alphaTest = cutout ? 0.5 : 0;
  if (cutout) material.side = DoubleSide;
  material.vertexColors = manifest.vertexColours;
  material.needsUpdate = true;
}

async function loadParts(url: string): Promise<PropPart[]> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const parts: PropPart[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry = object.geometry as BufferGeometry;
    geometry.applyMatrix4(object.matrixWorld);
    for (const [from, to] of [
      ['_glow', 'aGlow'],
      ['_paint', 'aPaint'],
    ]) {
      const attribute = geometry.getAttribute(from);
      if (!attribute) continue;
      geometry.setAttribute(to, attribute);
      geometry.deleteAttribute(from);
    }
    parts.push({ geometry, material: object.material as MeshStandardMaterial });
  });
  if (parts.length === 0) throw new Error(`no mesh in ${url}`);
  return parts;
}

function disposeMaterial(material: MeshStandardMaterial): void {
  for (const slot of TEXTURE_SLOTS) material[slot]?.dispose();
  material.dispose();
}

/** Options of loadPropAssets. */
export interface PropLoadOptions {
  /** App base URL, ends with a slash. */
  baseUrl: string;
  quality: Quality;
  anisotropy: number;
  /** Folder of the sets below the base URL, ends with a slash; PROP_ASSET_DIR by default. */
  dir?: string;
}

/** Load one prop set; null if a file is missing or does not parse. */
export async function loadPropAsset(
  name: string,
  options: PropLoadOptions,
): Promise<PropAsset | null> {
  return loadPropFolder(`${options.baseUrl}${options.dir ?? PROP_ASSET_DIR}${name}/`, options);
}

/**
 * Load the prop set in a folder URL (ends with a slash) of the same layout: manifest.json,
 * lod0.glb (or the tier copy) and lod1.glb. Null if a file is missing or does not parse.
 */
export async function loadPropFolder(
  folder: string,
  options: PropLoadOptions,
): Promise<PropAsset | null> {
  const manifest = parsePropManifest(await fetchJson(`${folder}manifest.json`));
  if (!manifest) return null;
  let levels: PropPart[][];
  try {
    levels = await Promise.all([
      loadParts(`${folder}${pickDetailFile(manifest, options.quality)}`),
      loadParts(`${folder}lod1.glb`),
    ]);
  } catch {
    return null;
  }
  const [fine, coarse] = levels;
  const shrunk = new Map<Texture, Texture>();
  const limit = PROP_TEXTURE_LIMIT[options.quality];
  const byName = new Map<string, MeshStandardMaterial>();
  for (const part of fine) {
    prepareMaterial(part.material, manifest, limit, options.anisotropy, shrunk);
    byName.set(part.material.name, part.material);
  }
  for (const part of coarse) {
    const shared = byName.get(part.material.name) ?? fine[0].material;
    if (shared !== part.material) part.material.dispose();
    part.material = shared;
  }
  return {
    manifest,
    lods: [fine, coarse],
    dispose(): void {
      for (const part of [...fine, ...coarse]) part.geometry.dispose();
      for (const material of byName.values()) disposeMaterial(material);
    },
  };
}

/** Index manifest.json per base URL and folder, fetched once and shared by all layers. */
const indexCache = new Map<string, Promise<string[]>>();

/** Names in the index of a set folder below baseUrl; requested once per base URL and folder. */
export function fetchPropIndex(baseUrl: string, dir: string = PROP_ASSET_DIR): Promise<string[]> {
  const key = `${baseUrl}${dir}`;
  let index = indexCache.get(key);
  if (!index) {
    index = fetchJson(`${key}manifest.json`).then(parseIndexNames);
    indexCache.set(key, index);
  }
  return index;
}

/** Load the prop sets that exist among names; absent ones are simply not in the result. */
export async function loadPropAssets<N extends string>(
  names: readonly N[],
  options: PropLoadOptions,
): Promise<Map<N, PropAsset>> {
  const found = new Map<N, PropAsset>();
  const index = await fetchPropIndex(options.baseUrl, options.dir);
  const wanted = names.filter((name) => index.includes(name));
  const loaded = await Promise.all(wanted.map((name) => loadPropAsset(name, options)));
  wanted.forEach((name, i) => {
    const asset = loaded[i];
    if (asset) found.set(name, asset);
  });
  return found;
}
