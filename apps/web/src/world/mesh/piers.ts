/**
 * Harbour structures from features.piers: quay decks, jetties, floating pontoons with their
 * gangways and rubble breakwaters. Pure geometry: plans, solids (shared by render mesh and
 * collider) and a lookup that tells the shore lock which points over water can be walked on.
 */
import { ShapeUtils, Vector2 } from 'three';
import { valueNoise2 } from '../../util/random';
import { pointInRing } from '../footprints';
import type { FeaturePier, Vec2, WorldData } from '../format';
import { gridFromWorld, heightAt, isWalkable, type HeightGrid } from '../heightfield';
import { cleanRing, type GroundSampler } from './buildings';
import {
  buildQuays,
  planQuayCaps,
  QUAY,
  quayCollider,
  type QuayBerth,
  type QuaySite,
  triangleCorners,
} from './quay';

export { traceShoreline, type ShoreSegment } from './quay';

/** A pier entry; kind is the OSM man_made value when the loader passes it through. */
export type PierInput = FeaturePier & { kind?: string };

/** What a structure is built as; gangways lead from a quay down to a pontoon. */
export type PierKind = 'deck' | 'jetty' | 'pontoon' | 'gangway' | 'breakwater' | 'groyne';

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
  /** Gangways: height of the walkable surface at every vertex of line, metres. */
  lineHeights?: number[];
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
  deckTopM: QUAY.harbourTopM,
  /** Lowest flat level of a deck, and the most it may stand above walkable ground beside it. */
  deckTopMinM: 0.6,
  deckStepM: 0.3,
  /** Spacing of the ground samples around a deck that set its level. */
  deckSampleM: 3,
  jettyTopM: QUAY.harbourTopM,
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
  /**
   * A breakwater over land at least this high above the water is the paved crown of a mole:
   * flat, walkable concrete just above the ground, no rubble.
   */
  crownLandM: 1.5,
  /** The crown lies this far above the ground: under decks (drapeLiftM), over quay caps. */
  crownLiftM: 0.04,
  /** Land higher than this above the water is town, not a mole crown, metres. */
  crownMaxM: 3,
  /** The crown paving reaches this far from a breakwater over the mole plateau, metres. */
  crownReachM: 30,
  /**
   * Quay walls within this distance outside a breakwater are left out where water lies
   * outside: the breakwater's rubble and armour slope meet the sea there, not a wall.
   */
  rubbleQuayClearM: 3,
  /** Decks keep this much above ground that is higher than their flat level. */
  drapeLiftM: 0.08,
  /** Lines shorter than this with both ends on land span a channel: fixed jetties, not pontoons. */
  bridgeMaxLengthM: 25,
  /** Jetties overlap the land by this much at each end; shorter spans over water are dropped. */
  jettyLandOverlapM: 2,
  jettyMinWaterM: 2,
  gangwayWidthM: 1.4,
  /** Steepest gangway, rise over run. */
  gangwayGrade: 0.3,
  /** Plate thickness above the quay and the pontoon. */
  gangwayPlateM: 0.04,
  /** Gangways reach this far onto walkable land behind the waterline, metres. */
  gangwayLandingM: 1,
  /** Farthest a gangway may reach inland to find walkable land, metres. */
  gangwayMaxLandingM: 14,
  wallBottomM: -2.6,
  kerbHeightM: 0.28,
  kerbWidthM: 0.4,
  /** Grid the decks and the rubble are cut on. */
  deckCellM: 6,
  rubbleCellM: 2.6,
  /** Coarser rubble grid of the distant level of detail; render only, never collided. */
  rubbleFarCellM: 6.5,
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

/** Walkable ground at (x, z): the terrain, or the quay cap that covers it. */
export type WalkableGround = (x: number, z: number) => number;

/**
 * Flat level of a deck: deckTopM above the water, but never more than one step above the
 * walkable ground beside it, so that walkers step onto it from every side they can reach.
 */
