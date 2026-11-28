/**
 * Street furniture beyond lamps, benches and cafe sets, built by tools/blender/asset_street_*:
 * litter bins along pedestrian streets and at cafes, waste containers on residential streets,
 * recycling bells at the mapped recycling points, utility boxes at junction corners, road signs
 * before junctions, bus shelters on main roads, kiosks at ice cream points, planters along
 * pedestrian and seating areas, aircon units and wall lamps on old town facades.
 * Placement is pure (no three); the props layer draws the items with the real models and
 * draws nothing for a model whose files are missing.
 */
import type { Quality } from '../../../config';
import { hashInt } from '../../../util/random';
import { pointInRing } from '../../footprints';
import type {
  Building,
  FeatureArea,
  FeaturePoi,
  FeatureWater,
  FeatureWaterway,
  Road,
  Vec2,
} from '../../format';
import { heightAt, isInside, isSea, normalAt, type HeightGrid } from '../../heightfield';
import { isOldTown, type WorldZones } from '../../zones';
import { LANDMARK_KIND } from '../landmarks/sites';
import { Occ, isVehicleRoad, type Occupancy } from '../vegetation/occupancy';
import type { ScatterItems } from '../vegetation/scatter';
import { walkLine } from './placement';

/** Folder of the street furniture sets below the app base URL. */
export const STREET_DIR = 'assets/models/street/';

/** Street furniture models; an item's model index points into this list. */
export const STREET_MODELS = [
  'bin_post',
  'wheelie_bin',
  'container',
  'ecoponto',
  'utility_box',
  'utility_box_wide',
  'sign_stop',
  'sign_yield',
  'sign_no_entry',
  'sign_one_way',
  'sign_parking',
  'sign_pedestrian_zone',
  'sign_bus_stop',
  'bus_shelter',
  'kiosk',
  'aircon',
  'aircon_rusted',
  'wall_lamp',
  'planter_strelitzia',
  'planter_fatsia',
  'planter_aloe',
  'planter_agave',
  'planter_box_hydrangea',
] as const;
/** Name of a street furniture model. */
export type StreetModel = (typeof STREET_MODELS)[number];

const M = Object.fromEntries(STREET_MODELS.map((name, i) => [name, i])) as Record<
  StreetModel,
  number
>;

/** Draw distances at medium quality and the lowest tier that places a model. */
export interface StreetDraw {
  /** The detailed level is drawn up to nearM, the simplified one up to farM, metres. */
  nearM: number;
  farM: number;
  tier: Quality;
}

const SIGN: StreetDraw = { nearM: 25, farM: 110, tier: 'medium' };
const PLANTER: StreetDraw = { nearM: 12, farM: 60, tier: 'medium' };
const AIRCON: StreetDraw = { nearM: 15, farM: 60, tier: 'medium' };

/** Per model: distances and tier. Low quality keeps only the bins (plan: benches and bins). */
export const STREET_DRAW: Record<StreetModel, StreetDraw> = {
  bin_post: { nearM: 18, farM: 70, tier: 'low' },
  wheelie_bin: { nearM: 18, farM: 70, tier: 'medium' },
  container: { nearM: 25, farM: 110, tier: 'medium' },
  ecoponto: { nearM: 30, farM: 160, tier: 'medium' },
  utility_box: { nearM: 20, farM: 90, tier: 'medium' },
  utility_box_wide: { nearM: 20, farM: 90, tier: 'medium' },
  sign_stop: SIGN,
  sign_yield: SIGN,
  sign_no_entry: SIGN,
  sign_one_way: SIGN,
  sign_parking: SIGN,
  sign_pedestrian_zone: SIGN,
  sign_bus_stop: SIGN,
  bus_shelter: { nearM: 35, farM: 180, tier: 'medium' },
  kiosk: { nearM: 40, farM: 220, tier: 'medium' },
  aircon: AIRCON,
  aircon_rusted: AIRCON,
  wall_lamp: { nearM: 12, farM: 70, tier: 'medium' },
  planter_strelitzia: PLANTER,
  planter_fatsia: PLANTER,
  planter_aloe: PLANTER,
  planter_agave: PLANTER,
  planter_box_hydrangea: PLANTER,
};

