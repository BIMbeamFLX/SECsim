import { passageWall } from '../waterfront-passages';
/**
 * Building solids from footprints: one merged mesh for rendering, wall tiles for physics.
 * The approach (flat roof cap, one independent quad per wall edge, one ground reference per
 * building) follows terrDVM, packages/terrain-engine/src/buildings/extrude.ts, commit 66cbb7a.
 * Rewritten for local-metre rings, holes, colours and foundations on sloped ground.
 */
import { Color, ShapeUtils, Vector2 } from 'three';
import type { Building, Vec2 } from '../format';
import type { MeshArrays } from './terrain';

/** Ground height lookup in the local frame. */
export type GroundSampler = (x: number, z: number) => number;

/** A footprint ready for extrusion. */
export interface Footprint {
  /** Outer ring, counter-clockwise seen from above. */
  outer: Vec2[];
  /** Holes, clockwise seen from above. */
  holes: Vec2[][];
  /** Bottom of the walls, below the lowest ground point. */
  baseY: number;
  /** Lowest ground height under the outline. */
  groundMinY: number;
  /** Top of the walls and height of the flat roof. */
  roofY: number;
}

/** Wall triangles of all buildings whose centre falls into one square tile. */
export interface WallTile {
  key: string;
  vertices: Float32Array;
  indices: Uint32Array;
}

const MIN_AREA_M2 = 1;
const MIN_CLEAR_HEIGHT_M = 2.2;

/** Wall colours typical for Funchal, sRGB hex. */
const WALL_PALETTE = [
  '#f4efe4', '#efe6d2', '#f7f3ea', '#e9dcc0', '#f1e3b8', '#e8d3c0', '#dfe5e2', '#f0e8dc',
  '#e6c9a8', '#f5f0e6', '#e3d6c4', '#d9c7b0',
];
/** Roof colours: terracotta tiles with a few flat concrete roofs, sRGB hex. */
const ROOF_PALETTE = ['#b5573a', '#a84e33', '#c0623f', '#9c4a34', '#b86a48', '#8f8a82'];

/** Area of a ring seen from above (x east, north up); positive = counter-clockwise. */
export function ringAreaFromAbove(ring: readonly Vec2[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return -sum / 2;
}

/** Drop repeated points (including a repeated closing point) and force the orientation. */
export function cleanRing(ring: readonly Vec2[], counterClockwise: boolean): Vec2[] | null {
  const out: Vec2[] = [];
  for (const [x, z] of ring) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const last = out[out.length - 1];
    if (last && Math.abs(last[0] - x) < 1e-3 && Math.abs(last[1] - z) < 1e-3) continue;
    out.push([x, z]);
  }
  if (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.abs(first[0] - last[0]) < 1e-3 && Math.abs(first[1] - last[1]) < 1e-3) out.pop();
  }
  if (out.length < 3) return null;
  const area = ringAreaFromAbove(out);
  if (Math.abs(area) < MIN_AREA_M2) return null;
  if (area > 0 !== counterClockwise) out.reverse();
  return out;
}

/** Normalise a building outline and place it on the ground. Returns null if unusable. */
export function prepareFootprint(
  building: Building,
  groundAt: GroundSampler,
  foundationM: number,
): Footprint | null {
  if (!Number.isFinite(building.height_m) || building.height_m <= 0) return null;
  const outer = cleanRing(building.ring, true);
  if (!outer) return null;
  const holes: Vec2[][] = [];
  for (const hole of building.holes ?? []) {
    const cleaned = cleanRing(hole, false);
    if (cleaned) holes.push(cleaned);
  }
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (const [x, z] of outer) {
    const ground = groundAt(x, z);
    min = Math.min(min, ground);
    max = Math.max(max, ground);
    sum += ground;
  }
  const roofY = Math.max(sum / outer.length + building.height_m, max + MIN_CLEAR_HEIGHT_M);
  return { outer, holes, baseY: min - foundationM, groundMinY: min, roofY };
}

