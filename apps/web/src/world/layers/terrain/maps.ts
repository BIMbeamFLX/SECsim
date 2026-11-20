/**
 * Per-node maps the terrain shader reads: land cover weights, building density and relief.
 * Pure typed-array code without three or the DOM, so it runs in tests.
 */
import { Landcover } from '../../format';
import type { HeightGrid } from '../../heightfield';

/** Maps with one texel per height node, row 0 = north edge. */
export interface TerrainMaps {
  cols: number;
  rows: number;
  /** RGBA8: weights of urban, forest, farmland, grass. */
  splatA: Uint8Array;
  /** RGBA8: weights of sand, rock, scrub; A = share of ground covered by buildings. */
  splatB: Uint8Array;
  /** RGBA float: normal x, normal z, cavity (-1 ridge .. 1 hollow), land share. */
  relief: Float32Array;
}

/** Channel of each land cover class in the two splat maps; sea has none. */
const CLASS_CHANNEL: Record<number, number> = {
  [Landcover.Urban]: 0,
  [Landcover.Forest]: 1,
  [Landcover.Farmland]: 2,
  [Landcover.Grass]: 3,
  [Landcover.Sand]: 4,
  [Landcover.Rock]: 5,
  [Landcover.Scrub]: 6,
  [Landcover.Unknown]: 6,
};
const CLASS_CHANNELS = 7;
/** Building cover at which the ground counts as fully built up. */
const DENSITY_FULL = 0.45;
/** Window radii of the cavity estimate, cells. */
const CAVITY_RADII = [2, 6] as const;
const CAVITY_GAIN = 2.2;

/** Blur a plane in place with the kernel [1, 2, 1] / 4 on both axes, edges clamped. */
export function blurBinomial(plane: Float32Array, cols: number, rows: number): void {
  const tmp = new Float32Array(plane.length);
  for (let r = 0; r < rows; r += 1) {
    const o = r * cols;
    for (let c = 0; c < cols; c += 1) {
      const w = plane[o + Math.max(c - 1, 0)];
      const e = plane[o + Math.min(c + 1, cols - 1)];
      tmp[o + c] = (w + 2 * plane[o + c] + e) / 4;
    }
  }
  for (let r = 0; r < rows; r += 1) {
    const n = Math.max(r - 1, 0) * cols;
    const s = Math.min(r + 1, rows - 1) * cols;
    const o = r * cols;
    for (let c = 0; c < cols; c += 1) {
      plane[o + c] = (tmp[n + c] + 2 * tmp[o + c] + tmp[s + c]) / 4;
    }
  }
}

/** Mean over a (2 radius + 1) square window per node, edges clamped. Returns a new plane. */
export function blurBox(
  plane: Float32Array,
  cols: number,
  rows: number,
  radius: number,
): Float32Array {
  const tmp = new Float32Array(plane.length);
  const out = new Float32Array(plane.length);
  const span = 2 * radius + 1;
  for (let r = 0; r < rows; r += 1) {
    const o = r * cols;
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += plane[o + Math.min(Math.max(k, 0), cols - 1)];
    for (let c = 0; c < cols; c += 1) {
      tmp[o + c] = sum / span;
      sum += plane[o + Math.min(c + radius + 1, cols - 1)] - plane[o + Math.max(c - radius, 0)];
    }
  }
  for (let c = 0; c < cols; c += 1) {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) {
      sum += tmp[Math.min(Math.max(k, 0), rows - 1) * cols + c];
    }
    for (let r = 0; r < rows; r += 1) {
      out[r * cols + c] = sum / span;
      const entering = tmp[Math.min(r + radius + 1, rows - 1) * cols + c];
      sum += entering - tmp[Math.max(r - radius, 0) * cols + c];
    }
  }
  return out;
}

/** Area of a ring in square metres (shoelace), always positive. */
function ringArea(ring: readonly (readonly [number, number])[]): number {
  let twice = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x0, z0] = ring[i];
    const [x1, z1] = ring[(i + 1) % ring.length];
    twice += x0 * z1 - x1 * z0;
  }
  return Math.abs(twice) / 2;
}

