/**
 * Harbour structures from features.piers: quay decks, jetties, floating pontoons and rubble
 * breakwaters. Pure geometry: plans, solids (shared by render mesh and collider) and a lookup
 * that tells the shore lock which points over water can be walked on.
 */
import { ShapeUtils, Vector2 } from 'three';
import { valueNoise2 } from '../../util/random';
import { pointInRing } from '../footprints';
import type { FeaturePier, Vec2, WorldData } from '../format';
import { gridFromWorld, heightAt, type HeightGrid } from '../heightfield';
import { cleanRing, type GroundSampler } from './buildings';

/** A pier entry; kind is the OSM man_made value when the loader passes it through. */
export type PierInput = FeaturePier & { kind?: string };

/** What a structure is built as. */
export type PierKind = 'deck' | 'jetty' | 'pontoon' | 'breakwater' | 'groyne';

/** Surface material group of pier geometry. */
export type PierMaterial = 'concrete' | 'wall' | 'wood' | 'rock';

/** One structure, ready to be built. */
export interface PierPlan {
  /** Index into features.piers. */
  id: number;
  kind: PierKind;
  /** Outline, counter-clockwise seen from above, not closed. */
  ring: Vec2[];
  /** Centre line of structures given as a line. */
  line?: Vec2[];
  /** Built width of line structures, metres. */
  widthM?: number;
  /** Height of the flat deck or of the rubble crest, metres above the origin. */
  topY: number;
  /** Lowest point the sides reach down to, metres. */
  bottomY: number;
  /** Still water level, metres. */
  seaY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Dimensions of the structures, metres. */
export const PIER = {
  deckTopM: 2.4,
  deckTopMaxM: 4.5,
  jettyTopM: 1.8,
  pontoonTopM: 0.55,
  pontoonBottomM: -0.3,
  pontoonWidthM: 3,
  fingerWidthM: 1.5,
  /** Pontoons shorter than this are fingers between berths. */
  fingerMaxLengthM: 35,
  breakwaterCrestM: 3.3,
  groyneCrestM: 1.9,
  /** Height of the rubble at its outline, below the water. */
  rubbleFootM: -1.4,
  /** Horizontal run of the rubble slope. */
  rubbleSlopeM: 6.5,
  /** Random relief of the rubble surface. */
  rubbleReliefM: 0.9,
  /** Decks keep this much above ground that is higher than their flat level. */
  drapeLiftM: 0.35,
  wallBottomM: -2.6,
  kerbHeightM: 0.28,
  kerbWidthM: 0.4,
  /** Grid the decks and the rubble are cut on. */
  deckCellM: 6,
  rubbleCellM: 2.6,
} as const;

/** Length of an open polyline, metres. */
export function lineLength(points: readonly Vec2[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return length;
}

/** Outline of a line widened to width, mitred at the bends; null for a degenerate line. */
export function bufferLine(points: readonly Vec2[], width: number): Vec2[] | null {
  const line: Vec2[] = [];
  for (const point of points) {
    const last = line[line.length - 1];
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 0.05) line.push(point);
  }
  if (line.length < 2) return null;
  const half = width / 2;
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (let i = 0; i < line.length; i += 1) {
    const prev = line[Math.max(i - 1, 0)];
    const next = line[Math.min(i + 1, line.length - 1)];
    const here = line[i];
    const inX = here[0] - prev[0];
    const inZ = here[1] - prev[1];
    const outX = next[0] - here[0];
    const outZ = next[1] - here[1];
    const inLen = Math.hypot(inX, inZ) || 1;
    const outLen = Math.hypot(outX, outZ) || 1;
    let tx = (i === 0 ? 0 : inX / inLen) + (i === line.length - 1 ? 0 : outX / outLen);
    let tz = (i === 0 ? 0 : inZ / inLen) + (i === line.length - 1 ? 0 : outZ / outLen);
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    const refX = i === 0 ? outX / outLen : inX / inLen;
    const refZ = i === 0 ? outZ / outLen : inZ / inLen;
    const mitre = half / Math.max(tx * refX + tz * refZ, 0.5);
    left.push([here[0] + tz * mitre, here[1] - tx * mitre]);
    right.push([here[0] - tz * mitre, here[1] + tx * mitre]);
  }
  return cleanRing([...left, ...right.reverse()], true);
}

/** Share of sample points along a line that lie over water (ground below sea level). */
function seaShare(grid: HeightGrid, points: readonly Vec2[]): number {
  let sea = 0;
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    for (let s = 0; s <= 4; s += 1) {
      const t = s / 4;
      const x = points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t;
      const z = points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t;
      if (heightAt(grid, x, z) < grid.seaLevel) sea += 1;
      total += 1;
    }
  }
  return total > 0 ? sea / total : 0;
}

