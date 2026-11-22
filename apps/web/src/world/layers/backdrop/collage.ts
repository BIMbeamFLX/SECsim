/**
 * The compact collage island (public/world-collage/, tools/bake/collage, docs/WORLD-FORMAT.md
 * "Collage island") as backdrop input: the 25 m height field cropped to the land, the landcover
 * classes on the same nodes, the settlement raster, the patch offsets and the designed roads.
 */
import {
  BackdropFormatError,
  type BackdropFetch,
  type BackdropGrid,
  type TownGrid,
} from './format';

/** Folder of the collage below the app base. */
export const COLLAGE_DIR = 'world-collage/';
/** Sea kept around the land when the raster is cropped, metres. */
export const COLLAGE_SEA_MARGIN_M = 800;

/** Landcover classes of landcover.u8. */
export const COVER = {
  sea: 1,
  urban: 2,
  forest: 3,
  grass: 5,
  sand: 6,
  rock: 7,
  laurel: 9,
} as const;

/** One 1:1 patch of the collage: real rectangle moved by an offset into the game frame. */
export interface CollagePatch {
  name: string;
  dx: number;
  dz: number;
  /** Core rectangle in the game frame: [x0, z0, x1, z1]. */
  core: [number, number, number, number];
}

/** Section types of a road vertex. */
export const SECTION = { road: 0, tunnel: 1, viaduct: 2, gallery: 3 } as const;

/** One designed or real link of the road network, 25 m samples. */
export interface CollageLink {
  id: number;
  kind: string;
  /** x, z, road height per vertex, flat. */
  points: Float32Array;
  /** Section type per vertex (SECTION). */
  section: Uint8Array;
}

/** A tunnel bore with its two portals. */
export interface CollageTunnel {
  link: number;
  a: [number, number];
  b: [number, number];
}

/** An OSM main road inside a core, moved with its patch. */
export interface CollageLocalRoad {
  /** 0 motorway or trunk .. 3 tertiary. */
  rank: number;
  tunnel: boolean;
  bridge: boolean;
  /** x, z per vertex, flat. */
  points: Float32Array;
}

/** Road network of the collage. */
export interface CollageRoads {
  links: CollageLink[];
  tunnels: CollageTunnel[];
  local: CollageLocalRoad[];
}

/**
 * Shading maps of the bake on the nodes of the cropped grid, 0..255 each (WORLD-FORMAT.md):
 * ao = sky share above the tangent plane, curvature = 128 flat, above convex; rock = bare share.
 */
export interface CollageMaps {
  ao: Uint8Array;
  curvature: Uint8Array;
  rock: Uint8Array;
}

/** Everything the backdrop builds the collage island from. */
export interface LoadedCollage {
  grid: BackdropGrid;
  /** Landcover class per node of grid (COVER). */
  cover: Uint8Array;
  /** Baked shading maps, or null for a bake without them. */
  maps: CollageMaps | null;
  town: TownGrid | null;
  patches: CollagePatch[];
  roads: CollageRoads;
}

type Json = Record<string, unknown>;

function fail(path: string, expected: string): never {
  throw new BackdropFormatError(`${path}: expected ${expected}`);
}

function obj(value: unknown, path: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'object');
  return value as Json;
}

function arr(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) fail(path, 'array');
  return value;
}

function num(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'finite number');
  return value;
}

function str(value: unknown, path: string): string {
  if (typeof value !== 'string') fail(path, 'string');
  return value;
}

function count(value: unknown, path: string): number {
  const n = num(value, path);
  if (!Number.isInteger(n) || n < 2) fail(path, 'integer >= 2');
  return n;
}

/** Content of the collage meta.json the client relies on. */
export interface CollageMeta {
  origin: { lon: number; lat: number };
  grid: { cols: number; rows: number; cell_m: number; x0_m: number; z0_m: number };
  height: { file: string; scale_m: number; offset_m: number };
  landcover: { file: string };
  town: { file: string; cols: number; rows: number; cell_m: number; x0_m: number; z0_m: number };
  files: { patches: string; roads: string };
  sea_level_m: number;
  /** File names of the optional shading maps (all three or none). */
  maps: { ao: string; curvature: string; rock: string } | null;
}

