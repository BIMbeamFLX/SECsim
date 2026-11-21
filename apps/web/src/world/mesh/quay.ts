/**
 * Quay walls where the town meets the water: a vertical face on the waterline and a flat cap
 * over the slope of the terrain behind it, up to the line where the ground reaches the cap.
 * Pure geometry on the terrain triangles; the harbour layer renders it and the physics world
 * collides with exactly the same surfaces.
 */
import { Landcover, type Vec2 } from '../format';
import { heightAt, isInside, landcoverAt, type HeightGrid } from '../heightfield';

/** Heights of quays, metres relative to the sea level unless noted. */
export const QUAY = {
  /** Cap of quays next to marinas; equal to quay_top_m in tools/bake/harbour.py. */
  harbourTopM: 2.2,
  /** Cap of the plain sea wall along the town waterfront. */
  townTopM: 1.25,
  /** Foot of the face. */
  footM: -2.6,
  /** Contour the face stands on. */
  waterlineM: 0.02,
  /** Terrain triangles the cap may reach inland from a waterline triangle. */
  reachSteps: 3,
  /** Depth below the ground of the face where a cap ends above lower ground, metres. */
  dropBelowGroundM: 0.3,
  /** Coping stones along the edge: height above the cap and width, metres. */
  copingHeightM: 0.12,
  copingWidthM: 0.5,
  /** Waterline pieces this close to a jetty or pontoon outline get the marina quay, metres. */
  harbourReachM: 60,
  /** Waterline pieces this close to any berth outline get the town sea wall, metres. */
  townReachM: 160,
} as const;

/** One piece of the waterline: from a to b with the land on the side of (landX, landZ). */
export interface ShoreSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Unit vector pointing from the water to the land. */
  landX: number;
  landZ: number;
}

/** A corner of a terrain triangle: x, z and ground height. */
type Corner = readonly [number, number, number];

/** Number of terrain triangles of a grid; triangle id = (row * (cols - 1) + col) * 2 + k. */
function triangleCount(grid: HeightGrid): number {
  return (grid.cols - 1) * (grid.rows - 1) * 2;
}

/** Corners of a terrain triangle, split like heightAt; edge e runs from corner e to e + 1. */
export function triangleCorners(grid: HeightGrid, id: number): [Corner, Corner, Corner] {
  const cell = Math.floor(id / 2);
  const col = cell % (grid.cols - 1);
  const row = Math.floor(cell / (grid.cols - 1));
  const x = -grid.sizeX / 2 + col * grid.cellX;
  const z = -grid.sizeZ / 2 + row * grid.cellZ;
  const base = row * grid.cols + col;
  const p00: Corner = [x, z, grid.heights[base]];
  const p10: Corner = [x + grid.cellX, z, grid.heights[base + 1]];
  const p01: Corner = [x, z + grid.cellZ, grid.heights[base + grid.cols]];
  const p11: Corner = [x + grid.cellX, z + grid.cellZ, grid.heights[base + grid.cols + 1]];
  return id % 2 === 0 ? [p00, p10, p01] : [p11, p01, p10];
}

/** Triangle across each edge of a terrain triangle, -1 at the grid border. */
export function triangleNeighbours(grid: HeightGrid, id: number): [number, number, number] {
  const cell = Math.floor(id / 2);
  const cells = grid.cols - 1;
  const col = cell % cells;
  const row = Math.floor(cell / cells);
  const at = (r: number, c: number, k: number): number =>
    r < 0 || c < 0 || r >= grid.rows - 1 || c >= cells ? -1 : (r * cells + c) * 2 + k;
  return id % 2 === 0
    ? [at(row - 1, col, 1), at(row, col, 1), at(row, col - 1, 1)]
    : [at(row + 1, col, 0), at(row, col, 0), at(row, col + 1, 0)];
}

