/**
 * Line of sight between two antenna tips, on the CPU against the height data and the roofs.
 * Pure: no rendering, no globals. The same call answers "does this node hear that node" and,
 * later, "does the pilot see the drone".
 */
import type { Roof } from './roofs';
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
  /** Ground height at (x, z), metres. */
  groundAt(x: number, z: number): number;
  /** Building at (x, z), or null; leave out for a world without houses. */
  roofAt?(x: number, z: number): Roof | null;
}

/** The numbers a sight test needs; sightRules() reads them from the data file. */
export interface SightRules {
  stepM: number;
  roofStepM: number;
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
export type SightCause = 'clear' | 'hill' | 'roof' | 'far' | 'skim' | 'edge';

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
  /** Reach that applied to this pair, metres. */
  reachM: number;
}

/** Sight rules from the data file. */
export function sightRules(): SightRules {
  return {
    stepM: RULES['sight.sampleStepM'].value,
    roofStepM: RULES['sight.roofStepM'].value,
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

const EARTH_RADIUS_M = 6371000;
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
  const roofAt = rules.buildingsBlock ? world.roofAt : undefined;

  // The house an antenna stands on does not block its own line.
  const own = (end: SightEnd): number => {
    const roof = roofAt?.(end.x, end.z);
    if (!roof) return -1;
    return end.y >= world.groundAt(end.x, end.z) + roof.heightM - OWN_ROOF_SLACK_M ? roof.id : -1;
  };
  const ownA = own(a);
  const ownB = own(b);

  const step = Math.max(Math.min(rules.roofStepM, rules.stepM), 0.5);
  const count = Math.max(1, Math.ceil(flat / step));
  const every = Math.max(1, Math.round(rules.stepM / step));
  let clearance = Infinity;
  for (let i = 1; i < count; i += 1) {
    const t = i / count;
    const x = a.x + dx * t;
    const z = a.z + dz * t;
    let ray = a.y + dy * t;
    const d1 = distanceM * t;
    const d2 = distanceM - d1;
    if (rules.earthBulge) ray -= (d1 * d2) / (2 * rules.earthK * EARTH_RADIUS_M);
    const roof = roofAt?.(x, z) ?? null;
    const house = roof && roof.id !== ownA && roof.id !== ownB ? roof : null;
    // Terrain counts on its own sample grid; a roof sample always brings its ground along.
    if (!house && i % every !== 0) continue;
    const top = world.groundAt(x, z) + (house ? house.heightM : 0);
    const room = ray - top;
    if (room < 0) {
      return {
        state: 'none',
        cause: house ? 'roof' : 'hill',
        blockAt: { x, y: ray, z },
        blockRoof: house ? house.id : null,
        distanceM,
        clearance: 0,
        reachM,
      };
    }
    const wanted =
      rules.mode === 'fresnel'
        ? rules.fresnelShare * fresnelRadiusM(d1, d2, rules.frequencyMHz)
        : rules.constM;
    if (wanted > 0) clearance = Math.min(clearance, room / wanted);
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
      reachM,
    };
  }
  const base = { blockAt: null, blockRoof: null, distanceM, clearance, reachM };
  if (clearance < 1) return { state: 'shaky', cause: 'skim', ...base };
  if (distanceM > reachM * rules.shakyFrom) return { state: 'shaky', cause: 'edge', ...base };
  return { state: 'good', cause: 'clear', ...base };
}
