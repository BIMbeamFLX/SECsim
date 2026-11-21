/** Stairs along a path: level treads that follow the slope, with risers and side skirts. */
import { hash2 } from '../../../util/random';
import type { Road } from '../../format';
import { MeshBuilder, type Rgb, type Vec3 } from './builder';
import { planRoads, type GroundAt, type PlanOptions, type RoadPlan } from './network';
import { createOccupancy, type OccupancyTest } from './occupancy';
import { pointAt } from './path';

/** Target height of one riser, metres. */
export const RISER_M = 0.165;
/** Shortest and longest tread, metres; flat stretches become long landings. */
export const TREAD_MIN_M = 0.34;
export const TREAD_MAX_M = 2.4;
/** Height of a tread above the highest ground point below it, metres. */
export const TREAD_LIFT_M = 0.03;
/** Largest fall of the ground under one tread, metres; longer treads are split. */
export const MAX_TREAD_DROP_M = 1.5 * RISER_M;

const UP: Vec3 = [0, 1, 0];
const SKIRT_DEPTH_M = 0.25;
/** Resolution of the search for the end of a flight at the edge of another way, metres. */
const TRIM_STEP_M = 0.1;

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

/** Arc-length range of a steps way that carries the flight, metres. */
export interface StairSpan {
  from: number;
  to: number;
}

/** Surfaces of all other ways above ground, where a flight must not continue. */
export function createStairBlocker(plans: readonly RoadPlan[]): OccupancyTest {
  return createOccupancy(plans, (plan) => plan.mode !== 'tunnel' && plan.mode !== 'steps');
}

/**
 * Part of a steps way outside the surfaces of other ways. OSM steps end on the centre line of
 * the street or path they join; the flight stops where its whole width has left that surface,
 * else where its centre line has. A way that lies on other ways throughout is kept whole.
 */
export function stairSpan(plan: RoadPlan, onWay?: OccupancyTest): StairSpan {
  const full: StairSpan = { from: 0, to: plan.length };
  if (!onWay) return full;
  const half = (plan.style.widthM / 2) * 0.9;
  for (const reach of [half, 0]) {
    const covered = (s: number): boolean => {
      const p = pointAt(plan.line, plan.cum, s);
      return (
        onWay(p.x, p.z) ||
        onWay(p.x + p.tz * reach, p.z - p.tx * reach) ||
        onWay(p.x - p.tz * reach, p.z + p.tx * reach)
      );
    };
    let from = 0;
    while (from < plan.length && covered(from)) from += TRIM_STEP_M;
    let to = plan.length;
    while (to > from && covered(to)) to -= TRIM_STEP_M;
    if (to - from >= TREAD_MIN_M) return { from, to };
  }
  return full;
}

/** Height of a tread between two arc lengths: above the highest ground at its corners. */
function treadLevel(plan: RoadPlan, groundAt: GroundAt, from: number, to: number): number {
  const half = plan.style.widthM / 2;
  const p0 = pointAt(plan.line, plan.cum, from);
  const p1 = pointAt(plan.line, plan.cum, to);
  return (
    Math.max(
      groundAt(p0.x, p0.z),
      groundAt(p1.x, p1.z),
      groundAt(p0.x + p0.tz * half, p0.z - p0.tx * half),
      groundAt(p0.x - p0.tz * half, p0.z + p0.tx * half),
      groundAt(p1.x + p1.tz * half, p1.z - p1.tx * half),
      groundAt(p1.x - p1.tz * half, p1.z + p1.tx * half),
    ) + TREAD_LIFT_M
  );
}

/** Lowest ground on the centre line at either end of a tread, metres. */
function treadLow(plan: RoadPlan, groundAt: GroundAt, from: number, to: number): number {
  const p0 = pointAt(plan.line, plan.cum, from);
  const p1 = pointAt(plan.line, plan.cum, to);
  return Math.min(groundAt(p0.x, p0.z), groundAt(p1.x, p1.z));
}

/**
 * Tread layout of a staircase: where every step starts, how long it is and how high. A tread
 * over ground that falls by more than MAX_TREAD_DROP_M is shortened, so no riser, not even the
 * first one at the foot of the flight, is much taller than RISER_M.
 */