/** Waterline piece of one terrain triangle at the given level, or null if it has none. */
function waterlineOf(corners: readonly Corner[], level: number): ShoreSegment | null {
  const crossings: [number, number][] = [];
  let landX = 0;
  let landZ = 0;
  let land = 0;
  for (let i = 0; i < 3; i += 1) {
    const [ax, az, ah] = corners[i];
    const [bx, bz, bh] = corners[(i + 1) % 3];
    if (ah > level) {
      landX += ax;
      landZ += az;
      land += 1;
    }
    if (ah > level === bh > level) continue;
    const t = (level - ah) / (bh - ah);
    crossings.push([ax + (bx - ax) * t, az + (bz - az) * t]);
  }
  if (crossings.length !== 2 || land === 0) return null;
  const [[ax, az], [bx, bz]] = crossings;
  const length = Math.hypot(bx - ax, bz - az);
  if (length < 0.05) return null;
  let nx = -(bz - az) / length;
  let nz = (bx - ax) / length;
  if ((landX / land - ax) * nx + (landZ / land - az) * nz < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { ax, az, bx, bz, landX: nx, landZ: nz };
}

/**
 * Waterline of the terrain as line pieces, exactly where the terrain mesh crosses the given
 * level: every grid cell is cut along its two triangles (north-east to south-west diagonal).
 */
export function traceShoreline(grid: HeightGrid, level: number): ShoreSegment[] {
  const segments: ShoreSegment[] = [];
  for (const { segment } of waterlineTriangles(grid, level)) segments.push(segment);
  return segments;
}

/** Terrain triangles crossing the level, with their waterline piece. */
function waterlineTriangles(
  grid: HeightGrid,
  level: number,
): { id: number; segment: ShoreSegment }[] {
  const out: { id: number; segment: ShoreSegment }[] = [];
  for (let row = 0; row < grid.rows - 1; row += 1) {
    for (let col = 0; col < grid.cols - 1; col += 1) {
      const base = row * grid.cols + col;
      const h00 = grid.heights[base];
      const h10 = grid.heights[base + 1];
      const h01 = grid.heights[base + grid.cols];
      const h11 = grid.heights[base + grid.cols + 1];
      if (Math.min(h00, h10, h01, h11) > level || Math.max(h00, h10, h01, h11) <= level) {
        continue;
      }
      for (let k = 0; k < 2; k += 1) {
        const id = (row * (grid.cols - 1) + col) * 2 + k;
        const segment = waterlineOf(triangleCorners(grid, id), level);
        if (segment) out.push({ id, segment });
      }
    }
  }
  return out;
}

/** Outline box of a structure the quay must know about. */
export interface QuayBerth {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** True for jetties and pontoons: boats berth here, the quay is a marina quay. */
  marina: boolean;
}

/** What decides where quays stand. */
export interface QuaySite {
  grid: HeightGrid;
  /** True where a deck, jetty or rubble mound covers the point: those have their own sides. */
  covered(x: number, z: number): boolean;
  /** Structures that make a waterfront a harbour; rubble mounds are left out. */
  berths: readonly QuayBerth[];
}

function boxDistance(berth: QuayBerth, x: number, z: number): number {
  const dx = Math.max(berth.minX - x, 0, x - berth.maxX);
  const dz = Math.max(berth.minZ - z, 0, z - berth.maxZ);
  return Math.hypot(dx, dz);
}

/** Cap height above the sea of a waterline piece: marina quay, town sea wall or null. */
export function quayTopFor(site: QuaySite, s: ShoreSegment): number | null {
  const x = (s.ax + s.bx) / 2;
  const z = (s.az + s.bz) / 2;
  if (!isInside(site.grid, x, z, 12) || site.covered(x, z)) return null;
  if (site.covered(x - s.landX * 2, z - s.landZ * 2)) return null;
  let nearest = Infinity;
  for (const berth of site.berths) {
    if (berth.marina) nearest = Math.min(nearest, boxDistance(berth, x, z));
  }
  if (nearest <= QUAY.harbourReachM) return QUAY.harbourTopM;
  let urban = 0;
  for (const reach of [12, 30, 55, 85]) {
    const kind = landcoverAt(site.grid, x + s.landX * reach, z + s.landZ * reach);
    if (kind === Landcover.Urban) urban += 1;
  }
  if (urban >= 2) return QUAY.townTopM;
  const nearBerth = site.berths.some((berth) => boxDistance(berth, x, z) <= QUAY.townReachM);
  return nearBerth ? QUAY.townTopM : null;
}

/** A vertical face of a quay between two points, from topY down to lowA and lowB. */
export interface QuayFace {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  topY: number;
  lowA: number;
  lowB: number;
  /** Horizontal unit normal pointing away from the cap. */
  nx: number;
  nz: number;
  /** True on the waterline (sea face), false where the cap ends above lower ground. */
  sea: boolean;
}

/** Caps and faces of all quays of a world. */
export interface QuaySolid {
  /** Cap vertices, xyz; every cap triangle is flat at the height of its quay. */
  vertices: Float32Array;
  /** Cap triangles, facing up (three winding). */
  capIndices: Uint32Array;
  faces: QuayFace[];
}

/** Vertex of a clipped polygon with the source of the edge that starts at it. */
interface Tagged {
  x: number;
  z: number;
  h: number;
  /** 0..2 for a triangle edge, 3 for the waterline, 4 for the line where the ground meets it. */
  edge: number;
}

const WATERLINE_EDGE = 3;
const GROUND_EDGE = 4;

/** Keep the part of a convex polygon where f >= 0; f must be linear in (x, z). */
function clipLinear(polygon: readonly Tagged[], f: (v: Tagged) => number, tag: number): Tagged[] {
  const out: Tagged[] = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    const fp = f(p);
    const fq = f(q);
    const lerp = (): Tagged => {
      const t = fp / (fp - fq);
      const x = p.x + (q.x - p.x) * t;
      const z = p.z + (q.z - p.z) * t;
      return { x, z, h: p.h + (q.h - p.h) * t, edge: 0 };
    };
    if (fp >= 0) {
      out.push(p);
      if (fq < 0) out.push({ ...lerp(), edge: tag });
    } else if (fq >= 0) {
      out.push({ ...lerp(), edge: p.edge });
    }
  }
  return out;
}

