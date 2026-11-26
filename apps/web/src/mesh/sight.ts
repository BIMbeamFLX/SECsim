/**
 * Line of sight between two antenna tips, on the CPU against the height data and the roofs.
 * Pure: no rendering, no globals. The same call answers "does this node hear that node" and,
 * later, "does the pilot see the drone".
 */
import type { RoofSpan } from './roofs';
import { RULES } from './rules.data';

/** A point in the world, metres; y is the absolute height. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** One end of a link: the antenna tip and how far its mount reaches. */
export interface SightEnd extends Vec3 {
  reachM: number;
}

/** What a line is tested against. */
export interface SightWorld {
  /** Ground height at (x, z), metres; under the sea this is the seabed. */
  groundAt(x: number, z: number): number;
  /** Water surface, metres; radio sees it as ground. Default 0. */
  seaLevelM?: number;
  /** Stretches of a segment inside buildings (RoofIndex.roofsAlong); leave out for no houses. */
  roofsAlong?(ax: number, az: number, bx: number, bz: number): readonly RoofSpan[];
}

/** The numbers a sight test needs; sightRules() reads them from the data file. */
export interface SightRules {
  stepM: number;
  mode: 'fresnel' | 'constant';
  fresnelShare: number;
  frequencyMHz: number;
  constM: number;
  shakyFrom: number;
  weakerEnd: boolean;
  buildingsBlock: boolean;
  earthBulge: boolean;
  earthK: number;
}

/** good = solid string, shaky = it works but only just, none = no link. */
export type SightState = 'good' | 'shaky' | 'none';

/**
 * Why: clear (nothing wrong), hill or roof (blocked), far (out of reach), skim (too little
 * elbow room over an obstacle), edge (near the end of its reach).
 */
export type SightCause = 'clear' | 'hill' | 'roof' | 'far' | 'skim' | 'edge' | 'horizon';

/** Result of one sight test. */
export interface Sight {
  state: SightState;
  cause: SightCause;
  /** Where the line breaks: on the obstacle, or where the reach ends. Null for a link. */
  blockAt: Vec3 | null;
  /** Building that blocks, as RoofIndex id; null otherwise. */
  blockRoof: number | null;
  distanceM: number;
  /** Smallest clearance over an obstacle divided by the clearance wanted; below 1 is shaky. */
  clearance: number;
  /**
   * Smallest free room between the line and the ground or a roof, in radii of the first
   * Fresnel zone (h / r1; negative would be inside the obstacle). Feeds the knife-edge loss of
   * link.ts. Infinity when no inner point was tested; 0 for a blocked line.
   */
  fresnelRoom: number;
  /** Point on the line where fresnelRoom was found; null when no inner point was tested. */
  worstAt: Vec3 | null;
  /** Link budget margin in dB, once link.ts has judged the line; absent before. */
  marginDb?: number;
  /** Reach that applied to this pair, metres. */
  reachM: number;
}

/** Sight rules from the data file. */
export function sightRules(): SightRules {
  return {
    stepM: RULES['sight.sampleStepM'].value,
    mode: RULES['sight.clearanceMode'].value,
    fresnelShare: RULES['sight.fresnelShare'].value,
    frequencyMHz: RULES['band.frequencyMHz'].value,
    constM: RULES['sight.clearanceConstM'].value,
    shakyFrom: RULES['range.shakyFrom'].value,
    weakerEnd: RULES['range.weakerEndRules'].value,
    buildingsBlock: RULES['loss.buildingsBlock'].value,
    earthBulge: RULES['sight.earthBulge'].value,
    earthK: RULES['sight.earthK'].value,
  };
}

/**
 * Radius of the first Fresnel zone, metres, at d1 and d2 metres from the two ends
 * (RULES['sight.fresnelFormula']).
 */
export function fresnelRadiusM(d1M: number, d2M: number, frequencyMHz: number): number {
  const total = d1M + d2M;
  if (total <= 0 || d1M <= 0 || d2M <= 0 || frequencyMHz <= 0) return 0;
  const km = (d1M / 1000) * (d2M / 1000);
  return 17.32 * Math.sqrt(km / ((frequencyMHz / 1000) * (total / 1000)));
}

/** Mean earth radius, metres; the one earth of the mesh (sight, coverage, horizon). */
export const EARTH_RADIUS_M = 6371000;

/**
 * How far the earth's surface drops below the tangent plane at a range, metres: d^2 / 2kR. From
 * felix-bot's shadow.ts (PR #4); 590 m at 100 km. The bulge of a chord at d1, d2 is d1 d2 / 2kR.
 */
export function curvatureDropM(rangeM: number, earthK: number = RULES['sight.earthK'].value): number {
  return (rangeM * rangeM) / (2 * earthK * EARTH_RADIUS_M);
}

/**
 * Radio horizon of an antenna heightM above the sea, metres: sqrt(2 k R h + h^2) on the
 * effective earth of k = sight.earthK. One formula for sea links, the horizon in the HUD and
 * anything higher up. From felix-bot's PRs #1 to #5; 1862 m gives 177.9 km, 15 m 16.0 km.
 */
