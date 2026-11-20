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
