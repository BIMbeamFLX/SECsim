/**
 * World data for the map view: fetch one baked world (bay format or collage), parse it into
 * a grid, places and Path2D layers in world metres (x east, z south). A missing or broken
 * file leaves its layer null; nothing here throws for absent data.
 */
import { GAME } from '../api';

/** Node grid: node (col, row) lies at x0 + col * dx, z0 + row * dz; row 0 is north. */
export interface Grid {
  cols: number;
  rows: number;
  x0: number;
  z0: number;
  dx: number;
  dz: number;
}

/** A data source as meta.json writes it. */
export interface Source {
  name: string;
  license?: string;
  attribution?: string;
  url?: string;
}

/** A mission place of one world, bay and collage shapes unified. */
export interface Place {
  nr: number;
  name: string;
  purpose: string | null;
  x: number;
  z: number;
  ground: number | null;
  lat: number | null;
  lon: number | null;
  /** The verified note as text ('no' for false, '' when absent). */
  verified: string;
  patch: string | null;
}

/** A collage patch with its core and rim rectangles [x0, z0, x1, z1]. */
export interface Patch {
  name: string;
  kind: string;
  core: [number, number, number, number];
  rim: [number, number, number, number] | null;
  places: number[];
}

/** A collage station (cable car, airport, tunnel portal). */
export interface Station {
  name: string;
  kind: string;
  x: number;
  z: number;
}

/** Road classes the map draws, widest first. */
export const ROAD_CLASSES = ['major', 'secondary', 'tertiary', 'minor', 'path'] as const;
export type RoadClass = (typeof ROAD_CLASSES)[number];

/** One road class as three paths: open, bridge and tunnel stretches. */
export interface RoadPaths {
  open: Path2D;
  bridge: Path2D;
  tunnel: Path2D;
  count: number;
}

/** Collage link sections by type. */
export interface LinkPaths {
  road: Path2D;
  tunnel: Path2D;
  viaduct: Path2D;
  gallery: Path2D;
  links: number;
  tunnels: number;
}

/** Everything the map draws for one world. */
export interface WorldData {
  name: string;
  collage: boolean;
  grid: Grid | null;
  /** Map extent [x0, z0, x1, z1] that "fit" shows. */
  extent: [number, number, number, number];
  height: Float32Array | null;
  landcover: Uint8Array | null;
  classes: Record<string, string>;
  sources: Source[];
  origin: { lon: number; lat: number } | null;
  places: Place[];
  roads: Map<RoadClass, RoadPaths> | null;
  roadCount: number;
  buildings: { path: Path2D; count: number } | null;
  water: { water: Path2D; piers: Path2D; pierLines: Path2D; waterways: Path2D; count: number }
    | null;
  patches: Patch[] | null;
  links: LinkPaths | null;
  /** Collage local roads (OSM, moved) by rank: 0 motorway/trunk to 3 tertiary. */
  local: { roads: Map<RoadClass, RoadPaths>; count: number } | null;
  trails: { path: Path2D; count: number } | null;
  cable: Path2D | null;
  stations: Station[] | null;
  /** Files that failed or are missing, for the legend. */
  missing: string[];
  /** Relief and landcover bitmaps, built on first draw. */
  relief?: HTMLCanvasElement | null;
  cover?: HTMLCanvasElement | null;
}

type Json = Record<string, unknown>;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});

async function fetchBuf(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    // Vite answers unknown paths with the HTML page; a binary grid never starts with '<'.
    if ((res.headers.get('content-type') ?? '').includes('text/html')) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

async function fetchJson(url: string): Promise<Json | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return obj(await res.json());
  } catch {
    return null;
  }
}

/** Road class of an OSM highway value. */
export function roadClass(kind: string): RoadClass {
  const k = kind.replace(/_link$/, '');
  if (k === 'motorway' || k === 'trunk' || k === 'primary') return 'major';
  if (k === 'secondary') return 'secondary';
  if (k === 'tertiary') return 'tertiary';
  if (k === 'residential' || k === 'living_street' || k === 'unclassified' || k === 'service'
    || k === 'road' || k === 'emergency_bay') return 'minor';
  return 'path';
}

function addLine(path: Path2D, points: unknown): number {
  const pts = arr(points);
  let n = 0;
  for (const p of pts) {
    const q = arr(p);
    const x = num(q[0]);
    const z = num(q[1]);
    if (x === null || z === null) continue;
    if (n === 0) path.moveTo(x, z);
    else path.lineTo(x, z);
    n++;
  }
  return n;
}