const TIER_RANK: Record<Quality, number> = { low: 0, medium: 1, high: 2 };

/** Models a quality tier places, so the other sets are not even downloaded. */
export function streetModelsFor(quality: Quality): StreetModel[] {
  return STREET_MODELS.filter((name) => TIER_RANK[STREET_DRAW[name].tier] <= TIER_RANK[quality]);
}

/** Solid footprint of the larger props (half extents x, height, z), metres. */
const SOLID: Partial<Record<StreetModel, readonly [number, number, number]>> = {
  container: [0.72, 1.35, 0.55],
  ecoponto: [2.6, 1.6, 0.8],
  utility_box: [0.26, 1.12, 0.21],
  utility_box_wide: [0.46, 1.12, 0.21],
  kiosk: [1.15, 2.4, 1.15],
  planter_box_hydrangea: [0.46, 0.43, 0.21],
  planter_strelitzia: [0.28, 0.48, 0.28],
  planter_fatsia: [0.24, 0.4, 0.24],
};

/** Ground clearance of the free test per model (radius), metres. */
const CLEAR: Record<StreetModel, number> = {
  ...(Object.fromEntries(STREET_MODELS.map((name) => [name, 0.4])) as Record<
    StreetModel,
    number
  >),
  container: 0.9,
  ecoponto: 1.0,
  bus_shelter: 1.0,
  kiosk: 2.4,
  planter_box_hydrangea: 0.55,
};

/** Height of the lowest point of facade items above the street, metres. */
export const WALL_LAMP_MOUNT_M = 2.2;
/** Lantern centre of the wall lamp relative to its origin (lod0 manifest "light"), metres. */
export const WALL_LAMP_LIGHT: readonly [number, number, number] = [0, 1.127, 0.615];

/** Spacing of litter bins along pedestrian streets, metres. */
export const BIN_SPACING_M = 40;
/** Spacing of planters along the rim of pedestrian and seating areas, metres. */
export const PLANTER_SPACING_M = 11;
/** Spacing of wall lamps along facades that face a pedestrian way, metres. */
export const WALL_LAMP_SPACING_M = 18;
/** A sign stands this far before the junction it announces, metres. */
export const SIGN_SETBACK_M = 7;
/** Spacing of bus stops along main roads, metres. */
export const BUS_STOP_SPACING_M = 380;
/** No two bus shelters closer than this, metres. */
const BUS_STOP_GAP_M = 250;

const MAIN_ROADS = new Set(['primary', 'secondary', 'tertiary']);
const ROAD_RANK: Record<string, number> = {
  trunk: 5,
  primary: 4,
  secondary: 3,
  tertiary: 2,
  residential: 1,
  living_street: 1,
  unclassified: 1,
  service: 0,
};
const CAFE_KINDS = new Set(['cafe', 'restaurant', 'bar', 'pub', 'ice_cream', 'fast_food']);
/** Waste container colours: municipal grey and dark green. */
const CONTAINER_TINTS: readonly (readonly [number, number, number])[] = [
  [0.55, 0.57, 0.56],
  [0.22, 0.36, 0.26],
];
/** Planter mix: strelitzia and agave low down, hydrangea higher up the hill. */
const PLANTERS: readonly StreetModel[] = [
  'planter_strelitzia',
  'planter_agave',
  'planter_box_hydrangea',
  'planter_aloe',
  'planter_fatsia',
];

/** Input of placeStreetProps. */
export interface StreetInput {
  grid: HeightGrid;
  roads: readonly Road[];
  pois: readonly FeaturePoi[];
  areas: readonly FeatureArea[];
  buildings: readonly Building[];
  occupancy: Occupancy;
  zones: WorldZones;
  quality: Quality;
  seed: number;
  /** Items placed before (lamps, benches, cafe sets): the street props keep clear of them. */
  taken?: ScatterItems;
  reserved?: (x: number, z: number, radius: number) => boolean;
  /** Ponds, pools and river beds, and the centre lines of streams: nothing stands in them. */
  water?: readonly FeatureWater[];
  waterways?: readonly FeatureWaterway[];
}

/** A solid box of a placed prop, for a collider. */
export interface StreetSolid {
  x: number;
  y: number;
  z: number;
  rot: number;
  half: readonly [number, number, number];
}