function deckLevel(grid: HeightGrid, ring: readonly Vec2[], groundAt: WalkableGround): number {
  let lowest = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-6) continue;
    const steps = Math.max(Math.ceil(length / PIER.deckSampleM), 1);
    for (let s = 0; s < steps; s += 1) {
      const t = (s + 0.5) / steps;
      for (const side of [-1, 1]) {
        const x = ax + (bx - ax) * t + ((bz - az) / length) * side;
        const z = az + (bz - az) * t - ((bx - ax) / length) * side;
        if (pointInRing(ring, x, z) || !isWalkable(grid, x, z)) continue;
        lowest = Math.min(lowest, groundAt(x, z));
      }
    }
  }
  const step = lowest - grid.seaLevel + PIER.deckStepM;
  return grid.seaLevel + Math.max(Math.min(step, PIER.deckTopM), PIER.deckTopMinM);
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
          topY: grid.seaLevel + PIER.deckTopM,
          bottomY: sea + PIER.wallBottomM,
          seaY: sea,
        }),
      );
      return;
    }
    if (!pier.line) return;
    const length = lineLength(pier.line);
    const given = pier.width_m ?? 4;
    const first = pier.line[0];
    const last = pier.line[pier.line.length - 1];
    const bridging =
      length < PIER.bridgeMaxLengthM &&
      heightAt(grid, first[0], first[1]) > sea + QUAY.waterlineM &&
      heightAt(grid, last[0], last[1]) > sea + QUAY.waterlineM;
    const floating = !rubble && !bridging && given <= 5 && seaShare(grid, pier.line) >= 0.5;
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
    const line = kind === 'jetty' ? trimToWater(grid, pier.line) : pier.line;
    if (!line) return;
    const ring = bufferLine(line, width);
    if (!ring) return;
    plans.push(withBounds({ id, kind, ring, line, widthM: width, topY, bottomY, seaY: sea }));
  });
  const caps = planQuayCaps(quaySiteOf(plans, grid));
  const walkableAt: WalkableGround = (x, z) =>
    Math.max(heightAt(grid, x, z), caps.capAt(x, z) ?? -Infinity);
  const levelled = plans.map((plan) =>
    plan.kind === 'deck' || plan.kind === 'jetty'
      ? { ...plan, topY: deckLevel(grid, plan.ring, walkableAt) }
      : plan,
  );
  return [...levelled, ...planGangways(levelled, grid, walkableAt)];
}

/** Point at arc length s along a polyline. */
function pointAlong(line: readonly Vec2[], s: number): Vec2 {
  let rest = Math.max(s, 0);
  for (let i = 1; i < line.length; i += 1) {
    const [ax, az] = line[i - 1];
    const [bx, bz] = line[i];
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-9) continue;
    if (rest <= length || i === line.length - 1) {
      const t = Math.min(rest / length, 1);
      return [ax + (bx - ax) * t, az + (bz - az) * t];
    }
    rest -= length;
  }
  return [line[line.length - 1][0], line[line.length - 1][1]];
}

/** Part of a polyline between the arc lengths s0 < s1, with its inner vertices. */
export function sliceLine(line: readonly Vec2[], s0: number, s1: number): Vec2[] {
  const out: Vec2[] = [pointAlong(line, s0)];
  let travelled = 0;
  for (let i = 1; i < line.length - 1; i += 1) {
    travelled += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    if (travelled > s0 + 1e-6 && travelled < s1 - 1e-6) out.push([line[i][0], line[i][1]]);
  }
  out.push(pointAlong(line, s1));
  return out;
}

/** Arc lengths along a line every stepM metres, with the ground height there. */
function groundProfile(grid: HeightGrid, line: readonly Vec2[], stepM: number): Vec2[] {
  const length = lineLength(line);
  const out: Vec2[] = [];
  for (let s = 0; s < length + stepM; s += stepM) {
    const along = Math.min(s, length);
    const [x, z] = pointAlong(line, along);
    out.push([along, heightAt(grid, x, z)]);
  }
  return out;
}

/** Cut a jetty to its span over water plus a short overlap onto land; null if it stays dry. */
export function trimToWater(grid: HeightGrid, line: readonly Vec2[]): Vec2[] | null {
  const wet = groundProfile(grid, line, 0.5).filter(([, h]) => h < grid.seaLevel);
  if (wet.length === 0) return null;
  const first = wet[0][0];
  const last = wet[wet.length - 1][0];
  if (last - first < PIER.jettyMinWaterM) return null;
  return sliceLine(
    line,
    Math.max(first - PIER.jettyLandOverlapM, 0),
    Math.min(last + PIER.jettyLandOverlapM, lineLength(line)),
  );
}