/** Names of the shading maps in meta.json "maps". */
export const MAP_NAMES = ['ao', 'curvature', 'rock'] as const;

function mapFiles(value: unknown): CollageMeta['maps'] {
  if (typeof value !== 'object' || value === null) return null;
  const maps = value as Json;
  const file = (name: string): string | null => {
    const entry = maps[name];
    if (typeof entry !== 'object' || entry === null) return null;
    const f = (entry as Json).file;
    return typeof f === 'string' ? f : null;
  };
  const [ao, curvature, rock] = MAP_NAMES.map(file);
  return ao && curvature && rock ? { ao, curvature, rock } : null;
}

/** Validate the collage meta.json. */
export function validateCollageMeta(value: unknown): CollageMeta {
  const o = obj(value, 'collage');
  if (o.version !== 1) fail('collage.version', '1');
  if (o.kind !== 'collage') fail('collage.kind', '"collage"');
  const origin = obj(o.origin, 'collage.origin');
  const grid = obj(o.grid, 'collage.grid');
  const height = obj(o.height, 'collage.height');
  const landcover = obj(o.landcover, 'collage.landcover');
  const town = obj(o.town, 'collage.town');
  const files = obj(o.files, 'collage.files');
  return {
    origin: {
      lon: num(origin.lon, 'collage.origin.lon'),
      lat: num(origin.lat, 'collage.origin.lat'),
    },
    grid: {
      cols: count(grid.cols, 'collage.grid.cols'),
      rows: count(grid.rows, 'collage.grid.rows'),
      cell_m: num(grid.cell_m, 'collage.grid.cell_m'),
      x0_m: num(grid.x0_m, 'collage.grid.x0_m'),
      z0_m: num(grid.z0_m, 'collage.grid.z0_m'),
    },
    height: {
      file: str(height.file, 'collage.height.file'),
      scale_m: num(height.scale_m, 'collage.height.scale_m'),
      offset_m: num(height.offset_m, 'collage.height.offset_m'),
    },
    landcover: { file: str(landcover.file, 'collage.landcover.file') },
    town: {
      file: str(town.file, 'collage.town.file'),
      cols: count(town.cols, 'collage.town.cols'),
      rows: count(town.rows, 'collage.town.rows'),
      cell_m: num(town.cell_m, 'collage.town.cell_m'),
      x0_m: num(town.x0_m, 'collage.town.x0_m'),
      z0_m: num(town.z0_m, 'collage.town.z0_m'),
    },
    files: {
      patches: str(files.patches, 'collage.files.patches'),
      roads: str(files.roads, 'collage.files.roads'),
    },
    sea_level_m: num(o.sea_level_m, 'collage.sea_level_m'),
    maps: mapFiles(o.maps),
  };
}

/** Parse patches.json. */
export function parsePatches(value: unknown): CollagePatch[] {
  const root = obj(value, 'patches');
  return arr(root.patches, 'patches.patches').map((item, i) => {
    const p = obj(item, `patches[${i}]`);
    const offset = obj(p.offset_m, `patches[${i}].offset_m`);
    const core = arr(p.core_rect_m, `patches[${i}].core_rect_m`).map((v, k) =>
      num(v, `patches[${i}].core_rect_m[${k}]`),
    );
    if (core.length !== 4) fail(`patches[${i}].core_rect_m`, '[x0, z0, x1, z1]');
    return {
      name: str(p.name, `patches[${i}].name`),
      dx: num(offset.dx, `patches[${i}].offset_m.dx`),
      dz: num(offset.dz, `patches[${i}].offset_m.dz`),
      core: [core[0], core[1], core[2], core[3]],
    };
  });
}

const SECTION_OF: Record<string, number> = SECTION;

