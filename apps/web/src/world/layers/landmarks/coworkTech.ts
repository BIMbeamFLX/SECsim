/**
 * Tech and the Friday barbecue in the coworking courtyard (place 2), from the real models in
 * public/assets/models/cowork-tech (tools/blender/asset_devices_build.py, asset_cowork_build.py).
 *
 * The hacker corner fills the east part of the pergola: a monitor wall hanging from the north
 * beam, a desk with a computer, a laptop and the router with the cowork cat on it, a rack, and a
 * low table with the collectible devices. Lamps and cable bundles hang from the beams, the LoRa
 * antenna and a solar panel stand on the pergola. The barbecue sits in the open strip north of
 * the pergola: fire pit, two picnic tables, the drum grill and the boombox. A projector screen
 * stands at the hall wall for Demo Day.
 *
 * Every item shows its detailed level near the camera and its simple level further out, nearest
 * first within the triangle budget of the tier (TECH_BUDGET); all instances of one material are
 * one BatchedMesh, so the devices sharing their atlas are one draw call. Tables, the rack, the
 * grill and the fire pit are solid. Missing files leave the courtyard as it was.
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BoxGeometry, Group, Mesh, type MeshStandardMaterial, type Vector3 } from 'three';
import type { Quality } from '../../../config';
import type { PhysicsWorld } from '../../../physics/world';
import { batchMeshes, type MeshBatches } from '../../../render/batch';
import { loadPropFolder, type PropAsset } from '../props/library';
import { pergolaTop } from './cowork';
import { type GroundAt, PAVING_LIFT_M } from './furniture';

/** Folder of the models below the app base URL. */
export const COWORK_TECH_DIR = 'assets/models/cowork-tech/';

/** Models of the set, as the builds name their folders. */
export const TECH_MODELS = [
  'screen_wall',
  'server_rack',
  'desk',
  'desktop_pc',
  'laptop',
  'router',
  'cat',
  'school_chair',
  'low_table',
  'tv',
  'node',
  'miner',
  'sbc',
  'signer',
  'mesh_radio',
  'hanging_lamp',
  'cable_bundle',
  'lora_antenna',
  'solar_panel',
  'fire_pit',
  'picnic_table',
  'barrel_grill',
  'boombox',
  'projector_screen',
] as const;
/** Name of a model of the set. */
export type TechModel = (typeof TECH_MODELS)[number];

/** What the set needs to know about a model before it is loaded. */
export interface TechSpec {
  /** Bounds in the model frame (y up, front +z): min x, y, z, max x, y, z, metres. */
  box: readonly [number, number, number, number, number, number];
  /** Triangles of lod0 and lod1. */
  triangles: readonly [number, number];
  /** Height things stand on, above the origin; default the top of the box. */
  top?: number;
  /** Lowest tier that draws it; default low. */
  from?: Quality;
  /** Its glow follows the night (lamps); screens and status lights glow all day. */
  nightGlow?: boolean;
  /** Uses the shared devices atlas (one material for all of them). */
  atlas?: boolean;
}