/** Arc length of the point on a polyline nearest to (x, z). */
function projectOnLine(line: readonly Vec2[], x: number, z: number): number {
  let best = Infinity;
  let bestS = 0;
  let travelled = 0;
  for (let i = 1; i < line.length; i += 1) {
    const [ax, az] = line[i - 1];
    const dx = line[i][0] - ax;
    const dz = line[i][1] - az;
    const length = Math.hypot(dx, dz);
    const along = length > 0 ? ((x - ax) * dx + (z - az) * dz) / (length * length) : 0;
    const t = Math.min(Math.max(along, 0), 1);
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) {
      best = d;
      bestS = travelled + t * length;
    }
    travelled += length;
  }
  return bestS;
}

/**
 * Gangways from the quay down to every pontoon whose end lies against the land: a level
 * landing from walkable ground to the waterline, then a ramp no steeper than gangwayGrade
 * onto the pontoon.
 */
function planGangways(
  plans: readonly PierPlan[],
  grid: HeightGrid,
  walkableAt: WalkableGround,
): PierPlan[] {
  const sea = grid.seaLevel;
  const waterline = sea + QUAY.waterlineM;
  const groundAt: GroundSampler = (x, z) => heightAt(grid, x, z);
  const solid = plans.filter((plan) => plan.kind === 'deck' || plan.kind === 'jetty');
  const landAt = (x: number, z: number): number => {
    for (const plan of solid) {
      if (x < plan.minX || x > plan.maxX || z < plan.minZ || z > plan.maxZ) continue;
      if (pointInRing(plan.ring, x, z)) return pierSurfaceHeight(plan, groundAt, x, z);
    }
    return walkableAt(x, z);
  };
  const out: PierPlan[] = [];
  for (const pontoon of plans) {
    if (pontoon.kind !== 'pontoon' || !pontoon.line) continue;
    for (const forward of [pontoon.line, [...pontoon.line].reverse()]) {
      /** The line runs on behind its root end, so a pontoon just off the quay is reached. */
      const reach = PIER.gangwayMaxLandingM;
      const [rx, rz] = forward[0];
      const toward = Math.hypot(forward[1][0] - rx, forward[1][1] - rz) || 1;
      const back: Vec2 = [
        rx - ((forward[1][0] - rx) / toward) * reach,
        rz - ((forward[1][1] - rz) / toward) * reach,
      ];
      const line: Vec2[] = [back, ...forward];
      const steps = groundProfile(grid, line, 0.5);
      if (steps[0][1] < waterline) continue;
      const wet = steps.findIndex(([, h]) => h < waterline);
      if (wet < 1) continue;
      const atWater = steps[wet - 1][0];
      let landing = atWater;
      while (landing > 0 && atWater - landing < PIER.gangwayMaxLandingM) {
        const [x, z] = pointAlong(line, landing);
        if (isWalkable(grid, x, z)) break;
        landing -= 0.5;
      }
      landing = Math.max(landing - PIER.gangwayLandingM, 0);
      const [ux, uz] = pointAlong(line, landing);
      const top = landAt(ux, uz) + PIER.gangwayPlateM;
      const low = pontoon.topY + PIER.gangwayPlateM;
      if (top - low < 0.3) continue;
      const run = (top - low) / PIER.gangwayGrade;
      const end = atWater + run;
      const finish = Math.max(end, reach + 1);
      if (finish + 1 > lineLength(line)) continue;
      const gangwayLine = [
        ...sliceLine(line, landing, atWater),
        ...sliceLine(line, atWater, end).slice(1),
        ...(finish > end + 0.05 ? sliceLine(line, end, finish).slice(1) : []),
      ];
      const lineHeights = gangwayLine.map(([x, z]) => {
        const along = projectOnLine(line, x, z);
        if (along <= atWater) return top;
        return along >= end ? low : top + ((low - top) * (along - atWater)) / run;
      });
      const ring = bufferLine(gangwayLine, PIER.gangwayWidthM);
      if (!ring) continue;
      out.push(
        withBounds({
          id: pontoon.id,
          kind: 'gangway',
          ring,
          line: gangwayLine,
          lineHeights,
          widthM: PIER.gangwayWidthM,
          topY: top,
          bottomY: low - 0.3,
          seaY: sea,
        }),
      );
    }
  }
  return out;
}

