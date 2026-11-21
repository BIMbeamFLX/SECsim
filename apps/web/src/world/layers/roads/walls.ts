/**
 * Retaining walls beside graded roads: where the ground climbs or drops steeply right behind
 * the kerb, a stone wall and a level strip replace the batter. Pure functions.
 */
import type { Road } from '../../format';
import { MeshBuilder, type Rgb, type Vec3 } from './builder';
import { planRoads, type GroundAt, type PlanOptions, type RoadPlan } from './network';
import { createOccupancy, type OccupancyTest } from './occupancy';
import { pointAt } from './path';

/** Spacing of the wall cross-sections along the road, metres. */
export const WALL_SPACING_M = 4;
/** Smallest gap between the pavement edge and the wall face, metres. */
export const WALL_SETBACK_M = 0.3;
/** How far behind the wall the ground is probed, metres. */
export const WALL_PROBE_M = 1.8;
/** A wall is built where the ground changes by at least this within the probe, metres. */
export const WALL_MIN_M = 0.9;
/** Tallest wall face, metres; above it the natural batter carries on. */
export const WALL_MAX_M = 4;
/** How far from the road edge the start of the batter is searched, metres. */
export const WALL_SEARCH_M = 9;
/** Walls keep this distance to building footprints; layer and collider use the same, metres. */
export const WALL_BUILDING_MARGIN_M = 1;
const SEARCH_STEP_M = 0.5;
/** The batter starts where the ground has left the height of the road edge by this, metres. */
const BATTER_START_M = 0.3;
/** Width of the level strip kept beside the road on the valley side, metres. */
const FILL_STRIP_M = 0.9;
/** Height and thickness of the parapet on the valley side, metres. */
const PARAPET_M = 0.85;
const PARAPET_THICK_M = 0.3;
/** How far the wall reaches into the ground, metres. */
const WALL_FOOT_M = 0.4;
/**
 * On the valley side the level strip reaches back towards the centre line until the ground lies
 * this far below the kerb; walkers step up at most this much onto it, metres.
 */
export const KERB_STEP_M = 0.25;
/** The level strip covers at most this share of the half carriageway next to the wall. */
const KERB_REACH = 0.5;
const KERB_SEARCH_M = 0.25;
/** Height of the valley-side strip above the kerb, metres. */
const STRIP_LIFT_M = 0.02;

const STONE: Rgb = [0.92, 0.9, 0.86];
const STONE_FOOT: Rgb = [0.6, 0.6, 0.58];
const COPING: Rgb = [1.05, 1.03, 0.98];
/** Tint of the paved part of the valley-side strip that covers the sagging road edge. */
const PAVING: Rgb = [0.7, 0.68, 0.64];
/** Tint of the planted strip behind the coping; multiplies the stone texture. */
const EARTH: Rgb = [0.42, 0.72, 0.24];
const UP: Vec3 = [0, 1, 0];

/** One cross-section of a wall: its base line, the top and where the level strip ends. */
export interface WallStation {
  /** Foot of the wall face on the road side. */
  x: number;
  z: number;
  /** Unit vector pointing away from the road. */
  nx: number;
  nz: number;
  /**
   * Ground height at the foot of the wall (rise > 0), or the kerb height of the road on the
   * valley side (rise < 0), where the level strip and the parapet stand, metres.
   */
  base: number;
  /** Height of the wall top above base; negative for a wall that drops to the valley. */
  rise: number;
  /** Width of the level strip behind (rise > 0) or in front of (rise < 0) the face, metres. */
  strip: number;
  /** Rise < 0: how far the level strip reaches from the foot back towards the road, metres. */
  back: number;
}

/** Tests the wall builder needs to keep clear of other things. */
export interface WallBlockers {
  /** Whether a point lies on another road or path. */
  onRoad?: OccupancyTest;
  /** Whether a point lies inside a building. */
  inBuilding?: (x: number, z: number) => boolean;
}