/** From the built manifests (size_m, bounds, triangles); tests compare when the files exist. */
export const TECH_SPECS: Readonly<Record<TechModel, TechSpec>> = {
  screen_wall: { box: [-0.8, 0, -0.474, 0.8, 1.308, 0.474], triangles: [900, 349] },
  server_rack: { box: [-0.324, 0, -0.324, 0.324, 2.0, 0.324], triangles: [600, 80] },
  desk: { box: [-1.0, 0, -0.474, 1.0, 0.788, 0.474], triangles: [550, 176] },
  desktop_pc: { box: [-0.365, 0, -0.237, 0.365, 0.476, 0.237], triangles: [449, 176] },
  laptop: { box: [-0.173, 0, -0.199, 0.172, 0.3, 0.199], triangles: [434, 80] },
  router: {
    box: [-0.116, 0, -0.09, 0.116, 0.201, 0.075],
    triangles: [232, 60],
    top: 0.04,
    atlas: true,
  },
  cat: { box: [-0.074, 0, -0.206, 0.074, 0.3, 0.206], triangles: [595, 119] },
  school_chair: { box: [-0.283, 0, -0.338, 0.283, 1.006, 0.338], triangles: [400, 176] },
  low_table: { box: [-0.9, 0, -0.329, 0.9, 0.549, 0.329], triangles: [300, 60] },
  tv: { box: [-0.2, 0, -0.175, 0.2, 0.411, 0.175], triangles: [500, 80] },
  node: {
    box: [-0.079, 0, -0.064, 0.133, 0.051, 0.056],
    triangles: [110, 24],
    from: 'medium',
    atlas: true,
  },
  miner: {
    box: [-0.055, 0, -0.043, 0.055, 0.038, 0.043],
    triangles: [388, 36],
    from: 'medium',
    atlas: true,
  },
  sbc: {
    box: [-0.043, 0, -0.028, 0.043, 0.02, 0.029],
    triangles: [204, 36],
    from: 'medium',
    atlas: true,
  },
  signer: {
    box: [-0.025, 0, -0.044, 0.025, 0.017, 0.045],
    triangles: [158, 14],
    from: 'medium',
    atlas: true,
  },
  mesh_radio: {
    box: [-0.032, 0, -0.016, 0.033, 0.185, 0.015],
    triangles: [188, 24],
    from: 'medium',
    atlas: true,
  },
  hanging_lamp: {
    box: [-0.275, -1.355, -0.275, 0.275, 0, 0.275],
    triangles: [1174, 200],
    nightGlow: true,
  },
  cable_bundle: {
    box: [-1.509, -0.469, -0.03, 1.509, 0.017, 0.03],
    triangles: [120, 32],
    from: 'medium',
    atlas: true,
  },
  lora_antenna: { box: [-0.025, 0, -0.029, 0.089, 1.38, 0.025], triangles: [146, 32], atlas: true },
  solar_panel: { box: [-0.175, 0, -0.12, 0.175, 0.165, 0.12], triangles: [72, 24], atlas: true },
  fire_pit: { box: [-0.724, 0, -0.717, 0.724, 0.388, 0.717], triangles: [600, 109] },
  picnic_table: { box: [-1.511, 0, -1.12, 1.511, 0.746, 1.12], triangles: [700, 133] },
  barrel_grill: {
    box: [-0.51, -0.003, -0.655, 0.77, 1.419, 0.29],
    triangles: [446, 64],
    atlas: true,
  },
  boombox: {
    box: [-0.362, 0, -0.093, 0.362, 0.47, 0.093],
    triangles: [449, 319],
    from: 'medium',
  },
  projector_screen: {
    box: [-0.547, 0, -0.458, 0.547, 1.799, 0.458],
    triangles: [867, 347],
    from: 'medium',
  },
};

/**
 * One placed model. `on` names what it stands on: nothing (the ground under its footprint),
 * the id of another item, a long table of the courtyard (`longTableA` north, `longTableB`
 * south), `beam` (hangs from the underside of a pergola beam) or `roof` (stands on the slats).
 */
export interface TechItem {
  id?: string;
  model: TechModel;
  x: number;
  z: number;
  /** Turn about the vertical, radians; 0 keeps the model's front facing south (+z). */
  yaw: number;
  on?: string;
  /** Solid for the figure: a box collider over its bounds. */
  solid?: boolean;
}

const HALF_PI = Math.PI / 2;

/** Paving under a standing item: its lowest corner (or middle), so no foot floats. */
export function floorHeight(groundAt: GroundAt, item: TechItem): number {
  const corners = footprint(item).map(([x, z]) => groundAt(x, z));
  return Math.min(groundAt(item.x, item.z), ...corners) + PAVING_LIFT_M;
}

