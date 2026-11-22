/**
 * Where the market stalls, the Monte basket sledges and the parked rideables stand: rows in
 * the courtyard of the market hall and along walls near the market places, a queue of sledges
 * at the side of the road down from Monte, fronts downhill, and a kick scooter and a skateboard
 * against a wall at the cowork and the flat. Pure, no three.
 */
import { pointInRing } from '../../footprints';
import type { Road, Vec2 } from '../../format';
import { isVehicleRoad } from '../vegetation/occupancy';

/** A placed model on the ground; rot turns the model's front (+z) towards (sin rot, cos rot). */
export interface Spot {
  x: number;
  z: number;
  rot: number;
}

/** A disc nothing may be placed in. */
export interface KeepAway {
  x: number;
  z: number;
  r: number;
}

/** What the placement needs to know about the ground. */
export interface PropGround {
  /** Walkable, and no building or carriageway within radius of (x, z). */
  free(x: number, z: number, radius: number): boolean;
  /** Unit vector pointing away from the nearest wall within reach, and its distance. */
  wall(x: number, z: number, reach: number): { x: number; z: number; distance: number } | null;
  /** Terrain height. */
  height(x: number, z: number): number;
}

/** Room a stall takes, centred on its origin: along the counter and front to back, metres. */
export const STALL_FOOTPRINT = { widthM: 3.1, depthM: 1.9 } as const;

/** Most a stall's ground may rise or fall across its footprint, metres. */
export const STALL_MAX_DROP_M = 0.45;

/** Corners of a stall footprint at a spot, grown by inflateM on every side. */
export function stallCorners(spot: Spot, inflateM = 0): Vec2[] {
  const halfWidth = STALL_FOOTPRINT.widthM / 2 + inflateM;
  const halfDepth = STALL_FOOTPRINT.depthM / 2 + inflateM;
  const fx = Math.sin(spot.rot);
  const fz = Math.cos(spot.rot);
  // The model's +x axis after the turn.
  const sx = fz;
  const sz = -fx;
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => [
    spot.x + sx * a * halfWidth + fx * b * halfDepth,
    spot.z + sz * a * halfWidth + fz * b * halfDepth,
  ]);
}

/** Options of courtyardStalls. */
export interface CourtyardOptions {
  /** Distance between stall centres along a row, metres. */
  pitchM: number;
  /** Gap kept to the courtyard walls, metres. */
  marginM: number;
  /** Most stalls placed; rows fill from their middle outwards. */
  max: number;
}

/**
 * Stalls in two rows along the long side of a courtyard, backs to the walls, fronts towards
 * the aisle in the middle (one row in the middle of a narrow courtyard).
 */
export function courtyardStalls(court: readonly Vec2[], options: CourtyardOptions): Spot[] {
  if (court.length < 3) return [];
  let ux = 1;
  let uz = 0;
  let longest = 0;
  for (let i = 0; i < court.length; i += 1) {
    const [ax, az] = court[i];
    const [bx, bz] = court[(i + 1) % court.length];
    const length = Math.hypot(bx - ax, bz - az);
    if (length > longest) {
      longest = length;
      ux = (bx - ax) / length;
      uz = (bz - az) / length;
    }
  }
  const vx = -uz;
  const vz = ux;
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const [x, z] of court) {
    const u = x * ux + z * uz;
    const v = x * vx + z * vz;
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  const depth = STALL_FOOTPRINT.depthM;
  const width = STALL_FOOTPRINT.widthM;
  const aisle = 1.6;
  const rows: { v: number; facing: number }[] =
    v1 - v0 >= 2 * (depth + options.marginM) + aisle
      ? [
          { v: v0 + options.marginM + depth / 2, facing: 1 },
          { v: v1 - options.marginM - depth / 2, facing: -1 },
        ]
      : [{ v: (v0 + v1) / 2, facing: 1 }];
  const candidates: { spot: Spot; order: number }[] = [];
  const middle = (u0 + u1) / 2;
  for (const row of rows) {
    for (let u = u0 + options.marginM + width / 2; u <= u1 - options.marginM - width / 2;
      u += options.pitchM) {
      const fx = vx * row.facing;
      const fz = vz * row.facing;
      const spot = {
        x: ux * u + vx * row.v,
        z: uz * u + vz * row.v,
        rot: Math.atan2(fx, fz),
      };
      const inside = stallCorners(spot, 0.2).every(([x, z]) => pointInRing(court, x, z));
      if (inside) candidates.push({ spot, order: Math.abs(u - middle) });
    }
  }
  candidates.sort((a, b) => a.order - b.order);
  return candidates.slice(0, options.max).map((c) => c.spot);
}