export function layoutSteps(
  plan: RoadPlan,
  groundAt: GroundAt,
  span: StairSpan = { from: 0, to: plan.length },
): StepInfo[] {
  const steps: StepInfo[] = [];
  let s = span.from;
  while (s < span.to - 0.05) {
    const p0 = pointAt(plan.line, plan.cum, s);
    const probe = pointAt(plan.line, plan.cum, Math.min(s + 1, span.to));
    const reach = Math.max(Math.hypot(probe.x - p0.x, probe.z - p0.z), 0.2);
    const slope = Math.abs(groundAt(probe.x, probe.z) - groundAt(p0.x, p0.z)) / reach;
    let run = Math.min(Math.max(RISER_M / Math.max(slope, 1e-4), TREAD_MIN_M), TREAD_MAX_M);
    if (span.to - (s + run) < TREAD_MIN_M) run = span.to - s;
    let level = treadLevel(plan, groundAt, s, s + run);
    while (level - TREAD_LIFT_M - treadLow(plan, groundAt, s, s + run) > MAX_TREAD_DROP_M) {
      let shorter = run / 2;
      if (span.to - (s + shorter) < TREAD_MIN_M) shorter = span.to - s - TREAD_MIN_M;
      if (shorter < TREAD_MIN_M) break;
      run = shorter;
      level = treadLevel(plan, groundAt, s, s + run);
    }
    steps.push({ at: s, run, level });
    s += run;
  }
  return steps;
}

/**
 * Add the stairs of one steps way to the builder. With inside, only steps whose centre passes
 * the test are built, so a way can be shared between tiles without duplicates. With onWay
 * (see createStairBlocker), the flight stops at the edge of the ways it joins. The outer edge
 * of the top tread follows the ground there, so it is flush with the street it meets.
 */
