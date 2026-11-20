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