function flatPoints(value: unknown, path: string, width: number): Float32Array {
  const list = arr(value, path);
  const out = new Float32Array(list.length * width);
  list.forEach((p, i) => {
    const v = arr(p, `${path}[${i}]`);
    if (v.length < width) fail(`${path}[${i}]`, `${width} numbers`);
    for (let k = 0; k < width; k += 1) out[i * width + k] = num(v[k], `${path}[${i}][${k}]`);
  });
  return out;
}

/** Parse roads.json: links with their section per vertex, tunnel portals and local roads. */
export function parseCollageRoads(value: unknown): CollageRoads {
  const root = obj(value, 'roads');
  const types = obj(root.section_types, 'roads.section_types');
  const typeOf = new Map<number, number>();
  for (const [code, name] of Object.entries(types)) {
    const kind = SECTION_OF[str(name, `roads.section_types.${code}`)];
    if (kind !== undefined) typeOf.set(Number(code), kind);
  }
  const links = arr(root.links, 'roads.links').map((item, i) => {
    const link = obj(item, `links[${i}]`);
    const points = flatPoints(link.points, `links[${i}].points`, 3);
    const raw = arr(link.section, `links[${i}].section`);
    if (raw.length !== points.length / 3) fail(`links[${i}].section`, 'one type per vertex');
    const section = new Uint8Array(raw.length);
    raw.forEach((t, k) => {
      section[k] = typeof t === 'string' ? (SECTION_OF[t] ?? 0) : (typeOf.get(Number(t)) ?? 0);
    });
    return { id: num(link.id, `links[${i}].id`), kind: str(link.kind, `links[${i}].kind`),
      points, section };
  });
  const pair = (v: unknown, path: string): [number, number] => {
    const p = arr(v, path);
    return [num(p[0], `${path}[0]`), num(p[1], `${path}[1]`)];
  };
  const tunnels = arr(root.tunnels, 'roads.tunnels').map((item, i) => {
    const t = obj(item, `tunnels[${i}]`);
    return {
      link: num(t.link, `tunnels[${i}].link`),
      a: pair(t.portal_a, `tunnels[${i}].portal_a`),
      b: pair(t.portal_b, `tunnels[${i}].portal_b`),
    };
  });
  const local = arr(root.local_roads ?? [], 'roads.local_roads').map((item, i) => {
    const r = obj(item, `local_roads[${i}]`);
    return {
      rank: num(r.rank, `local_roads[${i}].rank`),
      tunnel: r.tunnel === true,
      bridge: r.bridge === true,
      points: flatPoints(r.points, `local_roads[${i}].points`, 2),
    };
  });
  return { links, tunnels, local };
}

/** Window of nodes, row-major raster. */
export interface RasterWindow {
  col0: number;
  row0: number;
  cols: number;
  rows: number;
}

/** Rows and columns of the raster that hold land, widened by a margin of nodes. */
export function landWindow(
  heights: ArrayLike<number>,
  cols: number,
  rows: number,
  seaLevel: number,
  marginNodes: number,
): RasterWindow {
  let minC = cols;
  let maxC = -1;
  let minR = rows;
  let maxR = -1;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (heights[r * cols + c] <= seaLevel) continue;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
    }
  }
  if (maxC < 0) return { col0: 0, row0: 0, cols, rows };
  const col0 = Math.max(minC - marginNodes, 0);
  const row0 = Math.max(minR - marginNodes, 0);
  const col1 = Math.min(maxC + marginNodes, cols - 1);
  const row1 = Math.min(maxR + marginNodes, rows - 1);
  return { col0, row0, cols: col1 - col0 + 1, rows: row1 - row0 + 1 };
}

/** Copy a window out of a row-major raster. */
export function cropRaster<T extends Float32Array | Uint8Array>(
  source: T,
  sourceCols: number,
  window: { col0: number; row0: number; cols: number; rows: number },
  make: (length: number) => T,
): T {
  const out = make(window.cols * window.rows);
  for (let r = 0; r < window.rows; r += 1) {
    const from = (window.row0 + r) * sourceCols + window.col0;
    out.set(source.subarray(from, from + window.cols), r * window.cols);
  }
  return out;
}

