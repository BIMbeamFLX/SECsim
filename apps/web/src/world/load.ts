import { alignLidoRamp } from '../walk/lidoRamp';
import { addCoworkAccess } from './cowork-arrival';
import { Landcover } from './format';
import promenadeHeights from './promenade-heights.json';
import { gradePalaceWalk, straightenPromenade } from './promenade';
import marinaHeights from './marina-approach-heights.json';
import avenidaHeights from './avenida-do-mar-heights.json';
import avenidaSurvey from './avenida-survey.json';
import fortShoreHeights from './fort-shore-heights.json';
import beachHeights from './beach-heights.json';
import { gradeBarreirinhaBaths } from './layers/landmarks/baths';
import { QUAY } from './mesh/quay';
import type {
  Building,
  FeatureArea,
  FeaturePier,
  FeaturePoi,
  FeaturesFile,
  FeatureWater,
  FeatureWaterway,
  Road,
  Vec2,
  WorldData,
  WorldLocation,
  WorldMeta,
  WorldSource,
} from './format';

/** Raised when a world file violates the data contract. */
export class WorldFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorldFormatError';
  }
}

/** Minimal fetch signature, injectable for tests. */
export type FetchLike = (url: string) => Promise<Response>;

type Json = Record<string, unknown>;

function fail(path: string, expected: string): never {
  throw new WorldFormatError(`${path}: expected ${expected}`);
}

function asObject(value: unknown, path: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'object');
  return value as Json;
}

function asArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) fail(path, 'array');
  return value;
}

function asNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'finite number');
  return value;
}

function asPositive(value: unknown, path: string): number {
  const n = asNumber(value, path);
  if (n <= 0) fail(path, 'number > 0');
  return n;
}

function asString(value: unknown, path: string): string {
  if (typeof value !== 'string') fail(path, 'string');
  return value;
}

function asBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') fail(path, 'boolean');
  return value;
}

function asId(value: unknown, path: string): string | number {
  if (typeof value !== 'string' && typeof value !== 'number') fail(path, 'string or number id');
  return value;
}

function optional<T>(
  value: unknown,
  path: string,
  parse: (v: unknown, p: string) => T,
): T | undefined {
  return value === undefined || value === null ? undefined : parse(value, path);
}

function asPoints(value: unknown, path: string, minPoints: number): Vec2[] {
  const points = asArray(value, path);
  if (points.length < minPoints) fail(path, `at least ${minPoints} points`);
  return points.map((point, i) => {
    const pair = asArray(point, `${path}[${i}]`);
    if (pair.length < 2) fail(`${path}[${i}]`, '[x, z]');
    return [asNumber(pair[0], `${path}[${i}][0]`), asNumber(pair[1], `${path}[${i}][1]`)];
  });
}

function asRing(value: unknown, path: string): Vec2[] {
  return asPoints(value, path, 3);
}

function asLine(value: unknown, path: string): Vec2[] {
  return asPoints(value, path, 2);
}

function validateSource(value: unknown, path: string): WorldSource {
  const o = asObject(value, path);
  return {
    name: asString(o.name, `${path}.name`),
    license: asString(o.license, `${path}.license`),
    attribution: asString(o.attribution, `${path}.attribution`),
    url: asString(o.url, `${path}.url`),
  };
}