/** Share of ground covered by buildings around each node, 0..1 of DENSITY_FULL. */
function buildingDensity(
  grid: HeightGrid,
  buildings: readonly { ring: readonly (readonly [number, number])[] }[],
): Float32Array {
  const { cols, rows } = grid;
  const area = new Float32Array(cols * rows);
  for (const building of buildings) {
    if (building.ring.length < 3) continue;
    let x = 0;
    let z = 0;
    for (const [px, pz] of building.ring) {
      x += px;
      z += pz;
    }
    x /= building.ring.length;
    z /= building.ring.length;
    const col = Math.round((x + grid.sizeX / 2) / grid.cellX);
    const row = Math.round((z + grid.sizeZ / 2) / grid.cellZ);
    if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
    area[row * cols + col] += ringArea(building.ring);
  }
  const mean = blurBox(blurBox(area, cols, rows, 2), cols, rows, 2);
  const cellArea = grid.cellX * grid.cellZ;
  for (let i = 0; i < mean.length; i += 1) {
    mean[i] = Math.min(mean[i] / cellArea / DENSITY_FULL, 1);
  }
  return mean;
}

/** Build all shader maps of a grid; buildings only feed the density channel. */
export function buildTerrainMaps(
  grid: HeightGrid,
  buildings: readonly { ring: readonly (readonly [number, number])[] }[] = [],
): TerrainMaps {
  const { cols, rows, heights: h } = grid;
  const count = cols * rows;
  const splatA = new Uint8Array(count * 4);
  const splatB = new Uint8Array(count * 4);
  const relief = new Float32Array(count * 4);

  const plane = new Float32Array(count);
  for (let channel = 0; channel < CLASS_CHANNELS; channel += 1) {
    for (let i = 0; i < count; i += 1) {
      plane[i] = CLASS_CHANNEL[grid.landcover[i]] === channel ? 1 : 0;
    }
    blurBinomial(plane, cols, rows);
    blurBinomial(plane, cols, rows);
    const target = channel < 4 ? splatA : splatB;
    const offset = channel % 4;
    for (let i = 0; i < count; i += 1) target[i * 4 + offset] = Math.round(plane[i] * 255);
  }
  const density = buildingDensity(grid, buildings);
  for (let i = 0; i < count; i += 1) splatB[i * 4 + 3] = Math.round(density[i] * 255);

  for (let i = 0; i < count; i += 1) plane[i] = grid.landcover[i] === Landcover.Sea ? 0 : 1;
  blurBinomial(plane, cols, rows);
  const means = CAVITY_RADII.map((radius) => blurBox(h, cols, rows, radius));
  for (let row = 0; row < rows; row += 1) {
    const north = Math.max(row - 1, 0);
    const south = Math.min(row + 1, rows - 1);
    for (let col = 0; col < cols; col += 1) {
      const west = Math.max(col - 1, 0);
      const east = Math.min(col + 1, cols - 1);
      const node = row * cols + col;
      const dhdx = (h[row * cols + east] - h[row * cols + west]) / ((east - west) * grid.cellX);
      const dhdz = (h[south * cols + col] - h[north * cols + col]) / ((south - north) * grid.cellZ);
      const length = Math.hypot(dhdx, 1, dhdz);
      let cavity = 0;
      CAVITY_RADII.forEach((radius, k) => {
        cavity += (means[k][node] - h[node]) / (radius * grid.cellX) / CAVITY_RADII.length;
      });
      const o = node * 4;
      relief[o] = -dhdx / length;
      relief[o + 1] = -dhdz / length;
      relief[o + 2] = Math.min(Math.max(cavity * CAVITY_GAIN, -1), 1) * plane[node];
      relief[o + 3] = plane[node];
    }
  }
  return { cols, rows, splatA, splatB, relief };
}
