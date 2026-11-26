/**
 * Link budget in dB behind the range caps: free-space path loss plus single knife-edge
 * diffraction (ITU-R P.526) on the worst Fresnel clearance that sight.ts found. Pure.
 *
 * Based on felix-bot's PR #5 (radio sheet, margin floors) and PR #4 (optimism as one declared
 * parameter, play or honest). His step loss tables are replaced by the continuous J(v), so a
 * line that grazes a ridge costs about 6 dB, not a 19 dB jump. Every number comes from
 * rules.data.ts.
 */
import { REALISM, REALISM_ALIASES, type Realism, type RealismId, RULES } from './rules.data';
import type { Sight, SightEnd, SightRules, SightState } from './sight';

/** The numbers a budget needs; linkRules() reads them from the data file. */
export interface LinkRules {
  txPowerDbm: number;
  txAntennaDbi: number;
  rxAntennaDbi: number;
  sensitivityDbm: number;
  frequencyMHz: number;
  worksFloorDb: number;
  marginalFloorDb: number;
}

/** One budget: what the path costs and what is left over. */
export interface Budget {
  fsplDb: number;
  diffractionDb: number;
  marginDb: number;
  verdict: SightState;
}

/**
 * A preset for a name from a cheat or the query string; case, spaces and hyphens do not matter.
 * Unknown names keep the fallback.
 */
export function resolveRealism(
  name: string | null | undefined,
  fallback: RealismId = RULES['realism.preset'].value,
): RealismId {
  const key = (name ?? '').trim().toLowerCase().replace(/[\s-]+/g, '');
  return Object.hasOwn(REALISM_ALIASES, key) ? REALISM_ALIASES[key] : fallback;
}

/** The preset a query string asks for with ?realism=. */
export function realismFromSearch(search: string): Realism {
  return REALISM[resolveRealism(new URLSearchParams(search).get('realism'))];
}

/** Link rules from the data file. */
export function linkRules(): LinkRules {
  return {
    txPowerDbm: RULES['radio.txPowerDbm'].value,
    txAntennaDbi: RULES['radio.txAntennaDbi'].value,
    rxAntennaDbi: RULES['radio.rxAntennaDbi'].value,
    sensitivityDbm: RULES['radio.sensitivityDbm'].value,
    frequencyMHz: RULES['band.frequencyMHz'].value,
    worksFloorDb: RULES['link.worksFloorDb'].value,
    marginalFloorDb: RULES['link.marginalFloorDb'].value,
  };
}

/** Sight rules under a preset: honest turns the earth bulge on. */
export function withRealism(rules: SightRules, realism: Realism): SightRules {
  return realism.earthBulge && !rules.earthBulge ? { ...rules, earthBulge: true } : rules;
}

/** Free-space path loss, dB (RULES['link.fsplFormula']). */
export function fsplDb(distanceM: number, frequencyMHz: number): number {
  const km = Math.max(distanceM, 1) / 1000;
  return 20 * Math.log10(km) + 20 * Math.log10(frequencyMHz) + 32.44;
}

/** ITU-R P.526 knife-edge loss J(v), dB (RULES['link.diffractionFormula']). */
export function knifeEdgeDb(v: number): number {
  if (v <= -0.78) return 0;
  return 6.9 + 20 * Math.log10(Math.sqrt((v - 0.1) ** 2 + 1) + v - 0.1);
}

/** Diffraction loss for a free room of `room` first-zone radii (sight fresnelRoom). */
export function diffractionDb(room: number): number {
  return Number.isFinite(room) ? knifeEdgeDb(-Math.SQRT2 * room) : 0;
}

/** Margin left over a path of distanceM with the given free room, and what it means. */
export function linkBudget(distanceM: number, room: number, rules: LinkRules): Budget {
  const fspl = fsplDb(distanceM, rules.frequencyMHz);
  const diffraction = diffractionDb(room);
  const marginDb =
    rules.txPowerDbm + rules.txAntennaDbi + rules.rxAntennaDbi - fspl - diffraction - rules.sensitivityDbm;
  const verdict: SightState =
    marginDb >= rules.worksFloorDb ? 'good' : marginDb >= rules.marginalFloorDb ? 'shaky' : 'none';
  return { fsplDb: fspl, diffractionDb: diffraction, marginDb, verdict };
}

/** Distance at which a budget with this diffraction loss reaches the marginal floor, metres. */
export function budgetReachM(diffraction: number, rules: LinkRules): number {
  const spare =
    rules.txPowerDbm +
    rules.txAntennaDbi +
    rules.rxAntennaDbi -
    diffraction -
    rules.sensitivityDbm -
    rules.marginalFloorDb;
  return 1000 * 10 ** ((spare - 20 * Math.log10(rules.frequencyMHz) - 32.44) / 20);
}

const RANK: Record<SightState, number> = { good: 2, shaky: 1, none: 0 };

/**
 * Judge a sight test with the budget: the worse of both wins. A line the caps already broke
 * stays as it is; too little margin reads as too far.
 */
export function judge(sight: Sight, a: SightEnd, b: SightEnd, rules: LinkRules): Sight {
  if (sight.state === 'none') return sight;
  const budget = linkBudget(sight.distanceM, sight.fresnelRoom, rules);
  if (budget.verdict === 'none') {
    const t = Math.min(budgetReachM(budget.diffractionDb, rules) / Math.max(sight.distanceM, 1e-6), 1);
    const blockAt = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
    return { ...sight, state: 'none', cause: 'far', blockAt, marginDb: budget.marginDb };
  }
  const state = RANK[budget.verdict] < RANK[sight.state] ? budget.verdict : sight.state;
  const cause = state === sight.state ? sight.cause : 'edge';
  return { ...sight, state, cause, marginDb: budget.marginDb };
}