/**
 * A closed ring. It ends with a lineTo back to its first point, not closePath: Chrome's
 * closePath on one Path2D with thousands of subpaths cost about 2 s for the bay's buildings.
 */
function addRing(path: Path2D, ring: unknown): boolean {
  const n = addLine(path, ring);
  if (n > 2) {
    const first = arr(arr(ring).find((p) => num(arr(p)[0]) !== null && num(arr(p)[1]) !== null));
    path.lineTo(num(first[0]) ?? 0, num(first[1]) ?? 0);
  }
  return n > 2;
}

function emptyRoads(): Map<RoadClass, RoadPaths> {
  return new Map(ROAD_CLASSES.map((c): [RoadClass, RoadPaths] => [c, {
    open: new Path2D(), bridge: new Path2D(), tunnel: new Path2D(), count: 0,
  }]));
}

function parseRoads(json: Json): { roads: Map<RoadClass, RoadPaths>; count: number } {
  const roads = emptyRoads();
  let count = 0;
  for (const r of arr(json.roads)) {
    const road = obj(r);
    const paths = roads.get(roadClass(str(road.kind) ?? ''));
    if (!paths) continue;
    const target = road.tunnel ? paths.tunnel : road.bridge ? paths.bridge : paths.open;
    if (addLine(target, road.points) > 1) {
      paths.count++;
      count++;
    }
  }
  return { roads, count };
}

function parseFeatures(json: Json): WorldData['water'] {
  const water = new Path2D();
  const piers = new Path2D();
  const pierLines = new Path2D();
  const waterways = new Path2D();
  let count = 0;
  for (const w of arr(json.water)) {
    const item = obj(w);
    if (addRing(water, item.ring)) count++;
    for (const hole of arr(item.holes)) addRing(water, hole);
  }
  for (const p of arr(json.piers)) {
    const item = obj(p);
    if (item.ring && addRing(piers, item.ring)) count++;
    else if (addLine(pierLines, item.line) > 1) count++;
  }
  for (const w of arr(json.waterways)) {
    if (obj(w).tunnel) continue;
    if (addLine(waterways, obj(w).points) > 1) count++;
  }
  return { water, piers, pierLines, waterways, count };
}

function parseBuildings(json: Json): WorldData['buildings'] {
  const path = new Path2D();
  let count = 0;
  for (const b of arr(json.buildings)) {
    const item = obj(b);
    if (!addRing(path, item.ring)) continue;
    count++;
    for (const hole of arr(item.holes)) addRing(path, hole);
  }
  return { path, count };
}

function rect(v: unknown): [number, number, number, number] | null {
  const q = arr(v).map(num);
  if (q.length !== 4 || q.some((n) => n === null)) return null;
  return q as [number, number, number, number];
}

function parsePatches(json: Json): Patch[] {
  const out: Patch[] = [];
  for (const p of arr(json.patches)) {
    const item = obj(p);
    const core = rect(item.core_rect_m);
    if (!core) continue;
    out.push({
      name: str(item.name) ?? '?',
      kind: str(item.kind) ?? '',
      core,
      rim: rect(item.rim_rect_m),
      places: arr(item.places).map((q) => num(obj(q).nr)).filter((n): n is number => n !== null),
    });
  }
  return out;
}

/** Collage roads.json: links by section type, local roads, trails, cable car, stations. */
function parseCollageRoads(json: Json): Pick<WorldData,
  'links' | 'local' | 'trails' | 'cable' | 'stations'> {
  const types = obj(json.section_types);
  const links: LinkPaths = {
    road: new Path2D(), tunnel: new Path2D(), viaduct: new Path2D(), gallery: new Path2D(),
    links: 0, tunnels: arr(json.tunnels).length,
  };
  for (const l of arr(json.links)) {
    const link = obj(l);
    const pts = arr(link.points);
    if (pts.length < 2) continue;
    links.links++;
    let sections = arr(link.sections).map(obj);
    if (sections.length === 0) {
      sections = [{ type: 'road', from: 0, to: pts.length - 1 }];
    }
    for (const s of sections) {
      const raw = s.type;
      const type = str(raw) ?? str(types[String(raw)]) ?? 'road';
      const from = Math.max(0, (num(s.from) ?? 0) - 1);
      const to = Math.min(pts.length - 1, num(s.to) ?? pts.length - 1);
      const key = (['tunnel', 'viaduct', 'gallery'] as const).find((k) => k === type) ?? 'road';
      addLine(links[key], pts.slice(from, to + 1));
    }
  }
  const local = { roads: emptyRoads(), count: 0 };
  // Rank 0 motorway/trunk, 1 primary, 2 secondary, 3 tertiary: the classes of roadClass().
  const byRank: RoadClass[] = ['major', 'major', 'secondary', 'tertiary'];
  for (const r of arr(json.local_roads)) {
    const road = obj(r);
    const paths = local.roads.get(byRank[num(road.rank) ?? 3] ?? 'tertiary');
    if (!paths) continue;
    const target = road.tunnel ? paths.tunnel : road.bridge ? paths.bridge : paths.open;
    if (addLine(target, road.points) > 1) {
      paths.count++;
      local.count++;
    }
  }
  const trails = { path: new Path2D(), count: 0 };
  for (const t of arr(json.trails)) {
    if (addLine(trails.path, obj(t).points) > 1) trails.count++;
  }
  let cable: Path2D | null = new Path2D();
  if (addLine(cable, json.cable_car) < 2) cable = null;
  const stations: Station[] = [];
  for (const s of arr(json.stations)) {
    const item = obj(s);
    const x = num(item.x);
    const z = num(item.z);
    if (x === null || z === null) continue;
    stations.push({ name: str(item.name) ?? '', kind: str(item.kind) ?? '', x, z });
  }
  return { links, local, trails, cable, stations };
}

