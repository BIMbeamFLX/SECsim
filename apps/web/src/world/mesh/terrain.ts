/**
 * Terrain mesh from a node-registered height grid.
 * Mesh layout (row-major vertices, central-difference normals, a-c-b / b-c-d winding) follows
 * terrDVM, packages/terrain-engine/src/terrain/mesh.ts, commit 66cbb7a. Rewritten for
 * rectangular grids, a stride for lower quality tiers and per-vertex land cover colours.
 */
import { Landcover } from '../format';
import type { HeightGrid } from '../heightfield';

/** Plain typed arrays of an indexed, coloured mesh. */
export interface MeshArrays {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

type Rgb = readonly [number, number, number];

/** Base colours per land cover class, sRGB 0..1. */
const LANDCOVER_COLOURS: Record<number, Rgb> = {
  [Landcover.Unknown]: [0.5, 0.52, 0.42],
  [Landcover.Sea]: [0.62, 0.58, 0.46],
  [Landcover.Urban]: [0.62, 0.6, 0.56],
  [Landcover.Forest]: [0.16, 0.33, 0.17],
  [Landcover.Farmland]: [0.5, 0.56, 0.28],
  [Landcover.Grass]: [0.36, 0.52, 0.24],
  [Landcover.Sand]: [0.3, 0.29, 0.28],
  [Landcover.Rock]: [0.38, 0.35, 0.33],
  [Landcover.Scrub]: [0.42, 0.45, 0.27],
};

const ROCK: Rgb = LANDCOVER_COLOURS[Landcover.Rock];
const SEABED_DEEP: Rgb = [0.1, 0.2, 0.26];

/** sRGB channel to linear, as vertex colours are interpreted in linear space. */
function toLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Deterministic value noise in 0..1 from integer node coordinates. */
function hash2(col: number, row: number): number {
  let h = (col * 374761393 + row * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(Math.max((value - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Build the terrain mesh. Cells are split along the north-east to south-west diagonal,
 * which is the split Rapier's heightfield uses and heightAt() reproduces.
 */
export function buildTerrainArrays(grid: HeightGrid, stride = 1): MeshArrays {
  const colIdx: number[] = [];
  const rowIdx: number[] = [];
  for (let c = 0; c < grid.cols - 1; c += stride) colIdx.push(c);
  colIdx.push(grid.cols - 1);
  for (let r = 0; r < grid.rows - 1; r += stride) rowIdx.push(r);
  rowIdx.push(grid.rows - 1);
  const nCols = colIdx.length;
  const nRows = rowIdx.length;

  const positions = new Float32Array(nCols * nRows * 3);
  const normals = new Float32Array(nCols * nRows * 3);
  const colors = new Float32Array(nCols * nRows * 3);
  const indices = new Uint32Array((nCols - 1) * (nRows - 1) * 6);
  const h = grid.heights;

  for (let j = 0; j < nRows; j += 1) {
    const row = rowIdx[j];
    for (let i = 0; i < nCols; i += 1) {
      const col = colIdx[i];
      const node = row * grid.cols + col;
      const o = (j * nCols + i) * 3;
      const height = h[node];
      positions[o] = -grid.sizeX / 2 + col * grid.cellX;
      positions[o + 1] = height;
      positions[o + 2] = -grid.sizeZ / 2 + row * grid.cellZ;

      const west = Math.max(col - 1, 0);
      const east = Math.min(col + 1, grid.cols - 1);
      const north = Math.max(row - 1, 0);
      const south = Math.min(row + 1, grid.rows - 1);
      const dhdx = (h[row * grid.cols + east] - h[row * grid.cols + west]) /
        ((east - west) * grid.cellX);
      const dhdz = (h[south * grid.cols + col] - h[north * grid.cols + col]) /
        ((south - north) * grid.cellZ);
      const length = Math.hypot(dhdx, 1, dhdz);
      normals[o] = -dhdx / length;
      normals[o + 1] = 1 / length;
      normals[o + 2] = -dhdz / length;

      const base = LANDCOVER_COLOURS[grid.landcover[node]] ?? LANDCOVER_COLOURS[0];
      const steep = smoothstep(0.82, 0.62, 1 / length);
      const deep = smoothstep(grid.seaLevel, grid.seaLevel - 25, height);
      const shade = 0.9 + 0.2 * hash2(col, row);
      for (let k = 0; k < 3; k += 1) {
        let c = base[k] + (ROCK[k] - base[k]) * steep;
        c += (SEABED_DEEP[k] - c) * deep;
        colors[o + k] = toLinear(Math.min(c * shade, 1));
      }
    }
  }

  let cursor = 0;
  for (let j = 0; j < nRows - 1; j += 1) {
    for (let i = 0; i < nCols - 1; i += 1) {
      const a = j * nCols + i;
      const b = a + 1;
      const c = a + nCols;
      const d = c + 1;
      indices[cursor] = a;
      indices[cursor + 1] = c;
      indices[cursor + 2] = b;
      indices[cursor + 3] = b;
      indices[cursor + 4] = c;
      indices[cursor + 5] = d;
      cursor += 6;
    }
  }
  return { positions, normals, colors, indices };
}

/** Rectangle of grid cells: nodes col0..col0+cols and row0..row0+rows. */
export interface TileRect {
  col0: number;
  row0: number;
  /** Width in cells. */
  cols: number;
  /** Depth in cells. */
  rows: number;
}

/** Whether the full-resolution nodes of a tile lie on both sides of a contour. */
export function tileCrossesHeight(grid: HeightGrid, rect: TileRect, level: number): boolean {
  const firstIsLand = grid.heights[rect.row0 * grid.cols + rect.col0] >= level;
  for (let row = rect.row0; row <= rect.row0 + rect.rows; row++) {
    for (let col = rect.col0; col <= rect.col0 + rect.cols; col++) {
      if ((grid.heights[row * grid.cols + col] >= level) !== firstIsLand) return true;
    }
  }
  return false;
}

/** Plain typed arrays of one terrain tile at one stride. */
export interface TileArrays {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array | Uint32Array;
  /** Indices of the surface come first; the rest is the skirt. */
  surfaceIndexCount: number;
  /** Lowest and highest surface height, metres (skirt excluded). */
  minY: number;
  maxY: number;
}

/** Node indices from start to start + cells in steps of stride; the end node is always kept. */
export function strideNodes(start: number, cells: number, stride: number): number[] {
  const nodes: number[] = [];
  for (let n = start; n < start + cells; n += stride) nodes.push(n);
  nodes.push(start + cells);
  return nodes;
}

/**
 * Cut the grid into tiles of about tileCells cells per side, row by row from north-west.
 * A remainder smaller than half a tile is merged into the last tile of its row or column.
 */
export function terrainTileRects(grid: HeightGrid, tileCells: number): TileRect[] {
  const cuts = (cells: number): number[] => {
    const starts: number[] = [];
    for (let c = 0; c < cells; c += tileCells) starts.push(c);
    if (starts.length > 1 && cells - starts[starts.length - 1] < tileCells / 2) starts.pop();
    return starts;
  };
  const colStarts = cuts(grid.cols - 1);
  const rowStarts = cuts(grid.rows - 1);
  const rects: TileRect[] = [];
  rowStarts.forEach((row0, j) => {
    const rowEnd = rowStarts[j + 1] ?? grid.rows - 1;
    colStarts.forEach((col0, i) => {
      const colEnd = colStarts[i + 1] ?? grid.cols - 1;
      rects.push({ col0, row0, cols: colEnd - col0, rows: rowEnd - row0 });
    });
  });
  return rects;
}

/**
 * Mesh of one tile at a stride. Same cell split as buildTerrainArrays, so stride 1 is exactly
 * heightAt(). A skirt of skirtM metres hangs from the rim, facing outwards, to hide cracks
 * between neighbours of different stride; 0 builds none.
 */
export function buildTerrainTileArrays(
  grid: HeightGrid,
  rect: TileRect,
  stride = 1,
  skirtM = 0,
): TileArrays {
  const colIdx = strideNodes(rect.col0, rect.cols, stride);
  const rowIdx = strideNodes(rect.row0, rect.rows, stride);
  const nCols = colIdx.length;
  const nRows = rowIdx.length;
  const rim = skirtM > 0 ? 2 * (nCols - 1) + 2 * (nRows - 1) : 0;
  const surfaceVertices = nCols * nRows;
  const vertexCount = surfaceVertices + rim;
  const surfaceIndexCount = (nCols - 1) * (nRows - 1) * 6;

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const indexCount = surfaceIndexCount + rim * 6;
  const indices =
    vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
  const h = grid.heights;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let j = 0; j < nRows; j += 1) {
    const row = rowIdx[j];
    const north = Math.max(row - 1, 0);
    const south = Math.min(row + 1, grid.rows - 1);
    for (let i = 0; i < nCols; i += 1) {
      const col = colIdx[i];
      const o = (j * nCols + i) * 3;
      const height = h[row * grid.cols + col];
      positions[o] = -grid.sizeX / 2 + col * grid.cellX;
      positions[o + 1] = height;
      positions[o + 2] = -grid.sizeZ / 2 + row * grid.cellZ;
      minY = Math.min(minY, height);
      maxY = Math.max(maxY, height);

      const west = Math.max(col - 1, 0);
      const east = Math.min(col + 1, grid.cols - 1);
      const dhdx =
        (h[row * grid.cols + east] - h[row * grid.cols + west]) / ((east - west) * grid.cellX);
      const dhdz =
        (h[south * grid.cols + col] - h[north * grid.cols + col]) / ((south - north) * grid.cellZ);
      const length = Math.hypot(dhdx, 1, dhdz);
      normals[o] = -dhdx / length;
      normals[o + 1] = 1 / length;
      normals[o + 2] = -dhdz / length;
    }
  }

  let cursor = 0;
  for (let j = 0; j < nRows - 1; j += 1) {
    for (let i = 0; i < nCols - 1; i += 1) {
      const a = j * nCols + i;
      const b = a + 1;
      const c = a + nCols;
      const d = c + 1;
      indices[cursor] = a;
      indices[cursor + 1] = c;
      indices[cursor + 2] = b;
      indices[cursor + 3] = b;
      indices[cursor + 4] = c;
      indices[cursor + 5] = d;
      cursor += 6;
    }
  }

  if (rim > 0) {
    // Rim walked clockwise seen from above: north edge eastwards, east edge southwards, ...
    const ring: number[] = [];
    for (let i = 0; i < nCols - 1; i += 1) ring.push(i);
    for (let j = 0; j < nRows - 1; j += 1) ring.push(j * nCols + nCols - 1);
    for (let i = nCols - 1; i > 0; i -= 1) ring.push((nRows - 1) * nCols + i);
    for (let j = nRows - 1; j > 0; j -= 1) ring.push(j * nCols);
    for (let k = 0; k < rim; k += 1) {
      const top = ring[k] * 3;
      const bottom = (surfaceVertices + k) * 3;
      positions[bottom] = positions[top];
      positions[bottom + 1] = positions[top + 1] - skirtM;
      positions[bottom + 2] = positions[top + 2];
      normals[bottom] = normals[top];
      normals[bottom + 1] = normals[top + 1];
      normals[bottom + 2] = normals[top + 2];
    }
    for (let k = 0; k < rim; k += 1) {
      const next = (k + 1) % rim;
      const p = ring[k];
      const pn = ring[next];
      const q = surfaceVertices + k;
      const qn = surfaceVertices + next;
      indices[cursor] = p;
      indices[cursor + 1] = pn;
      indices[cursor + 2] = q;
      indices[cursor + 3] = pn;
      indices[cursor + 4] = qn;
      indices[cursor + 5] = q;
      cursor += 6;
    }
  }
  return { positions, normals, indices, surfaceIndexCount, minY, maxY };
}

/** Index of the segment of sorted nodes that contains value, searching upwards from hint. */
function segmentOf(nodes: readonly number[], value: number, hint: number): number {
  let k = hint;
  while (k < nodes.length - 2 && nodes[k + 1] <= value) k += 1;
  return k;
}

/**
 * Largest vertical distance in metres between the tile surface at a stride and the full
 * resolution surface, measured at every node of the tile. 0 for stride 1.
 */
export function terrainTileError(grid: HeightGrid, rect: TileRect, stride: number): number {
  if (stride <= 1) return 0;
  const colIdx = strideNodes(rect.col0, rect.cols, stride);
  const rowIdx = strideNodes(rect.row0, rect.rows, stride);
  const h = grid.heights;
  let worst = 0;
  let j = 0;
  for (let row = rect.row0; row <= rect.row0 + rect.rows; row += 1) {
    j = segmentOf(rowIdx, row, j);
    const r0 = rowIdx[j];
    const r1 = rowIdx[j + 1];
    const fz = (row - r0) / (r1 - r0);
    let i = 0;
    for (let col = rect.col0; col <= rect.col0 + rect.cols; col += 1) {
      i = segmentOf(colIdx, col, i);
      const c0 = colIdx[i];
      const c1 = colIdx[i + 1];
      const fx = (col - c0) / (c1 - c0);
      const h00 = h[r0 * grid.cols + c0];
      const h10 = h[r0 * grid.cols + c1];
      const h01 = h[r1 * grid.cols + c0];
      const h11 = h[r1 * grid.cols + c1];
      const coarse =
        fx + fz <= 1
          ? h00 + (h10 - h00) * fx + (h01 - h00) * fz
          : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
      worst = Math.max(worst, Math.abs(coarse - h[row * grid.cols + col]));
    }
  }
  return worst;
}

/** Vertex indices of the four corners of a tile surface built at a stride. */
export function tileCornerVertices(rect: TileRect, stride: number): number[] {
  const nCols = strideNodes(rect.col0, rect.cols, stride).length;
  const nRows = strideNodes(rect.row0, rect.rows, stride).length;
  return [0, nCols - 1, (nRows - 1) * nCols, nRows * nCols - 1];
}

/** Bit of a care mask: a road runs over the node, which a level must not cover. */
export const CARE_ROAD = 1;
/** Bit of a care mask: a building stands on the node, whose foundation a level must not bare. */
export const CARE_BUILDING = 2;

/** Nodes of a grid that roads and buildings stand on, and how deep foundations reach. */
export interface TerrainCare {
  /** CARE_ROAD and CARE_BUILDING bits per grid node, row-major like the heights. */
  mask: Uint8Array;
  /** Depth of building walls below the ground, metres. */
  foundationM: number;
}

type Line = readonly (readonly [number, number])[];

/**
 * The care mask of a grid: the four nodes around every 4 m of each road on the ground and of
 * the outline of each building (rings close on themselves).
 */
export function terrainCare(
  grid: HeightGrid,
  roads: readonly Line[],
  outlines: readonly Line[],
  foundationM: number,
): TerrainCare {
  const mask = new Uint8Array(grid.cols * grid.rows);
  const mark = (x: number, z: number, bit: number): void => {
    const col = Math.floor((x + grid.sizeX / 2) / grid.cellX);
    const row = Math.floor((z + grid.sizeZ / 2) / grid.cellZ);
    for (let r = row; r <= row + 1; r += 1) {
      for (let c = col; c <= col + 1; c += 1) {
        if (r >= 0 && r < grid.rows && c >= 0 && c < grid.cols) mask[r * grid.cols + c] |= bit;
      }
    }
  };
  const walk = (line: Line, closed: boolean, bit: number): void => {
    const segments = closed ? line.length : line.length - 1;
    for (let i = 0; i < segments; i += 1) {
      const [ax, az] = line[i];
      const [bx, bz] = line[(i + 1) % line.length];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
      for (let k = 0; k <= steps; k += 1) {
        mark(ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps, bit);
      }
    }
  };
  for (const road of roads) walk(road, false, CARE_ROAD);
  for (const ring of outlines) walk(ring, true, CARE_BUILDING);
  return { mask, foundationM };
}

/** What a triangulated tile surface does to the true ground, metres. */
export interface SurfaceErrors {
  /** Largest vertical distance at any node, Infinity if a node is left uncovered. */
  errorM: number;
  /** Highest the surface rises above a carriageway node. */
  coverM: number;
  /** Deepest the surface sinks below the foundation of a building node. */
  bareM: number;
}

/**
 * Largest vertical distance in metres between a triangulated tile surface and the full
 * resolution surface, measured at every node of the tile: the same measure as
 * terrainTileError, for any triangulation. Infinity if the triangles leave a node uncovered.
 */
export function tileSurfaceError(
  grid: HeightGrid,
  rect: TileRect,
  positions: Float32Array,
  indices: ArrayLike<number>,
  indexCount = indices.length,
): number {
  return tileSurfaceErrors(grid, rect, positions, indices, null, indexCount).errorM;
}

/**
 * tileSurfaceError, and with a care mask also how far the surface covers roads and bares
 * foundations: one-sided, since a level under a road or above a foundation hides nothing.
 */
export function tileSurfaceErrors(
  grid: HeightGrid,
  rect: TileRect,
  positions: Float32Array,
  indices: ArrayLike<number>,
  care: TerrainCare | null,
  indexCount = indices.length,
): SurfaceErrors {
  const nodeCols = rect.cols + 1;
  const covered = new Uint8Array(nodeCols * (rect.rows + 1));
  const eps = 1e-4;
  let worst = 0;
  let coverM = 0;
  let bareM = 0;
  for (let t = 0; t + 2 < indexCount; t += 3) {
    const a = indices[t] * 3;
    const b = indices[t + 1] * 3;
    const c = indices[t + 2] * 3;
    // Grid coordinates of the corners relative to the tile.
    const ax = (positions[a] + grid.sizeX / 2) / grid.cellX - rect.col0;
    const az = (positions[a + 2] + grid.sizeZ / 2) / grid.cellZ - rect.row0;
    const bx = (positions[b] + grid.sizeX / 2) / grid.cellX - rect.col0;
    const bz = (positions[b + 2] + grid.sizeZ / 2) / grid.cellZ - rect.row0;
    const cx = (positions[c] + grid.sizeX / 2) / grid.cellX - rect.col0;
    const cz = (positions[c + 2] + grid.sizeZ / 2) / grid.cellZ - rect.row0;
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-9) continue;
    const col0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - eps));
    const col1 = Math.min(rect.cols, Math.floor(Math.max(ax, bx, cx) + eps));
    const row0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) - eps));
    const row1 = Math.min(rect.rows, Math.floor(Math.max(az, bz, cz) + eps));
    for (let row = row0; row <= row1; row += 1) {
      for (let col = col0; col <= col1; col += 1) {
        const wb = ((col - ax) * (cz - az) - (cx - ax) * (row - az)) / area;
        const wc = ((bx - ax) * (row - az) - (col - ax) * (bz - az)) / area;
        const wa = 1 - wb - wc;
        if (wa < -eps || wb < -eps || wc < -eps) continue;
        const height = wa * positions[a + 1] + wb * positions[b + 1] + wc * positions[c + 1];
        const at = (rect.row0 + row) * grid.cols + rect.col0 + col;
        const node = grid.heights[at];
        worst = Math.max(worst, Math.abs(height - node));
        covered[row * nodeCols + col] = 1;
        if (!care) continue;
        const flags = care.mask[at];
        if (flags & CARE_ROAD) coverM = Math.max(coverM, height - node);
        if (flags & CARE_BUILDING) bareM = Math.max(bareM, node - care.foundationM - height);
      }
    }
  }
  return { errorM: covered.every((flag) => flag === 1) ? worst : Infinity, coverM, bareM };
}

