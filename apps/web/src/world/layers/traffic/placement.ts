/**
 * Deterministic placement of standing vehicles: cars parked along one kerb of town streets,
 * taxi ranks at the mapped taxi stands, buses at the bus station and along the sea front,
 * scooters outside cafes. Pure, no three: the traffic layer draws the result with a Scatter
 * and gives every vehicle one solid box.
 *
 * The rendered vehicles follow the ground, while steep slots stay empty (TRAFFIC.maxGrade).
 */
import { createRoadIndex } from '../../../vehicles/roadIndex';
import { hashInt } from '../../../util/random';
import type { FootprintIndex } from '../../footprints';
import type { FeaturePoi, Road, Vec2, WorldLocation } from '../../format';
import { heightAt, isInside, isSea, type HeightGrid } from '../../heightfield';
import { MARK_ZEBRA, planRoads, type RoadPlan } from '../roads/network';
import { isVehicleRoad } from '../vegetation/occupancy';
import type { ScatterItems } from '../vegetation/scatter';

/** What a vehicle model is used for. */
export type VehicleKind = 'car' | 'taxi' | 'van' | 'truck' | 'bus' | 'scooter';

/** All kinds, in the order the counts list them. */
export const VEHICLE_KINDS: readonly VehicleKind[] = [
  'car',
  'taxi',
  'van',
  'truck',
  'bus',
  'scooter',
];

/** Linear RGB. */
export type Rgb = readonly [number, number, number];

/** Size and paint of one vehicle model; its index is the Scatter model index. */
export interface VehicleShape {
  kind: VehicleKind;
  /** Footprint and height of the solid box, metres (front along +z of the model). */
  lengthM: number;
  widthM: number;
  heightM: number;
  /** Paint per instance; empty keeps the colours of the model. */
  palette: readonly Rgb[];
}

/** A round area kept free of vehicles. */
export interface Clearing {
  x: number;
  z: number;
  radiusM: number;
}

/** Solid box of one vehicle: centre of its footprint on the ground, turn, half extents. */
export interface VehicleBox {
  x: number;
  /** Ground height under the vehicle; the box rises from here. */
  y: number;
  z: number;
  /** Turn about the vertical axis, radians, like the Scatter items (front along +z at 0). */
  rot: number;
  /** Half width, half height, half length, metres. */
  half: [number, number, number];
}

/** Result of placeTraffic. */
export interface TrafficPlacement {
  items: ScatterItems;
  boxes: VehicleBox[];
  counts: Record<VehicleKind, number>;
}

/** Input of placeTraffic. */
export interface TrafficInput {
  grid: HeightGrid;
  roads: readonly Road[];
  /** The renderer's prepared road plans when available. */
  roadPlans?: readonly RoadPlan[];
  pois: readonly FeaturePoi[];
  locations: readonly WorldLocation[];
  /** Building outlines; no part of a vehicle may stand inside one. */
  footprints: FootprintIndex;
  shapes: readonly VehicleShape[];
  seed: number;
  /** Share of free kerb slots that get a parked vehicle, 0 to 1. */
  fill: number;
  /** Most vehicles in all; buses, taxis and scooters first, then the cars nearest the centre. */
  maxVehicles: number;
  /** Further areas to keep free, such as the start of the move-in ride. */
  clearings?: readonly Clearing[];
}