function hashId(id: string | number): number {
  const text = String(id);
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const HEX_COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

function parseColour(value: string | undefined, fallback: string, target: Color): Color {
  const text = value?.trim().toLowerCase().replace(/[\s_-]/g, '') ?? '';
  if (HEX_COLOUR.test(text) || text in Color.NAMES) return target.setStyle(text);
  return target.setStyle(fallback);
}

/** Build one merged, vertex-coloured mesh for all buildings. */
export function buildBuildingArrays(
  buildings: readonly Building[],
  groundAt: GroundSampler,
  foundationM: number,
): MeshArrays {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const wall = new Color();
  const roof = new Color();

  for (const building of buildings) {
    const footprint = prepareFootprint(building, groundAt, foundationM);
    if (!footprint) continue;
    const seed = hashId(building.id);
    parseColour(building.colour, WALL_PALETTE[seed % WALL_PALETTE.length], wall);
    parseColour(
      building.roof_colour,
      ROOF_PALETTE[(seed >>> 8) % ROOF_PALETTE.length],
      roof,
    );
    const { outer, holes, baseY, roofY } = footprint;

    const contour = outer.map(([x, z]) => new Vector2(x, z));
    const holeContours = holes.map((hole) => hole.map(([x, z]) => new Vector2(x, z)));
    const flat = [outer, ...holes].flat();
    const roofBase = positions.length / 3;
    for (const [x, z] of flat) {
      positions.push(x, roofY, z);
      normals.push(0, 1, 0);
      colors.push(roof.r, roof.g, roof.b);
    }
    for (const [i0, i1, i2] of ShapeUtils.triangulateShape(contour, holeContours)) {
      const p = flat[i0];
      const q = flat[i1];
      const r = flat[i2];
      const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
      if (up >= 0) indices.push(roofBase + i0, roofBase + i1, roofBase + i2);
      else indices.push(roofBase + i0, roofBase + i2, roofBase + i1);
    }

    for (const ring of [outer, ...holes]) {
      for (let i = 0; i < ring.length; i += 1) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const length = Math.hypot(dx, dz);
        if (length < 1e-6) continue;
        const nx = -dz / length;
        const nz = dx / length;
        const base = positions.length / 3;
        positions.push(a[0], baseY, a[1], b[0], baseY, b[1], b[0], roofY, b[1], a[0], roofY, a[1]);
        for (let k = 0; k < 4; k += 1) normals.push(nx, 0, nz);
        const foot = 0.72;
        colors.push(wall.r * foot, wall.g * foot, wall.b * foot);
        colors.push(wall.r * foot, wall.g * foot, wall.b * foot);
        colors.push(wall.r, wall.g, wall.b, wall.r, wall.g, wall.b);
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
  };
}

/** Build wall triangle soups for collision, grouped into square tiles of tileM metres. */
export function buildWallTiles(
  buildings: readonly Building[],
  groundAt: GroundSampler,
  foundationM: number,
  tileM: number,
): WallTile[] {
  const tiles = new Map<string, { vertices: number[]; indices: number[] }>();
  for (const building of buildings) {
    const footprint = prepareFootprint(building, groundAt, foundationM);
    if (!footprint) continue;
    const { outer, holes, baseY, roofY } = footprint;
    let cx = 0;
    let cz = 0;
    for (const [x, z] of outer) {
      cx += x;
      cz += z;
    }
    const key = `${Math.floor(cx / outer.length / tileM)}:${Math.floor(cz / outer.length / tileM)}`;
    let tile = tiles.get(key);
    if (!tile) {
      tile = { vertices: [], indices: [] };
      tiles.set(key, tile);
    }
    for (const ring of [outer, ...holes]) {
      for (let i = 0; i < ring.length; i += 1) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const gap = passageWall(building.id, a, b, groundAt);
        const panels: [Vec2,Vec2,number][] = gap ? [
          [a,gap.left,baseY],[gap.left,gap.right,gap.lintel],[gap.right,b,baseY],
        ] : [[a,b,baseY]];
        for (const [p,q,low] of panels) {
          if (low >= roofY || Math.hypot(q[0]-p[0],q[1]-p[1]) < 0.001) continue;
          const base = tile.vertices.length / 3;
          tile.vertices.push(p[0],low,p[1], q[0],low,q[1], q[0],roofY,q[1], p[0],roofY,p[1]);
          tile.indices.push(base,base+1,base+2,base,base+2,base+3);
        }
      }
    }
  }
  return [...tiles.entries()].map(([key, tile]) => ({
    key,
    vertices: new Float32Array(tile.vertices),
    indices: new Uint32Array(tile.indices),
  }));
}
