/** Stairs along a path: level treads that follow the slope, with risers and side skirts. */
import { hash2 } from '../../../util/random';
import type { Road } from '../../format';
import { MeshBuilder, type Rgb, type Vec3 } from './builder';
import { planRoads, type GroundAt, type PlanOptions, type RoadPlan } from './network';
import { pointAt } from './path';

/** Target height of one riser, metres. */
export const RISER_M = 0.165;
/** Shortest and longest tread, metres; flat stretches become long landings. */
export const TREAD_MIN_M = 0.34;
export const TREAD_MAX_M = 2.4;
/** Height of a tread above the highest ground point below it, metres. */
export const TREAD_LIFT_M = 0.03;

const UP: Vec3 = [0, 1, 0];
const SKIRT_DEPTH_M = 0.25;

function shade(value: number): Rgb {
  return [value, value, value * 1.01];
}

/** One tread of a staircase. */
export interface StepInfo {
  /** Arc length of the near edge and length of the tread, metres. */
  at: number;
  run: number;
  /** Height of the tread surface, metres. */
  level: number;
}

/** Tread layout of a staircase: where every step starts, how long it is and how high. */
export function layoutSteps(plan: RoadPlan, groundAt: GroundAt): StepInfo[] {
  const steps: StepInfo[] = [];
  const half = plan.style.widthM / 2;
  let s = 0;
  while (s < plan.length - 0.05) {
    const p0 = pointAt(plan.line, plan.cum, s);
    const probe = pointAt(plan.line, plan.cum, Math.min(s + 1, plan.length));
    const reach = Math.max(Math.hypot(probe.x - p0.x, probe.z - p0.z), 0.2);
    const slope = Math.abs(groundAt(probe.x, probe.z) - groundAt(p0.x, p0.z)) / reach;
    let run = Math.min(Math.max(RISER_M / Math.max(slope, 1e-4), TREAD_MIN_M), TREAD_MAX_M);
    if (plan.length - (s + run) < TREAD_MIN_M) run = plan.length - s;
    const p1 = pointAt(plan.line, plan.cum, s + run);
    const level =
      Math.max(
        groundAt(p0.x, p0.z),
        groundAt(p1.x, p1.z),
        groundAt(p0.x + p0.tz * half, p0.z - p0.tx * half),
        groundAt(p0.x - p0.tz * half, p0.z + p0.tx * half),
        groundAt(p1.x + p1.tz * half, p1.z - p1.tx * half),
        groundAt(p1.x - p1.tz * half, p1.z + p1.tx * half),
      ) + TREAD_LIFT_M;
    steps.push({ at: s, run, level });
    s += run;
  }
  return steps;
}

/**
 * Add the stairs of one steps way to the builder. With inside, only steps whose centre passes
 * the test are built, so a way can be shared between tiles without duplicates.
 */
export function buildSteps(
  plan: RoadPlan,
  groundAt: GroundAt,
  builder: MeshBuilder,
  inside?: (x: number, z: number) => boolean,
): number {
  const steps = layoutSteps(plan, groundAt);
  const half = plan.style.widthM / 2;
  let built = 0;
  for (let k = 0; k < steps.length; k += 1) {
    const step = steps[k];
    const p0 = pointAt(plan.line, plan.cum, step.at);
    const p1 = pointAt(plan.line, plan.cum, step.at + step.run);
    if (inside && !inside((p0.x + p1.x) / 2, (p0.z + p1.z) / 2)) continue;
    built += 1;
    const y = step.level;
    const l0: Vec3 = [p0.x + p0.tz * half, y, p0.z - p0.tx * half];
    const r0: Vec3 = [p0.x - p0.tz * half, y, p0.z + p0.tx * half];
    const l1: Vec3 = [p1.x + p1.tz * half, y, p1.z - p1.tx * half];
    const r1: Vec3 = [p1.x - p1.tz * half, y, p1.z + p1.tx * half];
    const tone = 0.86 + 0.2 * hash2(plan.index, k, 77);
    const before = k > 0 ? steps[k - 1].level : Math.min(groundAt(l0[0], l0[2]), y) - 0.1;
    const after =
      k + 1 < steps.length ? steps[k + 1].level : Math.min(groundAt(l1[0], l1[2]), y) - 0.1;
    const nose = shade(tone * 1.05);
    const inner = shade(tone * 0.72);
    const nearIsNose = before <= after;
    builder.quadFacing(l0, r0, r1, l1, UP, nearIsNose ? nose : inner, nearIsNose ? inner : nose);

    const back: Vec3 = [-p0.tx, 0, -p0.tz];
    const front: Vec3 = [p1.tx, 0, p1.tz];
    const riser = shade(tone * 0.6);
    const foot = shade(tone * 0.42);
    if (before < y - 0.01) {
      builder.quadFacing(
        [l0[0], before, l0[2]], [r0[0], before, r0[2]], r0, l0, back, foot, riser,
      );
    }
    if (after < y - 0.01) {
      builder.quadFacing(
        [l1[0], after, l1[2]], [r1[0], after, r1[2]], r1, l1, front, foot, riser,
      );
    }
    const side = shade(tone * 0.66);
    const sides: [Vec3, Vec3, Vec3][] = [
      [l0, l1, [p0.tz, 0, -p0.tx]],
      [r0, r1, [-p0.tz, 0, p0.tx]],
    ];
    for (const [a, b, out] of sides) {
      const ya = Math.min(groundAt(a[0], a[2]), y) - SKIRT_DEPTH_M;
      const yb = Math.min(groundAt(b[0], b[2]), y) - SKIRT_DEPTH_M;
      builder.quadFacing([a[0], ya, a[2]], [b[0], yb, b[2]], b, a, out, foot, side);
    }
  }
  return built;
}