/** Decode height.u16 and landcover.u8 and crop both to the land plus the sea margin. */
export function decodeCollage(
  meta: CollageMeta,
  height: ArrayBuffer,
  landcover: ArrayBuffer,
): { grid: BackdropGrid; cover: Uint8Array; window: RasterWindow } {
  const { cols, rows, cell_m: cell } = meta.grid;
  const n = cols * rows;
  if (height.byteLength !== n * 2) fail(meta.height.file, `${n * 2} bytes`);
  if (landcover.byteLength !== n) fail(meta.landcover.file, `${n} bytes`);
  // Find the land on the raw codes, then decode only the window (little-endian u16).
  const codes = new Uint16Array(n);
  const view = new DataView(height);
  for (let i = 0; i < n; i += 1) codes[i] = view.getUint16(i * 2, true);
  const { scale_m: scale, offset_m: offset } = meta.height;
  const seaCode = Math.floor((meta.sea_level_m - offset) / scale);
  const window = landWindow(codes, cols, rows, seaCode, Math.ceil(COLLAGE_SEA_MARGIN_M / cell));
  const heights = new Float32Array(window.cols * window.rows);
  for (let r = 0; r < window.rows; r += 1) {
    const from = (window.row0 + r) * cols + window.col0;
    for (let c = 0; c < window.cols; c += 1) {
      heights[r * window.cols + c] = codes[from + c] * scale + offset;
    }
  }
  return {
    grid: {
      cols: window.cols,
      rows: window.rows,
      cellM: cell,
      x0: meta.grid.x0_m + window.col0 * cell,
      z0: meta.grid.z0_m + window.row0 * cell,
      heights,
      seaLevel: meta.sea_level_m,
    },
    cover: cropRaster(new Uint8Array(landcover), cols, window, (k) => new Uint8Array(k)),
    window,
  };
}

/**
 * Crop the three u8 shading maps with the window of decodeCollage; null if one is missing or
 * does not match the raster (the material then shades from the height field alone).
 */
export function cropMaps(
  meta: CollageMeta,
  window: RasterWindow,
  files: readonly (ArrayBuffer | null)[],
): CollageMaps | null {
  const n = meta.grid.cols * meta.grid.rows;
  if (files.length !== MAP_NAMES.length) return null;
  const crop = (b: ArrayBuffer | null): Uint8Array | null =>
    b && b.byteLength === n
      ? cropRaster(new Uint8Array(b), meta.grid.cols, window, (k) => new Uint8Array(k))
      : null;
  const [ao, curvature, rock] = files.map(crop);
  return ao && curvature && rock ? { ao, curvature, rock } : null;
}

/** Offset of a named patch, (0, 0) if it is missing. */
export function patchOffset(patches: readonly CollagePatch[], name: string): [number, number] {
  const patch = patches.find((p) => p.name === name);
  return patch ? [patch.dx, patch.dz] : [0, 0];
}

const collageCache = new Map<string, Promise<LoadedCollage | null>>();
/** Responses fetched ahead by prefetchCollage, taken once by loadCollage. */
const prefetched = new Map<string, Promise<Response>>();
/**
 * Bases fetched ahead once: loadCollage keeps what it read, so a layer built again (setQuality,
 * prepareQuality) must not download the files a second time and leave them unread.
 */
const prefetchedBases = new Set<string>();

function takePrefetched(url: string): Promise<Response> {
  const ahead = prefetched.get(url);
  prefetched.delete(url);
  return ahead ?? fetch(url);
}

/**
 * Start downloading the collage files while other layers build, so loadCollage finds them in
 * flight. Harmless if the collage is missing or never loaded: nothing is decoded here.
 */