/**
 * A tile from a subset of the surface triangles of `base` (built without a skirt): the
 * vertices still in use, and a skirt of skirtM metres hung from every open edge, facing
 * outwards. For levels a simplifier made by dropping vertices of the full tile.
 */
export function buildTileFromSurface(
  base: TileArrays,
  surface: ArrayLike<number>,
  skirtM = 0,
): TileArrays {
  const remap = new Map<number, number>();
  const use = (vertex: number): number => {
    let index = remap.get(vertex);
    if (index === undefined) {
      index = remap.size;
      remap.set(vertex, index);
    }
    return index;
  };
  const triangles: number[] = [];
  for (let i = 0; i < surface.length; i += 1) triangles.push(use(surface[i]));
  const surfaceVertices = remap.size;

  // Open edges: used by one triangle. The walk along the rim runs against the triangle.
  const edges = new Map<number, [number, number]>();
  for (let t = 0; t + 2 < triangles.length; t += 3) {
    for (let k = 0; k < 3; k += 1) {
      const from = triangles[t + k];
      const to = triangles[t + ((k + 1) % 3)];
      const back = to * surfaceVertices + from;
      if (edges.has(back)) edges.delete(back);
      else edges.set(from * surfaceVertices + to, [to, from]);
    }
  }
  const rim = skirtM > 0 ? [...edges.values()] : [];
  const below = new Map<number, number>();
  for (const [p, pn] of rim) {
    for (const vertex of [p, pn]) {
      if (!below.has(vertex)) below.set(vertex, surfaceVertices + below.size);
    }
  }

  const vertexCount = surfaceVertices + below.size;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [from, to] of remap) {
    for (let k = 0; k < 3; k += 1) {
      positions[to * 3 + k] = base.positions[from * 3 + k];
      normals[to * 3 + k] = base.normals[from * 3 + k];
    }
    minY = Math.min(minY, positions[to * 3 + 1]);
    maxY = Math.max(maxY, positions[to * 3 + 1]);
  }
  for (const [top, bottom] of below) {
    for (let k = 0; k < 3; k += 1) {
      positions[bottom * 3 + k] = positions[top * 3 + k];
      normals[bottom * 3 + k] = normals[top * 3 + k];
    }
    positions[bottom * 3 + 1] -= skirtM;
  }
  const indexCount = triangles.length + rim.length * 6;
  const indices =
    vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
  indices.set(triangles);
  let cursor = triangles.length;
  for (const [p, pn] of rim) {
    const q = below.get(p) as number;
    const qn = below.get(pn) as number;
    indices.set([p, pn, q, pn, qn, q], cursor);
    cursor += 6;
  }
  return { positions, normals, indices, surfaceIndexCount: triangles.length, minY, maxY };
}