function verifiedText(v: unknown): string {
  if (v === false) return 'no';
  if (v === true) return 'yes';
  return str(v) ?? '';
}

function parsePlaces(json: Json): Place[] {
  const list = Array.isArray(json.places) ? json.places : arr(json.locations);
  const out: Place[] = [];
  for (const p of list) {
    const item = obj(p);
    const nr = num(item.nr);
    const x = num(item.x);
    const z = num(item.z);
    if (nr === null || x === null || z === null) continue;
    const real = obj(item.real);
    out.push({
      nr, x, z,
      name: str(item.name) ?? `Place ${nr}`,
      purpose: str(item.purpose),
      ground: num(item.ground_m),
      lat: num(item.lat) ?? num(real.lat),
      lon: num(item.lon) ?? num(real.lon),
      verified: verifiedText(item.verified),
      patch: str(item.patch),
    });
  }
  return out.sort((a, b) => a.nr - b.nr);
}

function parseGrid(meta: Json): Grid | null {
  const g = obj(meta.grid);
  const cols = num(g.cols);
  const rows = num(g.rows);
  if (!cols || !rows) return null;
  const cell = num(g.cell_m);
  if (cell !== null) {
    const x0 = num(g.x0_m) ?? 0;
    const z0 = num(g.z0_m) ?? 0;
    return { cols, rows, x0, z0, dx: cell, dz: cell };
  }
  const size = obj(meta.size_m);
  const sx = num(size.x);
  const sz = num(size.z);
  const dx = num(g.cell_x_m);
  const dz = num(g.cell_z_m);
  if (sx === null || sz === null || dx === null || dz === null) return null;
  return { cols, rows, x0: -sx / 2, z0: -sz / 2, dx, dz };
}

function decodeHeight(buf: ArrayBuffer | null, grid: Grid | null, meta: Json): Float32Array | null {
  if (!buf || !grid || buf.byteLength < grid.cols * grid.rows * 2) return null;
  const h = obj(meta.height);
  const scale = num(h.scale_m) ?? 0.1;
  const offset = num(h.offset_m) ?? -100;
  const view = new DataView(buf);
  const out = new Float32Array(grid.cols * grid.rows);
  for (let i = 0; i < out.length; i++) out[i] = view.getUint16(i * 2, true) * scale + offset;
  return out;
}

function extentOf(meta: Json, grid: Grid | null, places: Place[]): WorldData['extent'] {
  const shape = obj(obj(meta.stats).shape);
  const xs = arr(shape.x_m).map(num);
  const zs = arr(shape.z_m).map(num);
  if (xs.length === 2 && zs.length === 2 && !xs.includes(null) && !zs.includes(null)) {
    const pad = 800;
    return [xs[0]! - pad, zs[0]! - pad, xs[1]! + pad, zs[1]! + pad];
  }
  if (grid) {
    return [grid.x0, grid.z0, grid.x0 + (grid.cols - 1) * grid.dx,
      grid.z0 + (grid.rows - 1) * grid.dz];
  }
  if (places.length > 0) {
    const x = places.map((p) => p.x);
    const z = places.map((p) => p.z);
    return [Math.min(...x) - 500, Math.min(...z) - 500, Math.max(...x) + 500, Math.max(...z) + 500];
  }
  return [-1000, -1000, 1000, 1000];
}

