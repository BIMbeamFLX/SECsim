/**
 * backdrop.json + backdrop.u16: coarse heights of the whole island, written by
 * tools/bake/backdrop.py in the local frame of the bay (same origin as meta.json).
 */

/** Raised when a backdrop file violates its format. */
export class BackdropFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackdropFormatError';
  }
}

/** Content of backdrop.json the client relies on. */
export interface BackdropMeta {
  version: 1;
  origin: { lon: number; lat: number };
  grid: { cols: number; rows: number; cell_m: number; x0_m: number; z0_m: number };
  height: { file: string; scale_m: number; offset_m: number };
  sea_level_m: number;
}

/**
 * Node-registered square raster in local metres.
 * Node (col, row) lies at x = x0 + col * cellM, z = z0 + row * cellM; row 0 is the north edge.
 */
export interface BackdropGrid {
  cols: number;
  rows: number;
  cellM: number;
  x0: number;
  z0: number;
  /** Heights in metres, row-major; the sea is exactly at or below seaLevel. */
  heights: Float32Array;
  seaLevel: number;
}

/** Minimal fetch signature, injectable for tests. */
export type BackdropFetch = (url: string) => Promise<Response>;

function fail(path: string, expected: string): never {
  throw new BackdropFormatError(`${path}: expected ${expected}`);
}

function asObject(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'object');
  return value as Record<string, unknown>;
}

function asNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'finite number');
  return value;
}

function asCount(value: unknown, path: string): number {
  const n = asNumber(value, path);
  if (!Number.isInteger(n) || n < 2) fail(path, 'integer >= 2');
  return n;
}

function asPositive(value: unknown, path: string): number {
  const n = asNumber(value, path);
  if (n <= 0) fail(path, 'number > 0');
  return n;
}

/** Validate backdrop.json. */
export function validateBackdropMeta(value: unknown): BackdropMeta {
  const o = asObject(value, 'backdrop');
  if (o.version !== 1) fail('backdrop.version', '1');
  const origin = asObject(o.origin, 'backdrop.origin');
  const grid = asObject(o.grid, 'backdrop.grid');
  const height = asObject(o.height, 'backdrop.height');
  if (typeof height.file !== 'string') fail('backdrop.height.file', 'string');
  return {
    version: 1,
    origin: {
      lon: asNumber(origin.lon, 'backdrop.origin.lon'),
      lat: asNumber(origin.lat, 'backdrop.origin.lat'),
    },
    grid: {
      cols: asCount(grid.cols, 'backdrop.grid.cols'),
      rows: asCount(grid.rows, 'backdrop.grid.rows'),
      cell_m: asPositive(grid.cell_m, 'backdrop.grid.cell_m'),
      x0_m: asNumber(grid.x0_m, 'backdrop.grid.x0_m'),
      z0_m: asNumber(grid.z0_m, 'backdrop.grid.z0_m'),
    },
    height: {
      file: height.file,
      scale_m: asPositive(height.scale_m, 'backdrop.height.scale_m'),
      offset_m: asNumber(height.offset_m, 'backdrop.height.offset_m'),
    },
    sea_level_m: asNumber(o.sea_level_m, 'backdrop.sea_level_m'),
  };
}

/** Decode backdrop.u16 (little-endian) into the sampling grid. */
export function decodeBackdrop(buffer: ArrayBuffer, meta: BackdropMeta): BackdropGrid {
  const { cols, rows } = meta.grid;
  const count = cols * rows;
  if (buffer.byteLength !== count * 2) {
    fail(meta.height.file, `${count * 2} bytes (cols * rows * 2), got ${buffer.byteLength}`);
  }
  const view = new DataView(buffer);
  const heights = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    heights[i] = view.getUint16(i * 2, true) * meta.height.scale_m + meta.height.offset_m;
  }
  return {
    cols,
    rows,
    cellM: meta.grid.cell_m,
    x0: meta.grid.x0_m,
    z0: meta.grid.z0_m,
    heights,
    seaLevel: meta.sea_level_m,
  };
}

/** Whether the backdrop was baked for the same local frame as the world. */
export function sharesOrigin(meta: BackdropMeta, origin: { lon: number; lat: number }): boolean {
  return (
    Math.abs(meta.origin.lon - origin.lon) < 1e-7 && Math.abs(meta.origin.lat - origin.lat) < 1e-7
  );
}

/**
 * Load the backdrop from baseUrl (must end with a slash).
 * Returns null if the world has none (no file, or a dev server answering with index.html).
 */
export async function loadBackdrop(
  baseUrl: string,
  fetchImpl: BackdropFetch = (url) => fetch(url),
): Promise<{ meta: BackdropMeta; grid: BackdropGrid } | null> {
  const response = await fetchImpl(`${baseUrl}backdrop.json`);
  if (!response.ok) return null;
  let json: unknown;
  try {
    json = JSON.parse(await response.text()) as unknown;
  } catch {
    return null;
  }
  const meta = validateBackdropMeta(json);
  const binary = await fetchImpl(`${baseUrl}${meta.height.file}`);
  if (!binary.ok) throw new BackdropFormatError(`${meta.height.file}: HTTP ${binary.status}`);
  return { meta, grid: decodeBackdrop(await binary.arrayBuffer(), meta) };
}