/** The set, in the local frame next to COWORK in sites.ts. */
export const COWORK_TECH: readonly TechItem[] = [
  // Hacker corner, east part of the pergola. The monitor wall hangs from the north beam and
  // faces the gate, the desk in front of it.
  { model: 'screen_wall', x: 164.2, z: 730.22, yaw: 0, on: 'beam', solid: true },
  { id: 'desk', model: 'desk', x: 164.2, z: 732.9, yaw: 0, solid: true },
  { model: 'desktop_pc', x: 163.6, z: 732.8, yaw: 0.05, on: 'desk' },
  { model: 'laptop', x: 164.62, z: 732.98, yaw: -0.25, on: 'desk' },
  // Proof of Purr: the router is always found under the cowork cat.
  { id: 'router', model: 'router', x: 165.0, z: 732.62, yaw: 0.3, on: 'desk' },
  { model: 'cat', x: 165.0, z: 732.6, yaw: 1.9, on: 'router' },
  { model: 'school_chair', x: 163.65, z: 733.95, yaw: Math.PI },
  { model: 'school_chair', x: 164.8, z: 734.05, yaw: Math.PI - 0.2 },
  { model: 'server_rack', x: 166.85, z: 733.3, yaw: -HALF_PI, solid: true },
  // The devices of the tech stack on a low table, the old TV facing the desk.
  { id: 'lowTable', model: 'low_table', x: 161.8, z: 732.6, yaw: HALF_PI, solid: true },
  { model: 'tv', x: 161.8, z: 731.95, yaw: HALF_PI, on: 'lowTable' },
  { model: 'node', x: 161.75, z: 732.5, yaw: HALF_PI + 0.2, on: 'lowTable' },
  { model: 'miner', x: 161.9, z: 732.85, yaw: 0.4, on: 'lowTable' },
  { model: 'mesh_radio', x: 161.62, z: 733.05, yaw: HALF_PI, on: 'lowTable' },
  { model: 'sbc', x: 161.92, z: 733.15, yaw: 1.1, on: 'lowTable' },
  { model: 'signer', x: 161.68, z: 733.3, yaw: 0.6, on: 'lowTable' },
  // Lamps and cables under the beams, the antenna and its solar panel on top.
  { model: 'hanging_lamp', x: 163.2, z: 735.95, yaw: 0, on: 'beam' },
  { model: 'hanging_lamp', x: 165.6, z: 735.95, yaw: 0.7, on: 'beam' },
  { model: 'hanging_lamp', x: 156.0, z: 735.95, yaw: 1.4, on: 'beam' },
  { model: 'cable_bundle', x: 162.6, z: 729.76, yaw: 0, on: 'beam' },
  { model: 'cable_bundle', x: 164.4, z: 735.95, yaw: 0, on: 'beam' },
  { model: 'lora_antenna', x: 167.26, z: 729.76, yaw: 0, on: 'roof' },
  { model: 'solar_panel', x: 166.1, z: 730.4, yaw: 0, on: 'roof' },
  // Friday barbecue in the open strip north of the pergola.
  { model: 'fire_pit', x: 161.4, z: 727.2, yaw: 0, solid: true },
  { id: 'picnicA', model: 'picnic_table', x: 157.3, z: 727.6, yaw: 0, solid: true },
  { model: 'picnic_table', x: 165.6, z: 727.0, yaw: 0.08, solid: true },
  { model: 'barrel_grill', x: 153.1, z: 728.6, yaw: HALF_PI, solid: true },
  { model: 'boombox', x: 156.2, z: 727.55, yaw: 0.25, on: 'picnicA' },
  { model: 'laptop', x: 158.4, z: 734.8, yaw: 0.1, on: 'longTableA' },
  // Demo Day screen at the hall wall, facing the long tables.
  { model: 'projector_screen', x: 147.95, z: 735.0, yaw: HALF_PI, solid: true },
];

/** Long tables of the courtyard (landmarks/cowork.ts: longTable(b, 152, 160, z, ...)). */
export const LONG_TABLES: Readonly<Record<string, { x0: number; x1: number; z: number }>> = {
  longTableA: { x0: 152, x1: 160, z: 734.6 },
  longTableB: { x0: 152, x1: 160, z: 738.6 },
};
/** Top of a long table above its ground (furniture.ts longTable: board at 0.72, 0.06 thick). */
const LONG_TABLE_TOP_M = 0.78;
/** Pergola beams hang this far below the pergola top; its slats rise this far above it. */
const BEAM_DEPTH_M = 0.32;
const SLAT_HEIGHT_M = 0.16;

/** Triangle budget of the whole set per tier: high 8k, low 3k (simple levels only). */
export const TECH_BUDGET: Readonly<Record<Quality, number>> = {
  low: 3000,
  medium: 6000,
  high: 8000,
};
/** Detailed level within this many metres per metre of the model's largest side. */
const NEAR_PER_M = 8;
const NEAR_MIN_M = 4;
const NEAR_MAX_M = 24;
/** Factor on the near distance per tier; low draws the simple levels only. */
export const TECH_NEAR_SCALE: Readonly<Record<Quality, number>> = { low: 0, medium: 1, high: 1.4 };
/** Nothing is drawn beyond this distance per tier (inside the landmark's near mesh range). */
export const TECH_FAR_M: Readonly<Record<Quality, number>> = { low: 90, medium: 150, high: 220 };
/** Things smaller than half a metre are not drawn beyond this, metres. */
const SMALL_FAR_M = 45;