/** Result of placeStreetProps. */
export interface StreetPlacement {
  /** Items with model = index into STREET_MODELS; y is the height of the model origin. */
  items: ScatterItems;
  counts: Record<StreetModel, number>;
  solids: StreetSolid[];
  /** Lantern centres of the wall lamps, for the night glow and the lamp lights. */
  lamps: { x: number; y: number; z: number }[];
}

interface Draft {
  model: StreetModel;
  x: number;
  y?: number;
  z: number;
  rot: number;
  tint?: readonly [number, number, number];
}

/** Turn that makes a model's front (+z) face along (dx, dz). */
export function facing(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

/** Junction nodes: road ends where at least three ends of vehicle roads meet. */
export function junctions(
  roads: readonly Road[],
): Map<string, { x: number; z: number; ends: number }> {
  const nodes = new Map<string, { x: number; z: number; ends: number }>();
  for (const road of roads) {
    if (!isVehicleRoad(road.kind) || road.tunnel || road.points.length < 2) continue;
    for (const [x, z] of [road.points[0], road.points[road.points.length - 1]]) {
      const key = nodeKey(x, z);
      const node = nodes.get(key) ?? { x, z, ends: 0 };
      node.ends += 1;
      nodes.set(key, node);
    }
  }
  for (const [key, node] of nodes) if (node.ends < 3) nodes.delete(key);
  return nodes;
}

function nodeKey(x: number, z: number): string {
  return `${Math.round(x * 10)}:${Math.round(z * 10)}`;
}

function centroid(ring: readonly Vec2[]): [number, number] {
  let x = 0;
  let z = 0;
  for (const [px, pz] of ring) {
    x += px;
    z += pz;
  }
  return [x / ring.length, z / ring.length];
}

function ringArea(ring: readonly Vec2[]): number {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(area) / 2;
}

/** Point test for water areas and open streams (plus a metre of bank), bucketed by 64 m. */
export function waterTest(
  water: readonly FeatureWater[],
  ways: readonly FeatureWaterway[],
): (x: number, z: number) => boolean {
  const cell = 64;
  const rings = new Map<number, Vec2[][]>();
  const segments = new Map<number, number[][]>();
  const key = (cx: number, cz: number): number => (cx + 8192) * 16384 + (cz + 8192);
  const cover = (x0: number, z0: number, x1: number, z1: number, visit: (k: number) => void) => {
    for (let cx = Math.floor(x0 / cell); cx <= Math.floor(x1 / cell); cx += 1) {
      for (let cz = Math.floor(z0 / cell); cz <= Math.floor(z1 / cell); cz += 1) visit(key(cx, cz));
    }
  };
  for (const area of water) {
    if (area.ring.length < 3) continue;
    const xs = area.ring.map((p) => p[0]);
    const zs = area.ring.map((p) => p[1]);
    cover(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (k) => {
      const list = rings.get(k) ?? [];
      list.push(area.ring);
      rings.set(k, list);
    });
  }
  for (const way of ways) {
    if (way.tunnel) continue;
    const half = way.width_m / 2 + 1;
    for (let i = 0; i + 1 < way.points.length; i += 1) {
      const [ax, az] = way.points[i];
      const [bx, bz] = way.points[i + 1];
      const segment = [ax, az, bx, bz, half];
      cover(
        Math.min(ax, bx) - half,
        Math.min(az, bz) - half,
        Math.max(ax, bx) + half,
        Math.max(az, bz) + half,
        (k) => {
          const list = segments.get(k) ?? [];
          list.push(segment);
          segments.set(k, list);
        },
      );
    }
  }
  return (x, z) => {
    const k = key(Math.floor(x / cell), Math.floor(z / cell));
    if ((rings.get(k) ?? []).some((ring) => pointInRing(ring, x, z))) return true;
    return (segments.get(k) ?? []).some(([ax, az, bx, bz, half]) => {
      const lengthSq = (bx - ax) ** 2 + (bz - az) ** 2;
      const along = (x - ax) * (bx - ax) + (z - az) * (bz - az);
      const t = lengthSq > 0 ? Math.max(0, Math.min(1, along / lengthSq)) : 0;
      return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)) < half;
    });
  };
}

