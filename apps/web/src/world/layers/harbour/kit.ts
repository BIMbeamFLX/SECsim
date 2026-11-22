/**
 * Harbour and coast kit: armour rocks, a tetrapod, yachts, buoys, quay props, harbour lights, a
 * lighthouse and gulls from public/assets/models/harbour (tools/blender/asset_harbour_*.py).
 * Files carry EXT_meshopt_compression and WebP textures; lod0 comes in a copy per texture size.
 * Everything is optional: a missing or broken set is absent and the harbour keeps its stand-ins.
 */
import {
  BufferAttribute,
  type BufferGeometry,
  DoubleSide,
  type InterleavedBufferAttribute,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  Quaternion,
  type Texture,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { parsePropManifest, type PropManifest } from '../props/library';

/** Folder of the kit below the app base URL. */
export const KIT_DIR = 'assets/models/harbour/';

/** Sets the kit can hold. */
export const KIT_NAMES = [
  'rock_a',
  'rock_b',
  'rock_c',
  'rock_d',
  'tetrapod',
  'yacht_cruiser',
  'yacht_large',
  'dinghy',
  'motorboat_small',
  'buoy_light',
  'marker_port',
  'marker_starboard',
  'mooring_buoy',
  'crate_wood_a',
  'crate_wood_b',
  'crate_fish',
  'barrel_plastic',
  'barrel_steel',
  'lifebuoy_stand',
  'harbour_light_red',
  'harbour_light_green',
  'lighthouse',
  'gull',
] as const;
/** Name of a kit set. */
export type KitName = (typeof KIT_NAMES)[number];

/** Where the origin of a set sits: foot, waterline, or centre (armour turned at random). */
export type KitOrigin = 'foot' | 'waterline' | 'centre';

/** manifest.json of a kit set: the prop format plus levels, origin and morph targets. */
export interface KitManifest extends PropManifest {
  origin: KitOrigin;
  /** Triangles per level, finest first (two or three levels). */
  levels: number[];
  /** Texture edge of each copy of lod0 by file name, pixels (0: no textures). */
  detailFiles: Record<string, number>;
  /** Material of the coarse levels when they carry their own (vertex colours), else null. */
  farMaterial: string | null;
  /** Morph targets in file order (the gull: flap_up, flap_down, sit). */
  morphTargets: string[];
}

/** One draw call of a level. */
export interface KitPart {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
}

/** A loaded set; geometries and materials belong to it, free them with dispose. */
export interface KitAsset {
  manifest: KitManifest;
  /** Parts per level, finest first. Coarse levels share lod0's material unless farMaterial. */
  lods: KitPart[][];
  dispose(): void;
}

/** The loaded kit by name; absent sets are not in the map. */
export type Kit = ReadonlyMap<KitName, KitAsset>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Names listed in the group's manifest.json; unknown names and malformed input are dropped. */
export function parseKitIndex(raw: unknown): KitName[] {
  if (!isRecord(raw) || !Array.isArray(raw.props)) return [];
  const listed = raw.props as unknown[];
  return KIT_NAMES.filter((name) => listed.includes(name));
}

/** Validated manifest of one set, or null if a required field is missing or wrong. */
export function parseKitManifest(raw: unknown): KitManifest | null {
  const base = parsePropManifest(raw);
  if (!base || !isRecord(raw)) return null;
  const origin = raw.origin === 'waterline' || raw.origin === 'centre' ? raw.origin : 'foot';
  const triangles = isRecord(raw.triangles) ? raw.triangles : {};
  const levels: number[] = [];
  for (let level = 0; typeof triangles[`lod${level}`] === 'number'; level += 1) {
    levels.push(triangles[`lod${level}`] as number);
  }
  const detailFiles: Record<string, number> = {};
  if (isRecord(raw.files)) {
    for (const [file, entry] of Object.entries(raw.files)) {
      if (!file.startsWith('lod0')) continue;
      const px = isRecord(entry) && typeof entry.texture_px === 'number' ? entry.texture_px : 0;
      detailFiles[file] = px;
    }
  }
  if (!('lod0.glb' in detailFiles) || levels.length < 2) return null;
  const targets = Array.isArray(raw.morph_targets) ? raw.morph_targets : [];
  return {
    ...base,
    origin,
    levels,
    detailFiles,
    farMaterial: typeof raw.far_material === 'string' ? raw.far_material : null,
    morphTargets: targets.filter((item): item is string => typeof item === 'string'),
  };
}

/** Copy of lod0 to load for a texture size (CONFIG.quality[tier].textureSize): same or full. */
export function pickKitDetailFile(manifest: KitManifest, textureSize: number): string {
  const tier = `lod0_${textureSize}.glb`;
  return tier in manifest.detailFiles ? tier : 'lod0.glb';
}

function floatAttribute(attribute: BufferAttribute | InterleavedBufferAttribute): BufferAttribute {
  const { count, itemSize } = attribute;
  const values = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i += 1) {
    for (let k = 0; k < itemSize; k += 1) values[i * itemSize + k] = attribute.getComponent(i, k);
  }
  return new BufferAttribute(values, itemSize);
}