const QUALITY_RANK: Readonly<Record<Quality, number>> = { low: 0, medium: 1, high: 2 };

/** Size of the box of a spec: x, y, z extents in metres. */
export function specSize(spec: TechSpec): [number, number, number] {
  const [x0, y0, z0, x1, y1, z1] = spec.box;
  return [x1 - x0, y1 - y0, z1 - z0];
}

/** Corners of an item's footprint in plan (x, z), turned by its yaw. */
export function footprint(item: TechItem): [number, number][] {
  const [x0, , z0, x1, , z1] = TECH_SPECS[item.model].box;
  const cos = Math.cos(item.yaw);
  const sin = Math.sin(item.yaw);
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ].map(([lx, lz]): [number, number] => [
    item.x + lx * cos + lz * sin,
    item.z - lx * sin + lz * cos,
  ]);
}

/** A placed model: where its origin is and from where on it is drawn simple. */
export interface PlacedTech {
  item: TechItem;
  spec: TechSpec;
  /** World position of the model origin. */
  x: number;
  y: number;
  z: number;
  /** Middle of its bounds, for distances. */
  centre: [number, number, number];
  nearM: number;
  farM: number;
}

/**
 * Heights of all items: on the paving under the footprint (its lowest corner, so nothing
 * floats on a slope; the uphill feet dig in a little, as the long tables' legs do), on another
 * item's top, on a long table, under a beam or on the roof.
 * Items above the tier are left out; an item whose support is left out goes too.
 */
export function placeCoworkTech(
  groundAt: GroundAt,
  quality: Quality,
  items: readonly TechItem[] = COWORK_TECH,
): PlacedTech[] {
  const byId = new Map<string, TechItem>();
  for (const item of items) if (item.id) byId.set(item.id, item);
  const heights = new Map<TechItem, number | null>();
  const pergola = pergolaTop(groundAt);

  const shown = (item: TechItem): boolean =>
    QUALITY_RANK[quality] >= QUALITY_RANK[TECH_SPECS[item.model].from ?? 'low'];

  const baseOf = (item: TechItem, depth: number): number | null => {
    if (heights.has(item)) return heights.get(item) ?? null;
    if (depth > items.length || !shown(item)) return null;
    const spec = TECH_SPECS[item.model];
    let y: number | null;
    const on = item.on;
    if (on === undefined) {
      y = floorHeight(groundAt, item);
    } else if (on === 'beam') {
      y = pergola - BEAM_DEPTH_M - spec.box[4];
    } else if (on === 'roof') {
      y = pergola + SLAT_HEIGHT_M;
    } else if (on in LONG_TABLES) {
      const table = LONG_TABLES[on];
      y = Math.max(groundAt(table.x0, table.z), groundAt(table.x1, table.z)) + LONG_TABLE_TOP_M;
    } else {
      const support = byId.get(on);
      const below = support ? baseOf(support, depth + 1) : null;
      y = support && below !== null ? below + supportTop(TECH_SPECS[support.model]) : null;
    }
    heights.set(item, y);
    return y;
  };

  const placed: PlacedTech[] = [];
  for (const item of items) {
    const y = baseOf(item, 0);
    if (y === null) continue;
    const spec = TECH_SPECS[item.model];
    const [x0, y0, z0, x1, y1, z1] = spec.box;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const cos = Math.cos(item.yaw);
    const sin = Math.sin(item.yaw);
    const largest = Math.max(...specSize(spec));
    const near = Math.min(NEAR_MAX_M, Math.max(NEAR_MIN_M, NEAR_PER_M * largest));
    const far = largest < 0.5 ? Math.min(SMALL_FAR_M, TECH_FAR_M[quality]) : TECH_FAR_M[quality];
    placed.push({
      item,
      spec,
      x: item.x,
      y,
      z: item.z,
      centre: [item.x + cx * cos + cz * sin, y + (y0 + y1) / 2, item.z - cx * sin + cz * cos],
      nearM: near * TECH_NEAR_SCALE[quality],
      farM: far,
    });
  }
  return placed;
}

/** Height of the surface on top of a model. */
function supportTop(spec: TechSpec): number {
  return spec.top ?? spec.box[4];
}

/**
 * Level per item for an eye position: 0 detailed, 1 simple, -1 hidden. Every item in range
 * starts simple; the nearest items inside their near distance turn detailed while the total
 * stays within the budget. Returns the triangles drawn. `order` is scratch space.
 */