export function buildSteps(
  plan: RoadPlan,
  groundAt: GroundAt,
  builder: MeshBuilder,
  inside?: (x: number, z: number) => boolean,
  onWay?: OccupancyTest,
): number {
  const steps = layoutSteps(plan, groundAt, stairSpan(plan, onWay));
  const half = plan.style.widthM / 2;
  const last = steps.length - 1;
  const topAtEnd = last > 0 && steps[last].level >= steps[0].level;
  const topAtStart = last > 0 && !topAtEnd;
  const corner = (x: number, y: number, z: number, joint: boolean): Vec3 => [
    x,
    joint ? Math.min(y, groundAt(x, z) + TREAD_LIFT_M) : y,
    z,
  ];
  let built = 0;
  for (let k = 0; k < steps.length; k += 1) {
    const step = steps[k];
    const p0 = pointAt(plan.line, plan.cum, step.at);
    const p1 = pointAt(plan.line, plan.cum, step.at + step.run);
    if (inside && !inside((p0.x + p1.x) / 2, (p0.z + p1.z) / 2)) continue;
    built += 1;
    const y = step.level;
    const near = k === 0 && topAtStart;
    const far = k === last && topAtEnd;
    const l0 = corner(p0.x + p0.tz * half, y, p0.z - p0.tx * half, near);
    const r0 = corner(p0.x - p0.tz * half, y, p0.z + p0.tx * half, near);
    const l1 = corner(p1.x + p1.tz * half, y, p1.z - p1.tx * half, far);
    const r1 = corner(p1.x - p1.tz * half, y, p1.z + p1.tx * half, far);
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

/** Longest run of treads one side skirt of the mid-range ramp spans, metres. */
const RAMP_SKIRT_SPAN_M = 4;

/**
 * Mid-range stand-in for a staircase: one sloped quad per tread through the tread centres,
 * light at the nose and dark towards the next riser, so the flight still reads as steps, and
 * side skirts into the ground every few metres. Same span and inside test as buildSteps; about
 * a third of its triangles. Returns the number of treads built.
 */
export function buildStairRamp(
  plan: RoadPlan,
  groundAt: GroundAt,
  builder: MeshBuilder,
  inside?: (x: number, z: number) => boolean,
  onWay?: OccupancyTest,
): number {
  const span = stairSpan(plan, onWay);
  const steps = layoutSteps(plan, groundAt, span);
  if (steps.length === 0) return 0;
  const half = plan.style.widthM / 2;
  const rising = steps[steps.length - 1].level >= steps[0].level;
  const foot = (at: number, level: number): number => {
    const p = pointAt(plan.line, plan.cum, at);
    return Math.min(level, groundAt(p.x, p.z) + TREAD_LIFT_M);
  };
  /** Ramp height at the edge between tread k - 1 and tread k (k = 0 and n are the ends). */
  const edgeY = (k: number): number => {
    if (k === 0) return rising ? foot(span.from, steps[0].level) : steps[0].level;
    if (k === steps.length) {
      const last = steps[k - 1];
      return rising ? last.level : foot(last.at + last.run, last.level);
    }
    return (steps[k - 1].level + steps[k].level) / 2;
  };
  const corners = (k: number): [Vec3, Vec3] => {
    const at = k < steps.length ? steps[k].at : steps[k - 1].at + steps[k - 1].run;
    const p = pointAt(plan.line, plan.cum, at);
    const y = edgeY(k);
    return [
      [p.x + p.tz * half, y, p.z - p.tx * half],
      [p.x - p.tz * half, y, p.z + p.tx * half],
    ];
  };
  let built = 0;
  let skirtFrom = -1;
  const skirt = (from: number, to: number): void => {
    const [l0, r0] = corners(from);
    const [l1, r1] = corners(to);
    const p = pointAt(plan.line, plan.cum, steps[from].at);
    const low = shade(0.36);
    const side = shade(0.58);
    for (const [a, b, out] of [
      [l0, l1, [p.tz, 0, -p.tx]],
      [r0, r1, [-p.tz, 0, p.tx]],
    ] as [Vec3, Vec3, Vec3][]) {
      const ya = Math.min(groundAt(a[0], a[2]), a[1]) - SKIRT_DEPTH_M;
      const yb = Math.min(groundAt(b[0], b[2]), b[1]) - SKIRT_DEPTH_M;
      builder.quadFacing([a[0], ya, a[2]], [b[0], yb, b[2]], b, a, out, low, side);
    }
  };
  for (let k = 0; k < steps.length; k += 1) {
    const step = steps[k];
    const centre = pointAt(plan.line, plan.cum, step.at + step.run / 2);
    if (inside && !inside(centre.x, centre.z)) {
      if (skirtFrom >= 0) skirt(skirtFrom, k);
      skirtFrom = -1;
      continue;
    }
    built += 1;
    const [l0, r0] = corners(k);
    const [l1, r1] = corners(k + 1);
    const tone = 0.86 + 0.2 * hash2(plan.index, k, 77);
    const nose = shade(tone * 1.05);
    const inner = shade(tone * 0.7);
    builder.quadFacing(l0, r0, r1, l1, UP, rising ? nose : inner, rising ? inner : nose);
    if (skirtFrom < 0) skirtFrom = k;
    if (step.at + step.run - steps[skirtFrom].at >= RAMP_SKIRT_SPAN_M) {
      skirt(skirtFrom, k + 1);
      skirtFrom = -1;
    }
  }
  if (skirtFrom >= 0) skirt(skirtFrom, steps.length);
  return built;
}

/** Triangle mesh of one staircase for the physics world. */
export interface StairCollider {
  id: string | number;
  vertices: Float32Array;
  indices: Uint32Array;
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
 * At the foot of the flight it runs down to the ground, so there is no ledge to climb.
 */
export function rampProfile(
  plan: RoadPlan,
  groundAt: GroundAt,
  span: StairSpan = { from: 0, to: plan.length },
): RampStation[] {
  const steps = layoutSteps(plan, groundAt, span);
  if (steps.length === 0) return [];
  const first = steps[0].level;
  const last = steps[steps.length - 1].level;
  const foot = (at: number, level: number): number => {
    const p = pointAt(plan.line, plan.cum, at);
    return Math.min(level, groundAt(p.x, p.z) + TREAD_LIFT_M);
  };
  const startY = first < last ? foot(span.from, first) : first;
  const endY = last < first ? foot(span.to, last) : last;
  const centres: RampStation[] = [{ at: span.from, y: startY }];
  for (const step of steps) centres.push({ at: step.at + step.run / 2, y: step.level });
  centres.push({ at: span.to, y: endY });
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
  const plans = planRoads(roads, groundAt, options);
  const onWay = createStairBlocker(plans);
  for (const plan of plans) {
    if (plan.mode !== 'steps') continue;
    const profile = rampProfile(plan, groundAt, stairSpan(plan, onWay));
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
