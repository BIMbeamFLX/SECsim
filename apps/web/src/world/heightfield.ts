import { CONFIG } from '../config';
import { Landcover, type WorldData } from './format';

/**
 * Node-registered height grid in the local frame.
 * Row 0 is the north edge (z = -sizeZ / 2), column 0 the west edge (x = -sizeX / 2).
 */
export interface HeightGrid {
  beaches?: WorldData['features']['areas'];
  channelCuts?: import('./layers/roads/cut').CutShape[];
  cols: number;
  rows: number;
  cellX: number;
  cellZ: number;
  sizeX: number;
  sizeZ: number;
  /** Heights in metres, row-major. */
  heights: Float32Array;
  /** Land cover id per node, row-major. */
  landcover: Uint8Array;
  /** Road grading weight per node, 0..255, row-major; absent in hand-built grids. */
  roadmask?: Uint8Array;
  seaLevel: number;
  /** Ground staged off the grid (world/stage): heightAt and isWalkable ask it first. */
  overlay?: GroundOverlay;
}

/** A rectangle [minX, minZ, maxX, maxZ] in the local frame, metres. */
export type Rect = readonly [number, number, number, number];

/**
 * Ground the grid does not have, such as the Câmara stage (world/stage): within reach heightAt
 * answers with groundAt, and within walk, minus the blocked rectangles, a character may stand,
 * inside the grid extent or not. Everything that places or moves a figure (controller floor,
 * shore lock, teleport, NPC placement) goes through heightAt and isWalkable, so it all sees
 * the staged ground. Installed on the grid before anything copies it.
 */
export interface GroundOverlay {
  /** Where a character may stand. */
  readonly walk: Rect;
  /** Rectangles inside walk where nobody may stand (buildings, furniture). */
  readonly blocked: readonly Rect[];
  /** Where heightAt asks groundAt; contains walk. */
  readonly reach: Rect;
  /** Ground height within reach, metres. */
  groundAt(x: number, z: number): number;
}

/** Whether (x, z) lies in rect, edges included. */
export function inRect(rect: Rect, x: number, z: number): boolean {
  return x >= rect[0] && z >= rect[1] && x <= rect[2] && z <= rect[3];
}

/** Surface normal, unit length. */
export interface Normal {
  x: number;
  y: number;
  z: number;
}

/** Build the sampling grid from loaded world data. */
export function gridFromWorld(data: WorldData): HeightGrid {
  const { grid, size_m: size, sea_level_m: seaLevel } = data.meta;
  return {
    cols: grid.cols,
    rows: grid.rows,
    cellX: size.x / (grid.cols - 1),
    cellZ: size.z / (grid.rows - 1),
    sizeX: size.x,
    sizeZ: size.z,
    heights: data.heights,
    beaches: data.features.areas.filter(a => a.kind === 'shingle'),
    landcover: data.landcover,
    roadmask: data.roadmask,
    seaLevel,
  };
}

/** Whether (x, z) lies inside the grid extent, shrunk by margin. */
export function isInside(grid: HeightGrid, x: number, z: number, margin = 0): boolean {
  const halfX = grid.sizeX / 2 - margin;
  const halfZ = grid.sizeZ / 2 - margin;
  return x >= -halfX && x <= halfX && z >= -halfZ && z <= halfZ;
}

interface CellSample {
  h00: number;
  h10: number;
  h01: number;
  h11: number;
  fx: number;
  fz: number;
}

function sampleCell(grid: HeightGrid, x: number, z: number): CellSample {
  const u = Math.min(Math.max((x + grid.sizeX / 2) / grid.cellX, 0), grid.cols - 1);
  const v = Math.min(Math.max((z + grid.sizeZ / 2) / grid.cellZ, 0), grid.rows - 1);
  const col = Math.min(Math.floor(u), grid.cols - 2);
  const row = Math.min(Math.floor(v), grid.rows - 2);
  const base = row * grid.cols + col;
  return {
    h00: grid.heights[base],
    h10: grid.heights[base + 1],
    h01: grid.heights[base + grid.cols],
    h11: grid.heights[base + grid.cols + 1],
    fx: u - col,
    fz: v - row,
  };
}

/**
 * Ground height in metres at (x, z), clamped to the grid edge.
 * Linear on the two triangles of each cell, see buildTerrainTileArrays in mesh/terrain.ts.
 * This matches the rendered terrain mesh and the Rapier heightfield collider exactly.
 * Within the reach of a ground overlay it is the overlay's ground instead.
 */
export function heightAt(grid: HeightGrid, x: number, z: number): number {
  const overlay = grid.overlay;
  if (overlay !== undefined && inRect(overlay.reach, x, z)) return overlay.groundAt(x, z);
  const { h00, h10, h01, h11, fx, fz } = sampleCell(grid, x, z);
  if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
  return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
}

/** Smooth bilinear ground height in metres at (x, z), clamped to the grid edge. */
export function heightBilinearAt(grid: HeightGrid, x: number, z: number): number {
  const { h00, h10, h01, h11, fx, fz } = sampleCell(grid, x, z);
  const north = h00 + (h10 - h00) * fx;
  const south = h01 + (h11 - h01) * fx;
  return north + (south - north) * fz;
}

/** Smoothed surface normal at (x, z) from central differences over one cell. */
export function normalAt(grid: HeightGrid, x: number, z: number): Normal {
  const dhdx =
    (heightBilinearAt(grid, x + grid.cellX, z) - heightBilinearAt(grid, x - grid.cellX, z)) /
    (2 * grid.cellX);
  const dhdz =
    (heightBilinearAt(grid, x, z + grid.cellZ) - heightBilinearAt(grid, x, z - grid.cellZ)) /
    (2 * grid.cellZ);
  const length = Math.hypot(dhdx, 1, dhdz);
  return { x: -dhdx / length, y: 1 / length, z: -dhdz / length };
}

/** Slope angle in radians at (x, z): 0 = flat, PI / 2 = vertical. */
export function slopeAt(grid: HeightGrid, x: number, z: number): number {
  return Math.acos(Math.min(1, normalAt(grid, x, z).y));
}

/** Land cover class id of the node nearest to (x, z). */
export function landcoverAt(grid: HeightGrid, x: number, z: number): number {
  const col = Math.round((x + grid.sizeX / 2) / grid.cellX);
  const row = Math.round((z + grid.sizeZ / 2) / grid.cellZ);
  const c = Math.min(Math.max(col, 0), grid.cols - 1);
  const r = Math.min(Math.max(row, 0), grid.rows - 1);
  return grid.landcover[r * grid.cols + c];
}

/** Whether (x, z) is open water: nearest node is sea, or the ground is at the waterline. */
export function isSea(grid: HeightGrid, x: number, z: number): boolean {
  if (landcoverAt(grid, x, z) === Landcover.Sea) return true;
  return heightAt(grid, x, z) < grid.seaLevel + CONFIG.shore.minLandHeightM;
}

/**
 * Whether a character may stand at (x, z): inside the world and not in the sea, or on the
 * overlay's walk area outside its blocked rectangles.
 */
export function isWalkable(grid: HeightGrid, x: number, z: number): boolean {
  const overlay = grid.overlay;
  if (overlay !== undefined && inRect(overlay.walk, x, z)) {
    return !overlay.blocked.some((rect) => inRect(rect, x, z));
  }
  return isInside(grid, x, z, CONFIG.shore.worldEdgeMarginM) && !isSea(grid, x, z);
}