/** Tunables of the placement. */
export const TRAFFIC = {
  /** Streets that get a parking row on one kerb. */
  parkingKinds: ['residential', 'tertiary', 'secondary', 'unclassified'],
  /** Streets narrower than this keep both lanes free, metres. */
  minRoadWidthM: 5.2,
  /** Length of one parking slot along the kerb, metres. */
  slotM: 5.5,
  /** Gap between the side of a parked vehicle and the road edge, metres. */
  kerbGapM: 0.25,
  /** Free road on both sides of a junction, metres from the vehicle body. */
  junctionClearM: 12,
  /** Free road next to stairs and bridges, metres from the vehicle body. */
  structureClearM: 12,
  /** Free ground round every place point, metres from the vehicle body. */
  placeClearM: 14,
  /** Steepest grade along a vehicle and across it: steeper parking slots stay empty. */
  maxGrade: 0.06,
  maxCrossGrade: 0.08,
  /** A slot whose chord is shorter than this share of the vehicle length is too curved. */
  minChordShare: 0.96,
  /** Height of the vehicle above the terrain (the road ribbons lie a little above it). */
  liftM: 0.02,
  /** Free space kept round each vehicle against the next one, metres. */
  gapM: 0.35,
  /** Share of parking slots taken by a van, and by a box truck on main roads. */
  vanShare: 0.09,
  truckShare: 0.03,
  taxi: {
    /** A stand takes the kerb of a wide street this close, else a lay-by beside the nearest. */
    nearM: 25,
    searchM: 60,
    min: 3,
    max: 5,
    spacingM: 5.3,
    junctionClearM: 4,
    structureClearM: 5,
    /** Gap between a lay-by and the street it lies beside, metres. */
    layByGapM: 0.3,
    tries: 5,
  },
  bus: {
    searchM: 80,
    atStation: 3,
    spacingM: 13.5,
    avenue: 'Avenida do Mar',
    avenueEveryM: 300,
    avenueStartM: 120,
    /** Shifts tried along the road when a stop does not fit, metres. */
    shiftsM: [0, 15, -15, 30, -30, 45, -45],
  },
  scooter: {
    kinds: ['cafe', 'bar', 'restaurant', 'pub', 'ice_cream', 'fast_food'],
    clusterM: 45,
    searchM: 30,
    min: 2,
    max: 3,
    maxClusters: 80,
    roadKinds: [
      'residential',
      'tertiary',
      'secondary',
      'unclassified',
      'living_street',
      'pedestrian',
    ],
    maxGrade: 0.12,
  },
  /** Location number of the cathedral, the centre the cap keeps vehicles around. */
  centreLocationNr: 7,
} as const;

const MAIN_KINDS = new Set(['secondary', 'tertiary']);
const PARKING_KINDS = new Set<string>(TRAFFIC.parkingKinds);
const SCOOTER_POIS = new Set<string>(TRAFFIC.scooter.kinds);
const SCOOTER_ROADS = new Set<string>(TRAFFIC.scooter.roadKinds);

/** A polyline with its arc lengths. */
interface Line {
  points: readonly Vec2[];
  at: Float64Array;
  length: number;
}

function lineOf(points: readonly Vec2[]): Line {
  const at = new Float64Array(points.length);
  for (let i = 1; i < points.length; i += 1) {
    const [x0, z0] = points[i - 1];
    at[i] = at[i - 1] + Math.hypot(points[i][0] - x0, points[i][1] - z0);
  }
  return { points, at, length: at[points.length - 1] ?? 0 };
}

/** Point at arc length s, clamped to the line. */
function pointAt(line: Line, s: number): Vec2 {
  const { points, at } = line;
  if (s <= 0) return points[0];
  if (s >= line.length) return points[points.length - 1];
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (at[mid] <= s) lo = mid;
    else hi = mid;
  }
  const span = at[hi] - at[lo];
  const t = span > 1e-9 ? (s - at[lo]) / span : 0;
  return [
    points[lo][0] + (points[hi][0] - points[lo][0]) * t,
    points[lo][1] + (points[hi][1] - points[lo][1]) * t,
  ];
}

/** Nearest point on a line: arc length and distance. */
function project(line: Line, x: number, z: number): { s: number; distance: number } {
  let best = { s: 0, distance: Infinity };
  const { points, at } = line;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [ax, az] = points[i];
    const sx = points[i + 1][0] - ax;
    const sz = points[i + 1][1] - az;
    const length2 = sx * sx + sz * sz;
    if (length2 < 1e-12) continue;
    const t = Math.min(1, Math.max(0, ((x - ax) * sx + (z - az) * sz) / length2));
    const distance = Math.hypot(ax + sx * t - x, az + sz * t - z);
    if (distance < best.distance) best = { s: at[i] + Math.sqrt(length2) * t, distance };
  }
  return best;
}

/** Points with a radius in square cells, for "is anything within reach" queries. */
class PointHash {
  private readonly cells = new Map<number, number[]>();

  constructor(private readonly cell: number) {}

  private key(cx: number, cz: number): number {
    return (cx + 32768) * 65536 + (cz + 32768);
  }

  add(x: number, z: number, radius = 0): void {
    const key = this.key(Math.floor(x / this.cell), Math.floor(z / this.cell));
    const list = this.cells.get(key);
    if (list) list.push(x, z, radius);
    else this.cells.set(key, [x, z, radius]);
  }