export function chooseLevels(
  placed: readonly PlacedTech[],
  eye: { x: number; y: number; z: number },
  budget: number,
  out: Int8Array,
  order: number[] = [],
  distances: Float64Array = new Float64Array(placed.length),
): number {
  let used = 0;
  order.length = 0;
  placed.forEach((p, i) => {
    const d = Math.hypot(p.centre[0] - eye.x, p.centre[1] - eye.y, p.centre[2] - eye.z);
    distances[i] = d;
    if (d > p.farM) {
      out[i] = -1;
      return;
    }
    out[i] = 1;
    used += p.spec.triangles[1];
    order.push(i);
  });
  order.sort((a, b) => distances[a] - distances[b]);
  for (const i of order) {
    const p = placed[i];
    if (distances[i] >= p.nearM) continue;
    const extra = p.spec.triangles[0] - p.spec.triangles[1];
    if (used + extra > budget) continue;
    out[i] = 0;
    used += extra;
  }
  return used;
}

/** A solid box in the world: centre, half sizes and turn about the vertical. */
export interface TechSolid {
  centre: [number, number, number];
  half: [number, number, number];
  yaw: number;
}

/** Collider boxes of the solid items. */
export function techSolids(placed: readonly PlacedTech[]): TechSolid[] {
  return placed
    .filter((p) => p.item.solid)
    .map((p) => {
      const [x, y, z] = specSize(p.spec);
      return { centre: p.centre, half: [x / 2, y / 2, z / 2], yaw: p.item.yaw };
    });
}

/** Options of createCoworkTech. */
export interface CoworkTechOptions {
  /** App base URL, ends with a slash. */
  baseUrl: string;
  quality: Quality;
  anisotropy: number;
  groundAt: GroundAt;
  physics: PhysicsWorld;
}

/** The loaded set in the scene. */
export interface CoworkTech {
  root: Group;
  /** Pick the levels for the camera; night is 0 by day and 1 in the dark. */
  update(eye: Vector3, night: number): void;
  /** Triangles drawn after the last update. */
  triangles(): number;
  dispose(): void;
}

async function fetchIndex(url: string): Promise<TechModel[]> {
  try {
    const response = await fetch(url);
    if (!response.ok) return [];
    const raw = JSON.parse(await response.text()) as { props?: unknown };
    const names = Array.isArray(raw.props) ? raw.props : [];
    return TECH_MODELS.filter((name) => names.includes(name));
  } catch {
    return [];
  }
}

/**
 * The decimated picnic mesh loses its top and feet. Keep a closed A-frame,
 * seats and three planks in 132 triangles within the original 133-face budget.
 */