/** Whether a plan can carry retaining walls: ground-level roads for vehicles. */
export function hasWalls(plan: RoadPlan): boolean {
  return plan.mode === 'surface' && plan.style.vehicle && plan.style.widthM >= 3;
}

/** Occupancy of all roads and paths above ground, for keeping walls off junctions. */
export function createWallBlocker(plans: readonly RoadPlan[]): OccupancyTest {
  return createOccupancy(plans, (plan) => plan.mode !== 'tunnel');
}

/**
 * Wall cross-sections on one side of a road (side 1 = left of the drawing direction).
 * Runs are returned separately; a run ends where the ground flattens or something is in the way.
 */
export function wallRuns(
  plan: RoadPlan,
  side: 1 | -1,
  groundAt: GroundAt,
  blockers: WallBlockers = {},
): WallStation[][] {
  const runs: WallStation[][] = [];
  if (!hasWalls(plan) || plan.length < WALL_SPACING_M) return runs;
  const edge = plan.style.widthM / 2 + plan.style.sidewalkM + WALL_SETBACK_M;
  const count = Math.max(1, Math.round(plan.length / WALL_SPACING_M));
  let run: WallStation[] = [];
  const close = (): void => {
    if (run.length > 1) runs.push(run);
    run = [];
  };
  for (let k = 0; k <= count; k += 1) {
    const at = (plan.length * k) / count;
    const p = pointAt(plan.line, plan.cum, at);
    const nx = p.tz * side;
    const nz = -p.tx * side;
    if (plan.hidden[Math.min(p.segment, plan.hidden.length - 1)]) {
      close();
      continue;
    }
    const foot = edge + batterStart(p.x + nx * edge, p.z + nz * edge, nx, nz, groundAt);
    const x = p.x + nx * foot;
    const z = p.z + nz * foot;
    const base = groundAt(x, z);
    const outer = groundAt(x + nx * WALL_PROBE_M, z + nz * WALL_PROBE_M);
    const change = outer - base;
    if (Math.abs(change) < WALL_MIN_M) {
      close();
      continue;
    }
    const midX = x + nx * WALL_PROBE_M * 0.5;
    const midZ = z + nz * WALL_PROBE_M * 0.5;
    const blocked =
      blockers.onRoad?.(x, z) ||
      blockers.onRoad?.(midX, midZ) ||
      blockers.inBuilding?.(x, z) ||
      blockers.inBuilding?.(midX, midZ);
    if (blocked) {
      close();
      continue;
    }
    let station: WallStation;
    if (change > 0) {
      const rise = Math.min(change, WALL_MAX_M);
      station = { x, z, nx, nz, base, rise, strip: (WALL_PROBE_M * rise) / change, back: 0 };
    } else {
      const kerb = Math.max(base, Math.min(groundAt(p.x, p.z), base + WALL_MAX_M));
      const back = kerbReach(p.x, p.z, nx, nz, foot, kerb, plan.style.widthM / 2, groundAt);
      const fx = x + nx * FILL_STRIP_M;
      const fz = z + nz * FILL_STRIP_M;
      const drop = Math.min(kerb - groundAt(fx, fz), WALL_MAX_M + kerb - base);
      const rise = -Math.max(drop, 0.2);
      station = { x, z, nx, nz, base: kerb, rise, strip: FILL_STRIP_M, back };
    }
    const previous = run[run.length - 1];
    if (previous && Math.sign(previous.rise) !== Math.sign(station.rise)) close();
    run.push(station);
  }
  close();
  return runs;
}

/**
 * Distance from the road edge to where the level strip ends and the batter begins: the first
 * point at which the ground has left the edge height by BATTER_START_M, searched outwards.
 */
