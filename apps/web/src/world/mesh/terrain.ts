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
