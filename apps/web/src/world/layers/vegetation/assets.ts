/**
 * Real plant models built by tools/blender/veg_build.py: manifest parsing, geometry preparation
 * for the foliage shader and loading. Everything but loadRealPlants is pure and runs in Node.
 */
import {
  BufferGeometry,
  BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  TextureLoader,
  type Mesh,
  type Texture,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Quality } from '../../../config';
import type { Rgb } from './builder';
import type { PlantModel, Species } from './plants';

/** Folder of the built plant sets below the asset base URL. */
export const VEG_DIR = 'assets/models/veg/';

/** Plant sets of the street furniture build (tools/blender/asset_street_build.py). */
export const STREET_VEG_DIR = 'assets/models/street/veg/';

/** Detail levels of a real plant set. */
export const REAL_LODS = 3;

/** One plant set of veg/manifest.json. */
export interface RealPlantInfo {
  name: string;
  species: string;
  /** Height above the foot and largest horizontal reach, metres. */
  height: number;
  radius: number;
  /** Height of the crown centre, metres; leaves are shaded and moved relative to it. */
  crown: number;
  /** GLB files by detail level, relative to the veg folder. */
  lods: { file: string; triangles: number }[];
  /** Atlas files by edge length in texels, relative to the veg folder. */
  atlas: Record<string, string>;
  /** Alpha cut of the atlas, 0 for opaque plants. */
  alphaTest: number;
  /** Mean leaf colour of the atlas, sRGB 0..1. */
  colour: Rgb;
  /** Bend of the top and flutter of the leaf tips in a fresh breeze, metres. */
  wind: { sway: number; flutter: number };
  source: string;
  license: string;
  author: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function isSafePath(path: string): boolean {
  return /^[a-z0-9_]+(\/[a-z0-9_.]+)*$/i.test(path) && !path.includes('..');
}

/** Validate veg/manifest.json; entries that are incomplete or unsafe are dropped. */
export function parseVegManifest(json: unknown): RealPlantInfo[] {
  if (!isRecord(json) || !Array.isArray(json.plants)) return [];
  const out: RealPlantInfo[] = [];
  for (const entry of json.plants) {
    if (!isRecord(entry) || !Array.isArray(entry.lods) || !isRecord(entry.atlas)) continue;
    const lods: { file: string; triangles: number }[] = [];
    for (const lod of entry.lods) {
      if (isRecord(lod) && isSafePath(text(lod.file))) {
        lods.push({ file: text(lod.file), triangles: finite(lod.triangles, 0) });
      }
    }
    const atlas: Record<string, string> = {};
    for (const [size, file] of Object.entries(entry.atlas)) {
      if (isSafePath(text(file))) atlas[size] = text(file);
    }
    const height = finite(entry.height, 0);
    const name = text(entry.name);
    if (!name || lods.length !== REAL_LODS || Object.keys(atlas).length === 0 || height <= 0) {
      continue;
    }
    const wind = isRecord(entry.wind) ? entry.wind : {};
    const colour = Array.isArray(entry.colour) ? entry.colour : [];
    out.push({
      name,
      species: text(entry.species),
      height,
      radius: Math.max(finite(entry.radius, height / 2), 0.05),
      crown: finite(entry.crown, height * 0.5),
      lods,
      atlas,
      alphaTest: Math.min(Math.max(finite(entry.alphaTest, 0.5), 0), 0.9),
      colour: [finite(colour[0], 0.3), finite(colour[1], 0.45), finite(colour[2], 0.2)],
      wind: { sway: finite(wind.sway, 0.1), flutter: finite(wind.flutter, 0.05) },
      source: text(entry.source),
      license: text(entry.license),
      author: text(entry.author),
    });
  }
  return out;
}

/** Atlas file for a quality tier: 512 texels on low, the largest one otherwise. */
export function pickAtlas(atlas: Record<string, string>, quality: Quality): string {
  const sizes = Object.keys(atlas)
    .map(Number)
    .filter((size) => Number.isFinite(size))
    .sort((a, b) => a - b);
  const wanted = quality === 'low' ? 512 : 1024;
  let best = sizes[0];
  for (const size of sizes) if (size <= wanted) best = size;
  return atlas[String(best)];
}

function smoothstep(lo: number, hi: number, x: number): number {
  const t = Math.min(Math.max((x - lo) / (hi - lo), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Give a loaded plant mesh what the foliage shader expects: a colour attribute (darker inside
 * the crown), aWind (trunk sway by height, flutter towards the leaf tips) and leaf normals bent
 * away from the crown centre so that both sides of a leaf are lit alike. Returns a new geometry.
 */
export function prepareFoliageGeometry(
  source: BufferGeometry,
  info: RealPlantInfo,
): BufferGeometry {
  const geometry = new BufferGeometry();
  const position = source.getAttribute('position');
  const uv = source.getAttribute('uv');
  const count = position.count;
  if (!source.getAttribute('normal')) source.computeVertexNormals();
  const normal = source.getAttribute('normal');
  const positions = new Float32Array(count * 3);
  const normals = new Int16Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const colours = new Uint8Array(count * 3);
  const winds = new Float32Array(count * 2);
  const reach = Math.max(info.radius, 0.05);
  for (let i = 0; i < count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    positions.set([x, y, z], i * 3);
    if (uv) uvs.set([uv.getX(i), uv.getY(i)], i * 2);
    const r = Math.hypot(x, z);
    const leaf = smoothstep(0.14, 0.5, r / reach);
    const dy = y - info.crown;
    const fromCentre = Math.hypot(r, dy);
    const inv = fromCentre > 1e-6 ? 1 / fromCentre : 0;
    let nx = normal.getX(i);
    let ny = normal.getY(i);
    let nz = normal.getZ(i);
    if (ny < 0 && leaf > 0.5) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const bend = 0.55 * leaf;
    nx += (x * inv - nx) * bend;
    ny += (dy * inv * 0.6 + 0.4 - ny) * bend;
    nz += (z * inv - nz) * bend;
    const length = Math.hypot(nx, ny, nz) || 1;
    normals[i * 3] = Math.round(nx / length * 32767);
    normals[i * 3 + 1] = Math.round(ny / length * 32767);
    normals[i * 3 + 2] = Math.round(nz / length * 32767);
    const shade = 0.62 + 0.38 * smoothstep(0.05, 0.75, fromCentre / reach);
    colours.fill(Math.round(shade * 255), i * 3, i * 3 + 3);
    const rel = Math.min(Math.max(y / info.height, 0), 1.3);
    winds.set(
      [info.wind.sway * rel ** 1.6, info.wind.flutter * smoothstep(0.15, 1, r / reach) ** 1.4],
      i * 2,
    );
  }
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3, true));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new BufferAttribute(colours, 3, true));
  geometry.setAttribute('aWind', new BufferAttribute(winds, 2));
  if (source.index) geometry.setIndex(source.index.clone());
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** A real plant set ready for instancing. The owner disposes the geometries and the map. */
export interface RealPlant {
  info: RealPlantInfo;
  lods: BufferGeometry[];
  map: Texture;
}

/** Which real set replaces a procedural model, and by which size factor. */
export interface RealSlot {
  species: Species;
  variant: number;
  plant: string;
  scale: number;
}

/** Procedural models replaced by real sets when those are present. */
export const REAL_SLOTS: readonly RealSlot[] = [
  { species: 'palm', variant: 0, plant: 'canary_palm', scale: 1 },
  { species: 'palm', variant: 1, plant: 'canary_palm', scale: 0.84 },
  { species: 'palm', variant: 2, plant: 'canary_palm_young', scale: 1 },
  { species: 'banana', variant: 0, plant: 'banana', scale: 1 },
  { species: 'banana', variant: 1, plant: 'banana_clump', scale: 1 },
  { species: 'banana', variant: 2, plant: 'banana', scale: 1.1 },
  { species: 'strelitzia', variant: 0, plant: 'strelitzia', scale: 1 },
  { species: 'strelitzia', variant: 1, plant: 'strelitzia', scale: 1.15 },
  { species: 'strelitzia', variant: 2, plant: 'strelitzia', scale: 0.85 },
  { species: 'hydrangea', variant: 0, plant: 'hydrangea', scale: 1 },
  { species: 'hydrangea', variant: 1, plant: 'hydrangea', scale: 0.9 },
  { species: 'hydrangea', variant: 2, plant: 'hydrangea', scale: 1.1 },
  { species: 'agave', variant: 0, plant: 'agave', scale: 1 },
  { species: 'agave', variant: 1, plant: 'agave', scale: 1.3 },
  { species: 'agave', variant: 2, plant: 'aloe', scale: 1 },
];

/** Outcome of swapping real sets into the model list. */
export interface RealSwap {
  /** Model index every model index is drawn with (itself unless it shares a real set). */
  canonical: Uint16Array;
  /** Size factor per model index. */
  scale: Float32Array;
  /** Number of procedural models replaced. */
  replaced: number;
}

/**
 * Replace procedural models by real sets in place. Variants that use the same set share the
 * first variant's entry, so the set is drawn from one pool; the old geometries are disposed.
 */
export function swapRealModels(
  models: PlantModel[],
  real: readonly RealPlant[],
  indexOf: (species: Species, variant: number) => number,
  slots: readonly RealSlot[] = REAL_SLOTS,
): RealSwap {
  const canonical = Uint16Array.from(models, (_, i) => i);
  const scale = new Float32Array(models.length).fill(1);
  const first = new Map<string, number>();
  let replaced = 0;
  for (const slot of slots) {
    const plant = real.find((candidate) => candidate.info.name === slot.plant);
    if (!plant) continue;
    const index = indexOf(slot.species, slot.variant);
    const old = models[index];
    for (const geometry of old.lods) geometry.dispose();
    const owner = first.get(slot.plant);
    if (owner === undefined) first.set(slot.plant, index);
    models[index] = {
      species: old.species,
      variant: old.variant,
      lods: owner === undefined ? plant.lods : [],
      height: plant.info.height * slot.scale,
      radius: plant.info.radius * slot.scale,
      real: plant,
    };
    canonical[index] = owner ?? index;
    scale[index] = slot.scale;
    replaced += 1;
  }
  return { canonical, scale, replaced };
}

function firstMesh(root: { traverse(visit: (object: unknown) => void): void }): Mesh | null {
  let found: Mesh | null = null;
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (!found && mesh.isMesh) found = mesh;
  });
  return found;
}