export function picnicTableProxy() {
  const parts: BoxGeometry[] = [];
  const board = (x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) => {
    const box = new BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z);
    // Reuse a continuous strip of the existing wood atlas.
    const uv = box.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, 0.368 + uv.getY(i) * 0.01, 0.72 + uv.getX(i) * 0.27);
    }
    parts.push(box);
  };
  for (const z of [-0.35, 0, 0.35]) board(0, 0.716, z, 3, 0.06, 0.34);
  for (const side of [-1, 1]) {
    const x = side * 1.19;
    board(0, 0.4, side * 0.95, 3, 0.06, 0.34);
    board(x, 0.32, 0, 0.1, 0.1, 2.2);
    for (const foot of [-1, 1]) board(x, 0.339, foot * 0.49, 0.12, 0.82, 0.1, -foot * 0.53);
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

/** Load the set and put it into the courtyard; null if no model could be loaded. */
export async function createCoworkTech(options: CoworkTechOptions): Promise<CoworkTech | null> {
  const folder = `${options.baseUrl}${COWORK_TECH_DIR}`;
  const placed = placeCoworkTech(options.groundAt, options.quality);
  const wanted = [...new Set(placed.map((p) => p.item.model))];
  const available = await fetchIndex(`${folder}manifest.json`);
  const names = wanted.filter((name) => available.includes(name));
  const loaded = await Promise.all(
    names.map((name) =>
      loadPropFolder(`${folder}${name}/`, {
        baseUrl: options.baseUrl,
        quality: options.quality,
        anisotropy: options.anisotropy,
      }),
    ),
  );
  const assets = new Map<TechModel, PropAsset>();
  names.forEach((name, i) => {
    const asset = loaded[i];
    if (asset) assets.set(name, asset);
  });
  if (assets.size === 0) return null;
  const picnic = assets.get('picnic_table')?.lods[1];
  if (picnic?.length === 1) {
    picnic[0].geometry.dispose();
    picnic[0].geometry = picnicTableProxy();
  }

  // The devices share one atlas: one material, so one batch and one draw call for all of them.
  // The copies other files brought are freed with their asset.
  let atlas: MeshStandardMaterial | null = null;
  for (const [name, asset] of assets) {
    if (!TECH_SPECS[name].atlas) continue;
    for (const level of asset.lods) {
      for (const part of level) {
        if (!atlas) atlas = part.material;
        else part.material = atlas;
      }
    }
  }

  const root = new Group();
  root.name = 'landmarks-cowork-tech';
  const shown = placed.filter((p) => assets.has(p.item.model));
  // Attach Friday's carton only when the picnic table itself loaded. Both LODs
  // have the same tabletop height. Keep clear of the boombox on the west end.
  const tableIndex = shown.findIndex((p) => p.item.id === 'picnicA');
  const tray = new Group();
  if (tableIndex >= 0) {
    const table = shown[tableIndex];
    tray.name = 'picnic-a-serving-spot';
    tray.position.set(table.x - 0.4, table.y + supportTop(table.spec), table.z + 0.18);
    tray.rotation.y = -0.16;
    root.add(tray);
  }
  const meshes: Mesh[][][] = [];
  const all: Mesh[] = [];
  const shadows = options.quality !== 'low';
  for (const p of shown) {
    const asset = assets.get(p.item.model) as PropAsset;
    const large = Math.max(...specSize(p.spec)) >= 0.5;
    const levels = asset.lods.map((parts, level) =>
      parts.map((part) => {
        const mesh = new Mesh(part.geometry, part.material);
        mesh.name = `cowork-tech-${p.item.model}-lod${level}`;
        mesh.position.set(p.x, p.y, p.z);
        mesh.rotation.y = p.item.yaw;
        mesh.castShadow = shadows && large;
        mesh.receiveShadow = true;
        mesh.visible = false;
        root.add(mesh);
        all.push(mesh);
        return mesh;
      }),
    );
    meshes.push(levels);
  }
  const batches: MeshBatches = batchMeshes(all, root, 'cowork-tech');
  const show = (mesh: Mesh, visible: boolean): void => {
    if (!batches.setVisible(mesh, visible)) mesh.visible = visible;
  };

  const { rapier, world } = options.physics;
  const colliders = techSolids(shown).map((solid) =>
    world.createCollider(
      rapier.ColliderDesc.cuboid(...solid.half)
        .setTranslation(...solid.centre)
        .setRotation({ x: 0, y: Math.sin(solid.yaw / 2), z: 0, w: Math.cos(solid.yaw / 2) }),
    ),
  );

  const glowing = new Set<MeshStandardMaterial>();
  for (const [name, asset] of assets) {
    if (!TECH_SPECS[name].nightGlow) continue;
    for (const part of asset.lods[0]) glowing.add(part.material);
  }
  const base = new Map<MeshStandardMaterial, number>();
  for (const material of glowing) base.set(material, material.emissiveIntensity);

  const budget = TECH_BUDGET[options.quality];
  const levels = new Int8Array(shown.length).fill(-2);
  const next = new Int8Array(shown.length);
  const order: number[] = [];
  const distances = new Float64Array(shown.length);
  let drawn = 0;
  root.userData.coworkTech = { models: assets.size, items: shown.length };

  return {
    root,
    update(eye: Vector3, night: number): void {
      drawn = chooseLevels(shown, eye, budget, next, order, distances);
      tray.visible = tableIndex >= 0 && next[tableIndex] >= 0 && distances[tableIndex] < 24;
      for (let i = 0; i < shown.length; i += 1) {
        if (next[i] === levels[i]) continue;
        levels[i] = next[i];
        meshes[i].forEach((parts, level) => {
          for (const mesh of parts) show(mesh, level === next[i]);
        });
      }
      for (const material of glowing) {
        material.emissiveIntensity = (base.get(material) ?? 1) * (0.08 + 2.4 * night);
      }
    },
    triangles: () => drawn,
    dispose(): void {
      for (const collider of colliders) world.removeCollider(collider, false);
      batches.dispose();
      root.removeFromParent();
      for (const asset of assets.values()) asset.dispose();
    },
  };
}
