/**
 * Exact draping onto the terrain: the rendered terrain is a triangle grid, so a flat polygon cut
 * along the grid lines and cell diagonals lies in the terrain surface without gaps or poke-through.
 * No three dependency; everything here is a pure function of its arguments.
 */
import type { HeightGrid } from '../../heightfield';
import type { TileRect } from '../../mesh/terrain';

/** The node grid the terrain mesh is rendered with (every stride-th node plus the last one). */
export interface DrapeGrid {
  /** Node counts along x and z. */
  nx: number;
  nz: number;
  /** Node coordinates, metres. */
  xs: Float64Array;
  zs: Float64Array;
  /** Node heights, row-major (index = row * nx + col). */
  heights: Float32Array;
  /** Node normals as the terrain mesh shades them, three floats per node. */
  normals: Float32Array;
  /** Nominal cell size, metres; only the last cell of an axis may be shorter. */
  stepX: number;
  stepZ: number;
  seaLevel: number;
}

/** Half-open range of grid cells: columns [c0, c1), rows [r0, r1). */
export interface CellRange {
  c0: number;
  c1: number;
  r0: number;
  r1: number;
}

/** Receives one convex piece that lies inside a single terrain triangle; points are x, z pairs. */
export type PieceSink = (points: Float64Array, count: number) => void;

function strideIndices(count: number, stride: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count - 1; i += stride) out.push(i);
  out.push(count - 1);
  return out;
}

/** Build the drape grid for a terrain stride; node normals match buildTerrainArrays. */
export function createDrapeGrid(grid: HeightGrid, stride = 1, rect?: TileRect): DrapeGrid {
  const step = Math.max(1, Math.round(stride));
  const cols = rect ? strideIndices(rect.cols + 1, step).map(c => c + rect.col0) : strideIndices(grid.cols, step);
  const rows = rect ? strideIndices(rect.rows + 1, step).map(r => r + rect.row0) : strideIndices(grid.rows, step);
  const nx = cols.length;
  const nz = rows.length;
  const xs = new Float64Array(nx);
  const zs = new Float64Array(nz);
  for (let i = 0; i < nx; i += 1) xs[i] = -grid.sizeX / 2 + cols[i] * grid.cellX;
  for (let j = 0; j < nz; j += 1) zs[j] = -grid.sizeZ / 2 + rows[j] * grid.cellZ;
  const heights = new Float32Array(nx * nz);
  const normals = new Float32Array(nx * nz * 3);
  const h = grid.heights;
  for (let j = 0; j < nz; j += 1) {
    const row = rows[j];
    const north = Math.max(row - 1, 0);
    const south = Math.min(row + 1, grid.rows - 1);
    for (let i = 0; i < nx; i += 1) {
      const col = cols[i];
      const west = Math.max(col - 1, 0);
      const east = Math.min(col + 1, grid.cols - 1);
      const dhdx =
        (h[row * grid.cols + east] - h[row * grid.cols + west]) / ((east - west) * grid.cellX);
      const dhdz =
        (h[south * grid.cols + col] - h[north * grid.cols + col]) / ((south - north) * grid.cellZ);
      const length = Math.hypot(dhdx, 1, dhdz);
      const o = j * nx + i;
      heights[o] = h[row * grid.cols + col];
      normals[o * 3] = -dhdx / length;
      normals[o * 3 + 1] = 1 / length;
      normals[o * 3 + 2] = -dhdz / length;
    }
  }
  return {
    nx,
    nz,
    xs,
    zs,
    heights,
    normals,
    stepX: grid.cellX * step,
    stepZ: grid.cellZ * step,
    seaLevel: grid.seaLevel,
  };
}

/** Column of the cell that contains x, clamped to the grid. */
export function cellColumn(g: DrapeGrid, x: number): number {
  const i = Math.floor((x - g.xs[0]) / g.stepX);
  return i < 0 ? 0 : i > g.nx - 2 ? g.nx - 2 : i;
}