/** Assign every terrain triangle that carries a quay cap to the cap height (absolute). */
function assignCaps(site: QuaySite): Map<number, number> {
  const { grid } = site;
  const level = grid.seaLevel + QUAY.waterlineM;
  const seeds = new Map<number, number[]>();
  for (const { id, segment } of waterlineTriangles(grid, level)) {
    const top = quayTopFor(site, segment);
    if (top === null) continue;
    const list = seeds.get(top) ?? [];
    list.push(id);
    seeds.set(top, list);
  }
  const caps = new Map<number, number>();
  const total = triangleCount(grid);
  for (const top of [...seeds.keys()].sort((a, b) => b - a)) {
    const cap = grid.seaLevel + top;
    let front = (seeds.get(top) ?? []).filter((id) => !caps.has(id));
    for (const id of front) caps.set(id, cap);
    for (let step = 0; step < QUAY.reachSteps && front.length > 0; step += 1) {
      const next: number[] = [];
      for (const id of front) {
        for (const n of triangleNeighbours(grid, id)) {
          if (n < 0 || n >= total || caps.has(n)) continue;
          const heights = triangleCorners(grid, n).map((c) => c[2]);
          if (Math.min(...heights) >= cap || Math.max(...heights) <= level) continue;
          caps.set(n, cap);
          next.push(n);
        }
      }
      front = next;
    }
  }
  return caps;
}

/** Terrain triangles that carry a quay cap, and the cap height at a point. */
export interface QuayCaps {
  /** Absolute cap height by terrain triangle id. */
  readonly caps: ReadonlyMap<number, number>;
  /** Height of the quay cap over (x, z), or null where no cap covers the ground. */
  capAt(x: number, z: number): number | null;
}

/** Terrain triangle that contains (x, z), split like heightAt; -1 outside the grid. */
export function triangleAt(grid: HeightGrid, x: number, z: number): number {
  const u = (x + grid.sizeX / 2) / grid.cellX;
  const v = (z + grid.sizeZ / 2) / grid.cellZ;
  if (u < 0 || v < 0 || u > grid.cols - 1 || v > grid.rows - 1) return -1;
  const col = Math.min(Math.floor(u), grid.cols - 2);
  const row = Math.min(Math.floor(v), grid.rows - 2);
  return (row * (grid.cols - 1) + col) * 2 + (u - col + (v - row) <= 1 ? 0 : 1);
}

/** Decide where quay caps lie, before any geometry is built. */
export function planQuayCaps(site: QuaySite): QuayCaps {
  const { grid } = site;
  const level = grid.seaLevel + QUAY.waterlineM;
  const caps = assignCaps(site);
  return {
    caps,
    capAt(x, z) {
      const cap = caps.get(triangleAt(grid, x, z));
      if (cap === undefined) return null;
      const ground = heightAt(grid, x, z);
      return ground >= level && ground <= cap ? cap : null;
    },
  };
}