/** Surface height of a gangway at (x, z), from the heights at its line vertices. */
function gangwayHeight(plan: PierPlan, x: number, z: number): number {
  const line = plan.line;
  const heights = plan.lineHeights;
  if (!line || !heights || heights.length !== line.length) return plan.topY;
  const s = projectOnLine(line, x, z);
  let travelled = 0;
  for (let i = 1; i < line.length; i += 1) {
    const length = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    if (s <= travelled + length || i === line.length - 1) {
      const t = length > 0 ? Math.min(Math.max((s - travelled) / length, 0), 1) : 0;
      return heights[i - 1] + (heights[i] - heights[i - 1]) * t;
    }
    travelled += length;
  }
  return heights[heights.length - 1];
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

/** Whether (x, z) on a breakwater is its paved crown: land well above the water. */
export function isCrown(plan: PierPlan, groundAt: GroundSampler, x: number, z: number): boolean {
  return plan.kind === 'breakwater' && groundAt(x, z) >= plan.seaY + PIER.crownLandM;
}

/**
 * Height of the walkable surface of a structure at a point inside its outline. Decks are flat
 * and follow ground that is higher just above it; gangways slope along their line; rubble
 * slopes up from its foot and is rough, except on the paved crown of a mole (isCrown).
 */
export function pierSurfaceHeight(
  plan: PierPlan,
  groundAt: GroundSampler,
  x: number,
  z: number,
): number {
  if (plan.kind === 'pontoon') return plan.topY;
  if (plan.kind === 'gangway') return gangwayHeight(plan, x, z);
  if (!isRubble(plan)) return Math.max(plan.topY, groundAt(x, z) + PIER.drapeLiftM);
  if (isCrown(plan, groundAt, x, z)) return groundAt(x, z) + PIER.crownLiftM;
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
  return finishTessellation(points, triangles);
}

/** Keep the part of a polygon where f >= 0; f must be linear in (x, z). */
function clipPolygon(polygon: readonly Vec2[], f: (point: Vec2) => number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const current = polygon[i];
    const previous = polygon[(i + polygon.length - 1) % polygon.length];
    const fc = f(current);
    const fp = f(previous);
    if (fc >= 0 !== fp >= 0) {
      const t = fp / (fp - fc);
      out.push([
        previous[0] + (current[0] - previous[0]) * t,
        previous[1] + (current[1] - previous[1]) * t,
      ]);
    }
    if (fc >= 0) out.push(current);
  }
  return out;
}

/** Ground of one terrain triangle as a linear function of (x, z). */
function trianglePlane(corners: readonly (readonly number[])[]): ((p: Vec2) => number) | null {
  const [[ax, az, ah], [bx, bz, bh], [cx, cz, ch]] = corners;
  const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
  if (Math.abs(det) < 1e-9) return null;
  return ([x, z]) => {
    const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det;
    const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
    return ah + (bh - ah) * u + (ch - ah) * v;
  };
}

/** Cut a ring along the terrain triangles and the contour at splitY (exact deck draping). */
export function tessellateOnTerrain(
  ring: readonly Vec2[],
  grid: HeightGrid,
  splitY: number,
): Tessellation {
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
  const x0 = -grid.sizeX / 2;
  const z0 = -grid.sizeZ / 2;
  const col = (x: number): number =>
    Math.min(Math.max(Math.floor((x - x0) / grid.cellX), 0), grid.cols - 2);
  const row = (z: number): number =>
    Math.min(Math.max(Math.floor((z - z0) / grid.cellZ), 0), grid.rows - 2);
  const subject: Vec2[] = ring.map(([x, z]) => [x, z]);
  const triangles: number[] = [];
  const addPiece = (piece: readonly Vec2[]): void => {
    const ids: number[] = [];
    for (const point of piece) {
      const id = indexOf(point);
      if (ids[ids.length - 1] !== id) ids.push(id);
    }
    if (ids.length > 1 && ids[0] === ids[ids.length - 1]) ids.pop();
    if (ids.length < 3) return;
    const contour = ids.map((id) => new Vector2(points[id][0], points[id][1]));
    for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) {
      triangles.push(ids[a], ids[b], ids[c]);
    }
  };
  for (let r = row(minZ); r <= row(maxZ); r += 1) {
    for (let c = col(minX); c <= col(maxX); c += 1) {
      for (let k = 0; k < 2; k += 1) {
        const corners = triangleCorners(grid, (r * (grid.cols - 1) + c) * 2 + k);
        let piece: Vec2[] = subject;
        for (let e = 0; e < 3 && piece.length >= 3; e += 1) {
          const [ax, az] = corners[e];
          const [bx, bz] = corners[(e + 1) % 3];
          const [cx, cz] = corners[(e + 2) % 3];
          const side = Math.sign((bx - ax) * (cz - az) - (bz - az) * (cx - ax));
          const inside = ([x, z]: Vec2): number =>
            side * ((bx - ax) * (z - az) - (bz - az) * (x - ax));
          piece = clipPolygon(piece, inside);
        }
        const ground = trianglePlane(corners);
        if (piece.length < 3 || !ground) continue;
        addPiece(clipPolygon(piece, (point) => splitY - ground(point)));
        addPiece(clipPolygon(piece, (point) => ground(point) - splitY));
      }
    }
  }
  return finishTessellation(points, triangles);
}

