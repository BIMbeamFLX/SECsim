import type { Building, Road, Vec2, WorldLocation } from '../world/format';
import { CONFIG } from '../config';
import { pointInRing } from '../world/footprints';
import { isInside, isWalkable, type HeightGrid } from '../world/heightfield';
import { orientedBox, type RoofRect } from '../world/layers/buildings/roof';
import {
  arrivalSeed,
  MARKER_CLEARANCE_M,
  type MarkerGround,
  placeLook,
  placeMarker,
  type PlacePoint,
} from '../world/layers/landmarks/places';
import { resampleLine } from '../world/mesh/roads';

/** Extra walkable places over water, e.g. pier decks: true if (x, z) can be stood on. */
export type WalkableTest = (x: number, z: number) => boolean;

/**
 * Whether a character may stand at (x, z): inside the world and on land, or on a structure
 * that alsoWalkable reports (piers and pontoons reach out over the sea).
 */
export function isStandable(
  grid: HeightGrid,
  x: number,
  z: number,
  alsoWalkable?: WalkableTest,
): boolean {
  if (isWalkable(grid, x, z)) return true;
  if (!alsoWalkable || !isInside(grid, x, z, CONFIG.shore.worldEdgeMarginM)) return false;
  return alsoWalkable(x, z);
}

/** Horizontal movement in metres. */
export interface Step {
  dx: number;
  dz: number;
}

/**
 * Restrict a horizontal step so that it never ends in the sea or outside the world.
 * Slides along the shore by keeping the axis component that stays on land. Points for which
 * alsoWalkable is true (pier decks) count as land.
 */
export function restrictToLand(
  grid: HeightGrid,
  x: number,
  z: number,
  dx: number,
  dz: number,
  alsoWalkable?: WalkableTest,
): Step {
  if (isStandable(grid, x + dx, z + dz, alsoWalkable)) return { dx, dz };
  if (dx !== 0 && isStandable(grid, x + dx, z, alsoWalkable)) return { dx, dz: 0 };
  if (dz !== 0 && isStandable(grid, x, z + dz, alsoWalkable)) return { dx: 0, dz };
  return { dx: 0, dz: 0 };
}

/** Extra exclusion test for standing positions, e.g. building interiors. */
export type BlockedTest = (x: number, z: number) => boolean;