export function prefetchCollage(appBaseUrl: string): void {
  const base = `${appBaseUrl}${COLLAGE_DIR}`;
  const metaUrl = `${base}meta.json`;
  if (prefetchedBases.has(base) || typeof fetch !== 'function') return;
  prefetchedBases.add(base);
  const meta = fetch(metaUrl);
  prefetched.set(
    metaUrl,
    meta.then((r) => r.clone()),
  );
  meta
    .then(async (response) => {
      if (!response.ok) return;
      const m = validateCollageMeta(JSON.parse(await response.text()) as unknown);
      const files = [m.height.file, m.landcover.file, m.town.file, m.files.patches, m.files.roads];
      if (m.maps) files.push(m.maps.ao, m.maps.curvature, m.maps.rock);
      for (const file of files) prefetched.set(`${base}${file}`, fetch(`${base}${file}`));
    })
    .catch(() => undefined);
}

/**
 * Load the collage from appBaseUrl (ends with a slash). Null if it was not baked (no meta.json,
 * or a dev server answering with index.html) or was baked for another origin.
 */
export function loadCollage(
  appBaseUrl: string,
  origin: { lon: number; lat: number },
  fetchImpl?: BackdropFetch,
): Promise<LoadedCollage | null> {
  if (fetchImpl) return readCollage(appBaseUrl, origin, fetchImpl);
  const key = `${appBaseUrl}|${origin.lon}|${origin.lat}`;
  let loaded = collageCache.get(key);
  if (!loaded) {
    loaded = readCollage(appBaseUrl, origin, takePrefetched);
    loaded.catch(() => collageCache.delete(key));
    collageCache.set(key, loaded);
  }
  return loaded;
}

async function readCollage(
  appBaseUrl: string,
  origin: { lon: number; lat: number },
  fetchImpl: BackdropFetch,
): Promise<LoadedCollage | null> {
  const base = `${appBaseUrl}${COLLAGE_DIR}`;
  const response = await fetchImpl(`${base}meta.json`);
  if (!response.ok) return null;
  let json: unknown;
  try {
    json = JSON.parse(await response.text()) as unknown;
  } catch {
    return null;
  }
  const meta = validateCollageMeta(json);
  if (
    Math.abs(meta.origin.lon - origin.lon) > 1e-7 ||
    Math.abs(meta.origin.lat - origin.lat) > 1e-7
  ) {
    return null;
  }
  const bytes = async (file: string): Promise<ArrayBuffer> => {
    const r = await fetchImpl(`${base}${file}`);
    if (!r.ok) throw new BackdropFormatError(`${file}: HTTP ${r.status}`);
    return r.arrayBuffer();
  };
  const json2 = async (file: string): Promise<unknown> => {
    const r = await fetchImpl(`${base}${file}`);
    if (!r.ok) throw new BackdropFormatError(`${file}: HTTP ${r.status}`);
    return JSON.parse(await r.text()) as unknown;
  };
  const mapFilesOf = meta.maps ? [meta.maps.ao, meta.maps.curvature, meta.maps.rock] : [];
  const [height, landcover, townBytes, patchesJson, roadsJson, mapBytes] = await Promise.all([
    bytes(meta.height.file),
    bytes(meta.landcover.file),
    bytes(meta.town.file).catch(() => null),
    json2(meta.files.patches),
    json2(meta.files.roads),
    Promise.all(mapFilesOf.map((f) => bytes(f).catch(() => null))),
  ]);
  const { grid, cover, window } = decodeCollage(meta, height, landcover);
  const maps = meta.maps ? cropMaps(meta, window, mapBytes) : null;
  const t = meta.town;
  const town =
    townBytes && townBytes.byteLength === t.cols * t.rows
      ? {
          cols: t.cols,
          rows: t.rows,
          cellM: t.cell_m,
          x0: t.x0_m,
          z0: t.z0_m,
          counts: new Uint8Array(townBytes),
        }
      : null;
  return {
    grid,
    cover,
    maps,
    town,
    patches: parsePatches(patchesJson),
    roads: parseCollageRoads(roadsJson),
  };
}