export function radioHorizonM(heightM: number, earthK: number = RULES['sight.earthK'].value): number {
  const h = Math.max(0, heightM);
  return Math.sqrt(2 * earthK * EARTH_RADIUS_M * h + h * h);
}
/** A tip this close above its own roof still counts as standing on it, metres. */
const OWN_ROOF_SLACK_M = 0.5;

/** Test the straight line between two antenna tips. */
export function sightBetween(
  a: SightEnd,
  b: SightEnd,
  world: SightWorld,
  rules: SightRules,
): Sight {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const flat = Math.hypot(dx, dz);
  const distanceM = Math.hypot(flat, dy);
  const reachM = rules.weakerEnd ? Math.min(a.reachM, b.reachM) : Math.max(a.reachM, b.reachM);
  const sea = world.seaLevelM ?? 0;
  // The water surface is ground for radio: the seabed under it does not count.
  const groundAt = (x: number, z: number): number => Math.max(world.groundAt(x, z), sea);
  // The earth first: past the two radio horizons no mast height, hill or roof matters.
  // Found missing by felix-bot (2026-11-26). Like the bulge, it belongs to the round earth:
  // the play preset keeps its flat sea on purpose (relay boats), the honest preset applies it.
  const horizonA = radioHorizonM(a.y - sea, rules.earthK);
  const horizonB = radioHorizonM(b.y - sea, rules.earthK);
  if (rules.earthBulge && flat > horizonA + horizonB) {
    const t = horizonA / Math.max(flat, 1e-6);
    const at = { x: a.x + dx * t, y: a.y + dy * t, z: a.z + dz * t };
    return {
      state: 'none',
      cause: 'horizon',
      blockAt: at,
      blockRoof: null,
      distanceM,
      clearance: 0,
      fresnelRoom: 0,
      worstAt: at,
      reachM,
    };
  }
  const spans = rules.buildingsBlock ? (world.roofsAlong?.(a.x, a.z, b.x, b.z) ?? []) : [];

  // The house an antenna stands on does not block its own line.
  const isOwn = (span: RoofSpan): boolean =>
    (span.t0 < 1e-9 && a.y >= groundAt(a.x, a.z) + span.heightM - OWN_ROOF_SLACK_M) ||
    (span.t1 > 1 - 1e-9 && b.y >= groundAt(b.x, b.z) + span.heightM - OWN_ROOF_SLACK_M);
  const ownIds = new Set(spans.filter(isOwn).map((span) => span.id));

  // Points to test, as share of the line and the house there (null: bare ground). Terrain is
  // read on its own grid and at both tips (a tip under water); every house where the line
  // enters and leaves it, and on the terrain grid in between.
  const checks: { t: number; house: RoofSpan | null }[] = [];
  const count = Math.max(1, Math.ceil(flat / Math.max(rules.stepM, 0.5)));
  for (let i = 0; i <= count; i += 1) checks.push({ t: i / count, house: null });
  for (const span of spans) {
    if (ownIds.has(span.id)) continue;
    checks.push({ t: span.t0, house: span }, { t: span.t1, house: span });
    for (let i = Math.floor(span.t0 * count) + 1; i / count < span.t1; i += 1) {
      checks.push({ t: i / count, house: span });
    }
  }
  checks.sort((p, q) => p.t - q.t);

  let clearance = Infinity;
  let fresnelRoom = Infinity;
  let worstAt: Vec3 | null = null;
  for (const { t, house } of checks) {
    const x = a.x + dx * t;
    const z = a.z + dz * t;
    let ray = a.y + dy * t;
    const d1 = distanceM * t;
    const d2 = distanceM - d1;
    if (rules.earthBulge) ray -= (d1 * d2) / (2 * rules.earthK * EARTH_RADIUS_M);
    const room = ray - groundAt(x, z) - (house ? house.heightM : 0);
    if (room < 0) {
      return {
        state: 'none',
        cause: house ? 'roof' : 'hill',
        blockAt: { x, y: ray, z },
        blockRoof: house ? house.id : null,
        distanceM,
        clearance: 0,
        fresnelRoom: 0,
        worstAt: { x, y: ray, z },
        reachM,
      };
    }
    const r1 = fresnelRadiusM(d1, d2, rules.frequencyMHz);
    const wanted = rules.mode === 'fresnel' ? rules.fresnelShare * r1 : rules.constM;
    // The tips themselves need no elbow room.
    if (wanted > 0 && t > 0 && t < 1) clearance = Math.min(clearance, room / wanted);
    if (r1 > 0 && t > 0 && t < 1 && room / r1 < fresnelRoom) {
      fresnelRoom = room / r1;
      worstAt = { x, y: ray, z };
    }
  }

  if (distanceM > reachM) {
    const t = reachM / Math.max(distanceM, 1e-6);
    return {
      state: 'none',
      cause: 'far',
      blockAt: { x: a.x + dx * t, y: a.y + dy * t, z: a.z + dz * t },
      blockRoof: null,
      distanceM,
      clearance,
      fresnelRoom,
      worstAt,
      reachM,
    };
  }
  const base = { blockAt: null, blockRoof: null, distanceM, clearance, fresnelRoom, worstAt, reachM };
  if (clearance < 1) return { state: 'shaky', cause: 'skim', ...base };
  if (distanceM > reachM * rules.shakyFrom) return { state: 'shaky', cause: 'edge', ...base };
  return { state: 'good', cause: 'clear', ...base };
}
