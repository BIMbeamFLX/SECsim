/**
 * Vehicle models built by tools/blender/asset_vehicles_build.py and compressed by
 * tools/blender/asset_meshopt.mjs: an index, one manifest per vehicle and three detail levels
 * as binary glTF (EXT_meshopt_compression, KHR_mesh_quantization). Vertex colours only; the
 * attributes _PAINT (takes the instance paint) and _GLOW (lights up at night) arrive as aPaint
 * and aGlow. Everything is optional: a missing or broken set is left out.
 */
import { BufferGeometry, Color, Float32BufferAttribute, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { dressVehicleRear } from './rearDetails';
import { VEHICLE_KINDS, type Rgb, type VehicleKind, type VehicleShape } from './placement';

/** Folder of the vehicle sets below the app base URL. */
export const TRAFFIC_ASSET_DIR = 'assets/models/vehicles/';

/** Detail levels of a vehicle set, most detailed first. */
export const VEHICLE_LODS = ['lod0.glb', 'lod1.glb', 'lod2.glb'] as const;

type V3 = [number, number, number];

/** manifest.json of one vehicle set; metres, glTF frame (y up, front towards +z). */
export interface VehicleManifest {
  name: string;
  kind: VehicleKind;
  title: string;
  author: string;
  source: string;
  license: string;
  sizeM: { x: number; y: number; z: number };
  /** Solid box: centre and half extents. */
  collider: { centre: V3; half: V3 };
  triangles: [number, number, number];
  /** Paint per instance as sRGB hex codes; empty for fixed liveries (taxi, bus). */
  palette: string[];
  /** True if faces light up at night. */
  glow: boolean;
}

/** A loaded vehicle set. Geometries belong to the asset; free them with dispose. */
export interface VehicleAsset {
  manifest: VehicleManifest;
  lods: [BufferGeometry, BufferGeometry, BufferGeometry];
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

/** Names listed in the vehicle index; malformed input gives an empty list. */
export function parseVehicleIndex(raw: unknown): string[] {
  if (!isRecord(raw) || !Array.isArray(raw.vehicles)) return [];
  return raw.vehicles.filter(
    (name): name is string => typeof name === 'string' && /^[a-z0-9_]+$/.test(name),
  );
}

/** Validated manifest of one vehicle set, or null if a required field is missing or wrong. */
export function parseVehicleManifest(raw: unknown): VehicleManifest | null {
  if (!isRecord(raw) || typeof raw.name !== 'string') return null;
  const kind = VEHICLE_KINDS.find((k) => k === raw.kind);
  const size = isRecord(raw.size_m) ? raw.size_m : {};
  const x = positive(size.x);
  const y = positive(size.y);
  const z = positive(size.z);
  const collider = isRecord(raw.collider) ? raw.collider : {};
  const centre = vector(collider.centre);
  const half = vector(collider.half);
  const triangles = isRecord(raw.triangles) ? raw.triangles : {};
  const lods = [triangles.lod0, triangles.lod1, triangles.lod2].map(positive);
  const files = isRecord(raw.files) ? raw.files : {};
  const complete = VEHICLE_LODS.every((file) => file in files);
  if (!kind || !x || !y || !z || !centre || !half || !complete) return null;
  if (half.some((value) => value <= 0) || lods.some((value) => value === null)) return null;
  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  const paint = isRecord(raw.paint) && Array.isArray(raw.paint.palette) ? raw.paint.palette : [];
  return {
    name: raw.name,
    kind,
    title: text(raw.title),
    author: text(raw.author),
    source: text(raw.source),
    license: text(raw.license),
    sizeM: { x, y, z },
    collider: { centre, half },
    triangles: lods as [number, number, number],
    palette: paint.filter(
      (item): item is string => typeof item === 'string' && /^#[0-9a-f]{6}$/i.test(item),
    ),
    glow: raw.glow === true,
  };
}

/** Placement shape of a vehicle: the collider footprint and the paint as linear RGB. */
export function shapeOf(manifest: VehicleManifest): VehicleShape {
  const colour = new Color();
  return {
    kind: manifest.kind,
    widthM: manifest.collider.half[0] * 2,
    heightM: manifest.collider.half[1] * 2,
    lengthM: manifest.collider.half[2] * 2,
    palette: manifest.palette.map((hex): Rgb => {
      colour.set(hex);
      return [colour.r, colour.g, colour.b];
    }),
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

/**
 * The one mesh of a level in model space (its world matrix applied; update it first), with
 * aPaint and aGlow (zero where the file has none).
 */
export function vehicleGeometry(source: Mesh): BufferGeometry {
  const geometry = (source.geometry as BufferGeometry).clone();
  geometry.applyMatrix4(source.matrixWorld);
  const count = geometry.getAttribute('position').count;
  for (const [from, to] of [
    ['_paint', 'aPaint'],
    ['_glow', 'aGlow'],
  ] as const) {
    const attribute = geometry.getAttribute(from);
    if (attribute) {
      geometry.setAttribute(to, attribute);
      geometry.deleteAttribute(from);
    } else {
      geometry.setAttribute(to, new Float32BufferAttribute(new Float32Array(count), 1));
    }
  }
  return geometry;
}

async function loadLevel(loader: GLTFLoader, url: string): Promise<BufferGeometry> {
  const gltf = await loader.loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  let mesh: Mesh | null = null;
  gltf.scene.traverse((object) => {
    if (!mesh && object instanceof Mesh) mesh = object;
  });
  if (!mesh) throw new Error(`no mesh in ${url}`);
  const found: Mesh = mesh;
  const geometry = vehicleGeometry(found);
  found.geometry.dispose();
  for (const material of [found.material].flat()) material.dispose();
  return geometry;
}

/** Use the detailed cabin's sill and roof heights for consistent glazing at every distance. */
export function shadeVehicleGlass(levels: readonly BufferGeometry[]): void {
  const sill = new Color(0x23303a), sky = new Color(0x627d8e), tint = new Color();
  const tolerance = 0.5 / 255;
  let bottom = Infinity, top = -Infinity;
  for (const geometry of levels) {
    const colours = geometry.getAttribute('color'), positions = geometry.getAttribute('position');
    if (!colours || !positions) continue;
    const glass: number[] = [];
    const needsBounds = top <= bottom;
    for (let i = 0; i < colours.count; i++) {
      // GLASS in asset_vehicles_specs.py is a dedicated linear swatch in the packed meshes.
      if (Math.abs(colours.getX(i) - 0.022) > tolerance ||
          Math.abs(colours.getY(i) - 0.030) > tolerance ||
          Math.abs(colours.getZ(i) - 0.038) > tolerance) continue;
      glass.push(i);
      if (needsBounds) {
        bottom = Math.min(bottom, positions.getY(i));
        top = Math.max(top, positions.getY(i));
      }
    }
    if (top <= bottom) continue;
    for (const i of glass) {
      const height = Math.max(0, Math.min(1, (positions.getY(i) - bottom) / (top - bottom)));
      tint.lerpColors(sill, sky, height);
      colours.setXYZ(i, tint.r, tint.g, tint.b);
    }
  }
}

/** Load all vehicle sets listed in the index below baseUrl; absent or broken ones are left out. */
export async function loadVehicleAssets(baseUrl: string): Promise<VehicleAsset[]> {
  const folder = `${baseUrl}${TRAFFIC_ASSET_DIR}`;
  const names = parseVehicleIndex(await fetchJson(`${folder}manifest.json`));
  if (names.length === 0) return [];
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const loaded = await Promise.all(
    names.map(async (name): Promise<VehicleAsset | null> => {
      const manifest = parseVehicleManifest(await fetchJson(`${folder}${name}/manifest.json`));
      if (!manifest) return null;
      try {
        const [lod0, lod1, lod2] = await Promise.all(
          VEHICLE_LODS.map((file) => loadLevel(loader, `${folder}${name}/${file}`)),
        );
        shadeVehicleGlass([lod0, lod1, lod2]);
        const lods: [BufferGeometry, BufferGeometry, BufferGeometry] = [
          dressVehicleRear(lod0, manifest.name),
          lod1,
          lod2,
        ];
        return {
          manifest,
          lods,
          dispose(): void {
            for (const geometry of lods) geometry.dispose();
          },
        };
      } catch {
        return null;
      }
    }),
  );
  return loaded.filter((asset): asset is VehicleAsset => asset !== null);
}