/** Reduces a triangle list to an error bound in metres; `locked` vertices stay. */
export type TileSimplifier = (
  indices: Uint32Array,
  positions: Float32Array,
  errorM: number,
  locked: readonly number[],
) => Uint32Array;

/** One detail level of a tile: its surface triangles and its measured error in metres. */
export interface TileLevel {
  surface: Uint32Array;
  errorM: number;
  /** With a care mask: how far this level covers a road, metres (one-sided). */
  coverM?: number;
  /** With a care mask: how far this level bares a foundation, metres (one-sided). */
  bareM?: number;
}

/** A further level must have at most this share of the triangles of the level before it. */
const LEVEL_MIN_GAIN = 0.7;

/**
 * Detail levels of a tile, finest first: the regular grid at `stride`, then what `simplify`
 * leaves of it for each error target. Unlike a coarser stride, a simplified level keeps the
 * nodes on a quay edge or a cliff and drops those on even ground, so one steep spot no
 * longer holds a whole tile at full detail. The corners stay, and with them the outline of
 * the tile. Each level carries its error as measured against the grid, never the target;
 * a level that saves too little or leaves a hole is skipped.
 */
export function adaptiveTileLevels(
  grid: HeightGrid,
  rect: TileRect,
  base: TileArrays,
  stride: number,
  targetsM: readonly number[],
  simplify: TileSimplifier,
  care: TerrainCare | null = null,
): TileLevel[] {
  const full = Uint32Array.from(base.indices.subarray(0, base.surfaceIndexCount));
  const first: TileLevel = { surface: full, errorM: terrainTileError(grid, rect, stride) };
  if (care) {
    // At stride 1 the grid is the true ground; coarser strides are measured like any level.
    const sides =
      stride === 1
        ? { coverM: 0, bareM: 0 }
        : tileSurfaceErrors(grid, rect, base.positions, full, care);
    first.coverM = sides.coverM;
    first.bareM = sides.bareM;
  }
  const levels: TileLevel[] = [first];
  const corners = tileCornerVertices(rect, stride);
  for (const target of targetsM) {
    const last = levels[levels.length - 1];
    if (last.surface.length <= 6) break;
    const surface = simplify(full, base.positions, target, corners);
    if (surface.length < 6 || surface.length > last.surface.length * LEVEL_MIN_GAIN) continue;
    const measured = tileSurfaceErrors(grid, rect, base.positions, surface, care);
    if (!Number.isFinite(measured.errorM)) continue;
    const level: TileLevel = { surface, errorM: Math.max(measured.errorM, last.errorM) };
    if (care) {
      level.coverM = Math.max(measured.coverM, last.coverM ?? 0);
      level.bareM = Math.max(measured.bareM, last.bareM ?? 0);
    }
    levels.push(level);
  }
  return levels;
}