function batterStart(x: number, z: number, nx: number, nz: number, groundAt: GroundAt): number {
  const base = groundAt(x, z);
  let previous = 0;
  for (let k = 1; k <= WALL_SEARCH_M / SEARCH_STEP_M; k += 1) {
    const d = k * SEARCH_STEP_M;
    const off = Math.abs(groundAt(x + nx * d, z + nz * d) - base);
    if (off > BATTER_START_M) {
      const t = (BATTER_START_M - previous) / (off - previous);
      return Math.max(d - SEARCH_STEP_M + t * SEARCH_STEP_M - 0.1, 0);
    }
    previous = off;
  }
  return 0;
}

/**
 * How far the level strip of a valley-side wall reaches from the foot back towards the centre
 * line (cx, cz): over the part of the road edge that sags below the kerb on the coarse terrain,
 * but no further than KERB_REACH of the half carriageway.
 */
function kerbReach(
  cx: number,
  cz: number,
  nx: number,
  nz: number,
  foot: number,
  kerb: number,
  half: number,
  groundAt: GroundAt,
): number {
  const nearest = half * (1 - KERB_REACH);
  let d = foot;
  while (
    d - KERB_SEARCH_M >= nearest &&
    groundAt(cx + nx * d, cz + nz * d) < kerb - KERB_STEP_M
  ) {
    d -= KERB_SEARCH_M;
  }
  return Math.max(foot - d, WALL_SETBACK_M);
}

function at(station: WallStation, out: number, y: number): Vec3 {
  return [station.x + station.nx * out, y, station.z + station.nz * out];
}

function cutSegment(a: WallStation, b: WallStation, builder: MeshBuilder): void {
  const toRoad: Vec3 = [-a.nx, 0, -a.nz];
  const topA = a.base + a.rise;
  const topB = b.base + b.rise;
  builder.quadFacing(
    at(a, 0, a.base - WALL_FOOT_M), at(b, 0, b.base - WALL_FOOT_M), at(b, 0, topB),
    at(a, 0, topA), toRoad, STONE_FOOT, STONE,
  );
  const coping = Math.min(0.4, a.strip, b.strip);
  builder.quadFacing(
    at(a, 0, topA), at(b, 0, topB), at(b, coping, topB), at(a, coping, topA), UP, COPING,
  );
  builder.quadFacing(
    at(a, coping, topA), at(b, coping, topB), at(b, b.strip, topB), at(a, a.strip, topA), UP,
    EARTH,
  );
}

function fillSegment(
  a: WallStation,
  b: WallStation,
  builder: MeshBuilder,
  groundAt: GroundAt,
): void {
  const toRoad: Vec3 = [-a.nx, 0, -a.nz];
  const away: Vec3 = [a.nx, 0, a.nz];
  const inner = a.strip - PARAPET_THICK_M;
  const lift = STRIP_LIFT_M;
  if (a.back > WALL_SETBACK_M || b.back > WALL_SETBACK_M) {
    builder.quadFacing(
      at(a, -a.back, a.base + lift), at(b, -b.back, b.base + lift),
      at(b, -WALL_SETBACK_M, b.base + lift), at(a, -WALL_SETBACK_M, a.base + lift), UP, PAVING,
    );
  }
  const [lowA, lowB] = [a, b].map((s) => {
    const [x, , z] = at(s, -s.back, 0);
    return Math.min(groundAt(x, z), s.base) - WALL_FOOT_M;
  });
  builder.quadFacing(
    at(a, -a.back, lowA), at(b, -b.back, lowB), at(b, -b.back, b.base + lift),
    at(a, -a.back, a.base + lift), toRoad, STONE_FOOT, STONE,
  );
  builder.quadFacing(
    at(a, -WALL_SETBACK_M, a.base + lift), at(b, -WALL_SETBACK_M, b.base + lift),
    at(b, inner, b.base + lift), at(a, inner, a.base + lift), UP, EARTH,
  );
  builder.quadFacing(
    at(a, inner, a.base), at(b, inner, b.base), at(b, inner, b.base + PARAPET_M),
    at(a, inner, a.base + PARAPET_M), toRoad, STONE_FOOT, STONE,
  );
  builder.quadFacing(
    at(a, inner, a.base + PARAPET_M), at(b, inner, b.base + PARAPET_M),
    at(b, b.strip, b.base + PARAPET_M), at(a, a.strip, a.base + PARAPET_M), UP, COPING,
  );
  builder.quadFacing(
    at(a, a.strip, a.base + a.rise - WALL_FOOT_M), at(b, b.strip, b.base + b.rise - WALL_FOOT_M),
    at(b, b.strip, b.base + PARAPET_M), at(a, a.strip, a.base + PARAPET_M), away, STONE_FOOT,
    STONE,
  );
}