  /** True if a stored point lies within reach + its own radius of (x, z). */
  near(x: number, z: number, reach: number, maxRadius = 0): boolean {
    const span = Math.ceil((reach + maxRadius) / this.cell);
    const cx = Math.floor(x / this.cell);
    const cz = Math.floor(z / this.cell);
    for (let dx = -span; dx <= span; dx += 1) {
      for (let dz = -span; dz <= span; dz += 1) {
        const list = this.cells.get(this.key(cx + dx, cz + dz));
        if (!list) continue;
        for (let i = 0; i < list.length; i += 3) {
          const limit = reach + list[i + 2];
          if ((list[i] - x) ** 2 + (list[i + 1] - z) ** 2 < limit * limit) return true;
        }
      }
    }
    return false;
  }
}

/** Footprint of a vehicle: centre, unit direction of its length, half length and half width. */
export interface Footprint {
  x: number;
  z: number;
  dx: number;
  dz: number;
  halfL: number;
  halfW: number;
}

/** True if two footprints overlap (separating axis test). */
export function footprintsOverlap(a: Footprint, b: Footprint): boolean {
  const tx = b.x - a.x;
  const tz = b.z - a.z;
  const axes: Vec2[] = [
    [a.dx, a.dz],
    [-a.dz, a.dx],
    [b.dx, b.dz],
    [-b.dz, b.dx],
  ];
  for (const [ax, az] of axes) {
    const ra =
      a.halfL * Math.abs(a.dx * ax + a.dz * az) + a.halfW * Math.abs(-a.dz * ax + a.dx * az);
    const rb =
      b.halfL * Math.abs(b.dx * ax + b.dz * az) + b.halfW * Math.abs(-b.dz * ax + b.dx * az);
    if (Math.abs(tx * ax + tz * az) >= ra + rb) return false;
  }
  return true;
}

/** Footprints already placed, found by cell. */
class FootprintHash {
  private readonly cells = new Map<number, Footprint[]>();
  private readonly cell = 16;

  private key(x: number, z: number): number {
    return (Math.floor(x / this.cell) + 32768) * 65536 + (Math.floor(z / this.cell) + 32768);
  }

  free(print: Footprint): boolean {
    const grown = { ...print, halfL: print.halfL + TRAFFIC.gapM / 2, halfW: print.halfW + 0.05 };
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        const list = this.cells.get(this.key(print.x + dx * this.cell, print.z + dz * this.cell));
        if (!list) continue;
        for (const other of list) if (footprintsOverlap(grown, other)) return false;
      }
    }
    return true;
  }

  add(print: Footprint): void {
    const key = this.key(print.x, print.z);
    const list = this.cells.get(key);
    if (list) list.push(print);
    else this.cells.set(key, [print]);
  }
}

/** Junctions: nodes where at least three road ends meet (a way through a node counts twice). */
export function findJunctions(roads: readonly Road[]): Vec2[] {
  const degree = new Map<string, { x: number; z: number; n: number }>();
  for (const road of roads) {
    if (road.tunnel || !isVehicleRoad(road.kind)) continue;
    road.points.forEach(([x, z], i) => {
      const key = `${x.toFixed(2)},${z.toFixed(2)}`;
      const end = i === 0 || i === road.points.length - 1;
      const entry = degree.get(key) ?? { x, z, n: 0 };
      entry.n += end ? 1 : 2;
      degree.set(key, entry);
    });
  }
  return [...degree.values()].filter((entry) => entry.n >= 3).map((entry) => [entry.x, entry.z]);
}

interface Candidate {
  model: number;
  x: number;
  y: number;
  z: number;
  rot: number;
  tint: Rgb;
  /** Lower first when the cap cuts. */
  priority: number;
}

const WHITE: Rgb = [1, 1, 1];

/** Clearances and slope limit of one kind of placement. */
interface Rules {
  junctionM: number;
  structureM: number;
  maxGrade: number;
}

const PARKING_RULES: Rules = {
  junctionM: TRAFFIC.junctionClearM,
  structureM: TRAFFIC.structureClearM,
  maxGrade: TRAFFIC.maxGrade,
};
const TAXI_RULES: Rules = {
  junctionM: TRAFFIC.taxi.junctionClearM,
  structureM: TRAFFIC.taxi.structureClearM,
  maxGrade: TRAFFIC.maxGrade,
};
const SCOOTER_RULES: Rules = {
  junctionM: TRAFFIC.taxi.junctionClearM,
  structureM: TRAFFIC.taxi.structureClearM,
  maxGrade: TRAFFIC.scooter.maxGrade,
};