/** Triangle mesh of one staircase for the physics world. */
export interface StairCollider {
  id: string | number;
  vertices: Float32Array;
  indices: Uint32Array;
}

/**
 * Collider meshes of all stairs, identical to what the roads layer renders. Without them the
 * player walks on the terrain below the treads, up to one riser lower.
 */
export function buildStairColliders(
  roads: readonly Road[],
  groundAt: GroundAt,
  options: PlanOptions = {},
): StairCollider[] {
  const out: StairCollider[] = [];
  for (const plan of planRoads(roads, groundAt, options)) {
    if (plan.mode !== 'steps') continue;
    const builder = new MeshBuilder();
    buildSteps(plan, groundAt, builder);
    const arrays = builder.toArrays();
    if (arrays.indices.length === 0) continue;
    out.push({ id: plan.road.id, vertices: arrays.positions, indices: arrays.indices });
  }
  return out;
}

/** Largest height the ramp may deviate from the tread centres it replaces, metres. */
export const RAMP_TOLERANCE_M = 0.05;
/** Longest stretch of ramp without a cross-section, metres. */
const RAMP_MAX_SPAN_M = 12;

/** One cross-section of a stair ramp: arc length along the way and surface height. */
export interface RampStation {
  at: number;
  y: number;
}

function keepRampPoints(points: readonly RampStation[], tolerance: number): RampStation[] {
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [from, to] = stack.pop() as [number, number];
    const a = points[from];
    const b = points[to];
    const span = Math.max(b.at - a.at, 1e-6);
    let worst = tolerance;
    let index = -1;
    for (let k = from + 1; k < to; k += 1) {
      const y = a.y + ((b.y - a.y) * (points[k].at - a.at)) / span;
      const error = Math.abs(points[k].y - y);
      if (error > worst) {
        worst = error;
        index = k;
      }
    }
    if (index < 0 && b.at - a.at > RAMP_MAX_SPAN_M && to - from > 1) index = (from + to) >> 1;
    if (index < 0) continue;
    keep[index] = 1;
    stack.push([from, index], [index, to]);
  }
  return points.filter((_, k) => keep[k] === 1);
}

/**
 * Height profile of the ramp that stands in for a staircase: it passes through the centre of
 * every tread within RAMP_TOLERANCE_M, so a walker is at most half a riser off the drawn steps.
 */
export function rampProfile(plan: RoadPlan, groundAt: GroundAt): RampStation[] {
  const steps = layoutSteps(plan, groundAt);
  if (steps.length === 0) return [];
  const centres: RampStation[] = [{ at: 0, y: steps[0].level }];
  for (const step of steps) centres.push({ at: step.at + step.run / 2, y: step.level });
  centres.push({ at: plan.length, y: steps[steps.length - 1].level });
  const kept = keepRampPoints(centres, RAMP_TOLERANCE_M);
  const out: RampStation[] = [];
  let corner = 1;
  for (let k = 0; k < kept.length; k += 1) {
    const next = kept[k];
    while (k > 0 && corner < plan.cum.length - 1 && plan.cum[corner] < next.at - 0.05) {
      const previous = out[out.length - 1];
      const at = plan.cum[corner];
      if (at > previous.at + 0.05) {
        const t = (at - previous.at) / (next.at - previous.at);
        out.push({ at, y: previous.y + (next.y - previous.y) * t });
      }
      corner += 1;
    }
    out.push(next);
  }
  return out;
}

/**
 * One ramp per staircase for the physics world instead of single steps: a strip through the
 * tread centres with skirts down into the ground, so nobody walks in under a raised flight.
 */
export function buildStairRamps(
  roads: readonly Road[],
  groundAt: GroundAt,
  options: PlanOptions = {},
): StairCollider[] {
  const out: StairCollider[] = [];
  for (const plan of planRoads(roads, groundAt, options)) {
    if (plan.mode !== 'steps') continue;
    const profile = rampProfile(plan, groundAt);
    if (profile.length < 2) continue;
    const half = plan.style.widthM / 2;
    const vertices = new Float32Array(profile.length * 12);
    const indices: number[] = [];
    profile.forEach((station, k) => {
      const p = pointAt(plan.line, plan.cum, station.at);
      const lx = p.x + p.tz * half;
      const lz = p.z - p.tx * half;
      const rx = p.x - p.tz * half;
      const rz = p.z + p.tx * half;
      const lowL = Math.min(groundAt(lx, lz), station.y) - SKIRT_DEPTH_M;
      const lowR = Math.min(groundAt(rx, rz), station.y) - SKIRT_DEPTH_M;
      vertices.set([lx, station.y, lz, rx, station.y, rz, lx, lowL, lz, rx, lowR, rz], k * 12);
      if (k === 0) return;
      const a = (k - 1) * 4;
      const b = k * 4;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
      indices.push(a + 2, a, b + 2, a, b, b + 2);
      indices.push(a + 1, a + 3, b + 1, a + 3, b + 3, b + 1);
    });
    out.push({ id: plan.road.id, vertices, indices: new Uint32Array(indices) });
  }
  return out;
}