/** Build the quays of a world: caps on the terrain triangles and their faces. */
export function buildQuays(site: QuaySite, planned: QuayCaps = planQuayCaps(site)): QuaySolid {
  const { grid } = site;
  const level = grid.seaLevel + QUAY.waterlineM;
  const caps = planned.caps;
  const vertices: number[] = [];
  const indices: number[] = [];
  const lookup = new Map<string, number>();
  const faces: QuayFace[] = [];
  const vertex = (x: number, y: number, z: number): number => {
    const key = `${Math.round(x * 1000)}:${Math.round(z * 1000)}:${Math.round(y * 100)}`;
    let index = lookup.get(key);
    if (index === undefined) {
      index = vertices.length / 3;
      vertices.push(x, y, z);
      lookup.set(key, index);
    }
    return index;
  };
  for (const [id, cap] of caps) {
    const corners = triangleCorners(grid, id);
    const neighbours = triangleNeighbours(grid, id);
    let polygon: Tagged[] = corners.map(([x, z, h], edge) => ({ x, z, h, edge }));
    polygon = clipLinear(polygon, (v) => v.h - level, WATERLINE_EDGE);
    polygon = clipLinear(polygon, (v) => cap - v.h, GROUND_EDGE);
    if (polygon.length < 3) continue;
    let area = 0;
    for (let i = 0; i < polygon.length; i += 1) {
      const p = polygon[i];
      const q = polygon[(i + 1) % polygon.length];
      area += p.x * q.z - q.x * p.z;
    }
    if (Math.abs(area) < 1e-6) continue;
    /** Sign that turns the edge direction into the outward normal for this winding. */
    const outside = area > 0 ? 1 : -1;
    const ids = polygon.map((p) => vertex(p.x, cap, p.z));
    for (let i = 1; i < ids.length - 1; i += 1) {
      if (area > 0) indices.push(ids[0], ids[i + 1], ids[i]);
      else indices.push(ids[0], ids[i], ids[i + 1]);
    }
    for (let i = 0; i < polygon.length; i += 1) {
      const p = polygon[i];
      const q = polygon[(i + 1) % polygon.length];
      const length = Math.hypot(q.x - p.x, q.z - p.z);
      if (length < 1e-3 || p.edge === GROUND_EDGE) continue;
      const nx = ((q.z - p.z) / length) * outside;
      const nz = (-(q.x - p.x) / length) * outside;
      if (p.edge === WATERLINE_EDGE) {
        const foot = grid.seaLevel + QUAY.footM;
        const face = { ax: p.x, az: p.z, bx: q.x, bz: q.z, topY: cap, nx, nz };
        faces.push({ ...face, lowA: foot, lowB: foot, sea: true });
        continue;
      }
      const other = neighbours[p.edge];
      if (other >= 0 && (caps.get(other) ?? -Infinity) >= cap) continue;
      if (Math.max(p.h, q.h) > cap - 0.02) continue;
      const drop = QUAY.dropBelowGroundM;
      faces.push({
        ax: p.x,
        az: p.z,
        bx: q.x,
        bz: q.z,
        topY: cap,
        lowA: p.h - drop,
        lowB: q.h - drop,
        nx,
        nz,
        sea: false,
      });
    }
  }
  return {
    vertices: Float32Array.from(vertices),
    capIndices: Uint32Array.from(indices),
    faces,
  };
}

/** Triangle mesh of the quays for physics: caps and faces as rendered (without coping). */
export function quayCollider(solid: QuaySolid): { vertices: Float32Array; indices: Uint32Array } {
  const capCount = solid.vertices.length / 3;
  const vertices = new Float32Array(solid.vertices.length + solid.faces.length * 12);
  vertices.set(solid.vertices);
  const indices = new Uint32Array(solid.capIndices.length + solid.faces.length * 6);
  indices.set(solid.capIndices);
  let v = capCount;
  let cursor = solid.capIndices.length;
  for (const f of solid.faces) {
    vertices.set(
      [f.ax, f.topY, f.az, f.bx, f.topY, f.bz, f.ax, f.lowA, f.az, f.bx, f.lowB, f.bz],
      v * 3,
    );
    indices.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], cursor);
    v += 4;
    cursor += 6;
  }
  return { vertices, indices };
}

/** Plain arrays of one textured, coloured mesh (same layout as PierArrays). */
export interface QuayArrays {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

const WET: readonly [number, number, number] = [0.5, 0.56, 0.47];
const DRY: readonly [number, number, number] = [1, 1, 1];
/** Height of the dark, wet band above the still water, metres. */
const TIDE_BAND_M = 0.55;

class QuayBuilder {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly colors: number[] = [];
  readonly indices: number[] = [];

  vertex(
    x: number,
    y: number,
    z: number,
    normal: readonly [number, number, number],
    uv: Vec2,
    shade: number,
    tint: readonly [number, number, number] = DRY,
  ): number {
    this.positions.push(x, y, z);
    this.normals.push(...normal);
    this.uvs.push(uv[0], uv[1]);
    this.colors.push(tint[0] * shade, tint[1] * shade, tint[2] * shade);
    return this.positions.length / 3 - 1;
  }