/** Place all street furniture of a world. Same input, same output. */
export function placeStreetProps(input: StreetInput): StreetPlacement {
  const { grid, occupancy: occ, seed } = input;
  const rank = TIER_RANK[input.quality];
  const drafts: Draft[] = [];
  const unit = (n: number): number => hashInt((n ^ seed) >>> 0) / 4294967296;
  const cell = 2;
  const used = new Map<number, { x: number; z: number; r: number }[]>();
  const cellKey = (x: number, z: number): number =>
    Math.floor(x / cell + 8192) * 16384 + Math.floor(z / cell + 8192);

  function room(x: number, z: number, r: number): boolean {
    const reach = Math.ceil((r + 1.8) / cell);
    for (let dx = -reach; dx <= reach; dx += 1) {
      for (let dz = -reach; dz <= reach; dz += 1) {
        for (const other of used.get(cellKey(x + dx * cell, z + dz * cell)) ?? []) {
          if (Math.hypot(other.x - x, other.z - z) < other.r + r) return false;
        }
      }
    }
    return true;
  }
  const mark = (x: number, z: number, r: number): void => {
    const key = cellKey(x, z);
    const list = used.get(key) ?? [];
    list.push({ x, z, r });
    used.set(key, list);
  };
  const taken = input.taken;
  if (taken) for (let i = 0; i < taken.count; i += 1) mark(taken.x[i], taken.z[i], 0.5);

  const allowed = (model: StreetModel): boolean => TIER_RANK[STREET_DRAW[model].tier] <= rank;
  const wet = waterTest(input.water ?? [], input.waterways ?? []);
  const ground = (x: number, z: number, mask: number, r: number): boolean =>
    isInside(grid, x, z, 3) && !isSea(grid, x, z) && !occ.blocked(x, z, mask, r) && !wet(x, z);
  const flat = (x: number, z: number, limit: number): boolean => normalAt(grid, x, z).y >= limit;

  /** Add an item if the ground is free and nothing else stands there. */
  function put(draft: Draft, mask = Occ.Building | Occ.Road): boolean {
    if (!allowed(draft.model)) return false;
    const r = CLEAR[draft.model];
    if (input.reserved?.(draft.x, draft.z, r)) return false;
    if (draft.y === undefined && !ground(draft.x, draft.z, mask, r)) return false;
    if (!room(draft.x, draft.z, r)) return false;
    drafts.push(draft);
    mark(draft.x, draft.z, r);
    return true;
  }

  // Litter bins every BIN_SPACING_M along pedestrian streets, at the side of the way.
  input.roads.forEach((road, index) => {
    if (road.kind !== 'pedestrian' || road.tunnel || road.bridge) return;
    const side = unit(index * 7 + 1) < 0.5 ? 1 : -1;
    const spacing = BIN_SPACING_M;
    walkLine(road.points, spacing, unit(index * 7 + 2) * spacing, (x, z, tx, tz) => {
      const reach = Math.max(road.width_m, 2) / 2 + 0.45;
      for (const s of [side, -side]) {
        const bx = x - tz * s * reach;
        const bz = z + tx * s * reach;
        if (put({ model: 'bin_post', x: bx, z: bz, rot: facing(tz * s, -tx * s) }, Occ.Building)) {
          return;
        }
      }
    });
  });

  // One bin at every cafe, bar or restaurant, on free ground next to it.
  input.pois.forEach((poi, index) => {
    if (!CAFE_KINDS.has(poi.kind)) return;
    const start = unit(index * 13 + 3) * Math.PI * 2;
    for (let radius = 2.5; radius <= 9; radius += 1.5) {
      for (let i = 0; i < 8; i += 1) {
        const a = start + (i / 8) * Math.PI * 2;
        const x = poi.x + Math.cos(a) * radius;
        const z = poi.z + Math.sin(a) * radius;
        if (put({ model: 'bin_post', x, z, rot: facing(-Math.cos(a), -Math.sin(a)) })) return;
      }
    }
  });

  // Recycling bells at the mapped recycling points, the row turned to the nearest road.
  input.pois.forEach((poi, index) => {
    if (poi.kind !== 'recycling') return;
    for (let radius = 0; radius <= 22; radius += 2) {
      for (let i = 0; i < (radius ? 12 : 1); i += 1) {
        const a = unit(index * 17 + 5) * 6.28 + (i / 12) * Math.PI * 2;
        const x = poi.x + Math.cos(a) * radius;
        const z = poi.z + Math.sin(a) * radius;
        if (!flat(x, z, 0.94)) continue;
        for (let k = 0; k < 4; k += 1) {
          const rot = unit(index * 17 + 6) * Math.PI + (k * Math.PI) / 4;
          const ax = Math.cos(rot) * 1.8;
          const az = -Math.sin(rot) * 1.8;
          const free = [-1, 0, 1].every((s) =>
            ground(x + ax * s, z + az * s, Occ.Building | Occ.Road, 0.7),
          );
          if (free && put({ model: 'ecoponto', x, z, rot })) return;
        }
      }
    }
  });

  // Waste containers in pairs along residential streets, every 140 m on one side.
  input.roads.forEach((road, index) => {
    if (road.kind !== 'residential' || road.tunnel || road.bridge) return;
    const side = unit(index * 19 + 1) < 0.5 ? 1 : -1;
    walkLine(road.points, 140, 30 + unit(index * 19 + 2) * 90, (x, z, tx, tz, k) => {
      const reach = Math.max(road.width_m, 3) / 2 + 0.75;
      const tint = CONTAINER_TINTS[Math.floor(unit(index * 19 + 3 + k) * CONTAINER_TINTS.length)];
      for (const along of [-0.8, 0.8]) {
        const cx = x - tz * side * reach + tx * along;
        const cz = z + tx * side * reach + tz * along;
        const rot = facing(tz * side, -tx * side);
        put({ model: 'container', x: cx, z: cz, rot, tint }, Occ.Building);
      }
    });
  });

  // Wheelie bins in twos against the walls of narrow old town streets.
  input.roads.forEach((road, index) => {
    if (road.kind !== 'living_street' && road.kind !== 'residential') return;
    if (road.width_m > 5.5 || road.tunnel || road.bridge) return;
    const [mx, mz] = road.points[Math.floor(road.points.length / 2)];
    if (!isOldTown(input.zones, mx, mz, heightAt(grid, mx, mz))) return;
    const side = unit(index * 23 + 1) < 0.5 ? 1 : -1;
    walkLine(road.points, 90, unit(index * 23 + 2) * 90, (x, z, tx, tz, k) => {
      const reach = road.width_m / 2 + 0.35;
      const tint = CONTAINER_TINTS[Math.floor(unit(index * 23 + 3 + k) * 2)];
      for (const along of [-0.35, 0.35]) {
        const bx = x - tz * side * reach + tx * along;
        const bz = z + tx * side * reach + tz * along;
        const rot = facing(tz * side, -tx * side);
        put({ model: 'wheelie_bin', x: bx, z: bz, rot, tint }, Occ.Building);
      }
    });
  });

  // Junctions: utility boxes on a corner, give way or stop signs on the minor approaches.
  const nodes = junctions(input.roads);
  const approaches = new Map<string, { road: Road; atStart: boolean; index: number }[]>();
  input.roads.forEach((road, index) => {
    if (!isVehicleRoad(road.kind) || road.tunnel || road.points.length < 2) return;
    for (const atStart of [true, false]) {
      const [x, z] = road.points[atStart ? 0 : road.points.length - 1];
      const key = nodeKey(x, z);
      if (!nodes.has(key)) continue;
      const list = approaches.get(key) ?? [];
      list.push({ road, atStart, index });
      approaches.set(key, list);
    }
  });
  for (const [key, list] of approaches) {
    const node = nodes.get(key);
    if (!node) continue;
    const top = Math.max(...list.map((a) => ROAD_RANK[a.road.kind] ?? 0));
    const roll = hashInt(Math.round(node.x * 7) ^ Math.round(node.z * 13) ^ seed) / 4294967296;
    for (const { road, atStart, index } of list) {
      // Walk back from the junction along the approach: d points away from the junction.
      const pts = atStart ? road.points : [...road.points].reverse();
      const [x0, z0] = pts[0];
      const [x1, z1] = pts[1];
      const length = Math.hypot(x1 - x0, z1 - z0);
      if (length < SIGN_SETBACK_M + 2) continue;
      const dx = (x1 - x0) / length;
      const dz = (z1 - z0) / length;
      // Traffic drives towards the junction (-d); its right hand side is (dz, -dx).
      const reach = Math.max(road.width_m, 3) / 2 + 0.6;
      const sx = x0 + dx * SIGN_SETBACK_M + dz * reach;
      const sz = z0 + dz * SIGN_SETBACK_M - dx * reach;
      const minor = (ROAD_RANK[road.kind] ?? 0) < top;
      if (minor && road.kind !== 'service') {
        const stop = unit(index * 29 + (atStart ? 1 : 2)) < 0.25;
        const model: StreetModel = stop ? 'sign_stop' : 'sign_yield';
        put({ model, x: sx, z: sz, rot: facing(dx, dz) }, Occ.Building);
      }
      if (roll < 0.4 && list[0].road === road) {
        const bx = x0 + dx * (reach + 3) - dz * (reach + 0.4);
        const bz = z0 + dz * (reach + 3) + dx * (reach + 0.4);
        const model: StreetModel = roll < 0.15 ? 'utility_box_wide' : 'utility_box';
        put({ model, x: bx, z: bz, rot: facing(dz, -dx) }, Occ.Building);
      }
    }
  }

  // One-way streets in the old town: arrow at the entry, no entry at the exit.
  input.roads.forEach((road, index) => {
    if (road.kind !== 'residential' && road.kind !== 'living_street') return;
    if (road.width_m > 5.5 || road.tunnel || road.points.length < 2) return;
    const [mx, mz] = road.points[Math.floor(road.points.length / 2)];
    if (!isOldTown(input.zones, mx, mz, heightAt(grid, mx, mz))) return;
    const forward = unit(index * 31 + 1) < 0.5;
    const pts = forward ? road.points : [...road.points].reverse();
    for (const [end, model] of [
      [0, 'sign_one_way'],
      [pts.length - 1, 'sign_no_entry'],
    ] as const) {
      const [x0, z0] = pts[end];
      const [x1, z1] = pts[end === 0 ? 1 : end - 1];
      const length = Math.hypot(x1 - x0, z1 - z0);
      if (length < 6) continue;
      const dx = (x1 - x0) / length;
      const dz = (z1 - z0) / length;
      const reach = road.width_m / 2 + 0.35;
      // Both signs face a driver entering from this end (moving along +d), on his right.
      const x = x0 + dx * 3 - dz * reach;
      const z = z0 + dz * 3 + dx * reach;
      put({ model, x, z, rot: facing(-dx, -dz) }, Occ.Building);
    }
  });

  // Pedestrian zone signs where a pedestrian street starts from a vehicle road junction.
  const vehicleEnds = new Set<string>();
  for (const road of input.roads) {
    if (!isVehicleRoad(road.kind) || road.points.length < 2) continue;
    for (const [x, z] of road.points) vehicleEnds.add(nodeKey(x, z));
  }
  input.roads.forEach((road) => {
    if (road.kind !== 'pedestrian' || road.points.length < 2) return;
    for (const atStart of [true, false]) {
      const pts = atStart ? road.points : [...road.points].reverse();
      const [x0, z0] = pts[0];
      if (!vehicleEnds.has(nodeKey(x0, z0))) continue;
      const [x1, z1] = pts[1];
      const length = Math.hypot(x1 - x0, z1 - z0);
      if (length < 4) continue;
      const dx = (x1 - x0) / length;
      const dz = (z1 - z0) / length;
      const reach = Math.max(road.width_m, 2) / 2 + 0.3;
      put(
        { model: 'sign_pedestrian_zone', x: x0 + dx * 2 - dz * reach, z: z0 + dz * 2 + dx * reach,
          rot: facing(-dx, -dz) },
        Occ.Building,
      );
    }
  });

  // Parking signs at the mapped car parks.
  input.pois.forEach((poi, index) => {
    if (poi.kind !== 'parking') return;
    for (let radius = 2; radius <= 10; radius += 2) {
      const a = unit(index * 37 + radius) * Math.PI * 2;
      const x = poi.x + Math.cos(a) * radius;
      const z = poi.z + Math.sin(a) * radius;
      if (put({ model: 'sign_parking', x, z, rot: facing(Math.cos(a), Math.sin(a)) })) return;
    }
  });

  // Bus stops along main roads: a shelter on the kerb, its stop sign at the upstream end.
  const stops: [number, number][] = [];
  input.roads.forEach((road, index) => {
    if (!MAIN_ROADS.has(road.kind) || road.tunnel || road.bridge) return;
    const side = unit(index * 41 + 1) < 0.5 ? 1 : -1;
    const spacing = BUS_STOP_SPACING_M;
    walkLine(road.points, spacing, 60 + unit(index * 41 + 2) * spacing, (x, z, tx, tz) => {
      const reach = Math.max(road.width_m, 4) / 2 + 1.3;
      // The open front (+z of the model) faces the road.
      const nx = -tz * side;
      const nz = tx * side;
      const cx = x - nx * reach;
      const cz = z - nz * reach;
      if (!flat(cx, cz, 0.97)) return;
      if (stops.some(([sx, sz]) => Math.hypot(sx - cx, sz - cz) < BUS_STOP_GAP_M)) return;
      const free = [-1, 0, 1].every((s) =>
        ground(cx + tx * s * 1.6 - nx * 0.4, cz + tz * s * 1.6 - nz * 0.4, Occ.Building, 0.6),
      );
      const shelter: Draft = { model: 'bus_shelter', x: cx, z: cz, rot: facing(nx, nz) };
      if (!free || !put(shelter, Occ.Building)) return;
      stops.push([cx, cz]);
      // The stop sign at one end of the shelter, on the kerb.
      for (const end of [-2.6, 2.6]) {
        const sign: Draft = {
          model: 'sign_bus_stop',
          x: cx + tx * end + nx * 0.6,
          z: cz + tz * end + nz * 0.6,
          rot: facing(nx, nz),
        };
        if (put(sign, Occ.Building)) break;
      }
    });
  });

  // Kiosks at ice cream points in the open (a point inside a building is a shop) and one in
  // every larger park.
  const inside = (x: number, z: number): boolean =>
    input.buildings.some((b) => pointInRing(b.ring, x, z));
  const kioskAt = (x: number, z: number, key: number): void => {
    for (let radius = 0; radius <= 12; radius += 2) {
      for (let i = 0; i < (radius ? 8 : 1); i += 1) {
        const a = unit(key + i) * 6.28 + (i / 8) * Math.PI * 2;
        const kx = x + Math.cos(a) * radius;
        const kz = z + Math.sin(a) * radius;
        if (!flat(kx, kz, 0.98)) continue;
        if (put({ model: 'kiosk', x: kx, z: kz, rot: unit(key + 9) * 6.28 })) return;
      }
    }
  };
  input.pois.forEach((poi, index) => {
    if (poi.kind === 'ice_cream' && !inside(poi.x, poi.z)) kioskAt(poi.x, poi.z, index * 43);
  });
  input.areas.forEach((area, index) => {
    if (area.kind !== 'park' || area.ring.length < 3 || ringArea(area.ring) < 3000) return;
    const [cx, cz] = centroid(area.ring);
    if (pointInRing(area.ring, cx, cz)) kioskAt(cx, cz, index * 47 + 100000);
  });

  // Planters along the rim of pedestrian areas and mapped outdoor seating, just inside.
  input.areas.forEach((area, index) => {
    if (area.kind !== 'pedestrian' && area.kind !== 'outdoor_seating') return;
    if (area.ring.length < 3) return;
    const ring = [...area.ring, area.ring[0]];
    const [cx, cz] = centroid(area.ring);
    const high = heightAt(grid, cx, cz) > 150;
    const offset = unit(index * 53 + 1) * PLANTER_SPACING_M;
    walkLine(ring, PLANTER_SPACING_M, offset, (x, z, tx, tz, k) => {
      let nx = -tz;
      let nz = tx;
      if (!pointInRing(area.ring, x + nx * 0.8, z + nz * 0.8)) {
        nx = -nx;
        nz = -nz;
      }
      const px = x + nx * 0.7;
      const pz = z + nz * 0.7;
      const roll = unit(index * 53 + 7 + k);
      const mix = PLANTERS[Math.floor(roll * PLANTERS.length)];
      const model = high && roll < 0.5 ? 'planter_box_hydrangea' : mix;
      put({ model, x: px, z: pz, rot: facing(-nx, -nz) });
    });
  });

  // Old town facades that face a street: aircon units and wall lamps.
  input.buildings.forEach((building, index) => {
    if (building.kind === LANDMARK_KIND || building.ring.length < 3) return;
    const [cx, cz] = centroid(building.ring);
    const base = heightAt(grid, cx, cz);
    if (!isOldTown(input.zones, cx, cz, base)) return;
    const ring = building.ring;
    for (let i = 0; i < ring.length; i += 1) {
      const [x0, z0] = ring[i];
      const [x1, z1] = ring[(i + 1) % ring.length];
      const length = Math.hypot(x1 - x0, z1 - z0);
      if (length < 4) continue;
      const tx = (x1 - x0) / length;
      const tz = (z1 - z0) / length;
      let nx = tz;
      let nz = -tx;
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      if (pointInRing(ring, mx + nx * 0.5, mz + nz * 0.5)) {
        nx = -nx;
        nz = -nz;
      }
      const street = occ.at(mx + nx * 2, mz + nz * 2) & (Occ.Road | Occ.Path);
      if (!street) continue;
      const pedestrian = (occ.at(mx + nx * 2, mz + nz * 2) & Occ.Path) !== 0;
      const key = index * 61 + i * 7;
      const lampEvery = pedestrian ? WALL_LAMP_SPACING_M : Infinity;
      for (let s = lampEvery / 2; s < length - 1; s += lampEvery) {
        if (unit(key + Math.round(s)) > 0.5) continue;
        const x = x0 + tx * s + nx * 0.02;
        const z = z0 + tz * s + nz * 0.02;
        const y = heightAt(grid, x + nx, z + nz) + WALL_LAMP_MOUNT_M;
        if (y + 1.7 > base + building.height_m) continue;
        put({ model: 'wall_lamp', x, y, z, rot: facing(nx, nz) });
      }
      if (building.height_m < 6 || unit(key + 3) > 0.22) continue;
      const along = 0.25 + 0.5 * unit(key + 4);
      const x = x0 + tx * length * along + nx * 0.02;
      const z = z0 + tz * length * along + nz * 0.02;
      const y = heightAt(grid, x + nx, z + nz) + 2.6 + 0.9 * unit(key + 5);
      if (y + 1 > base + building.height_m) continue;
      const model: StreetModel = unit(key + 6) < 0.4 ? 'aircon_rusted' : 'aircon';
      put({ model, x, y, z, rot: facing(nx, nz) });
    }
  });

  const count = drafts.length;
  const items: ScatterItems = {
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count),
    model: new Uint16Array(count),
    scale: new Float32Array(count).fill(1),
    scaleY: new Float32Array(count).fill(1),
    rot: new Float32Array(count),
    tint: new Float32Array(count * 3).fill(1),
  };
  const counts = Object.fromEntries(STREET_MODELS.map((name) => [name, 0])) as Record<
    StreetModel,
    number
  >;
  const solids: StreetSolid[] = [];
  const lamps: { x: number; y: number; z: number }[] = [];
  drafts.forEach((d, n) => {
    const y = d.y ?? heightAt(grid, d.x, d.z);
    items.x[n] = d.x;
    items.y[n] = y;
    items.z[n] = d.z;
    items.model[n] = M[d.model];
    items.rot[n] = d.rot;
    if (d.tint) items.tint.set(d.tint, n * 3);
    counts[d.model] += 1;
    const half = SOLID[d.model];
    if (half) solids.push({ x: d.x, y, z: d.z, rot: d.rot, half });
    if (d.model === 'wall_lamp') {
      const [lx, ly, lz] = WALL_LAMP_LIGHT;
      const cos = Math.cos(d.rot);
      const sin = Math.sin(d.rot);
      lamps.push({ x: d.x + lx * cos + lz * sin, y: y + ly, z: d.z - lx * sin + lz * cos });
    }
  });
  return { items, counts, solids, lamps };
}
