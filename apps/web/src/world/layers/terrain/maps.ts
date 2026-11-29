import { pointInRing } from '../../footprints';
/**
 * Per-node maps the terrain shader reads: land cover weights, building density and relief.
 * Pure typed-array code without three or the DOM, so it runs in tests.
 */
import { Landcover } from '../../format';
import type { HeightGrid } from '../../heightfield';
import { oldTownWeight, type WorldZones } from '../../zones';

/** Maps with one texel per height node, row 0 = north edge. */
export interface TerrainMaps {
  cols: number;
  rows: number;
  /** RGBA8: weights of urban, forest, farmland, grass. */
  splatA: Uint8Array;
  /** RGBA8: weights of sand, rock, scrub; A = built-up share (buildings, graded road verges). */
  splatB: Uint8Array;
  /** RGBA8: R = old town share (calçada), G = no-lawn share (built-up town, road verges). */
  splatC: Uint8Array;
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
/** Channels a road verge takes over from: grass, farmland and scrub become urban ground. */
const VERGE_TAKES = [Landcover.Grass, Landcover.Farmland, Landcover.Scrub].map(
  (cover) => CLASS_CHANNEL[cover],
);
/** Built-up share between which urban ground loses its lawn. */
const NO_LAWN_BUILT_UP = [0.03, 0.12] as const;
/** Building cover at which the ground counts as fully built up. */
const DENSITY_FULL = 0.45;
/** Road grading weights between which the verge of a graded road counts as built up. */
const VERGE_WEIGHT = [0.55, 0.9] as const;

/** Share of a graded road verge that is paved, from the road grading weight 0..1. */
export function vergeCover(weight: number): number {
  const span = VERGE_WEIGHT[1] - VERGE_WEIGHT[0];
  const t = Math.min(Math.max((weight - VERGE_WEIGHT[0]) / span, 0), 1);
  return t * t * (3 - 2 * t);
}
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

type Footprints = readonly { ring: readonly (readonly [number, number])[] }[];
const BUILT_UP = new WeakMap<HeightGrid, { buildings: Footprints; share: Float32Array }>();

/**
 * Built-up share per node, 0..1: building cover around it, and the verges of graded roads,
 * which are kerb, pavement and wall foot. The terrain shader paves urban ground by it.
 */
export function builtUpShare(grid: HeightGrid, buildings: Footprints = []): Float32Array {
  const cached = BUILT_UP.get(grid);
  if (cached && cached.buildings === buildings) return cached.share;
  const share = buildingDensity(grid, buildings);
  const verge = grid.roadmask;
  if (verge) {
    for (let i = 0; i < share.length; i += 1) {
      share[i] = Math.max(share[i], vergeCover(verge[i] / 255));
    }
  }
  BUILT_UP.set(grid, { buildings, share });
  return share;
}

/** Bilinear sampler of a per-node share at local (x, z). */
function shareSampler(grid: HeightGrid, share: ArrayLike<number>,
  scale = 1): (x: number, z: number) => number {
  return (x, z) => {
    const u = Math.min(Math.max((x + grid.sizeX / 2) / grid.cellX, 0), grid.cols - 1);
    const v = Math.min(Math.max((z + grid.sizeZ / 2) / grid.cellZ, 0), grid.rows - 1);
    const col = Math.min(Math.floor(u), grid.cols - 2);
    const row = Math.min(Math.floor(v), grid.rows - 2);
    const fx = u - col;
    const base = row * grid.cols + col;
    const north = share[base] + (share[base + 1] - share[base]) * fx;
    const south =
      share[base + grid.cols] + (share[base + grid.cols + 1] - share[base + grid.cols]) * fx;
    return (north + (south - north) * (v - row)) * scale;
  };
}

/** Bilinear sampler of builtUpShare at local (x, z). */
export function createBuiltUpSampler(
  grid: HeightGrid,
  buildings: Footprints = [],
): (x: number, z: number) => number {
  return shareSampler(grid, builtUpShare(grid, buildings));
}

/**
 * Sampler of the paved share of graded road verges alone at local (x, z), 0..1: mapped green
 * is paved by its verge only, never by the buildings around it (see splat maps below).
 */
export function createVergeSampler(grid: HeightGrid): (x: number, z: number) => number {
  const mask = grid.roadmask;
  if (!mask) return () => 0;
  // The shader interpolates classified texels, not the raw grading weights.
  const cover = mask.map(weight => Math.round(255 * vergeCover(weight / 255)));
  return shareSampler(grid, cover, 1 / 255);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(Math.max((value - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Share of a node that carries no lawn: road verges (kerb, pavement, wall foot) and urban
 * ground among buildings. Gardens of the outskirts, far from any building, keep theirs.
 */
export function noLawnShare(urban: number, builtUp: number, verge: number): number {
  const town = urban * smoothstep(NO_LAWN_BUILT_UP[0], NO_LAWN_BUILT_UP[1], builtUp);
  return Math.min(Math.max(verge, town), 1);
}

/**
 * Build all shader maps of a grid; buildings only feed the density channel, zones only the
 * old town channel (without zones there is no calçada).
 */
export function buildTerrainMaps(
  grid: HeightGrid,
  buildings: readonly { ring: readonly (readonly [number, number])[] }[] = [],
  zones: WorldZones | null = null,
): TerrainMaps {
  const { cols, rows, heights: h } = grid;
  const count = cols * rows;
  const splatA = new Uint8Array(count * 4);
  const splatB = new Uint8Array(count * 4);
  const splatC = new Uint8Array(count * 4);
  const relief = new Float32Array(count * 4);

  const planes: Float32Array[] = [];
  for (let channel = 0; channel < CLASS_CHANNELS; channel += 1) {
    const plane = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      plane[i] = CLASS_CHANNEL[grid.landcover[i]] === channel ? 1 : 0;
    }
    blurBinomial(plane, cols, rows);
    blurBinomial(plane, cols, rows);
    planes.push(plane);
  }
  const builtUp = builtUpShare(grid, buildings);
  const urban = planes[CLASS_CHANNEL[Landcover.Urban]];
  for (let i = 0; i < count; i += 1) {
    const verge = grid.roadmask ? vergeCover(grid.roadmask[i] / 255) : 0;
    if (verge > 0) {
      for (const channel of VERGE_TAKES) {
        const taken = planes[channel][i] * verge;
        planes[channel][i] -= taken;
        urban[i] += taken;
      }
    }
    splatC[i * 4 + 1] = Math.round(noLawnShare(urban[i], builtUp[i], verge) * 255);
  }
  planes.forEach((plane, channel) => {
    const target = channel < 4 ? splatA : splatB;
    const offset = channel % 4;
    for (let i = 0; i < count; i += 1) target[i * 4 + offset] = Math.round(plane[i] * 255);
  });
  for (let i = 0; i < count; i += 1) splatB[i * 4 + 3] = Math.round(builtUp[i] * 255);
  if (zones) {
    for (let row = 0; row < rows; row += 1) {
      const z = -grid.sizeZ / 2 + row * grid.cellZ;
      for (let col = 0; col < cols; col += 1) {
        const i = row * cols + col;
        const x = -grid.sizeX / 2 + col * grid.cellX;
        splatC[i * 4] = Math.round(oldTownWeight(zones, x, z, h[i] - grid.seaLevel) * 255);
      }
    }
  }

  const plane = new Float32Array(count);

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
  // Rasterise the mapped cobble beaches into the unused blue zoning channel.
  for (const area of grid.beaches ?? []) {
    const xs = area.ring.map(p => p[0]), zs = area.ring.map(p => p[1]);
    const c0 = Math.max(0, Math.floor((Math.min(...xs) + grid.sizeX / 2) / grid.cellX));
    const c1 = Math.min(cols-1, Math.ceil((Math.max(...xs) + grid.sizeX / 2) / grid.cellX));
    const r0 = Math.max(0, Math.floor((Math.min(...zs) + grid.sizeZ / 2) / grid.cellZ));
    const r1 = Math.min(rows-1, Math.ceil((Math.max(...zs) + grid.sizeZ / 2) / grid.cellZ));
    for (let r=r0; r<=r1; r++) for (let c=c0; c<=c1; c++) {
      const x=c*grid.cellX-grid.sizeX/2, z=r*grid.cellZ-grid.sizeZ/2;
      if (pointInRing(area.ring,x,z)) splatC[(r*cols+c)*4+2] = 255;
    }
  }
  return { cols, rows, splatA, splatB, splatC, relief };
}