async function load(name: string): Promise<WorldData> {
  const base = `${GAME}${name}/`;
  const missing: string[] = [];
  const meta = (await fetchJson(`${base}meta.json`)) ?? {};
  if (!meta.grid) missing.push('meta.json');
  const grid = parseGrid(meta);
  const collage = meta.kind === 'collage';
  const hFile = str(obj(meta.height).file) ?? 'height.u16';
  const lcFile = str(obj(meta.landcover).file) ?? 'landcover.u8';
  const want = (file: string) => fetchJson(`${base}${file}`);
  const [hBuf, lcBuf, loc, roadsJ, bldJ, featJ, patchJ] = await Promise.all([
    fetchBuf(`${base}${hFile}`),
    fetchBuf(`${base}${lcFile}`),
    want('locations.json'),
    want('roads.json'),
    collage ? Promise.resolve(null) : want('buildings.json'),
    collage ? Promise.resolve(null) : want('features.json'),
    collage ? want('patches.json') : Promise.resolve(null),
  ]);
  const height = decodeHeight(hBuf, grid, meta);
  if (!height) missing.push(hFile);
  let landcover: Uint8Array | null = null;
  if (lcBuf && grid && lcBuf.byteLength >= grid.cols * grid.rows) landcover = new Uint8Array(lcBuf);
  else missing.push(lcFile);
  const places = loc ? parsePlaces(loc) : [];
  if (!loc) missing.push('locations.json');
  if (!roadsJ) missing.push('roads.json');
  if (!collage && !bldJ) missing.push('buildings.json');
  if (!collage && !featJ) missing.push('features.json');
  if (collage && !patchJ) missing.push('patches.json');

  const bay = !collage && roadsJ ? parseRoads(roadsJ) : null;
  const col = collage && roadsJ ? parseCollageRoads(roadsJ) : null;
  const origin = obj(meta.origin);
  const lon = num(origin.lon);
  const lat = num(origin.lat);
  return {
    name,
    collage,
    grid,
    extent: extentOf(meta, grid, places),
    height,
    landcover,
    classes: Object.fromEntries(Object.entries(obj(obj(meta.landcover).classes))
      .map(([k, v]) => [k, String(v)])),
    sources: arr(meta.sources).map(obj).map((s) => ({
      name: str(s.name) ?? '?',
      license: str(s.license) ?? undefined,
      attribution: str(s.attribution) ?? undefined,
      url: str(s.url) ?? undefined,
    })),
    origin: lon !== null && lat !== null ? { lon, lat } : null,
    places,
    roads: bay?.roads ?? null,
    roadCount: bay?.count ?? 0,
    buildings: bldJ ? parseBuildings(bldJ) : null,
    water: featJ ? parseFeatures(featJ) : null,
    patches: patchJ ? parsePatches(patchJ) : null,
    links: col?.links ?? null,
    local: col?.local ?? null,
    trails: col?.trails ?? null,
    cable: col?.cable ?? null,
    stations: col?.stations ?? null,
    missing,
  };
}

const worlds = new Map<string, Promise<WorldData>>();

/** The parsed world `name` (a folder below the public dir); cached for the page's life. */
export function loadWorld(name: string): Promise<WorldData> {
  let hit = worlds.get(name);
  if (!hit) {
    hit = load(name);
    worlds.set(name, hit);
  }
  return hit;
}

/** Height at (x, z) in metres, bilinear; null outside the grid or without heights. */
export function heightAt(world: WorldData, x: number, z: number): number | null {
  const g = world.grid;
  const h = world.height;
  if (!g || !h) return null;
  const fx = (x - g.x0) / g.dx;
  const fz = (z - g.z0) / g.dz;
  if (fx < 0 || fz < 0 || fx > g.cols - 1 || fz > g.rows - 1) return null;
  const c = Math.min(g.cols - 2, Math.floor(fx));
  const r = Math.min(g.rows - 2, Math.floor(fz));
  const tx = fx - c;
  const tz = fz - r;
  const i = r * g.cols + c;
  const top = h[i] * (1 - tx) + h[i + 1] * tx;
  const bottom = h[i + g.cols] * (1 - tx) + h[i + g.cols + 1] * tx;
  return top * (1 - tz) + bottom * tz;
}

/** Landcover class name at the node nearest (x, z); null outside or without landcover. */
export function coverAt(world: WorldData, x: number, z: number): string | null {
  const g = world.grid;
  const lc = world.landcover;
  if (!g || !lc) return null;
  const c = Math.round((x - g.x0) / g.dx);
  const r = Math.round((z - g.z0) / g.dz);
  if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return null;
  const id = lc[r * g.cols + c];
  return world.classes[String(id)] ?? `class ${id}`;
}