function endCap(station: WallStation, towards: Vec3, builder: MeshBuilder): void {
  if (station.rise > 0) {
    const top = station.base + station.rise;
    builder.triangleFacing(
      at(station, 0, station.base - WALL_FOOT_M), at(station, 0, top),
      at(station, station.strip, top), towards, STONE,
    );
    return;
  }
  const inner = station.strip - PARAPET_THICK_M;
  const top = station.base + PARAPET_M;
  const foot = station.base + station.rise - WALL_FOOT_M;
  builder.quadFacing(
    at(station, inner, foot), at(station, station.strip, foot), at(station, station.strip, top),
    at(station, inner, top), towards, STONE_FOOT, STONE,
  );
  const level = station.base + STRIP_LIFT_M;
  builder.quadFacing(
    at(station, -station.back, foot), at(station, inner, foot), at(station, inner, level),
    at(station, -station.back, level), towards, STONE_FOOT, STONE,
  );
}

/**
 * Add the walls of one road to the builder. With inside, only segments whose centre passes the
 * test are built, so a road can be shared between tiles without duplicates.
 */
export function buildWalls(
  plan: RoadPlan,
  groundAt: GroundAt,
  builder: MeshBuilder,
  blockers: WallBlockers = {},
  inside?: (x: number, z: number) => boolean,
): number {
  let built = 0;
  for (const side of [1, -1] as const) {
    for (const run of wallRuns(plan, side, groundAt, blockers)) {
      for (let k = 0; k < run.length - 1; k += 1) {
        const a = run[k];
        const b = run[k + 1];
        if (inside && !inside((a.x + b.x) / 2, (a.z + b.z) / 2)) continue;
        if (a.rise > 0) cutSegment(a, b, builder);
        else fillSegment(a, b, builder, groundAt);
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const length = Math.hypot(dx, dz) || 1;
        if (k === 0) endCap(a, [-dx / length, 0, -dz / length], builder);
        if (k === run.length - 2) endCap(b, [dx / length, 0, dz / length], builder);
        built += 1;
      }
    }
  }
  return built;
}

/** Triangle mesh of the retaining walls of one road for the physics world. */
export interface WallCollider {
  id: string | number;
  vertices: Float32Array;
  indices: Uint32Array;
}

/**
 * Collider meshes of all retaining walls, identical to what the roads layer renders. Pass the
 * same roads, ground function and building test the layer uses.
 */
export function buildWallColliders(
  roads: readonly Road[],
  groundAt: GroundAt,
  inBuilding?: (x: number, z: number) => boolean,
  options: PlanOptions = {},
): WallCollider[] {
  const plans = planRoads(roads, groundAt, options);
  const blockers: WallBlockers = { onRoad: createWallBlocker(plans), inBuilding };
  const out: WallCollider[] = [];
  for (const plan of plans) {
    if (!hasWalls(plan)) continue;
    const builder = new MeshBuilder();
    if (buildWalls(plan, groundAt, builder, blockers) === 0) continue;
    const arrays = builder.toArrays();
    out.push({ id: plan.road.id, vertices: arrays.positions, indices: arrays.indices });
  }
  return out;
}
