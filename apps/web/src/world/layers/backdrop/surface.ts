/**
 * Height of the backdrop surface: the coarse island raster, blended into the detailed bay at
 * its edge and sunk below it inside, so both never fight for the same pixels.
 */
import { inRect, type Rect } from '../../heightfield';
import type { BackdropGrid } from './format';

/** Tunables of the seam between bay and backdrop, metres. */
export const SEAM = {
  /** Sea nodes are pushed this far below sea level, clear of the water plane. */
  seabedSinkM: 12,
  /** Outside the bay the backdrop takes over from the bay edge height within this distance. */
  blendM: 600,
  /** Backdrop nodes inside the bay lie this far below the detailed terrain. */
  innerSinkM: 30,
  /** The backdrop dips by up to innerSinkM under the apron within this distance of the bay. */
  dipM: 240,
  /** In a SURFACE_SINKS rectangle, land lower than this over the sea is sunk with the sea. */
  sliverM: 1.5,
} as const;

/**
 * Rectangles, far from the bay, where raster nodes barely above the sea are slivers rather
 * than land: between sunk sea nodes they draw thin chains of shore across the water. A staged
 * set looking over such water registers its view here (world/stage); empty by default.
 */
export const SURFACE_SINKS: Rect[] = [];

/** The detailed bay: a rectangle centred on the origin with its own terrain. */
export interface Bay {
  halfX: number;
  halfZ: number;
  /** Detailed ground height; must clamp to the edge outside the rectangle. */
  heightAt(x: number, z: number): number;
}

/** Final surface per backdrop node. */
export interface BackdropSurface {
  /** Vertex height in metres, row-major. */
  y: Float32Array;
  /** 1 where the surface is land (above sea level before any sinking). */
  land: Uint8Array;
  /** 1 where the node lies inside the bay rectangle. */
  inside: Uint8Array;
}

/** Hermite step from 0 at edge0 to 1 at edge1. */
export function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(Math.max((value - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

/** Distance from (x, z) to the bay rectangle, 0 inside. */
export function distanceToBay(bay: Pick<Bay, 'halfX' | 'halfZ'>, x: number, z: number): number {
  return Math.hypot(Math.max(Math.abs(x) - bay.halfX, 0), Math.max(Math.abs(z) - bay.halfZ, 0));
}

function sunk(grid: BackdropGrid, index: number): number {
  const h = grid.heights[index];
  return h > grid.seaLevel ? h : grid.seaLevel - SEAM.seabedSinkM;
}

/** A node just above the sea inside a sink rectangle: a sliver of the raster, not land. */
function sliver(
  grid: BackdropGrid,
  index: number,
  x: number,
  z: number,
  sinks: readonly Rect[],
): boolean {
  const h = grid.heights[index];
  return h > grid.seaLevel && h < grid.seaLevel + SEAM.sliverM &&
    sinks.some((rect) => inRect(rect, x, z));
}

/** Bilinear backdrop height at (x, z) with the sea sunk to the seabed, clamped to the raster. */
export function sampleBackdrop(grid: BackdropGrid, x: number, z: number): number {
  const u = Math.min(Math.max((x - grid.x0) / grid.cellM, 0), grid.cols - 1);
  const v = Math.min(Math.max((z - grid.z0) / grid.cellM, 0), grid.rows - 1);
  const col = Math.min(Math.floor(u), grid.cols - 2);
  const row = Math.min(Math.floor(v), grid.rows - 2);
  const fx = u - col;
  const fz = v - row;
  const base = row * grid.cols + col;
  const north = sunk(grid, base) * (1 - fx) + sunk(grid, base + 1) * fx;
  const south = sunk(grid, base + grid.cols) * (1 - fx) + sunk(grid, base + grid.cols + 1) * fx;
  return north * (1 - fz) + south * fz;
}

/**
 * Seam height at (x, z) outside the bay: the bay edge height right at the rectangle, the
 * backdrop beyond SEAM.blendM. Without a bay it is the plain backdrop.
 */
export function blendedHeight(grid: BackdropGrid, bay: Bay | null, x: number, z: number): number {
  const far = sampleBackdrop(grid, x, z);
  if (!bay) return far;
  const distance = distanceToBay(bay, x, z);
  if (distance >= SEAM.blendM) return far;
  const near = bay.heightAt(x, z);
  return near + (far - near) * smoothstep(0, SEAM.blendM, distance);
}

/** How far the backdrop mesh dips below the seam height at a distance from the bay. */
export function dipAt(distance: number): number {
  return SEAM.innerSinkM * (1 - smoothstep(0, SEAM.dipM, distance));
}

/** Evaluate the surface at every node of the raster; slivers in sinks go with the sea. */
export function prepareSurface(
  grid: BackdropGrid,
  bay: Bay | null,
  sinks: readonly Rect[] = SURFACE_SINKS,
): BackdropSurface {
  const count = grid.cols * grid.rows;
  const y = new Float32Array(count);
  const land = new Uint8Array(count);
  const inside = new Uint8Array(count);
  for (let row = 0; row < grid.rows; row += 1) {
    const z = grid.z0 + row * grid.cellM;
    for (let col = 0; col < grid.cols; col += 1) {
      const x = grid.x0 + col * grid.cellM;
      const i = row * grid.cols + col;
      const distance = bay ? distanceToBay(bay, x, z) : Infinity;
      if (bay && distance === 0) {
        // Deep inside the bay no rendered cell touches the node: skip the terrain lookup.
        const depth = Math.min(bay.halfX - Math.abs(x), bay.halfZ - Math.abs(z));
        if (depth > grid.cellM * 1.5) {
          inside[i] = 1;
          y[i] = grid.seaLevel - SEAM.innerSinkM;
          continue;
        }
        const ground = bay.heightAt(x, z);
        inside[i] = 1;
        land[i] = ground > grid.seaLevel ? 1 : 0;
        y[i] = ground - SEAM.innerSinkM;
        continue;
      }
      let height: number;
      if (distance < SEAM.blendM) height = blendedHeight(grid, bay, x, z);
      else if (sliver(grid, i, x, z, sinks)) height = grid.seaLevel - SEAM.seabedSinkM;
      else height = sunk(grid, i);
      land[i] = height > grid.seaLevel ? 1 : 0;
      y[i] = distance < SEAM.dipM ? height - dipAt(distance) : height;
    }
  }
  return { y, land, inside };
}