function withBounds(plan: Omit<PierPlan, 'minX' | 'maxX' | 'minZ' | 'maxZ'>): PierPlan {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of plan.ring) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  return { ...plan, minX, maxX, minZ, maxZ };
}

/** Flat level of a deck: above the water, raised towards the land it sits on. */
function deckLevel(grid: HeightGrid, ring: readonly Vec2[]): number {
  const land: number[] = [];
  for (const [x, z] of ring) {
    const h = heightAt(grid, x, z);
    if (h > grid.seaLevel) land.push(h);
  }
  if (land.length < ring.length * 0.3) return grid.seaLevel + PIER.deckTopM;
  land.sort((a, b) => a - b);
  const typical = land[Math.floor(land.length * 0.6)];
  return (
    grid.seaLevel + Math.min(Math.max(typical - grid.seaLevel, PIER.deckTopM), PIER.deckTopMaxM)
  );
}

/**
 * Decide for every pier what it is built as and where. Rings become decks, rings tagged
 * breakwater or groyne become rubble; lines over water become floating pontoons, other lines
 * low jetties. Unusable entries are dropped.
 */
export function planPiers(piers: readonly PierInput[], grid: HeightGrid): PierPlan[] {
  const sea = grid.seaLevel;
  const plans: PierPlan[] = [];
  piers.forEach((pier, id) => {
    const rubble = pier.kind === 'breakwater' || pier.kind === 'groyne';
    if (pier.ring) {
      const ring = cleanRing(pier.ring, true);
      if (!ring) return;
      if (rubble) {
        const crest = pier.kind === 'groyne' ? PIER.groyneCrestM : PIER.breakwaterCrestM;
        plans.push(
          withBounds({
            id,
            kind: pier.kind === 'groyne' ? 'groyne' : 'breakwater',
            ring,
            topY: sea + crest,
            bottomY: sea + PIER.rubbleFootM,
            seaY: sea,
          }),
        );
        return;
      }
      plans.push(
        withBounds({
          id,
          kind: 'deck',
          ring,
          topY: deckLevel(grid, ring),
          bottomY: sea + PIER.wallBottomM,
          seaY: sea,
        }),
      );
      return;
    }
    if (!pier.line) return;
    const length = lineLength(pier.line);
    const given = pier.width_m ?? 4;
    const floating = !rubble && given <= 5 && seaShare(grid, pier.line) >= 0.5;
    let kind: PierKind = 'jetty';
    let width = given;
    let topY = sea + PIER.jettyTopM;
    let bottomY = sea + PIER.wallBottomM;
    if (rubble) {
      kind = pier.kind === 'groyne' ? 'groyne' : 'breakwater';
      width = Math.max(given, 9);
      topY = sea + (kind === 'groyne' ? PIER.groyneCrestM : PIER.breakwaterCrestM);
      bottomY = sea + PIER.rubbleFootM;
    } else if (floating) {
      kind = 'pontoon';
      width = Math.min(
        given,
        length < PIER.fingerMaxLengthM ? PIER.fingerWidthM : PIER.pontoonWidthM,
      );
      topY = sea + PIER.pontoonTopM;
      bottomY = sea + PIER.pontoonBottomM;
    }
    const ring = bufferLine(pier.line, width);
    if (!ring) return;
    plans.push(
      withBounds({ id, kind, ring, line: pier.line, widthM: width, topY, bottomY, seaY: sea }),
    );
  });
  return plans;
}