/** Parse one GLB (geometry only) into a prepared foliage geometry. */
export async function parsePlantGlb(
  data: ArrayBuffer,
  info: RealPlantInfo,
): Promise<BufferGeometry> {
  const gltf = await new GLTFLoader().parseAsync(data, '');
  const mesh = firstMesh(gltf.scene);
  if (!mesh) throw new Error(`no mesh in ${info.name}`);
  mesh.updateWorldMatrix(true, false);
  const source = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  const prepared = prepareFoliageGeometry(source, info);
  source.dispose();
  mesh.geometry.dispose();
  return prepared;
}

async function loadAtlas(url: string, anisotropy: number): Promise<Texture> {
  const texture = await new TextureLoader().loadAsync(url);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Load all plant sets below baseUrl and, for the veg folder, those of the street furniture
 * build next to it (a name already loaded wins). Never throws: without a manifest the list is
 * empty, and a set with a missing or broken file is left out, so the caller keeps its
 * procedural plants.
 */
export async function loadRealPlants(
  baseUrl: string,
  quality: Quality,
  anisotropy: number,
): Promise<RealPlant[]> {
  const sets = await loadPlantSets(baseUrl, quality, anisotropy);
  if (!baseUrl.endsWith(VEG_DIR)) return sets;
  const root = baseUrl.slice(0, -VEG_DIR.length);
  const known = new Set(sets.map((plant) => plant.info.name));
  const street = await loadPlantSets(`${root}${STREET_VEG_DIR}`, quality, anisotropy);
  return [...sets, ...street.filter((plant) => !known.has(plant.info.name))];
}

/** Load the plant sets listed by the manifest.json below baseUrl. */
async function loadPlantSets(
  baseUrl: string,
  quality: Quality,
  anisotropy: number,
): Promise<RealPlant[]> {
  let infos: RealPlantInfo[];
  try {
    const response = await fetch(`${baseUrl}manifest.json`);
    if (!response.ok) return [];
    infos = parseVegManifest(await response.json());
  } catch {
    return [];
  }
  const atlases = new Map<string, Promise<Texture>>();
  const loaded = await Promise.all(
    infos.map(async (info): Promise<RealPlant | null> => {
      const lods: BufferGeometry[] = [];
      try {
        const file = pickAtlas(info.atlas, quality);
        let atlas = atlases.get(file);
        if (!atlas) {
          atlas = loadAtlas(`${baseUrl}${file}`, anisotropy);
          atlases.set(file, atlas);
        }
        for (const lod of info.lods) {
          const response = await fetch(`${baseUrl}${lod.file}`);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          lods.push(await parsePlantGlb(await response.arrayBuffer(), info));
        }
        return { info, lods, map: await atlas };
      } catch {
        for (const geometry of lods) geometry.dispose();
        return null;
      }
    }),
  );
  return loaded.filter((plant): plant is RealPlant => plant !== null);
}