/** Validate meta.json against the contract. */
export function validateMeta(value: unknown): WorldMeta {
  const o = asObject(value, 'meta');
  if (o.version !== 1) fail('meta.version', '1');
  const bbox = asObject(o.bbox, 'meta.bbox');
  const origin = asObject(o.origin, 'meta.origin');
  const size = asObject(o.size_m, 'meta.size_m');
  const grid = asObject(o.grid, 'meta.grid');
  const height = asObject(o.height, 'meta.height');
  const landcover = asObject(o.landcover, 'meta.landcover');
  const classes = asObject(landcover.classes, 'meta.landcover.classes');
  const cols = asNumber(grid.cols, 'meta.grid.cols');
  const rows = asNumber(grid.rows, 'meta.grid.rows');
  if (!Number.isInteger(cols) || cols < 2) fail('meta.grid.cols', 'integer >= 2');
  if (!Number.isInteger(rows) || rows < 2) fail('meta.grid.rows', 'integer >= 2');
  const meta: WorldMeta = {
    version: 1,
    bbox: {
      west: asNumber(bbox.west, 'meta.bbox.west'),
      south: asNumber(bbox.south, 'meta.bbox.south'),
      east: asNumber(bbox.east, 'meta.bbox.east'),
      north: asNumber(bbox.north, 'meta.bbox.north'),
    },
    origin: {
      lon: asNumber(origin.lon, 'meta.origin.lon'),
      lat: asNumber(origin.lat, 'meta.origin.lat'),
    },
    size_m: { x: asPositive(size.x, 'meta.size_m.x'), z: asPositive(size.z, 'meta.size_m.z') },
    grid: {
      cols,
      rows,
      cell_x_m: asPositive(grid.cell_x_m, 'meta.grid.cell_x_m'),
      cell_z_m: asPositive(grid.cell_z_m, 'meta.grid.cell_z_m'),
    },
    height: {
      file: asString(height.file, 'meta.height.file'),
      scale_m: asPositive(height.scale_m, 'meta.height.scale_m'),
      offset_m: asNumber(height.offset_m, 'meta.height.offset_m'),
    },
    landcover: {
      file: asString(landcover.file, 'meta.landcover.file'),
      classes: Object.fromEntries(
        Object.entries(classes).map(([id, name]) => [
          id,
          asString(name, `meta.landcover.classes.${id}`),
        ]),
      ),
    },
    revision: optional(o.revision, 'meta.revision', asNumber),
    roadmask: optional(o.roadmask, 'meta.roadmask', (value, path) => {
      const mask = asObject(value, path);
      return {
        file: asString(mask.file, `${path}.file`),
        scale: asPositive(mask.scale, `${path}.scale`),
      };
    }),
    sea_level_m: asNumber(o.sea_level_m, 'meta.sea_level_m'),
    generated_at: asString(o.generated_at, 'meta.generated_at'),
    sources: asArray(o.sources, 'meta.sources').map((s, i) =>
      validateSource(s, `meta.sources[${i}]`),
    ),
  };
  if (meta.bbox.west >= meta.bbox.east) fail('meta.bbox', 'west < east');
  if (meta.bbox.south >= meta.bbox.north) fail('meta.bbox', 'south < north');
  const spanX = meta.grid.cell_x_m * (cols - 1);
  const spanZ = meta.grid.cell_z_m * (rows - 1);
  if (Math.abs(spanX - meta.size_m.x) > 0.01 * meta.size_m.x) {
    fail('meta.grid', 'cell_x_m * (cols - 1) to equal size_m.x (node-registered grid)');
  }
  if (Math.abs(spanZ - meta.size_m.z) > 0.01 * meta.size_m.z) {
    fail('meta.grid', 'cell_z_m * (rows - 1) to equal size_m.z (node-registered grid)');
  }
  return meta;
}

/** Validate buildings.json against the contract. */
export function validateBuildings(value: unknown): Building[] {
  const list = asArray(asObject(value, 'buildings').buildings, 'buildings.buildings');
  return list.map((entry, i) => {
    const path = `buildings[${i}]`;
    const o = asObject(entry, path);
    const height = asPositive(o.height_m, `${path}.height_m`);
    // The Lido entrance has two low storeys. Honour any later survey over the bake's fallback.
    const isLido = o.id === 'w1470235859' && o.height_source === 'default';
    return {
      id: asId(o.id, `${path}.id`),
      ring: asRing(o.ring, `${path}.ring`),
      holes: optional(o.holes, `${path}.holes`, (v, p) =>
        asArray(v, p).map((hole, h) => asRing(hole, `${p}[${h}]`)),
      ),
      height_m: isLido ? 6.8 : height,
      levels: optional(o.levels, `${path}.levels`, asNumber),
      roof_shape: optional(o.roof_shape, `${path}.roof_shape`, asString),
      colour: optional(o.colour, `${path}.colour`, asString),
      roof_colour: optional(o.roof_colour, `${path}.roof_colour`, asString),
      kind: asString(o.kind, `${path}.kind`),
      name: optional(o.name, `${path}.name`, asString),
    };
  });
}