/** Row of the cell that contains z, clamped to the grid. */
export function cellRow(g: DrapeGrid, z: number): number {
  const j = Math.floor((z - g.zs[0]) / g.stepZ);
  return j < 0 ? 0 : j > g.nz - 2 ? g.nz - 2 : j;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Height of the rendered terrain surface at (x, z), clamped to the grid edge. */
export function drapeHeight(g: DrapeGrid, x: number, z: number): number {
  const col = cellColumn(g, x);
  const row = cellRow(g, z);
  const fx = clamp01((x - g.xs[col]) / (g.xs[col + 1] - g.xs[col]));
  const fz = clamp01((z - g.zs[row]) / (g.zs[row + 1] - g.zs[row]));
  const base = row * g.nx + col;
  const h = g.heights;
  if (fx + fz <= 1) {
    const h00 = h[base];
    return h00 + (h[base + 1] - h00) * fx + (h[base + g.nx] - h00) * fz;
  }
  const h11 = h[base + g.nx + 1];
  return h11 + (h[base + g.nx] - h11) * (1 - fx) + (h[base + 1] - h11) * (1 - fz);
}

/** Shading normal of the rendered terrain at (x, z), written to out[offset..offset + 2]. */
export function drapeNormal(
  g: DrapeGrid,
  x: number,
  z: number,
  out: Float32Array | number[],
  offset = 0,
): void {
  const col = cellColumn(g, x);
  const row = cellRow(g, z);
  const fx = clamp01((x - g.xs[col]) / (g.xs[col + 1] - g.xs[col]));
  const fz = clamp01((z - g.zs[row]) / (g.zs[row + 1] - g.zs[row]));
  const n = g.normals;
  const a = (row * g.nx + col) * 3;
  const b = a + 3;
  const c = a + g.nx * 3;
  const d = c + 3;
  let wa = 0;
  let wb = 0;
  let wc = 0;
  let wd = 0;
  if (fx + fz <= 1) {
    wa = 1 - fx - fz;
    wb = fx;
    wc = fz;
  } else {
    wd = fx + fz - 1;
    wc = 1 - fx;
    wb = 1 - fz;
  }
  const nx = n[a] * wa + n[b] * wb + n[c] * wc + n[d] * wd;
  const ny = n[a + 1] * wa + n[b + 1] * wb + n[c + 1] * wc + n[d + 1] * wd;
  const nz = n[a + 2] * wa + n[b + 2] * wb + n[c + 2] * wc + n[d + 2] * wd;
  const length = Math.hypot(nx, ny, nz) || 1;
  out[offset] = nx / length;
  out[offset + 1] = ny / length;
  out[offset + 2] = nz / length;
}

/** Twice the shoelace area of a polygon in the x-z plane; negative means it faces up (+y). */
export function signedArea2(points: ArrayLike<number>, count: number): number {
  let sum = 0;
  for (let i = 0; i < count; i += 1) {
    const j = i + 1 === count ? 0 : i + 1;
    sum += points[i * 2] * points[j * 2 + 1] - points[j * 2] * points[i * 2 + 1];
  }
  return sum;
}

const MAX_POINTS = 32;
const bufIn = new Float64Array(MAX_POINTS * 2);
const bufA = new Float64Array(MAX_POINTS * 2);
const bufB = new Float64Array(MAX_POINTS * 2);
const bufC = new Float64Array(MAX_POINTS * 2);
const bufD = new Float64Array(MAX_POINTS * 2);
const bufE = new Float64Array(MAX_POINTS * 2);

/**
 * Keep the part of a convex polygon with sign * (coordinate[axis] - value) >= 0.
 * Cut points get the exact line coordinate, so neighbouring pieces share vertices bit for bit.
 */
function clipAxis(
  src: Float64Array,
  count: number,
  dst: Float64Array,
  axis: 0 | 1,
  value: number,
  sign: 1 | -1,
): number {
  let out = 0;
  const other = 1 - axis;
  for (let i = 0; i < count; i += 1) {
    const j = i + 1 === count ? 0 : i + 1;
    const pa = src[i * 2 + axis];
    const po = src[i * 2 + other];
    const qa = src[j * 2 + axis];
    const qo = src[j * 2 + other];
    const dp = sign * (pa - value);
    const dq = sign * (qa - value);
    if (dp >= 0 && out < MAX_POINTS) {
      dst[out * 2 + axis] = pa;
      dst[out * 2 + other] = po;
      out += 1;
    }
    if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) {
      if (out >= MAX_POINTS) continue;
      const cut = pa < qa
        ? po + ((value - pa) / (qa - pa)) * (qo - po)
        : qo + ((value - qa) / (pa - qa)) * (po - qo);
      dst[out * 2 + axis] = value;
      dst[out * 2 + other] = cut;
      out += 1;
    }
  }
  return out;
}