/** Options of stallsNear. */
export interface NearOptions {
  count: number;
  /** Search ring radii around the anchor, metres. */
  minM: number;
  maxM: number;
  /** A wall this close counts as a back wall, metres. */
  wallReachM: number;
  /** Least distance between two stall centres, metres. */
  spacingM: number;
  keepAway: readonly KeepAway[];
  /** Where stalls may stand at all (say, along one building); everywhere if absent. */
  within?: (x: number, z: number) => boolean;
}

/** Distance from (x, z) to the outline of a ring, metres. */
export function distanceToRing(ring: readonly Vec2[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const lengthSq = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = lengthSq > 0
      ? Math.min(Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / lengthSq, 0), 1)
      : 0;
    best = Math.min(best, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
  }
  return best;
}

/**
 * Up to count stalls on free, level ground around an anchor, nearest first: backs to a wall
 * where one is near (fronts to the street), else facing the anchor on open ground.
 */
export function stallsNear(anchor: Vec2, ground: PropGround, options: NearOptions): Spot[] {
  const spots: Spot[] = [];
  const blocked = (x: number, z: number): boolean =>
    options.keepAway.some((k) => Math.hypot(x - k.x, z - k.z) < k.r) ||
    spots.some((s) => Math.hypot(x - s.x, z - s.z) < options.spacingM);
  for (let pass = 0; pass < 2 && spots.length < options.count; pass += 1) {
    for (let r = options.minM; r <= options.maxM && spots.length < options.count; r += 1.5) {
      const steps = Math.max(8, Math.round((Math.PI * 2 * r) / 1.5));
      for (let i = 0; i < steps && spots.length < options.count; i += 1) {
        const angle = (i / steps) * Math.PI * 2;
        const x = anchor[0] + Math.cos(angle) * r;
        const z = anchor[1] + Math.sin(angle) * r;
        if (blocked(x, z) || (options.within && !options.within(x, z))) continue;
        if (!ground.free(x, z, 0.5)) continue;
        const wall = ground.wall(x, z, options.wallReachM);
        if (pass === 0 && !wall) continue;
        const rot = wall
          ? Math.atan2(wall.x, wall.z)
          : Math.atan2(anchor[0] - x, anchor[1] - z);
        const spot = { x, z, rot };
        const corners = stallCorners(spot, 0.1);
        if (!corners.every(([cx, cz]) => ground.free(cx, cz, 0.2))) continue;
        const base = ground.height(x, z);
        if (corners.some(([cx, cz]) => Math.abs(ground.height(cx, cz) - base) > STALL_MAX_DROP_M)) {
          continue;
        }
        spots.push(spot);
      }
    }
  }
  return spots;
}

/** Options of sledgeQueue. */
export interface SledgeOptions {
  count: number;
  /** Distance between sledges in the queue, metres. */
  spacingM: number;
  /** Farthest road from the point of interest, metres. */
  maxDistanceM: number;
  /** Gap between a sledge's centre line and the road edge, metres. */
  edgeM: number;
}

/**
 * Basket sledges in a queue on the vehicle road nearest to a point, at its right edge seen
 * downhill, fronts downhill; the first stands level with the point, the others wait uphill of
 * it (the queue moves down the road where it would run off its uphill end).
 */