/** Validate roads.json against the contract. */
export function validateRoads(value: unknown): Road[] {
  const list = asArray(asObject(value, 'roads').roads, 'roads.roads');
  return list.map((entry, i) => {
    const path = `roads[${i}]`;
    const o = asObject(entry, path);
    return {
      id: asId(o.id, `${path}.id`),
      kind: asString(o.kind, `${path}.kind`),
      name: optional(o.name, `${path}.name`, asString),
      width_m: asPositive(o.width_m, `${path}.width_m`),
      surface: optional(o.surface, `${path}.surface`, asString),
      bridge: asBoolean(o.bridge, `${path}.bridge`),
      tunnel: asBoolean(o.tunnel, `${path}.tunnel`),
      points: asLine(o.points, `${path}.points`),
      // Extra field: 1 or -1 marks a one-way street; anything else counts as both ways.
      ...(o.oneway === 1 || o.oneway === -1 ? { oneway: o.oneway } : {}),
    };
  });
}

/** Validate features.json against the contract. */
export function validateFeatures(value: unknown): FeaturesFile {
  const o = asObject(value, 'features');
  const areas = asArray(o.areas, 'features.areas').map((entry, i): FeatureArea => {
    const a = asObject(entry, `features.areas[${i}]`);
    return {
      kind: asString(a.kind, `features.areas[${i}].kind`),
      ring: asRing(a.ring, `features.areas[${i}].ring`),
    };
  });
  const piers = asArray(o.piers, 'features.piers').map((entry, i): FeaturePier => {
    const path = `features.piers[${i}]`;
    const p = asObject(entry, path);
    const pier: FeaturePier = {
      ring: optional(p.ring, `${path}.ring`, asRing),
      line: optional(p.line, `${path}.line`, asLine),
      width_m: optional(p.width_m, `${path}.width_m`, asPositive),
      kind: optional(p.kind, `${path}.kind`, asString),
    };
    if (!pier.ring && !pier.line) fail(path, 'ring or line');
    return pier;
  });
  const water = asArray(o.water, 'features.water').map((entry, i): FeatureWater => {
    const path = `features.water[${i}]`;
    const w = asObject(entry, path);
    return {
      ring: asRing(w.ring, `${path}.ring`),
      kind: optional(w.kind, `${path}.kind`, asString),
    };
  });
  const waterways = optional(o.waterways, 'features.waterways', (value, base) =>
    asArray(value, base).map((entry, i): FeatureWaterway => {
      const path = `${base}[${i}]`;
      const w = asObject(entry, path);
      return {
        kind: asString(w.kind, `${path}.kind`),
        width_m: asPositive(w.width_m, `${path}.width_m`),
        points: asLine(w.points, `${path}.points`),
        tunnel: optional(w.tunnel, `${path}.tunnel`, asBoolean) ?? false,
        name: optional(w.name, `${path}.name`, asString),
      };
    }),
  );
  const pois = asArray(o.pois, 'features.pois').map((entry, i): FeaturePoi => {
    const path = `features.pois[${i}]`;
    const p = asObject(entry, path);
    return {
      name: asString(p.name, `${path}.name`),
      kind: asString(p.kind, `${path}.kind`),
      x: asNumber(p.x, `${path}.x`),
      z: asNumber(p.z, `${path}.z`),
    };
  });
  return { trees: asPoints(o.trees, 'features.trees', 0), areas, piers, water, pois, waterways };
}

/** Validate locations.json against the contract. */
export function validateLocations(value: unknown): WorldLocation[] {
  const list = asArray(asObject(value, 'locations').locations, 'locations.locations');
  return list.map((entry, i) => {
    const path = `locations[${i}]`;
    const o = asObject(entry, path);
    return {
      nr: asNumber(o.nr, `${path}.nr`),
      name: asString(o.name, `${path}.name`),
      purpose: asString(o.purpose, `${path}.purpose`),
      lat: asNumber(o.lat, `${path}.lat`),
      lon: asNumber(o.lon, `${path}.lon`),
      x: asNumber(o.x, `${path}.x`),
      z: asNumber(o.z, `${path}.z`),
      verified: asBoolean(o.verified, `${path}.verified`),
    };
  });
}

