/**
 * Brute-force line of sight for the tests: marches the line at stepM and asks the roof index
 * point by point. Slow and simple on purpose; sightBetween must give the same answer.
 */
import type { Roof } from '../src/mesh/roofs';
import { fresnelRadiusM, type SightEnd, type SightRules, type SightState, type SightWorld } from '../src/mesh/sight';

/** State, cause and clearance of the line between a and b, marched at stepM metres. */
export function referenceSight(
  a: SightEnd,
  b: SightEnd,
  world: SightWorld,
  roofAt: (x: number, z: number) => Roof | null,
  rules: SightRules,
  stepM: number,
): { state: SightState; cause: string; clearance: number } {
  const sea = world.seaLevelM ?? 0;
  const ground = (x: number, z: number): number => Math.max(world.groundAt(x, z), sea);
  const own = (end: SightEnd): number => {
    const roof = roofAt(end.x, end.z);
    return roof && end.y >= ground(end.x, end.z) + roof.heightM - 0.5 ? roof.id : -1;
  };
  const ownA = own(a);
  const ownB = own(b);
  const flat = Math.hypot(b.x - a.x, b.z - a.z);
  const distanceM = Math.hypot(flat, b.y - a.y);
  const reachM = rules.weakerEnd ? Math.min(a.reachM, b.reachM) : Math.max(a.reachM, b.reachM);
  if (a.y < ground(a.x, a.z) || b.y < ground(b.x, b.z)) return { state: 'none', cause: 'hill', clearance: 0 };
  const count = Math.max(1, Math.ceil(flat / stepM));
  let clearance = Infinity;
  for (let i = 1; i < count; i += 1) {
    const t = i / count;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    const roof = rules.buildingsBlock ? roofAt(x, z) : null;
    const house = roof && roof.id !== ownA && roof.id !== ownB ? roof : null;
    const room = a.y + (b.y - a.y) * t - ground(x, z) - (house ? house.heightM : 0);
    if (room < 0) return { state: 'none', cause: house ? 'roof' : 'hill', clearance: 0 };
    const wanted =
      rules.mode === 'fresnel'
        ? rules.fresnelShare * fresnelRadiusM(distanceM * t, distanceM * (1 - t), rules.frequencyMHz)
        : rules.constM;
    if (wanted > 0) clearance = Math.min(clearance, room / wanted);
  }
  if (distanceM > reachM) return { state: 'none', cause: 'far', clearance };
  if (clearance < 1) return { state: 'shaky', cause: 'skim', clearance };
  if (distanceM > reachM * rules.shakyFrom) return { state: 'shaky', cause: 'edge', clearance };
  return { state: 'good', cause: 'clear', clearance };
}