export function sledgeQueue(
  poi: Vec2,
  roads: readonly Road[],
  height: (x: number, z: number) => number,
  options: SledgeOptions,
): Spot[] {
  let best: { road: Road; segment: number; t: number; distance: number } | null = null;
  for (const road of roads) {
    if (road.tunnel || road.bridge || !isVehicleRoad(road.kind)) continue;
    for (let i = 0; i + 1 < road.points.length; i += 1) {
      const [ax, az] = road.points[i];
      const [bx, bz] = road.points[i + 1];
      const lengthSq = (bx - ax) ** 2 + (bz - az) ** 2;
      if (lengthSq < 1e-6) continue;
      const t = Math.min(Math.max(((poi[0] - ax) * (bx - ax) + (poi[1] - az) * (bz - az)) /
        lengthSq, 0), 1);
      const distance = Math.hypot(ax + (bx - ax) * t - poi[0], az + (bz - az) * t - poi[1]);
      if (!best || distance < best.distance) best = { road, segment: i, t, distance };
    }
  }
  if (!best || best.distance > options.maxDistanceM) return [];
  const points = best.road.points;
  const chain = [0];
  for (let i = 1; i < points.length; i += 1) {
    chain.push(chain[i - 1] + Math.hypot(points[i][0] - points[i - 1][0],
      points[i][1] - points[i - 1][1]));
  }
  const at = (s: number): [Vec2, Vec2] => {
    let i = 1;
    while (i < points.length - 1 && chain[i] < s) i += 1;
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const length = Math.max(chain[i] - chain[i - 1], 1e-9);
    const t = (s - chain[i - 1]) / length;
    return [[ax + (bx - ax) * t, az + (bz - az) * t], [(bx - ax) / length, (bz - az) / length]];
  };
  const end = chain[chain.length - 1];
  let start = chain[best.segment] + (chain[best.segment + 1] - chain[best.segment]) * best.t;
  const probe = 8;
  const [ahead] = at(Math.min(start + probe, end));
  const [behind] = at(Math.max(start - probe, 0));
  const downhill = height(ahead[0], ahead[1]) <= height(behind[0], behind[1]) ? 1 : -1;
  const queue = (options.count - 1) * options.spacingM;
  start = downhill > 0
    ? Math.min(Math.max(start, queue), end)
    : Math.max(Math.min(start, end - queue), 0);
  const offset = Math.max(0, best.road.width_m / 2 - options.edgeM);
  const spots: Spot[] = [];
  for (let k = 0; k < options.count; k += 1) {
    const s = start - downhill * k * options.spacingM;
    if (s < 0 || s > end) break;
    const [[x, z], [dx, dz]] = at(s);
    const fx = dx * downhill;
    const fz = dz * downhill;
    // Right of the direction of travel in the x east, z south frame.
    spots.push({ x: x - fz * offset, z: z + fx * offset, rot: Math.atan2(fx, fz) });
  }
  return spots;
}

/** Options of parkingSpots. */
export interface ParkingOptions {
  count: number;
  minM: number;
  maxM: number;
  /** The wall a rideable leans against must be this close, metres. */
  wallReachM: number;
  spacingM: number;
  keepAway: readonly KeepAway[];
}

/** Spots against a wall near an anchor, the model's length along the wall, nearest first. */
export function parkingSpots(anchor: Vec2, ground: PropGround, options: ParkingOptions): Spot[] {
  const spots: Spot[] = [];
  for (let r = options.minM; r <= options.maxM && spots.length < options.count; r += 0.5) {
    const steps = Math.max(8, Math.round((Math.PI * 2 * r) / 0.5));
    for (let i = 0; i < steps && spots.length < options.count; i += 1) {
      const angle = (i / steps) * Math.PI * 2;
      const x = anchor[0] + Math.cos(angle) * r;
      const z = anchor[1] + Math.sin(angle) * r;
      if (options.keepAway.some((k) => Math.hypot(x - k.x, z - k.z) < k.r)) continue;
      if (spots.some((s) => Math.hypot(x - s.x, z - s.z) < options.spacingM)) continue;
      if (!ground.free(x, z, 0.35)) continue;
      const wall = ground.wall(x, z, options.wallReachM);
      if (!wall) continue;
      spots.push({ x, z, rot: Math.atan2(-wall.z, wall.x) });
    }
  }
  return spots;
}