/**
 * Plain float geometry in the frame of the model: quantized attributes decoded and the node
 * transform (meshopt quantization keeps a scale and offset there) applied to positions,
 * normals and morph targets, so instances need no part matrix.
 */
export function flattenGeometry(geometry: BufferGeometry, matrix: Matrix4): BufferGeometry {
  for (const name of Object.keys(geometry.attributes)) {
    geometry.setAttribute(name, floatAttribute(geometry.getAttribute(name)));
  }
  for (const name of ['position', 'normal', 'color'] as const) {
    const targets = geometry.morphAttributes[name];
    if (targets) geometry.morphAttributes[name] = targets.map(floatAttribute);
  }
  const offset = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  matrix.decompose(offset, rotation, scale);
  const linear = new Matrix4().compose(new Vector3(), rotation, scale);
  for (const delta of geometry.morphAttributes.position ?? []) delta.applyMatrix4(linear);
  const turned = new Vector3();
  for (const delta of geometry.morphAttributes.normal ?? []) {
    for (let i = 0; i < delta.count; i += 1) {
      turned.fromBufferAttribute(delta, i).applyQuaternion(rotation);
      delta.setXYZ(i, turned.x, turned.y, turned.z);
    }
  }
  geometry.applyMatrix4(matrix);
  geometry.computeBoundingSphere();
  return geometry;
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

async function loadLevel(loader: GLTFLoader, url: string): Promise<KitPart[]> {
  const gltf = await loader.loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const parts: KitPart[] = [];
  gltf.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry = flattenGeometry(object.geometry as BufferGeometry, object.matrixWorld);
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

const TEXTURE_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const;

function prepareMaterial(
  material: MeshStandardMaterial,
  cutout: boolean,
  anisotropy: number,
): void {
  for (const slot of TEXTURE_SLOTS) {
    const texture: Texture | null = material[slot];
    if (texture) texture.anisotropy = anisotropy;
  }
  material.transparent = false;
  material.depthWrite = true;
  material.alphaTest = cutout ? 0.5 : 0;
  if (cutout) material.side = DoubleSide;
  material.needsUpdate = true;
}

function disposeMaterial(material: MeshStandardMaterial): void {
  for (const slot of TEXTURE_SLOTS) material[slot]?.dispose();
  material.dispose();
}

/** Options of loadKit. */
export interface KitLoadOptions {
  /** App base URL, ends with a slash. */
  baseUrl: string;
  /** Texture edge of the tier, CONFIG.quality[tier].textureSize. */
  textureSize: number;
  anisotropy: number;
}

/** Load one set; null if a file is missing or does not parse. */
export async function loadKitAsset(
  name: KitName,
  options: KitLoadOptions,
): Promise<KitAsset | null> {
  const folder = `${options.baseUrl}${KIT_DIR}${name}/`;
  const manifest = parseKitManifest(await fetchJson(`${folder}manifest.json`));
  if (!manifest) return null;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const files = manifest.levels.map((_, level) =>
    level === 0 ? pickKitDetailFile(manifest, options.textureSize) : `lod${level}.glb`,
  );
  let lods: KitPart[][];
  try {
    lods = await Promise.all(files.map((file) => loadLevel(loader, `${folder}${file}`)));
  } catch {
    return null;
  }
  const materials = new Set<MeshStandardMaterial>();
  const byName = new Map<string, MeshStandardMaterial>();
  for (const part of lods[0]) {
    const cutout = manifest.alphaMaterials.includes(part.material.name);
    prepareMaterial(part.material, cutout, options.anisotropy);
    byName.set(part.material.name, part.material);
  }
  for (const parts of lods.slice(1)) {
    for (const part of parts) {
      const shared = byName.get(part.material.name);
      if (shared && shared !== part.material) {
        part.material.dispose();
        part.material = shared;
      }
    }
  }
  for (const parts of lods) for (const part of parts) materials.add(part.material);
  return {
    manifest,
    lods,
    dispose(): void {
      for (const parts of lods) for (const part of parts) part.geometry.dispose();
      for (const material of materials) disposeMaterial(material);
    },
  };
}

/** Load the sets of names that the group's index lists; absent ones are not in the result. */
export async function loadKit(
  names: readonly KitName[],
  options: KitLoadOptions,
): Promise<Map<KitName, KitAsset>> {
  const found = new Map<KitName, KitAsset>();
  const index = parseKitIndex(await fetchJson(`${options.baseUrl}${KIT_DIR}manifest.json`));
  const wanted = names.filter((name) => index.includes(name));
  const loaded = await Promise.all(wanted.map((name) => loadKitAsset(name, options)));
  wanted.forEach((name, i) => {
    const asset = loaded[i];
    if (asset) found.set(name, asset);
  });
  return found;
}
