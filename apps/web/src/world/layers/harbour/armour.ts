/**
 * Loose boulders and concrete armour units on the rubble mounds. Pure placement: the harbour
 * layer turns the pieces into instanced meshes, the tests check them against the walkable
 * surfaces. Pieces lie only on the rubble slope over water, never where people walk.
 */
import type { Rng } from '../../../util/random';
import { pointInRing } from '../../footprints';
import { isWalkable, type HeightGrid } from '../../heightfield';
import {
  createPierIndex,
  distanceToRing,
  PIER,
  type PierIndex,
  type PierPlan,
  pierSurfaceHeight,
} from '../../mesh/piers';

/** Ground height sampler, metres. */
type GroundAt = (x: number, z: number) => number;

/** Half extent of the largest piece: its whole footprint must be over water, metres. */
export const ARMOUR_CLEAR_M = 1.6;

/** One boulder or armour unit: position, rotation axis and angle, scale and brightness. */
export interface ArmourPiece {
  x: number;
  y: number;
  z: number;
  axis: [number, number, number];
  angle: number;
  scale: [number, number, number];
  shade: number;
}

/** The pieces of one kind on one rubble mound. */
export interface ArmourSet {
  planId: number;
  /** True for concrete armour units (tetrapods), false for boulders. */
  unit: boolean;
  pieces: ArmourPiece[];
}

/** Pieces wanted over all rubble, before the share per mound. */
export interface ArmourCounts {
  rocks: number;
  tetrapods: number;
}

function isRubble(plan: PierPlan): boolean {
  return plan.kind === 'breakwater' || plan.kind === 'groyne';
}

function ringArea(ring: readonly (readonly [number, number])[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(sum) / 2;
}

function ringCentre(ring: readonly (readonly [number, number])[]): { x: number; z: number } {
  let x = 0;
  let z = 0;
  for (const [px, pz] of ring) {
    x += px;
    z += pz;
  }
  return { x: x / ring.length, z: z / ring.length };
}

/** Index of the surfaces people walk on over water: decks, jetties, pontoons and gangways. */
export function walkableStructures(plans: readonly PierPlan[], groundAt: GroundAt): PierIndex {
  return createPierIndex(
    plans.filter((plan) => !isRubble(plan)),
    groundAt,
  );
}

/**
 * Whether a piece may lie at (x, z): its centre and the four points radiusM around it are
 * over water and off every deck, jetty, pontoon and gangway. Land counts as walkable, also
 * the land a rubble outline from OSM covers (the paved crest of a mole).
 */
export function armourSpotFree(
  grid: HeightGrid,
  structures: PierIndex,
  x: number,
  z: number,
  radiusM = ARMOUR_CLEAR_M,
): boolean {
  const probes: readonly [number, number][] = [
    [0, 0],
    [radiusM, 0],
    [-radiusM, 0],
    [0, radiusM],
    [0, -radiusM],
  ];
  for (const [dx, dz] of probes) {
    if (isWalkable(grid, x + dx, z + dz) || structures.contains(x + dx, z + dz)) return false;
  }
  return true;
}

/**
 * Scatter boulders over every rubble mound and armour units along the seaward foot of
 * breakwaters that stand in the water, shared out by area. Spots on walkable surfaces are
 * skipped, so a mound that lies on land gets none.
 */
export function planArmour(
  plans: readonly PierPlan[],
  grid: HeightGrid,
  groundAt: GroundAt,
  counts: ArmourCounts,
  rng: Rng,
): ArmourSet[] {
  const rubble = plans.filter(isRubble);
  const total = rubble.reduce((sum, plan) => sum + ringArea(plan.ring), 0);
  if (total <= 0) return [];
  const structures = walkableStructures(plans, groundAt);
  const sets: ArmourSet[] = [];
  for (const plan of rubble) {
    const area = ringArea(plan.ring);
    const local = rng.fork(plan.id);
    const centre = ringCentre(plan.ring);
    const afloat = groundAt(centre.x, centre.z) < plan.seaY + 1;
    const rocks = Math.round((counts.rocks * area) / total);
    const units =
      plan.kind === 'breakwater' && afloat && area > 600
        ? Math.round((counts.tetrapods * area) / total)
        : 0;
    for (const [count, unit] of [
      [rocks, false],
      [units, true],
    ] as const) {
      if (count < 1) continue;
      const pieces: ArmourPiece[] = [];
      for (let attempt = 0; attempt < count * 8 && pieces.length < count; attempt += 1) {
        const x = local.range(plan.minX, plan.maxX);
        const z = local.range(plan.minZ, plan.maxZ);
        if (!pointInRing(plan.ring, x, z)) continue;
        const edge = distanceToRing(plan.ring, x, z);
        if (edge < 1 || (unit && edge > PIER.rubbleSlopeM * 1.3)) continue;
        const size = unit ? local.range(0.9, 1.25) : local.range(0.55, 1.5);
        const axis: [number, number, number] = [
          local.range(-1, 1),
          local.range(-1, 1),
          local.range(-1, 1),
        ];
        const angle = local.range(0, Math.PI * 2);
        const scale: [number, number, number] = [
          size * local.range(0.8, 1.25),
          size * local.range(0.7, 1.1),
          size,
        ];
        const shade = local.range(0.72, 1.05);
        if (!armourSpotFree(grid, structures, x, z, Math.max(ARMOUR_CLEAR_M, size))) continue;
        const y = pierSurfaceHeight(plan, groundAt, x, z) + (unit ? 0.25 : -0.15) * size;
        pieces.push({ x, y, z, axis, angle, scale, shade });
      }
      if (pieces.length > 0) sets.push({ planId: plan.id, unit, pieces });
    }
  }
  return sets;
}