/** Distance from (x, z) to the outline of a ring, metres. */
export function distanceToRing(ring: readonly Vec2[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const ax = ring[j][0];
    const az = ring[j][1];
    const dx = ring[i][0] - ax;
    const dz = ring[i][1] - az;
    const lengthSq = dx * dx + dz * dz;
    const along = lengthSq > 0 ? ((x - ax) * dx + (z - az) * dz) / lengthSq : 0;
    const t = Math.min(Math.max(along, 0), 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

function isRubble(plan: PierPlan): boolean {
  return plan.kind === 'breakwater' || plan.kind === 'groyne';
}

/**
 * Height of the walkable surface of a structure at a point inside its outline. Decks are flat
 * and climb with ground that is higher; rubble slopes up from its foot and is rough.
 */
export function pierSurfaceHeight(
  plan: PierPlan,
  groundAt: GroundSampler,
  x: number,
  z: number,
): number {
  if (plan.kind === 'pontoon') return plan.topY;
  if (!isRubble(plan)) {
    let ground = groundAt(x, z);
    const reach = 4;
    ground = Math.max(
      ground,
      groundAt(x - reach, z),
      groundAt(x + reach, z),
      groundAt(x, z - reach),
      groundAt(x, z + reach),
    );
    return Math.max(plan.topY, ground + PIER.drapeLiftM);
  }
  const edge = distanceToRing(plan.ring, x, z);
  const t = Math.min(edge / PIER.rubbleSlopeM, 1);
  const rise = t * t * (3 - 2 * t);
  const relief =
    (valueNoise2(x * 0.42, z * 0.42, 71) - 0.5) * 2 * PIER.rubbleReliefM * (0.25 + 0.75 * rise);
  const profile = plan.bottomY + (plan.topY - plan.bottomY) * rise + relief;
  return Math.max(profile, groundAt(x, z) + 0.15 + Math.max(relief, 0) * 0.6);
}

/** A ring cut into triangles on a square grid. */
export interface Tessellation {
  /** Vertex positions as [x, z]. */
  points: Vec2[];
  /** Triangle vertex indices, facing up (three winding). */
  triangles: number[];
  /** Outline edges as vertex index pairs (a, b); the inside is towards (b - a) x up. */
  boundary: number[];
}

/** Sutherland-Hodgman: the part of a polygon on one side of an axis-aligned line. */
function clipToHalfPlane(
  polygon: readonly Vec2[],
  axis: 0 | 1,
  value: number,
  keepAbove: boolean,
): Vec2[] {
  const out: Vec2[] = [];
  const inside = (point: Vec2): boolean =>
    keepAbove ? point[axis] >= value : point[axis] <= value;
  for (let i = 0; i < polygon.length; i += 1) {
    const current = polygon[i];
    const previous = polygon[(i + polygon.length - 1) % polygon.length];
    const currentIn = inside(current);
    if (currentIn !== inside(previous)) {
      const t = (value - previous[axis]) / (current[axis] - previous[axis]);
      const other = previous[1 - axis] + (current[1 - axis] - previous[1 - axis]) * t;
      out.push(axis === 0 ? [value, other] : [other, value]);
    }
    if (currentIn) out.push(current);
  }
  return out;
}

/**
 * Cut a ring into triangles along a square grid of cellM metres, so that no triangle is
 * larger than a cell. Vertices on shared cell edges are welded, the mesh has no gaps.
 */
export function tessellateRing(ring: readonly Vec2[], cellM: number): Tessellation {
  const points: Vec2[] = [];
  const lookup = new Map<string, number>();
  const indexOf = (point: Vec2): number => {
    const key = `${Math.round(point[0] * 1000)}:${Math.round(point[1] * 1000)}`;
    let index = lookup.get(key);
    if (index === undefined) {
      index = points.length;
      points.push([point[0], point[1]]);
      lookup.set(key, index);
    }
    return index;
  };
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of ring) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const subject: Vec2[] = ring.map(([x, z]) => [x, z]);
  const triangles: number[] = [];
  const firstCol = Math.floor(minX / cellM);
  const firstRow = Math.floor(minZ / cellM);
  for (let col = firstCol; col * cellM < maxX; col += 1) {
    const strip = clipToHalfPlane(
      clipToHalfPlane(subject, 0, col * cellM, true),
      0,
      (col + 1) * cellM,
      false,
    );
    if (strip.length < 3) continue;
    for (let row = firstRow; row * cellM < maxZ; row += 1) {
      const cell = clipToHalfPlane(
        clipToHalfPlane(strip, 1, row * cellM, true),
        1,
        (row + 1) * cellM,
        false,
      );
      const ids: number[] = [];
      for (const point of cell) {
        const id = indexOf(point);
        if (ids[ids.length - 1] !== id) ids.push(id);
      }
      if (ids.length > 1 && ids[0] === ids[ids.length - 1]) ids.pop();
      if (ids.length < 3) continue;
      const contour = ids.map((id) => new Vector2(points[id][0], points[id][1]));
      for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) {
        triangles.push(ids[a], ids[b], ids[c]);
      }
    }
  }

  const up: number[] = [];
  for (let t = 0; t < triangles.length; t += 3) {
    const [ax, az] = points[triangles[t]];
    const [bx, bz] = points[triangles[t + 1]];
    const [cx, cz] = points[triangles[t + 2]];
    const normalY = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (Math.abs(normalY) < 1e-5) continue;
    if (normalY > 0) up.push(triangles[t], triangles[t + 1], triangles[t + 2]);
    else up.push(triangles[t], triangles[t + 2], triangles[t + 1]);
  }

  const seen = new Map<string, number>();
  for (let t = 0; t < up.length; t += 3) {
    for (let e = 0; e < 3; e += 1) {
      const a = up[t + e];
      const b = up[t + ((e + 1) % 3)];
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  }
  const boundary: number[] = [];
  for (let t = 0; t < up.length; t += 3) {
    for (let e = 0; e < 3; e += 1) {
      const a = up[t + e];
      const b = up[t + ((e + 1) % 3)];
      if (seen.get(a < b ? `${a}:${b}` : `${b}:${a}`) === 1) boundary.push(a, b);
    }
  }
  return { points, triangles: up, boundary };
}

/** Top surface and outline of one structure; render mesh and collider are both made of it. */
export interface PierSolid {
  plan: PierPlan;
  /** Top vertices, xyz. */
  vertices: Float32Array;
  /** Triangles of the top surface. */
  topIndices: Uint32Array;
  /** Outline edges as pairs (a, b) of top vertex indices; the inside is towards (b - a) x up. */
  boundary: Uint32Array;
  /** Height the side below each outline edge reaches down to, per edge. */
  edgeBottom: Float32Array;
}

/** Build the solid of one plan on the given ground. */
export function buildPierSolid(plan: PierPlan, groundAt: GroundSampler): PierSolid {
  const cell = isRubble(plan) ? PIER.rubbleCellM : PIER.deckCellM;
  const mesh = tessellateRing(plan.ring, cell);
  const vertices = new Float32Array(mesh.points.length * 3);
  mesh.points.forEach(([x, z], i) => {
    vertices[i * 3] = x;
    vertices[i * 3 + 1] = pierSurfaceHeight(plan, groundAt, x, z);
    vertices[i * 3 + 2] = z;
  });
  const edges = mesh.boundary.length / 2;
  const edgeBottom = new Float32Array(edges);
  for (let e = 0; e < edges; e += 1) {
    const [ax, az] = mesh.points[mesh.boundary[e * 2]];
    const [bx, bz] = mesh.points[mesh.boundary[e * 2 + 1]];
    const ground = Math.min(groundAt(ax, az), groundAt(bx, bz));
    const floating = plan.kind === 'pontoon';
    edgeBottom[e] = floating ? plan.bottomY : Math.min(plan.bottomY, ground - 0.5);
  }
  return {
    plan,
    vertices,
    topIndices: Uint32Array.from(mesh.triangles),
    boundary: Uint32Array.from(mesh.boundary),
    edgeBottom,
  };
}

/** Triangle mesh for physics. */
export interface PierCollider {
  /** "pier-" plus the index into features.piers. */
  key: string;
  vertices: Float32Array;
  indices: Uint32Array;
}

/** Collider of a solid: its top surface and its sides, exactly as rendered. */
export function pierColliderFromSolid(solid: PierSolid): PierCollider {
  const topCount = solid.vertices.length / 3;
  const edges = solid.boundary.length / 2;
  const vertices = new Float32Array((topCount + edges * 2) * 3);
  vertices.set(solid.vertices);
  const indices = new Uint32Array(solid.topIndices.length + edges * 6);
  indices.set(solid.topIndices);
  let cursor = solid.topIndices.length;
  for (let e = 0; e < edges; e += 1) {
    const a = solid.boundary[e * 2];
    const b = solid.boundary[e * 2 + 1];
    const lowA = topCount + e * 2;
    const lowB = lowA + 1;
    for (const [low, top] of [
      [lowA, a],
      [lowB, b],
    ]) {
      vertices[low * 3] = solid.vertices[top * 3];
      vertices[low * 3 + 1] = Math.min(solid.edgeBottom[e], solid.vertices[top * 3 + 1] - 0.05);
      vertices[low * 3 + 2] = solid.vertices[top * 3 + 2];
    }
    indices.set([a, lowA, b, b, lowA, lowB], cursor);
    cursor += 6;
  }
  return { key: `pier-${solid.plan.id}`, vertices, indices };
}

/** Plans of a loaded world. */
export function planWorldPiers(
  data: WorldData,
  grid: HeightGrid = gridFromWorld(data),
): PierPlan[] {
  return planPiers(data.features.piers, grid);
}

/** Colliders of all piers of a world, one triangle mesh per structure. */
export function buildPierColliders(
  data: WorldData,
  grid: HeightGrid = gridFromWorld(data),
): PierCollider[] {
  const groundAt: GroundSampler = (x, z) => heightAt(grid, x, z);
  return planWorldPiers(data, grid).map((plan) =>
    pierColliderFromSolid(buildPierSolid(plan, groundAt)),
  );
}

/** Lookup of the structures over a point. */
export interface PierIndex {
  /** The plans the index was built from. */
  readonly plans: readonly PierPlan[];
  /** Structure whose outline contains (x, z), or null. */
  planAt(x: number, z: number): PierPlan | null;
  /** True if (x, z) is on a structure: such points are walkable even over water. */
  contains(x: number, z: number): boolean;
  /** Height of the walkable surface at (x, z), or null outside all structures. */
  surfaceAt(x: number, z: number): number | null;
}

/** Index plans in square buckets of cellM metres. */
export function createPierIndex(
  plans: readonly PierPlan[],
  groundAt: GroundSampler,
  cellM = 32,
): PierIndex {
  const buckets = new Map<string, PierPlan[]>();
  for (const plan of plans) {
    for (let cx = Math.floor(plan.minX / cellM); cx <= Math.floor(plan.maxX / cellM); cx += 1) {
      for (let cz = Math.floor(plan.minZ / cellM); cz <= Math.floor(plan.maxZ / cellM); cz += 1) {
        const key = `${cx}:${cz}`;
        const bucket = buckets.get(key);
        if (bucket) bucket.push(plan);
        else buckets.set(key, [plan]);
      }
    }
  }
  function planAt(x: number, z: number): PierPlan | null {
    const bucket = buckets.get(`${Math.floor(x / cellM)}:${Math.floor(z / cellM)}`);
    if (!bucket) return null;
    let best: PierPlan | null = null;
    for (const plan of bucket) {
      if (x < plan.minX || x > plan.maxX || z < plan.minZ || z > plan.maxZ) continue;
      if (!pointInRing(plan.ring, x, z)) continue;
      if (!best || plan.topY > best.topY) best = plan;
    }
    return best;
  }
  return {
    plans,
    planAt,
    contains: (x, z) => planAt(x, z) !== null,
    surfaceAt(x, z) {
      const plan = planAt(x, z);
      return plan ? pierSurfaceHeight(plan, groundAt, x, z) : null;
    },
  };
}

/** Plain arrays of one textured, coloured mesh. */
export interface PierArrays {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

class Builder {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly colors: number[] = [];
  readonly indices: number[] = [];

  vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    shade: number,
    tint: readonly [number, number, number] = [1, 1, 1],
  ): number {
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.uvs.push(u, v);
    this.colors.push(tint[0] * shade, tint[1] * shade, tint[2] * shade);
    return this.positions.length / 3 - 1;
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, c, b, d);
  }

  arrays(): PierArrays {
    return {
      positions: Float32Array.from(this.positions),
      normals: Float32Array.from(this.normals),
      uvs: Float32Array.from(this.uvs),
      colors: Float32Array.from(this.colors),
      indices: Uint32Array.from(this.indices),
    };
  }
}

/** World size of one texture tile per material, metres. */
export type PierTileSizes = Record<PierMaterial, number>;

const WET: readonly [number, number, number] = [0.5, 0.56, 0.47];
const DRY: readonly [number, number, number] = [1, 1, 1];
const TIDE_BAND_M = 0.55;

function addTop(builder: Builder, solid: PierSolid, tile: number, relief: boolean): void {
  const count = solid.vertices.length / 3;
  const normals = new Float32Array(count * 3);
  const v = solid.vertices;
  for (let t = 0; t < solid.topIndices.length; t += 3) {
    const a = solid.topIndices[t] * 3;
    const b = solid.topIndices[t + 1] * 3;
    const c = solid.topIndices[t + 2] * 3;
    const ux = v[b] - v[a];
    const uy = v[b + 1] - v[a + 1];
    const uz = v[b + 2] - v[a + 2];
    const wx = v[c] - v[a];
    const wy = v[c + 1] - v[a + 1];
    const wz = v[c + 2] - v[a + 2];
    const nx = uy * wz - uz * wy;
    const ny = uz * wx - ux * wz;
    const nz = ux * wy - uy * wx;
    for (const o of [a, b, c]) {
      normals[o] += nx;
      normals[o + 1] += ny;
      normals[o + 2] += nz;
    }
  }
  const base = builder.positions.length / 3;
  const sea = solid.plan.seaY;
  for (let i = 0; i < count; i += 1) {
    const o = i * 3;
    const length = Math.hypot(normals[o], normals[o + 1], normals[o + 2]) || 1;
    const stain = 0.86 + 0.14 * valueNoise2(v[o] * 0.11, v[o + 2] * 0.11, 5);
    let tint: readonly [number, number, number] = [1, 1, 1];
    let shade = stain;
    if (relief) {
      const wet = 1 - Math.min(Math.max((v[o + 1] - sea - 0.3) / 1.1, 0), 1);
      tint = [1 - 0.3 * wet, 1 - 0.24 * wet, 1 - 0.3 * wet];
      shade = (0.8 + 0.4 * valueNoise2(v[o] * 0.9, v[o + 2] * 0.9, 9)) * (1 - 0.35 * wet);
    }
    builder.vertex(
      v[o],
      v[o + 1],
      v[o + 2],
      normals[o] / length,
      normals[o + 1] / length,
      normals[o + 2] / length,
      v[o] / tile,
      v[o + 2] / tile,
      shade,
      tint,
    );
  }
  for (const index of solid.topIndices) builder.indices.push(base + index);
}

/** Whether the outline edge e stands clear of the ground, i.e. is a visible drop. */
function edgeIsClear(solid: PierSolid, e: number, groundAt: GroundSampler): boolean {
  const v = solid.vertices;
  const a = solid.boundary[e * 2] * 3;
  const b = solid.boundary[e * 2 + 1] * 3;
  return (
    groundAt(v[a], v[a + 2]) < v[a + 1] - 0.6 || groundAt(v[b], v[b + 2]) < v[b + 1] - 0.6
  );
}

function addSides(
  builder: Builder,
  solid: PierSolid,
  groundAt: GroundSampler,
  tile: number,
  kerb: number,
): void {
  const v = solid.vertices;
  const floating = solid.plan.kind === 'pontoon';
  const tide = solid.plan.seaY + TIDE_BAND_M;
  for (let e = 0; e < solid.boundary.length / 2; e += 1) {
    const a = solid.boundary[e * 2] * 3;
    const b = solid.boundary[e * 2 + 1] * 3;
    const dx = v[b] - v[a];
    const dz = v[b + 2] - v[a + 2];
    const length = Math.hypot(dx, dz);
    if (length < 1e-4) continue;
    const clear = edgeIsClear(solid, e, groundAt);
    if (!clear && !floating) continue;
    /** Outward normal: the inside is towards (b - a) x up. */
    const nx = -dz / length;
    const nz = dx / length;
    const u0 = (v[a] * dx + v[a + 2] * dz) / length / tile;
    const u1 = u0 + length / tile;
    const bottom = solid.edgeBottom[e];
    const topA = v[a + 1] + kerb;
    const topB = v[b + 1] + kerb;
    const banded = !floating && Math.min(topA, topB) > tide + 0.3 && bottom < tide;
    /** Each band: heights of its upper and lower edge at a and b, shade and wetness. */
    const bands: [number, number, number, number, number, number, boolean, boolean][] = banded
      ? [
          [topA, topB, tide, tide, 0.95, 0.82, false, false],
          [tide, tide, bottom, bottom, 0.6, 0.45, true, true],
        ]
      : [[topA, topB, bottom, bottom, 0.92, floating ? 0.6 : 0.5, false, !floating]];
    for (const [hiA, hiB, loA, loB, hiShade, loShade, hiWet, loWet] of bands) {
      const yA = Math.min(loA, hiA - 0.05);
      const yB = Math.min(loB, hiB - 0.05);
      const hiTint = hiWet ? WET : DRY;
      const loTint = loWet ? WET : DRY;
      const i0 = builder.vertex(v[a], hiA, v[a + 2], nx, 0, nz, u0, hiA / tile, hiShade, hiTint);
      const i1 = builder.vertex(v[b], hiB, v[b + 2], nx, 0, nz, u1, hiB / tile, hiShade, hiTint);
      const i2 = builder.vertex(v[a], yA, v[a + 2], nx, 0, nz, u0, yA / tile, loShade, loTint);
      const i3 = builder.vertex(v[b], yB, v[b + 2], nx, 0, nz, u1, yB / tile, loShade, loTint);
      builder.quad(i0, i2, i1, i3);
    }
  }
}

/** Raised kerb along deck edges that stand clear of the ground. */
function addKerb(builder: Builder, solid: PierSolid, groundAt: GroundSampler, tile: number): void {
  const v = solid.vertices;
  const h = PIER.kerbHeightM;
  const w = PIER.kerbWidthM;
  for (let e = 0; e < solid.boundary.length / 2; e += 1) {
    const a = solid.boundary[e * 2] * 3;
    const b = solid.boundary[e * 2 + 1] * 3;
    if (!edgeIsClear(solid, e, groundAt)) continue;
    const dx = v[b] - v[a];
    const dz = v[b + 2] - v[a + 2];
    const length = Math.hypot(dx, dz);
    if (length < 1e-4) continue;
    /** Unit vector pointing into the deck. */
    const ix = (dz / length) * w;
    const iz = (-dx / length) * w;
    const along = (v[a] * dx + v[a + 2] * dz) / length;
    const u0 = along / tile;
    const u1 = (along + length) / tile;
    const yA = v[a + 1] + h;
    const yB = v[b + 1] + h;
    const t0 = builder.vertex(v[a], yA, v[a + 2], 0, 1, 0, u0, 0, 1.05);
    const t1 = builder.vertex(v[b], yB, v[b + 2], 0, 1, 0, u1, 0, 1.05);
    const t2 = builder.vertex(v[a] + ix, yA, v[a + 2] + iz, 0, 1, 0, u0, w / tile, 1.05);
    const t3 = builder.vertex(v[b] + ix, yB, v[b + 2] + iz, 0, 1, 0, u1, w / tile, 1.05);
    builder.quad(t0, t1, t2, t3);
    const nx = ix / w;
    const nz = iz / w;
    const f0 = builder.vertex(v[a] + ix, yA, v[a + 2] + iz, nx, 0, nz, u0, 0, 0.9);
    const f1 = builder.vertex(v[b] + ix, yB, v[b + 2] + iz, nx, 0, nz, u1, 0, 0.9);
    const f2 = builder.vertex(v[a] + ix, yA - h, v[a + 2] + iz, nx, 0, nz, u0, h / tile, 0.8);
    const f3 = builder.vertex(v[b] + ix, yB - h, v[b + 2] + iz, nx, 0, nz, u1, h / tile, 0.8);
    builder.quad(f0, f1, f2, f3);
  }
}

/** Render meshes of a set of solids, one per material; empty groups are left out. */
export function buildPierMeshes(
  solids: readonly PierSolid[],
  groundAt: GroundSampler,
  tiles: PierTileSizes,
): Partial<Record<PierMaterial, PierArrays>> {
  const builders: Record<PierMaterial, Builder> = {
    concrete: new Builder(),
    wall: new Builder(),
    wood: new Builder(),
    rock: new Builder(),
  };
  for (const solid of solids) {
    const kind = solid.plan.kind;
    if (kind === 'pontoon') {
      addTop(builders.wood, solid, tiles.wood, false);
      addSides(builders.wood, solid, groundAt, tiles.wood, 0);
    } else if (kind === 'breakwater' || kind === 'groyne') {
      addTop(builders.rock, solid, tiles.rock, true);
    } else {
      addTop(builders.concrete, solid, tiles.concrete, false);
      addSides(builders.wall, solid, groundAt, tiles.wall, PIER.kerbHeightM);
      addKerb(builders.concrete, solid, groundAt, tiles.concrete);
    }
  }
  const out: Partial<Record<PierMaterial, PierArrays>> = {};
  for (const material of Object.keys(builders) as PierMaterial[]) {
    if (builders[material].indices.length > 0) out[material] = builders[material].arrays();
  }
  return out;
}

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

/**
 * Waterline of the terrain as line pieces, exactly where the terrain mesh crosses the given
 * level: every grid cell is cut along its two triangles (north-east to south-west diagonal).
 */
export function traceShoreline(grid: HeightGrid, level: number): ShoreSegment[] {
  const segments: ShoreSegment[] = [];
  const x0 = -grid.sizeX / 2;
  const z0 = -grid.sizeZ / 2;
  const cut = (corners: readonly (readonly [number, number, number])[]): void => {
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
    if (crossings.length !== 2 || land === 0) return;
    const [[ax, az], [bx, bz]] = crossings;
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 0.05) return;
    let nx = -(bz - az) / length;
    let nz = (bx - ax) / length;
    if ((landX / land - ax) * nx + (landZ / land - az) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    segments.push({ ax, az, bx, bz, landX: nx, landZ: nz });
  };
  for (let row = 0; row < grid.rows - 1; row += 1) {
    for (let col = 0; col < grid.cols - 1; col += 1) {
      const base = row * grid.cols + col;
      const h00 = grid.heights[base];
      const h10 = grid.heights[base + 1];
      const h01 = grid.heights[base + grid.cols];
      const h11 = grid.heights[base + grid.cols + 1];
      const low = Math.min(h00, h10, h01, h11);
      const high = Math.max(h00, h10, h01, h11);
      if (low > level || high <= level) continue;
      const x = x0 + col * grid.cellX;
      const z = z0 + row * grid.cellZ;
      const p00 = [x, z, h00] as const;
      const p10 = [x + grid.cellX, z, h10] as const;
      const p01 = [x, z + grid.cellZ, h01] as const;
      const p11 = [x + grid.cellX, z + grid.cellZ, h11] as const;
      cut([p00, p10, p01]);
      cut([p11, p01, p10]);
    }
  }
  return segments;
}

/** Shape of the sea wall along a town waterfront, metres. */
export const SEA_WALL = { topM: 1.25, footM: -1.3, thicknessM: 0.8, setbackM: 0.15 } as const;

/**
 * Sea wall along shoreline pieces: a masonry face rising out of the water with a flat coping,
 * standing on the waterline of the terrain. The shore lock ends at the same line, so the wall
 * needs no collider.
 */
export function buildSeaWall(
  segments: readonly ShoreSegment[],
  groundAt: GroundSampler,
  seaY: number,
  tile: number,
): PierArrays {
  const builder = new Builder();
  const top = seaY + SEA_WALL.topM;
  const foot = seaY + SEA_WALL.footM;
  const tide = seaY + TIDE_BAND_M;
  for (const s of segments) {
    const dx = s.bx - s.ax;
    const dz = s.bz - s.az;
    const length = Math.hypot(dx, dz);
    const u0 = (s.ax * dx + s.az * dz) / length / tile;
    const u1 = u0 + length / tile;
    const fx = -s.landX;
    const fz = -s.landZ;
    /** Front face a little seaward of the waterline, back face on the land. */
    const frontA: [number, number] = [s.ax + fx * SEA_WALL.setbackM, s.az + fz * SEA_WALL.setbackM];
    const frontB: [number, number] = [s.bx + fx * SEA_WALL.setbackM, s.bz + fz * SEA_WALL.setbackM];
    const back = SEA_WALL.thicknessM - SEA_WALL.setbackM;
    const backA: [number, number] = [s.ax - fx * back, s.az - fz * back];
    const backB: [number, number] = [s.bx - fx * back, s.bz - fz * back];
    /** Winding: seen from the sea, a is on the right when (b - a) x up points to the land. */
    const flip = dx * s.landZ - dz * s.landX > 0;
    const quad = (i0: number, i1: number, i2: number, i3: number): void => {
      if (flip) builder.indices.push(i0, i1, i2, i1, i3, i2);
      else builder.indices.push(i0, i2, i1, i1, i2, i3);
    };
    for (const [hi, lo, hiShade, loShade, wet] of [
      [top, tide, 0.9, 0.8, false],
      [tide, foot, 0.6, 0.45, true],
    ] as const) {
      const tint = wet ? WET : DRY;
      const i0 = builder.vertex(frontA[0], hi, frontA[1], fx, 0, fz, u0, hi / tile, hiShade, tint);
      const i1 = builder.vertex(frontB[0], hi, frontB[1], fx, 0, fz, u1, hi / tile, hiShade, tint);
      const i2 = builder.vertex(frontA[0], lo, frontA[1], fx, 0, fz, u0, lo / tile, loShade, tint);
      const i3 = builder.vertex(frontB[0], lo, frontB[1], fx, 0, fz, u1, lo / tile, loShade, tint);
      quad(i0, i1, i2, i3);
    }
    const t0 = builder.vertex(frontA[0], top, frontA[1], 0, 1, 0, u0, 0, 1.05);
    const t1 = builder.vertex(frontB[0], top, frontB[1], 0, 1, 0, u1, 0, 1.05);
    const t2 = builder.vertex(backA[0], top, backA[1], 0, 1, 0, u0, 0.3, 1.05);
    const t3 = builder.vertex(backB[0], top, backB[1], 0, 1, 0, u1, 0.3, 1.05);
    quad(t1, t0, t3, t2);
    const lowA = Math.min(groundAt(backA[0], backA[1]), top) - 0.3;
    const lowB = Math.min(groundAt(backB[0], backB[1]), top) - 0.3;
    const b0 = builder.vertex(backA[0], top, backA[1], -fx, 0, -fz, u0, top / tile, 0.85);
    const b1 = builder.vertex(backB[0], top, backB[1], -fx, 0, -fz, u1, top / tile, 0.85);
    const b2 = builder.vertex(backA[0], lowA, backA[1], -fx, 0, -fz, u0, lowA / tile, 0.75);
    const b3 = builder.vertex(backB[0], lowB, backB[1], -fx, 0, -fz, u1, lowB / tile, 0.75);
    quad(b1, b0, b3, b2);
  }
  return builder.arrays();
}

/** Strip of water around the standing edges of structures, for the foam that laps at them. */
export interface FoamSkirt {
  positions: Float32Array;
  /** 0 at the structure, 1 at the outer edge of the strip. */
  fade: Float32Array;
  /** Share of the open sea swell at each vertex, from swellAt. */
  swell: Float32Array;
  indices: Uint32Array;
}

/** Build the foam strip around all decks, jetties and pontoons that stand in water. */
export function buildFoamSkirt(
  solids: readonly PierSolid[],
  groundAt: GroundSampler,
  swellAt: (x: number, z: number) => number,
  widthM: number,
): FoamSkirt {
  const positions: number[] = [];
  const fade: number[] = [];
  const swell: number[] = [];
  const indices: number[] = [];
  for (const solid of solids) {
    if (isRubble(solid.plan)) continue;
    const v = solid.vertices;
    const y = solid.plan.seaY + 0.05;
    for (let e = 0; e < solid.boundary.length / 2; e += 1) {
      const a = solid.boundary[e * 2] * 3;
      const b = solid.boundary[e * 2 + 1] * 3;
      const dx = v[b] - v[a];
      const dz = v[b + 2] - v[a + 2];
      const length = Math.hypot(dx, dz);
      if (length < 0.2) continue;
      const nx = (-dz / length) * widthM;
      const nz = (dx / length) * widthM;
      const midX = (v[a] + v[b]) / 2 + nx * 0.5;
      const midZ = (v[a + 2] + v[b + 2]) / 2 + nz * 0.5;
      if (groundAt(midX, midZ) > solid.plan.seaY - 0.4) continue;
      const base = positions.length / 3;
      for (const [x, z, f] of [
        [v[a], v[a + 2], 0],
        [v[b], v[b + 2], 0],
        [v[a] + nx, v[a + 2] + nz, 1],
        [v[b] + nx, v[b + 2] + nz, 1],
      ]) {
        positions.push(x, y, z);
        fade.push(f);
        swell.push(swellAt(x, z));
      }
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  return {
    positions: Float32Array.from(positions),
    fade: Float32Array.from(fade),
    swell: Float32Array.from(swell),
    indices: Uint32Array.from(indices),
  };
}