  /** Quad a-b on top, c-d below, facing along the given normal. */
  wall(
    a: Vec2,
    b: Vec2,
    hiA: number,
    hiB: number,
    loA: number,
    loB: number,
    n: readonly [number, number],
    tile: number,
    shades: readonly [number, number],
    tints: readonly [typeof DRY, typeof DRY],
  ): void {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    const u0 = (a[0] * -n[1] + a[1] * n[0]) / tile;
    const u1 = u0 + (length / tile) * Math.sign(dx * -n[1] + dz * n[0] || 1);
    const normal = [n[0], 0, n[1]] as const;
    const i0 = this.vertex(a[0], hiA, a[1], normal, [u0, hiA / tile], shades[0], tints[0]);
    const i1 = this.vertex(b[0], hiB, b[1], normal, [u1, hiB / tile], shades[0], tints[0]);
    const i2 = this.vertex(a[0], loA, a[1], normal, [u0, loA / tile], shades[1], tints[1]);
    const i3 = this.vertex(b[0], loB, b[1], normal, [u1, loB / tile], shades[1], tints[1]);
    /** Winding so that the front side looks along n. */
    const front = dx * n[1] - dz * n[0] > 0;
    if (front) this.indices.push(i0, i2, i1, i1, i2, i3);
    else this.indices.push(i0, i1, i2, i1, i3, i2);
  }

  arrays(): QuayArrays {
    return {
      positions: Float32Array.from(this.positions),
      normals: Float32Array.from(this.normals),
      uvs: Float32Array.from(this.uvs),
      colors: Float32Array.from(this.colors),
      indices: Uint32Array.from(this.indices),
    };
  }
}

/** World size of one texture tile, metres, for the paved cap and the masonry face. */
export interface QuayTiles {
  cap: number;
  wall: number;
}

/** Render meshes of the quays: paved cap with coping, and masonry faces with a wet band. */
export function buildQuayMeshes(
  solid: QuaySolid,
  seaY: number,
  tiles: QuayTiles,
): { cap: QuayArrays; wall: QuayArrays } {
  const cap = new QuayBuilder();
  const wall = new QuayBuilder();
  const v = solid.vertices;
  const up = [0, 1, 0] as const;
  for (let i = 0; i < v.length; i += 3) {
    cap.vertex(v[i], v[i + 1], v[i + 2], up, [v[i] / tiles.cap, v[i + 2] / tiles.cap], 0.92);
  }
  cap.indices.push(...solid.capIndices);
  const tide = seaY + TIDE_BAND_M;
  const coping = QUAY.copingHeightM;
  for (const f of solid.faces) {
    const a: Vec2 = [f.ax, f.az];
    const b: Vec2 = [f.bx, f.bz];
    const n = [f.nx, f.nz] as const;
    if (!f.sea) {
      wall.wall(a, b, f.topY, f.topY, f.lowA, f.lowB, n, tiles.wall, [0.88, 0.7], [DRY, DRY]);
      continue;
    }
    const top = f.topY + coping;
    wall.wall(a, b, top, top, tide, tide, n, tiles.wall, [0.95, 0.82], [DRY, DRY]);
    wall.wall(a, b, tide, tide, f.lowA, f.lowB, n, tiles.wall, [0.6, 0.45], [WET, WET]);
    const w = QUAY.copingWidthM;
    const ia: Vec2 = [a[0] - n[0] * w, a[1] - n[1] * w];
    const ib: Vec2 = [b[0] - n[0] * w, b[1] - n[1] * w];
    const inward = [-n[0], -n[1]] as const;
    const low = f.topY - 0.02;
    wall.wall(ia, ib, top, top, low, low, inward, tiles.wall, [0.9, 0.8], [DRY, DRY]);
    const t0 = cap.vertex(a[0], top, a[1], up, [a[0] / tiles.cap, a[1] / tiles.cap], 1.08);
    const t1 = cap.vertex(b[0], top, b[1], up, [b[0] / tiles.cap, b[1] / tiles.cap], 1.08);
    const t2 = cap.vertex(ia[0], top, ia[1], up, [ia[0] / tiles.cap, ia[1] / tiles.cap], 1.08);
    const t3 = cap.vertex(ib[0], top, ib[1], up, [ib[0] / tiles.cap, ib[1] / tiles.cap], 1.08);
    const front = (b[0] - a[0]) * n[1] - (b[1] - a[1]) * n[0] > 0;
    if (front) cap.indices.push(t0, t1, t2, t1, t3, t2);
    else cap.indices.push(t0, t2, t1, t1, t2, t3);
  }
  return { cap: cap.arrays(), wall: wall.arrays() };
}