/** Turn triangles to face up, drop slivers and find the outline edges. */
function finishTessellation(points: Vec2[], triangles: readonly number[]): Tessellation {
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

/**
 * Build the solid of one plan; with the grid, decks and jetties drape exactly on the ground.
 * far cuts rubble on a coarser grid for the distant level of detail (render only).
 */
export function buildPierSolid(
  plan: PierPlan,
  groundAt: GroundSampler,
  grid?: HeightGrid,
  far = false,
): PierSolid {
  const draped = plan.kind === 'deck' || plan.kind === 'jetty';
  const rubbleCell = far ? PIER.rubbleFarCellM : PIER.rubbleCellM;
  const cell = isRubble(plan) ? rubbleCell : PIER.deckCellM;
  const mesh =
    draped && grid
      ? tessellateOnTerrain(plan.ring, grid, plan.topY - PIER.drapeLiftM)
      : tessellateRing(plan.ring, cell);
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
    if (plan.kind === 'gangway') {
      const a = vertices[mesh.boundary[e * 2] * 3 + 1];
      const b = vertices[mesh.boundary[e * 2 + 1] * 3 + 1];
      edgeBottom[e] = Math.min(a, b) - 0.22;
      continue;
    }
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
  /** "pier-i" or "gangway-i" (i indexes features.piers), or "quay" for all quay walls. */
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
  const prefix = solid.plan.kind === 'gangway' ? 'gangway' : 'pier';
  return { key: `${prefix}-${solid.plan.id}`, vertices, indices };
}

/** Plans of planWorldPiers per world and grid: game, sea and shelter ask for the same. */
const WORLD_PIERS = new WeakMap<WorldData, { grid: HeightGrid; plans: PierPlan[] }>();

/** Plans of a loaded world. */
export function planWorldPiers(data: WorldData, grid?: HeightGrid): PierPlan[] {
  const cached = WORLD_PIERS.get(data);
  if (cached && (!grid || cached.grid === grid)) return cached.plans;
  const used = grid ?? gridFromWorld(data);
  const plans = planPiers(data.features.piers, used);
  WORLD_PIERS.set(data, { grid: used, plans });
  return plans;
}

/**
 * Where quays stand: on the waterline, away from decks, jetties and rubble mounds, and not
 * along the waterline just outside a breakwater away from decks (its armour slope meets the
 * sea there). aprons false keeps those quays too, for a tier that draws no armour apron.
 */
export function quaySiteOf(plans: readonly PierPlan[], grid: HeightGrid, aprons = true): QuaySite {
  const solid = plans.filter((plan) => plan.kind !== 'pontoon' && plan.kind !== 'gangway');
  const berths: QuayBerth[] = plans
    .filter((plan) => !isRubble(plan) && plan.kind !== 'gangway')
    .map((plan) => ({
      minX: plan.minX,
      maxX: plan.maxX,
      minZ: plan.minZ,
      maxZ: plan.maxZ,
      marina: plan.line !== undefined,
    }));
  const margin = PIER.rubbleQuayClearM;
  const groundAt: GroundSampler = (x, z) => heightAt(grid, x, z);
  // Only the outline edges that carry an armour apron (mesh/apron.ts) give up their quay: a
  // berth beside a mole whose outline lies inland keeps its quay edge.
  const apronEdges: Vec2[][] = [];
  for (const plan of plans) {
    if (!aprons || plan.kind !== 'breakwater') continue;
    apronFaces(plan, plans, groundAt).forEach((face, i) => {
      if (face) apronEdges.push([plan.ring[i], plan.ring[(i + 1) % plan.ring.length]]);
    });
  }
  const decks = plans.filter((plan) => plan.kind === 'deck' || plan.kind === 'jetty');
  const nearDeck = (x: number, z: number): boolean =>
    decks.some(
      (plan) =>
        x >= plan.minX - margin &&
        x <= plan.maxX + margin &&
        z >= plan.minZ - margin &&
        z <= plan.maxZ + margin &&
        distanceToRing(plan.ring, x, z) <= margin,
    );
  const nearApron = (x: number, z: number): boolean =>
    apronEdges.some(([a, b]) => distanceToSegment(x, z, a, b) <= margin);
  const coastalCuts = grid.channelCuts?.filter(c =>
    heightAt(grid, (c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2) < grid.seaLevel + 15);
  const beaches = grid.beaches?.map(({ ring }) => {
    const x = ring.map(p => p[0]), z = ring.map(p => p[1]);
    return { ring, x0: Math.min(...x)-grid.cellX, x1: Math.max(...x)+grid.cellX,
      z0: Math.min(...z)-grid.cellZ, z1: Math.max(...z)+grid.cellZ };
  });
  const covered = (x: number, z: number): boolean =>
    !!beaches?.some(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 &&
      (pointInRing(b.ring,x,z) || distanceToRing(b.ring,x,z) < grid.cellX)) ||
    !!coastalCuts?.some(c => x >= c.minX - grid.cellX * 2 && x <= c.maxX + grid.cellX * 2 &&
      z >= c.minZ - grid.cellZ * 2 && z <= c.maxZ + grid.cellZ * 2) ||
    solid.some(
      (plan) =>
        x >= plan.minX &&
        x <= plan.maxX &&
        z >= plan.minZ &&
        z <= plan.maxZ &&
        pointInRing(plan.ring, x, z),
    ) ||
    (heightAt(grid, x, z) < grid.seaLevel + 1 && nearApron(x, z) && !nearDeck(x, z));
  return { grid, berths, covered };
}

/** Distance from (x, z) to the segment a-b, metres. */
function distanceToSegment(x: number, z: number, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length2 = dx * dx + dz * dz;
  const along = length2 > 0 ? ((x - a[0]) * dx + (z - a[1]) * dz) / length2 : 0;
  const t = Math.min(Math.max(along, 0), 1);
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

/** Which outline edges of a breakwater get an armour apron: limits of apronFaces, metres. */
export const APRON_EDGE = {
  /** The middle of the edge is at most this high above the water... */
  maxM: 1.2,
  /** ...and the water this far outside it at least waterDepthM deep. */
  probeM: 2,
  waterDepthM: 0.3,
} as const;

/** Outward unit normal of edge a->b of ring, found by probing which side is outside. */
export function outwardNormal(
  ring: readonly Vec2[],
  a: Vec2,
  b: Vec2,
): { nx: number; nz: number } {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz) || 1;
  let nx = -dz / length;
  let nz = dx / length;
  const mx = (a[0] + b[0]) / 2;
  const mz = (a[1] + b[1]) / 2;
  if (pointInRing(ring, mx + nx * 0.2, mz + nz * 0.2)) {
    nx = -nx;
    nz = -nz;
  }
  return { nx, nz };
}

/**
 * Per outline edge of a breakwater (edge i runs from ring[i] to ring[i + 1]): whether it stands
 * at the waterline with water outside, so it carries an armour apron (mesh/apron.ts) instead
 * of a quay wall. Edges whose outside lies in another rubble outline are skipped.
 */
export function apronFaces(
  plan: PierPlan,
  plans: readonly PierPlan[],
  groundAt: GroundSampler,
): boolean[] {
  const ring = plan.ring;
  const n = ring.length;
  const rubble = plans.filter((other) => other !== plan && isRubble(other));
  return ring.map((a, i) => {
    const b = ring[(i + 1) % n];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) return false;
    const mx = (a[0] + b[0]) / 2;
    const mz = (a[1] + b[1]) / 2;
    if (groundAt(mx, mz) > plan.seaY + APRON_EDGE.maxM) return false;
    const { nx, nz } = outwardNormal(ring, a, b);
    const outside = groundAt(mx + nx * APRON_EDGE.probeM, mz + nz * APRON_EDGE.probeM);
    if (outside > plan.seaY - APRON_EDGE.waterDepthM) return false;
    const probeX = mx + nx;
    const probeZ = mz + nz;
    return !rubble.some(
      (other) =>
        probeX >= other.minX &&
        probeX <= other.maxX &&
        probeZ >= other.minZ &&
        probeZ <= other.maxZ &&
        pointInRing(other.ring, probeX, probeZ),
    );
  });
}

/** Colliders of all piers of a world, one per structure, plus one ("quay") for all quays. */
export function buildPierColliders(
  data: WorldData,
  grid: HeightGrid = gridFromWorld(data),
): PierCollider[] {
  const groundAt: GroundSampler = (x, z) => heightAt(grid, x, z);
  const plans = planWorldPiers(data, grid);
  const colliders = plans.map((plan) =>
    pierColliderFromSolid(buildPierSolid(plan, groundAt, grid)),
  );
  const quay = quayCollider(buildQuays(quaySiteOf(plans, grid)));
  if (quay.indices.length > 0) colliders.push({ key: 'quay', ...quay });
  return colliders;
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
    let bestY = -Infinity;
    for (const plan of bucket) {
      if (x < plan.minX || x > plan.maxX || z < plan.minZ || z > plan.maxZ) continue;
      if (!pointInRing(plan.ring, x, z)) continue;
      const y = pierSurfaceHeight(plan, groundAt, x, z);
      if (y > bestY) {
        best = plan;
        bestY = y;
      }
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

function addTop(
  builder: Builder,
  solid: PierSolid,
  tile: number,
  relief: boolean,
  keep?: (triangle: number) => boolean,
): void {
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
  for (let t = 0; t < solid.topIndices.length; t += 3) {
    if (keep && !keep(t / 3)) continue;
    for (let k = 0; k < 3; k += 1) builder.indices.push(base + solid.topIndices[t + k]);
  }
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
  const floating = solid.plan.kind === 'pontoon' || solid.plan.kind === 'gangway';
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
function* kerbRuns(solid: PierSolid, groundAt: GroundSampler): Generator<[number, number]> {
  const next = new Map<number, number>();
  const previous = new Map<number, number>();
  for (let e = 0; e < solid.boundary.length / 2; e++) {
    if (!edgeIsClear(solid, e, groundAt)) continue;
    const a = solid.boundary[e * 2] * 3;
    const b = solid.boundary[e * 2 + 1] * 3;
    // A pinched outline may touch itself. Draw the extra edge individually.
    if (next.has(a) || previous.has(b)) yield [a, b];
    else {
      next.set(a, b);
      previous.set(b, a);
    }
  }
  const v = solid.vertices;
  for (const [start, end] of next) {
    let a = start;
    let b = end;
    next.delete(a);
    const dx = v[b] - v[a];
    const dz = v[b + 2] - v[a + 2];
    const length = Math.hypot(dx, dz);
    // Only join level runs, within 2 mm of the original line. Keep draped slopes intact.
    const aligned = (p: number) => v[p + 1] === v[start + 1] &&
      Math.abs((v[p] - v[start]) * dz - (v[p + 2] - v[start + 2]) * dx) <= 0.002 * length;
    const forward = (p: number, q: number) =>
      (v[q] - v[p]) * dx + (v[q + 2] - v[p + 2]) * dz > 0;
    if (length > 0 && v[a + 1] === v[b + 1]) {
      let p = previous.get(a);
      while (p !== undefined && next.has(p) && aligned(p) && forward(p, a)) {
        next.delete(p);
        a = p;
        p = previous.get(a);
      }
      let q = next.get(b);
      while (q !== undefined && aligned(q) && forward(b, q)) {
        next.delete(b);
        b = q;
        q = next.get(b);
      }
    }
    yield [a, b];
  }
}

function addKerb(builder: Builder, solid: PierSolid, groundAt: GroundSampler, tile: number): void {
  const v = solid.vertices;
  const h = PIER.kerbHeightM;
  const w = PIER.kerbWidthM;
  for (const [a, b] of kerbRuns(solid, groundAt)) {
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

/** Render meshes of a set of solids, one per material; kerbs only close up; no empty groups. */
export function buildPierMeshes(
  solids: readonly PierSolid[],
  groundAt: GroundSampler,
  tiles: PierTileSizes,
  kerbs = true,
): Partial<Record<PierMaterial, PierArrays>> {
  const builders: Record<PierMaterial, Builder> = {
    concrete: new Builder(),
    wall: new Builder(),
    wood: new Builder(),
    rock: new Builder(),
  };
  for (const solid of solids) {
    const kind = solid.plan.kind;
    if (kind === 'pontoon' || kind === 'gangway') {
      addTop(builders.wood, solid, tiles.wood, false);
      addSides(builders.wood, solid, groundAt, tiles.wood, 0);
    } else if (kind === 'breakwater' || kind === 'groyne') {
      const v = solid.vertices;
      const crown = (t: number): boolean =>
        [0, 1, 2].every((k) => {
          const o = solid.topIndices[t * 3 + k] * 3;
          return isCrown(solid.plan, groundAt, v[o], v[o + 2]);
        });
      // The crown itself is drawn by the mole paving (buildCrownPaving), exactly on the ground.
      addTop(builders.rock, solid, tiles.rock, true, (t) => !crown(t));
    } else {
      addTop(builders.concrete, solid, tiles.concrete, false);
      addSides(builders.wall, solid, groundAt, tiles.wall, PIER.kerbHeightM);
      if (kerbs) addKerb(builders.concrete, solid, groundAt, tiles.concrete);
    }
  }
  const out: Partial<Record<PierMaterial, PierArrays>> = {};
  for (const material of Object.keys(builders) as PierMaterial[]) {
    if (builders[material].indices.length > 0) out[material] = builders[material].arrays();
  }
  return out;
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
    if (isRubble(solid.plan) || solid.plan.kind === 'gangway') continue;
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

/** Axis-aligned boxes, merged until none overlaps another. */
function mergeBoxes(boxes: [number, number, number, number][]): [number, number, number, number][] {
  const out = boxes.map((box) => [...box] as [number, number, number, number]);
  for (let merged = true; merged; ) {
    merged = false;
    for (let i = 0; i < out.length && !merged; i += 1) {
      for (let j = i + 1; j < out.length && !merged; j += 1) {
        const [a, b] = [out[i], out[j]];
        if (a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3]) continue;
        out[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]),
          Math.max(a[3], b[3])];
        out.splice(j, 1);
        merged = true;
      }
    }
  }
  return out;
}

/**
 * Paving of mole crowns: the plateau of land between crownLandM and crownMaxM above the water
 * within crownReachM of a breakwater, cut exactly along the terrain triangles and the
 * crownLandM contour, crownLiftM above the ground. Render only: the ground below is walkable.
 */
export function buildCrownPaving(
  plans: readonly PierPlan[],
  grid: HeightGrid,
  tile: number,
): PierArrays {
  const breakwaters = plans.filter((plan) => plan.kind === 'breakwater');
  const builder = new Builder();
  if (breakwaters.length === 0) return builder.arrays();
  const sea = breakwaters[0].seaY;
  const low = sea + PIER.crownLandM;
  const high = sea + PIER.crownMaxM;
  const reach = PIER.crownReachM;
  const boxes = mergeBoxes(
    breakwaters.map((plan) => [
      plan.minX - reach,
      plan.minZ - reach,
      plan.maxX + reach,
      plan.maxZ + reach,
    ]),
  );
  const groundAt = (x: number, z: number): number => heightAt(grid, x, z);
  for (const [x0, z0, x1, z1] of boxes) {
    const mesh = tessellateOnTerrain(
      [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ],
      grid,
      low,
    );
    const heights = mesh.points.map(([x, z]) => groundAt(x, z));
    const ids = new Map<number, number>();
    for (let t = 0; t < mesh.triangles.length; t += 3) {
      const tri = [mesh.triangles[t], mesh.triangles[t + 1], mesh.triangles[t + 2]];
      if (tri.some((i) => heights[i] < low - 1e-3 || heights[i] > high)) continue;
      const cx = (mesh.points[tri[0]][0] + mesh.points[tri[1]][0] + mesh.points[tri[2]][0]) / 3;
      const cz = (mesh.points[tri[0]][1] + mesh.points[tri[1]][1] + mesh.points[tri[2]][1]) / 3;
      const near = breakwaters.some(
        (plan) =>
          cx >= plan.minX - reach &&
          cx <= plan.maxX + reach &&
          cz >= plan.minZ - reach &&
          cz <= plan.maxZ + reach &&
          (pointInRing(plan.ring, cx, cz) || distanceToRing(plan.ring, cx, cz) <= reach),
      );
      if (!near) continue;
      for (const i of tri) {
        let id = ids.get(i);
        if (id === undefined) {
          const [x, z] = mesh.points[i];
          const stain = 0.86 + 0.14 * valueNoise2(x * 0.11, z * 0.11, 5);
          id = builder.vertex(x, heights[i] + PIER.crownLiftM, z, 0, 1, 0, x / tile, z / tile,
            stain);
          ids.set(i, id);
        }
        builder.indices.push(id);
      }
    }
  }
  return builder.arrays();
}