/** Decode height.u16 (little-endian) into metres. */
export function decodeHeights(buffer: ArrayBuffer, meta: WorldMeta): Float32Array {
  const count = meta.grid.cols * meta.grid.rows;
  if (buffer.byteLength !== count * 2) {
    fail(meta.height.file, `${count * 2} bytes (cols * rows * 2), got ${buffer.byteLength}`);
  }
  const view = new DataView(buffer);
  const heights = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    heights[i] = view.getUint16(i * 2, true) * meta.height.scale_m + meta.height.offset_m;
  }
  return heights;
}

/** Wrap landcover.u8 after checking its size. */
export function decodeLandcover(buffer: ArrayBuffer, meta: WorldMeta): Uint8Array {
  const count = meta.grid.cols * meta.grid.rows;
  if (buffer.byteLength !== count) {
    fail(meta.landcover.file, `${count} bytes (cols * rows), got ${buffer.byteLength}`);
  }
  return new Uint8Array(buffer);
}

/** Wrap roadmask.u8; a missing or mis-sized file yields zeros (natural ground everywhere). */
export function decodeRoadmask(buffer: ArrayBuffer | null, meta: WorldMeta): Uint8Array {
  const count = meta.grid.cols * meta.grid.rows;
  if (!buffer || buffer.byteLength !== count) return new Uint8Array(count);
  return new Uint8Array(buffer);
}

async function fetchChecked(fetchImpl: FetchLike, url: string): Promise<Response> {
  const response = await fetchImpl(url);
  if (!response.ok) throw new WorldFormatError(`${url}: HTTP ${response.status}`);
  return response;
}

async function fetchJson(fetchImpl: FetchLike, url: string): Promise<unknown> {
  const text = await (await fetchChecked(fetchImpl, url)).text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new WorldFormatError(`${url}: not valid JSON (file missing?)`);
  }
}

async function fetchBinary(fetchImpl: FetchLike, url: string): Promise<ArrayBuffer> {
  return (await fetchChecked(fetchImpl, url)).arrayBuffer();
}

/**
 * Base URL of the world directory for a page query. The baked world lives below the asset base;
 * ?world=fixture selects the small fixture in git, which ships with the app.
 */
export function worldBaseUrl(search: string, assetBase: string, appBase: string): string {
  const world = new URLSearchParams(search).get('world');
  return world === 'fixture' ? `${appBase}world-fixture/` : `${assetBase}world/`;
}

