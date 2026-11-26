/**
 * Relay boats (stage 3): a pontoon tip, a mooring buoy or the pirate ship carry a node, so a
 * message crosses the bay in two or three hops instead of one long shot. This module places
 * the boats and walks a chain hop by hop. From felix-bot's PR #5 (planRelayBoats,
 * relayCandidates, placeRelayBoats); every hop is judged by the one core: sight.ts for the
 * line and link.ts for the dB budget. Pure, tested in node.
 */
import { judge, type LinkRules, linkRules, withRealism } from './link';
import { REALISM, type Realism, RULES } from './rules.data';
import { sightBetween, type SightCause, type SightState, type SightWorld, type SightRules, sightRules } from './sight';

/** One node of a relay chain; heightM is the antenna tip above the sea, metres. */
export interface RelayPoint {
  id: string;
  kind: 'shore' | 'boat' | 'ship';
  x: number;
  z: number;
  heightM: number;
}

/** A chain to walk, and where boats may go. */
export interface RelayPlan {
  points: readonly RelayPoint[];
  world: SightWorld;
  /** Longest leg before a boat goes in between, metres. */
  hopBudgetM: number;
  /** Reach of every end, metres; default range.sea. */
  reachM?: number;
  /** Circles a new boat must not enter, e.g. the piers and the ship. */
  keepClear: readonly { x: number; z: number; radius: number }[];
  /** Seed of the deterministic boat placement. */
  seed?: number;
}

/** One judged hop. */
export interface PlannedHop {
  from: string;
  to: string;
  distanceM: number;
  state: SightState;
  cause: SightCause;
  marginDb: number | undefined;
}

/** A walked chain: the hops, the nodes reached, and the hop that ended it. */
export interface RelayPath {
  hops: readonly PlannedHop[];
  reached: readonly string[];
  firstBreak?: { from: string; to: string };
}

function end(point: RelayPoint, reachM: number): { x: number; y: number; z: number; reachM: number } {
  return { x: point.x, y: point.heightM, z: point.z, reachM };
}

/**
 * Walk the chain in order and judge every hop; the walk stops at the first hop without a
 * string, so the notebook can name the link that failed. A shaky string still carries.
 */
export function planRelayChain(
  plan: RelayPlan,
  base: SightRules = sightRules(),
  budget: LinkRules = linkRules(),
  realism: Realism = REALISM[RULES['realism.preset'].value],
): RelayPath {
  const rules = withRealism(base, realism);
  const reachM = plan.reachM ?? RULES['range.sea'].value;
  const hops: PlannedHop[] = [];
  const reached: string[] = [];
  if (plan.points.length === 0) return { hops, reached };
  reached.push(plan.points[0].id);
  for (let i = 1; i < plan.points.length; i += 1) {
    const a = end(plan.points[i - 1], reachM);
    const b = end(plan.points[i], reachM);
    const sight = judge(sightBetween(a, b, plan.world, rules), a, b, budget);
    const hop: PlannedHop = {
      from: plan.points[i - 1].id,
      to: plan.points[i].id,
      distanceM: sight.distanceM,
      state: sight.state,
      cause: sight.cause,
      marginDb: sight.marginDb,
    };
    hops.push(hop);
    if (hop.state === 'none') return { hops, reached, firstBreak: { from: hop.from, to: hop.to } };
    reached.push(hop.to);
  }
  return { hops, reached };
}

/** Deterministic PRNG (mulberry32): a seed places the same boats twice. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Candidate positions along one leg, spaced so no leg exceeds the budget; offsets alternate to
 * both sides so the chain does not run through the previous boat.
 */
export function relayCandidates(from: RelayPoint, to: RelayPoint, hopBudgetM: number): [number, number][] {
  const distanceM = Math.hypot(to.x - from.x, to.z - from.z);
  if (distanceM <= hopBudgetM) return [];
  const count = Math.ceil(distanceM / hopBudgetM) - 1;
  const across = { x: -(to.z - from.z) / distanceM, z: (to.x - from.x) / distanceM };
  const offsetM = Math.min(distanceM * 0.12, 300);
  const out: [number, number][] = [];
  for (let i = 1; i <= count; i += 1) {
    const t = i / (count + 1);
    const side = i % 2 === 0 ? 1 : -1;
    out.push([
      from.x + (to.x - from.x) * t + across.x * offsetM * side,
      from.z + (to.z - from.z) * t + across.z * offsetM * side,
    ]);
  }
  return out;
}

/**
 * Place up to `count` relay boats on open water at the candidates, never inside a keep-clear
 * circle; each carries a whip of radio.boatMastM over the water surface.
 */
export function placeRelayBoats(plan: RelayPlan, count: number): RelayPoint[] {
  const rng = mulberry32(plan.seed ?? 1);
  const sea = plan.world.seaLevelM ?? 0;
  const isWater = (x: number, z: number): boolean => plan.world.groundAt(x, z) < sea;
  const isClear = (x: number, z: number): boolean =>
    plan.keepClear.every((c) => Math.hypot(x - c.x, z - c.z) >= c.radius);
  const candidates: [number, number][] = [];
  for (let i = 0; i < plan.points.length - 1; i += 1) {
    candidates.push(...relayCandidates(plan.points[i], plan.points[i + 1], plan.hopBudgetM));
  }
  const out: RelayPoint[] = [];
  let attempts = 0;
  const maxAttempts = Math.max(24, candidates.length * 24);
  while (out.length < count && out.length < candidates.length && attempts < maxAttempts) {
    const candidate = candidates[out.length];
    attempts += 1;
    // A small jitter, growing with each failed attempt.
    const angle = rng() * Math.PI * 2;
    const radius = (attempts % 5) * 20;
    const px = candidate[0] + Math.cos(angle) * radius;
    const pz = candidate[1] + Math.sin(angle) * radius;
    if (!isWater(px, pz) || !isClear(px, pz)) continue;
    out.push({ id: `relay-${out.length + 1}`, kind: 'boat', x: px, z: pz, heightM: sea + RULES['radio.boatMastM'].value });
  }
  return out;
}