/** Keep the part of a convex polygon with sign * (ax * x + az * z + c) >= 0. */
function clipLine(
  src: Float64Array,
  count: number,
  dst: Float64Array,
  ax: number,
  az: number,
  c: number,
  sign: 1 | -1,
): number {
  let out = 0;
  for (let i = 0; i < count; i += 1) {
    const j = i + 1 === count ? 0 : i + 1;
    const px = src[i * 2];
    const pz = src[i * 2 + 1];
    const qx = src[j * 2];
    const qz = src[j * 2 + 1];
    const ep = ax * px + az * pz + c;
    const eq = ax * qx + az * qz + c;
    const dp = sign * ep;
    const dq = sign * eq;
    if (dp >= 0 && out < MAX_POINTS) {
      dst[out * 2] = px;
      dst[out * 2 + 1] = pz;
      out += 1;
    }
    if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) {
      if (out >= MAX_POINTS) continue;
      const forward = px < qx || (px === qx && pz < qz);
      if (forward) {
        const t = ep / (ep - eq);
        dst[out * 2] = px + t * (qx - px);
        dst[out * 2 + 1] = pz + t * (qz - pz);
      } else {
        const t = eq / (eq - ep);
        dst[out * 2] = qx + t * (px - qx);
        dst[out * 2 + 1] = qz + t * (pz - qz);
      }
      out += 1;
    }
  }
  return out;
}

const MIN_AREA2 = 2e-5;

/**
 * Cut a convex polygon (x, z pairs, any winding) into pieces that each lie inside one terrain
 * triangle. Only cells inside range are visited. Pieces handed to sink face up; the buffer is
 * reused between calls, so copy what you keep.
 */
export function clipToTerrain(
  g: DrapeGrid,
  polygon: ArrayLike<number>,
  count: number,
  range: CellRange,
  sink: PieceSink,
): void {
  if (count < 3 || count > MAX_POINTS / 2) return;
  const area = signedArea2(polygon, count);
  if (Math.abs(area) < MIN_AREA2) return;
  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < count; i += 1) {
    const from = area < 0 ? i : count - 1 - i;
    const x = polygon[from * 2];
    bufIn[i * 2] = x;
    bufIn[i * 2 + 1] = polygon[from * 2 + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  const cFrom = Math.max(range.c0, cellColumn(g, minX));
  const cTo = Math.min(range.c1 - 1, cellColumn(g, maxX));
  for (let col = cFrom; col <= cTo; col += 1) {
    const x0 = g.xs[col];
    const x1 = g.xs[col + 1];
    let n = clipAxis(bufIn, count, bufA, 0, x0, 1);
    if (n < 3) continue;
    n = clipAxis(bufA, n, bufB, 0, x1, -1);
    if (n < 3) continue;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < n; i += 1) {
      const z = bufB[i * 2 + 1];
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const rFrom = Math.max(range.r0, cellRow(g, minZ));
    const rTo = Math.min(range.r1 - 1, cellRow(g, maxZ));
    for (let row = rFrom; row <= rTo; row += 1) {
      const z0 = g.zs[row];
      const z1 = g.zs[row + 1];
      let m = clipAxis(bufB, n, bufC, 1, z0, 1);
      if (m < 3) continue;
      m = clipAxis(bufC, m, bufD, 1, z1, -1);
      if (m < 3) continue;
      const ax = 1 / (x1 - x0);
      const az = 1 / (z1 - z0);
      const c = -x0 * ax - z0 * az - 1;
      const north = clipLine(bufD, m, bufE, ax, az, c, -1);
      if (north >= 3 && -signedArea2(bufE, north) > MIN_AREA2) sink(bufE, north);
      const south = clipLine(bufD, m, bufE, ax, az, c, 1);
      if (south >= 3 && -signedArea2(bufE, south) > MIN_AREA2) sink(bufE, south);
    }
  }
}