/** Load and validate a baked world from baseUrl (must end with a slash). */
export async function loadWorld(
  baseUrl: string,
  fetchImpl: FetchLike = (url) => fetch(url),
): Promise<WorldData> {
  const meta = validateMeta(await fetchJson(fetchImpl, `${baseUrl}meta.json`));
  const roadmask = meta.roadmask
    ? fetchBinary(fetchImpl, `${baseUrl}${meta.roadmask.file}`).catch(() => null)
    : Promise.resolve(null);
  const [heightBuffer, landcoverBuffer, roadmaskBuffer, buildings, roads, features, locations] =
    await Promise.all([
      fetchBinary(fetchImpl, `${baseUrl}${meta.height.file}`),
      fetchBinary(fetchImpl, `${baseUrl}${meta.landcover.file}`),
      roadmask,
      fetchJson(fetchImpl, `${baseUrl}buildings.json`),
      fetchJson(fetchImpl, `${baseUrl}roads.json`),
      fetchJson(fetchImpl, `${baseUrl}features.json`),
      fetchJson(fetchImpl, `${baseUrl}locations.json`),
    ]);
  const outlines = validateBuildings(buildings);
  // The stadium's six surveyed stands also have coincident default-height shells.
  const standPairs = [
    ['w622333750', 'w623174590'], ['w622333751', 'w623519194'],
    ['w622333752', 'w623519195'], ['w622333753', 'w623519196'],
    ['w622333754', 'w623519197'], ['w622828291', 'w623519198'],
  ];
  const present = new Set(outlines.map(b => b.id));
  const redundant = new Set(standPairs.filter(([stand]) => present.has(stand)).map(pair => pair[1]));
  // The recorded 14 m describes the upper work. The coastal battery is the lower tier.
  const coastalBattery = outlines.find(b => b.id === 'w1571749618');
  if (coastalBattery) coastalBattery.height_m = 7.5;
  const heights = decodeHeights(heightBuffer, meta);
  const landcover = decodeLandcover(landcoverBuffer, meta);
  if (meta.grid.cols === 587 && meta.grid.rows === 747 && present.has('w1571749618')) {
    // Level the two waterfront lanes and blend their first uphill junction into the terrain.
    for (const [index, height] of avenidaHeights) heights[index] = height;
    // Keep the service ramp sloping towards the marina with a level wheel track.
    for (const [index, height] of marinaHeights) heights[index] = height;
    for (const [index, height] of promenadeHeights) heights[index] = height;
    for (const [index, height] of beachHeights) heights[index] = height;
    for (const [index, height] of fortShoreHeights) {
      if (height < 0) landcover[index] = Landcover.Sea;
      else if (landcover[index] === Landcover.Sea) landcover[index] = Landcover.Sand;
      heights[index] = height < 0 ? height : Math.max(0.5, height);
    }
    // Apply the regional survey to the same nodes used by asphalt, buildings and physics.
    // The graded harbour quays stay flat: the survey never lifts their paving above the cap.
    const quayTop = meta.sea_level_m + QUAY.harbourTopM;
    for (const [index, centimetres, percent] of avenidaSurvey) {
      const before = heights[index];
      heights[index] += (centimetres / 100 - before) * (percent / 100);
      if (Math.abs(before - quayTop) < 0.02) heights[index] = Math.min(heights[index], quayTop);
    }
    if (present.has('w490985447')) gradePalaceWalk(meta, heights);
    // Four samples between Nau Sem Rumo and Bettencourt include the bed in the street grade.
    // Bring them up to the modelled bank paving before the river mesh cuts its separate channel.
    for (const [index, grade] of [[278622, 26.7], [279209, 26.5], [279797, 26.2], [280385, 25.9]]) {
      heights[index] = Math.max(heights[index], grade);
    }
    meta.sources.push({
      name: 'Madeira terrain model (2 m)',
      attribution: 'Direção Regional do Ordenamento do Território da Madeira',
      license: 'No conditions apply (regional catalogue)',
      url: 'https://dados.gov.pt/en/datasets/modelo-digital-do-terreno-mdt-do-arquipelago-da-madeira-5-m',
    });
  }
  const streetNetwork = validateRoads(roads);
  straightenPromenade(streetNetwork);
  // The west bank changes OSM way at the Mercado crossing. Give both
  // pavement end caps the same tangent so a sliver of water cannot show.
  const bank = streetNetwork.find(road => road.id === 'w564838541');
  const nextBank = streetNetwork.find(road => road.id === 'w564839207');
  if (bank && nextBank) {
    const [x, z] = nextBank.points[0], [u, v] = nextBank.points[1];
    const end = bank.points.at(-1)!;
    if (end[0] === x && end[1] === z) bank.points.splice(-1, 0, [2 * x - u, 2 * z - v]);
  }
  alignLidoRamp(meta, streetNetwork, heights);
  // Keep the neighbouring cliff walk on the upper ledge too. The old stair
  // centreline dropped to a 3 m beach sample then climbed 10 m in eight metres.
  const rim = streetNetwork.find(r => r.id === 'w454235086');
  const steps = streetNetwork.find(r => r.id === 'w164971668');
  const landing = streetNetwork.find(r => r.id === 'w1483980892');
  if (rim && steps && landing && meta.grid.cols === 587 && meta.grid.rows === 747) {
    const top: Vec2 = [-1814.3, 2265];
    rim.points = [...rim.points.slice(0, 4), [-1837, 2256.5], [-1831, 2256.5], [-1830.56, 2262.6], [-1821, 2263.6], top];
    steps.points = [top, [-1813.33, 2278.1], steps.points.at(-1)!];
    // The graded promenade has only 20 cm of rise left here. A single isolated
    // tread cuts the path in two, so pave it flush with the adjoining walks.
    landing.kind = 'footway';
  }
  const places = validateLocations(locations);
  addCoworkAccess(streetNetwork, places, outlines, meta, heights);
  if (present.has('w373280748') && present.has('w202171703')) gradeBarreirinhaBaths(meta, heights);
  return {
    meta,
    heights,
    landcover,
    roadmask: decodeRoadmask(roadmaskBuffer, meta),
    buildings: outlines.filter(b => !redundant.has(String(b.id))),
    roads: streetNetwork,
    features: validateFeatures(features),
    locations: places,
  };
}