/** Place all standing vehicles of a world. Same input, same output. */
export function placeTraffic(input: TrafficInput): TrafficPlacement {
  const { grid, footprints, shapes, seed } = input;
  const unit = (n: number): number => hashInt((n ^ seed) >>> 0) / 4294967296;
  const byKind = new Map<VehicleKind, number[]>();
  shapes.forEach((shape, index) => {
    const list = byKind.get(shape.kind) ?? [];
    list.push(index);
    byKind.set(shape.kind, list);
  });
  const pick = (kind: VehicleKind, key: number): number | null => {
    const list = byKind.get(kind);
    return list && list.length > 0 ? list[Math.floor(unit(key) * list.length) % list.length] : null;
  };
  const paint = (model: number, key: number): Rgb => {
    const palette = shapes[model].palette;
    if (palette.length === 0) return WHITE;
    return palette[Math.floor(unit(key) * palette.length) % palette.length];
  };

  const junctions = new PointHash(32);
  for (const [x, z] of findJunctions(input.roads)) junctions.add(x, z);
  const structures = new PointHash(32);
  for (const road of input.roads) {
    if (road.kind !== 'steps' && !road.bridge) continue;
    const line = lineOf(road.points);
    for (let s = 0; s <= line.length; s += 2) {
      const [x, z] = pointAt(line, s);
      structures.add(x, z);
    }
  }
  const places = new PointHash(64);
  let largestClearing: number = TRAFFIC.placeClearM;
  for (const location of input.locations) places.add(location.x, location.z, TRAFFIC.placeClearM);
  for (const clearing of input.clearings ?? []) {
    places.add(clearing.x, clearing.z, clearing.radiusM);
    largestClearing = Math.max(largestClearing, clearing.radiusM);
  }
  const centre = input.locations.find((l) => l.nr === TRAFFIC.centreLocationNr) ?? { x: 0, z: 0 };
  const taken = new FootprintHash();
  const plans = input.roadPlans ?? planRoads(input.roads, (x, z) => heightAt(grid, x, z));
  for (const plan of plans) {
    for (let i = 0; i < plan.marked.length; i++) {
      if (plan.marked[i] !== MARK_ZEBRA || plan.hidden[i]) continue;
      const [ax, az] = plan.line[i];
      const [bx, bz] = plan.line[i + 1];
      const length = Math.hypot(bx - ax, bz - az);
      if (length === 0) continue;
      taken.add({
        x: (ax + bx) / 2, z: (az + bz) / 2,
        dx: (bx - ax) / length, dz: (bz - az) / length,
        halfL: length / 2, halfW: plan.style.widthM / 2 + plan.style.sidewalkM,
      });
    }
  }
  const candidates: Candidate[] = [];

  /** Ground height under a footprint, or null where it may not stand. */
  function ground(print: Footprint, maxGrade: number): number | null {
    const { x, z, dx, dz, halfL, halfW } = print;
    const sx = -dz;
    const sz = dx;
    for (const [px, pz] of [
      [x + dx * halfL, z + dz * halfL],
      [x - dx * halfL, z - dz * halfL],
    ]) {
      if (!isInside(grid, px, pz, 4) || isSea(grid, px, pz)) return null;
    }
    // Slope first: it is cheap and rules out most of the hillside streets.
    const front = heightAt(grid, x + dx * halfL, z + dz * halfL);
    const rear = heightAt(grid, x - dx * halfL, z - dz * halfL);
    const left = heightAt(grid, x + sx * halfW, z + sz * halfW);
    const right = heightAt(grid, x - sx * halfW, z - sz * halfW);
    if (Math.abs(front - rear) > maxGrade * 2 * halfL) return null;
    if (Math.abs(left - right) > TRAFFIC.maxCrossGrade * 2 * halfW) return null;
    // Corners, the middle of each side and the centre; a bus gets probes every 2 to 3 m.
    const steps = Math.max(1, Math.ceil(halfL / 3));
    for (let i = -steps; i <= steps; i += 1) {
      const along = (halfL * i) / steps;
      for (const across of [-halfW, 0, halfW]) {
        if (footprints.contains(x + dx * along + sx * across, z + dz * along + sz * across)) {
          return null;
        }
      }
    }
    if (isSea(grid, x, z)) return null;
    return (front + rear + left + right) / 4 + TRAFFIC.liftM;
  }

  /** Clear of junctions, stairs, bridges and places by the given body distance. */
  function clear(print: Footprint, rules: Rules): boolean {
    const reach = print.halfL;
    if (junctions.near(print.x, print.z, rules.junctionM + reach)) return false;
    if (structures.near(print.x, print.z, rules.structureM + reach)) return false;
    return !places.near(print.x, print.z, reach, largestClearing);
  }

  /** Add a vehicle if its footprint is free; returns true if it was added. */
  function add(
    model: number,
    print: Footprint,
    facing: Vec2,
    tint: Rgb,
    priority: number,
    rules: Rules,
  ): boolean {
    if (!clear(print, rules) || !taken.free(print)) return false;
    const y = ground(print, rules.maxGrade);
    if (y === null) return false;
    taken.add(print);
    candidates.push({
      model,
      x: print.x,
      y,
      z: print.z,
      rot: Math.atan2(facing[0], facing[1]),
      tint,
      priority,
    });
    return true;
  }

  /**
   * Footprint of a vehicle along a road at arc length s, at the kerb of the side (+1 left
   * of the drawing direction, -1 right); null if the road bends too much there.
   */
  function kerbSlot(
    line: Line,
    road: Road,
    s: number,
    side: number,
    shape: VehicleShape,
    layBy = false,
  ): { print: Footprint; facing: Vec2 } | null {
    const half = shape.lengthM / 2;
    if (s - half < 0 || s + half > line.length) return null;
    const [fx, fz] = pointAt(line, s + half);
    const [rx, rz] = pointAt(line, s - half);
    const chord = Math.hypot(fx - rx, fz - rz);
    if (chord < shape.lengthM * TRAFFIC.minChordShare) return null;
    const dx = (fx - rx) / chord;
    const dz = (fz - rz) / chord;
    const offset = layBy
      ? road.width_m / 2 + shape.widthM / 2 + TRAFFIC.taxi.layByGapM
      : road.width_m / 2 - shape.widthM / 2 - TRAFFIC.kerbGapM;
    // Left of the drawing direction (x east, z south, y up) is (dz, -dx).
    const nx = dz * side;
    const nz = -dx * side;
    const print = {
      x: (fx + rx) / 2 + nx * offset,
      z: (fz + rz) / 2 + nz * offset,
      dx,
      dz,
      halfL: half,
      halfW: shape.widthM / 2,
    };
    // Traffic keeps right: a vehicle at the left kerb faces against the drawing direction.
    const facing: Vec2 = side > 0 ? [-dx, -dz] : [dx, dz];
    return { print, facing };
  }

  /** Nearest road of the allowed kinds within reach of (x, z). */
  function nearestRoad(
    x: number,
    z: number,
    reach: number,
    accept: (road: Road) => boolean,
  ): { road: Road; line: Line; s: number; side: number } | null {
    let best: { road: Road; line: Line; s: number; side: number } | null = null;
    let bestDistance = reach;
    for (const road of input.roads) {
      if (road.tunnel || road.bridge || !accept(road)) continue;
      const line = lineOf(road.points);
      const hit = project(line, x, z);
      if (hit.distance >= bestDistance) continue;
      const [ax, az] = pointAt(line, Math.max(0, hit.s - 1));
      const [bx, bz] = pointAt(line, Math.min(line.length, hit.s + 1));
      // The side of the road the point lies on: positive is left of the drawing direction.
      const cross = (bx - ax) * (z - az) - (bz - az) * (x - ax);
      bestDistance = hit.distance;
      best = { road, line, s: hit.s, side: cross < 0 ? 1 : -1 };
    }
    return best;
  }

  // Buses: a row at the bus station, then one stop every few hundred metres on the sea front.
  const busModel = pick('bus', 11);
  if (busModel !== null) {
    const shape = shapes[busModel];
    const rules = PARKING_RULES;
    for (const poi of input.pois) {
      if (poi.kind !== 'bus_station') continue;
      const near = nearestRoad(poi.x, poi.z, TRAFFIC.bus.searchM, (road) => road.width_m >= 6);
      if (!near) continue;
      let placed = 0;
      for (let k = 0; k < 12 && placed < TRAFFIC.bus.atStation; k += 1) {
        const step = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * TRAFFIC.bus.spacingM;
        const slot = kerbSlot(near.line, near.road, near.s + step, near.side, shape);
        if (slot && add(busModel, slot.print, slot.facing, WHITE, 0, rules)) placed += 1;
      }
    }
    input.roads.forEach((road, index) => {
      if (road.tunnel || road.bridge || !(road.name ?? '').includes(TRAFFIC.bus.avenue)) return;
      if (!MAIN_KINDS.has(road.kind) || road.width_m < 6) return;
      const line = lineOf(road.points);
      const first = unit(index * 31 + 1) < 0.5 ? 1 : -1;
      for (let s = TRAFFIC.bus.avenueStartM; s < line.length; s += TRAFFIC.bus.avenueEveryM) {
        stop: for (const shift of TRAFFIC.bus.shiftsM) {
          for (const side of [first, -first]) {
            const slot = kerbSlot(line, road, s + shift, side, shape);
            if (slot && add(busModel, slot.print, slot.facing, WHITE, 0, rules)) break stop;
          }
        }
      }
    });
  }

  // Taxi ranks: three to five taxis in a row at the kerb next to each mapped stand.
  const taxiModel = pick('taxi', 13);
  if (taxiModel !== null) {
    const shape = shapes[taxiModel];
    const rules = TAXI_RULES;
    input.pois.forEach((poi, index) => {
      if (poi.kind !== 'taxi') return;
      const wide = (road: Road): boolean =>
        isVehicleRoad(road.kind) && road.width_m >= TRAFFIC.minRoadWidthM;
      const near =
        nearestRoad(poi.x, poi.z, TRAFFIC.taxi.nearM, wide) ??
        nearestRoad(poi.x, poi.z, TRAFFIC.taxi.nearM, (road) => isVehicleRoad(road.kind)) ??
        nearestRoad(poi.x, poi.z, TRAFFIC.taxi.searchM, wide);
      if (!near) return;
      const layBy = near.road.width_m < TRAFFIC.minRoadWidthM;
      const span = TRAFFIC.taxi.max - TRAFFIC.taxi.min + 1;
      const wanted = TRAFFIC.taxi.min + (Math.floor(unit(index * 7 + 3) * span) % span);
      let placed = 0;
      for (const side of [near.side, -near.side]) {
        for (let k = 0; k < wanted * TRAFFIC.taxi.tries && placed < wanted; k += 1) {
          const step = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * TRAFFIC.taxi.spacingM;
          const slot = kerbSlot(near.line, near.road, near.s + step, side, shape, layBy);
          if (slot && add(taxiModel, slot.print, slot.facing, WHITE, 1, rules)) placed += 1;
        }
        if (placed > 0) break;
      }
    });
  }

  // Cafe scooters park parallel outside the kerb and clear of intersecting ways.
  const scooterModel = pick('scooter', 17);
  if (scooterModel !== null) {
    const shape = shapes[scooterModel];
    const streets = createRoadIndex(input.roads);
    const clusters: FeaturePoi[] = [];
    for (const poi of input.pois) {
      if (!SCOOTER_POIS.has(poi.kind)) continue;
      const near = clusters.some(
        (c) => Math.hypot(c.x - poi.x, c.z - poi.z) < TRAFFIC.scooter.clusterM,
      );
      if (!near) clusters.push(poi);
    }
    clusters.sort(
      (a, b) =>
        Math.hypot(a.x - centre.x, a.z - centre.z) - Math.hypot(b.x - centre.x, b.z - centre.z),
    );
    const rules = SCOOTER_RULES;
    clusters.slice(0, TRAFFIC.scooter.maxClusters).forEach((poi, index) => {
      const near = nearestRoad(poi.x, poi.z, TRAFFIC.scooter.searchM, (road) =>
        SCOOTER_ROADS.has(road.kind),
      );
      if (!near) return;
      const wanted =
        unit(index * 5 + 2) < 0.5 ? TRAFFIC.scooter.min : TRAFFIC.scooter.max;
      const tint = paint(scooterModel, index * 5 + 4);
      const spacing = shape.lengthM + TRAFFIC.gapM;
      let placed = 0;
      for (let k = 0; k < wanted * 3 && placed < wanted; k += 1) {
        const step = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * spacing;
        const s = near.s + step;
        if (s < 1 || s > near.line.length - 1) continue;
        const [ax, az] = pointAt(near.line, s - 0.5);
        const [bx, bz] = pointAt(near.line, s + 0.5);
        const length = Math.hypot(bx - ax, bz - az);
        if (length < 0.5) continue;
        const tx = (bx - ax) / length;
        const tz = (bz - az) / length;
        const nx = tz * near.side;
        const nz = -tx * near.side;
        const offset = near.road.width_m / 2 + shape.widthM / 2 + TRAFFIC.kerbGapM;
        const print = {
          x: (ax + bx) / 2 + nx * offset,
          z: (az + bz) / 2 + nz * offset,
          dx: tx, dz: tz, halfL: shape.lengthM / 2, halfW: shape.widthM / 2,
        };
        if ([-1, 0, 1].some(end => streets.isRoad(
          print.x + tx * end * print.halfL, print.z + tz * end * print.halfL, print.halfW,
        ))) continue;
        // Alternate tints a little: neighbours rarely share a colour.
        const own = placed === 0 ? tint : paint(scooterModel, index * 5 + 6 + placed);
        if (add(scooterModel, print, [print.dx, print.dz], own, 1, rules)) placed += 1;
      }
    });
  }

  // Parked cars, vans and trucks: one kerb per street, every free slot filled at random.
  const cars = byKind.get('car') ?? [];
  if (cars.length > 0) {
    const rules = PARKING_RULES;
    input.roads.forEach((road, index) => {
      if (road.tunnel || road.bridge || !PARKING_KINDS.has(road.kind)) return;
      if (road.width_m < TRAFFIC.minRoadWidthM) return;
      const line = lineOf(road.points);
      const side = unit(index * 7 + 1) < 0.5 ? 1 : -1;
      const main = MAIN_KINDS.has(road.kind);
      const start = TRAFFIC.slotM / 2 + unit(index * 7 + 2) * TRAFFIC.slotM;
      for (let s = start, k = 0; s < line.length; s += TRAFFIC.slotM, k += 1) {
        const key = index * 4099 + k * 13;
        if (unit(key) >= input.fill) continue;
        const roll = unit(key + 1);
        let model: number | null = null;
        if (main && roll < TRAFFIC.truckShare) model = pick('truck', key + 2);
        else if (roll < TRAFFIC.truckShare + TRAFFIC.vanShare) model = pick('van', key + 2);
        if (model === null) model = cars[Math.floor(unit(key + 3) * cars.length) % cars.length];
        const shape = shapes[model];
        const jitter = (unit(key + 4) - 0.5) * 0.6;
        const slot = kerbSlot(line, road, s + jitter, side, shape);
        if (!slot) continue;
        const priority = 2 + Math.hypot(slot.print.x - centre.x, slot.print.z - centre.z);
        add(model, slot.print, slot.facing, paint(model, key + 5), priority, rules);
      }
    });
  }

  candidates.sort((a, b) => a.priority - b.priority);
  const kept = candidates.slice(0, Math.max(0, input.maxVehicles));
  const count = kept.length;
  const items: ScatterItems = {
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count),
    model: new Uint16Array(count),
    scale: new Float32Array(count).fill(1),
    scaleY: new Float32Array(count).fill(1),
    rot: new Float32Array(count),
    tint: new Float32Array(count * 3),
  };
  const counts = Object.fromEntries(VEHICLE_KINDS.map((kind) => [kind, 0])) as Record<
    VehicleKind,
    number
  >;
  const boxes: VehicleBox[] = [];
  kept.forEach((vehicle, n) => {
    const shape = shapes[vehicle.model];
    items.x[n] = vehicle.x;
    items.y[n] = vehicle.y;
    items.z[n] = vehicle.z;
    items.model[n] = vehicle.model;
    items.rot[n] = vehicle.rot;
    items.tint.set(vehicle.tint, n * 3);
    counts[shape.kind] += 1;
    boxes.push({
      x: vehicle.x,
      y: vehicle.y,
      z: vehicle.z,
      rot: vehicle.rot,
      half: [shape.widthM / 2, shape.heightM / 2, shape.lengthM / 2],
    });
  });
  return { items, boxes, counts };
}