/** Nearest walkable, unblocked point to (x, z), searched on growing rings; null if none. */
export function nearestWalkable(
  grid: HeightGrid,
  x: number,
  z: number,
  maxRadiusM = 2000,
  isBlocked: BlockedTest = () => false,
  alsoWalkable?: WalkableTest,
): { x: number; z: number } | null {
  const free = (px: number, pz: number): boolean =>
    isStandable(grid, px, pz, alsoWalkable) && !isBlocked(px, pz);
  if (free(x, z)) return { x, z };
  const stepM = Math.min(grid.cellX, grid.cellZ, 4) / 2;
  for (let radius = stepM; radius <= maxRadiusM; radius += stepM) {
    const samples = Math.max(8, Math.ceil((2 * Math.PI * radius) / stepM));
    for (let i = 0; i < samples; i += 1) {
      const angle = (i / samples) * Math.PI * 2;
      const px = x + Math.cos(angle) * radius;
      const pz = z + Math.sin(angle) * radius;
      if (free(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}

/** Spacing of candidate points along roads when searching an arrival point, metres. */
const ROAD_SAMPLE_M = 2;

/** Nearest free point on a road centre line within maxRadiusM; tunnels are ignored. */
export function nearestRoadPoint(
  grid: HeightGrid,
  roads: readonly Road[],
  x: number,
  z: number,
  maxRadiusM: number,
  isBlocked: BlockedTest = () => false,
): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null;
  let bestDistance = maxRadiusM;
  for (const road of roads) {
    if (road.tunnel) continue;
    for (const [px, pz] of resampleLine(road.points, ROAD_SAMPLE_M)) {
      const distance = Math.hypot(px - x, pz - z);
      if (distance > bestDistance || !isWalkable(grid, px, pz) || isBlocked(px, pz)) continue;
      best = { x: px, z: pz };
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Where a character arrives when sent to (x, z): the point itself if it is free, otherwise
 * the nearest free road point within roadRadiusM, otherwise the nearest free ground.
 */
export function resolveArrival(
  grid: HeightGrid,
  roads: readonly Road[],
  x: number,
  z: number,
  roadRadiusM: number,
  isBlocked: BlockedTest = () => false,
): { x: number; z: number } | null {
  if (isWalkable(grid, x, z) && !isBlocked(x, z)) return { x, z };
  return (
    nearestRoadPoint(grid, roads, x, z, roadRadiusM, isBlocked) ??
    nearestWalkable(grid, x, z, undefined, isBlocked)
  );
}

/** Radius around the arrival guess searched for free ground before falling back to roads, m. */
const ARRIVAL_NEAR_M = 12;

/** Bucket size of the marker ground index, metres. */
const MARKER_CELL_M = 32;
/** Roofs reach past the walls and cover notches of a footprint: margin on the box, metres. */
const ROOF_REACH_M = 0.8;
/** A moved marker keeps mapped trees this far away, out of its ring, metres. */
export const MARKER_TREE_M = 3.5;

/** Distance from (x, z) to a rectangle on the ground, 0 inside, metres. */
export function distanceToRect(rect: RoofRect, x: number, z: number): number {
  const dx = x - rect.cx;
  const dz = z - rect.cz;
  const along = Math.abs(dx * rect.ux + dz * rect.uz) - rect.halfL;
  const across = Math.abs(-dx * rect.uz + dz * rect.ux) - rect.halfW;
  return Math.hypot(Math.max(along, 0), Math.max(across, 0));
}

/**
 * Marker ground tests on the height grid, the buildings and the mapped trees. A moved marker
 * keeps its clearance to the oriented box of every building (roofs are drawn on boxes and
 * rectangle covers that can reach past an indented footprint) and to every mapped tree.
 */
export function markerGround(
  grid: HeightGrid,
  buildings: readonly Building[],
  trees: readonly Vec2[] = [],
): MarkerGround {
  const buckets = new Map<string, { ring: Building['ring']; box: RoofRect }[]>();
  const treeCells = new Map<string, Vec2[]>();
  for (const tree of trees) {
    const key = `${Math.floor(tree[0] / MARKER_CELL_M)}:${Math.floor(tree[1] / MARKER_CELL_M)}`;
    const cell = treeCells.get(key);
    if (cell) cell.push(tree);
    else treeCells.set(key, [tree]);
  }
  /** True if a mapped tree stands within MARKER_TREE_M of (x, z): it would grow in the ring. */
  const treeNear = (x: number, z: number): boolean => {
    const cx = Math.floor(x / MARKER_CELL_M);
    const cz = Math.floor(z / MARKER_CELL_M);
    for (let i = cx - 1; i <= cx + 1; i += 1) {
      for (let j = cz - 1; j <= cz + 1; j += 1) {
        for (const [tx, tz] of treeCells.get(`${i}:${j}`) ?? []) {
          if (Math.hypot(tx - x, tz - z) < MARKER_TREE_M) return true;
        }
      }
    }
    return false;
  };
  const reach = MARKER_CLEARANCE_M + ROOF_REACH_M;
  for (const building of buildings) {
    if (building.ring.length < 3) continue;
    const entry = { ring: building.ring, box: orientedBox(building.ring) };
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of building.ring) {
      minX = Math.min(minX, x - reach);
      maxX = Math.max(maxX, x + reach);
      minZ = Math.min(minZ, z - reach);
      maxZ = Math.max(maxZ, z + reach);
    }
    const [x0, x1] = [Math.floor(minX / MARKER_CELL_M), Math.floor(maxX / MARKER_CELL_M)];
    const [z0, z1] = [Math.floor(minZ / MARKER_CELL_M), Math.floor(maxZ / MARKER_CELL_M)];
    for (let cx = x0; cx <= x1; cx += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        const key = `${cx}:${cz}`;
        const bucket = buckets.get(key);
        if (bucket) bucket.push(entry);
        else buckets.set(key, [entry]);
      }
    }
  }
  const near = (x: number, z: number): readonly { ring: Building['ring']; box: RoofRect }[] =>
    buckets.get(`${Math.floor(x / MARKER_CELL_M)}:${Math.floor(z / MARKER_CELL_M)}`) ?? [];
  const ringM = CONFIG.markers.ringRadiusM + CONFIG.markers.ringWidthM / 2;
  /** True if a footprint covers (x, z) or a point of the marker ring around it. */
  const ringOnWall = (x: number, z: number): boolean => {
    const entries = near(x, z);
    for (let i = 0; i <= 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const px = i === 8 ? x : x + Math.cos(angle) * ringM;
      const pz = i === 8 ? z : z + Math.sin(angle) * ringM;
      if (entries.some((entry) => pointInRing(entry.ring, px, pz))) return true;
    }
    return false;
  };
  return {
    open: (x, z) => isWalkable(grid, x, z) && !ringOnWall(x, z),
    free: (x, z) =>
      isWalkable(grid, x, z) &&
      !treeNear(x, z) &&
      near(x, z).every((entry) => distanceToRect(entry.box, x, z) >= reach),
  };
}

/** Arrival point of a place and the point the camera should face from there. */
export interface PlaceArrival extends PlacePoint {
  look: PlacePoint;
}

/**
 * Where a teleport to a place puts the player: next to its marker (see placeMarker), on free
 * ground within ARRIVAL_NEAR_M of the guess, else as resolveArrival finds it.
 */
export function placeArrival(
  grid: HeightGrid,
  roads: readonly Road[],
  ground: MarkerGround,
  location: WorldLocation,
  isBlocked: BlockedTest,
): PlaceArrival {
  const marker = placeMarker(location, ground);
  const look = placeLook(location, marker);
  const seed = arrivalSeed(location, marker, CONFIG.player.spawnOffsetM);
  if (isWalkable(grid, seed.x, seed.z) && !isBlocked(seed.x, seed.z)) return { ...seed, look };
  const point =
    nearestWalkable(grid, seed.x, seed.z, ARRIVAL_NEAR_M, isBlocked) ??
    resolveArrival(grid, roads, seed.x, seed.z, CONFIG.player.arrivalRoadRadiusM, isBlocked) ??
    seed;
  return { x: point.x, z: point.z, look };
}
