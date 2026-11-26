/**
 * Relay boats of the bay (felix-bot PR #5), on the one sight and link core: synthetic water and
 * ridges prove the chain walk and the placement, not the radio.
 */
import { describe, expect, it } from 'vitest';
import { fsplDb, linkRules } from '../src/mesh/link';
import { placeRelayBoats, planRelayChain, relayCandidates, type RelayPoint } from '../src/mesh/relay';
import { REALISM, RULES } from '../src/mesh/rules.data';
import type { SightWorld } from '../src/mesh/sight';

const HOP = 1500;
const sea: SightWorld = { groundAt: () => -30, seaLevelM: 0 };

/** Shore mast on the quay, then two pontoon tips out on the water, 1.5 km apart. */
const POINTS: readonly RelayPoint[] = [
  { id: 'cowork', kind: 'shore', x: 0, z: 0, heightM: 20 },
  { id: 'pontoon-tip', kind: 'boat', x: HOP, z: 0, heightM: 3 },
  { id: 'far-pontoon-tip', kind: 'boat', x: 2 * HOP, z: 0, heightM: 3 },
];
const PLAN = { hopBudgetM: HOP, points: POINTS, keepClear: [], world: sea };

describe('relay chain', () => {
  it('uses the textbook free-space loss of link.ts', () => {
    // 20 log10(1) + 20 log10(868) + 32.44 = 91.2 dB.
    expect(fsplDb(1000, RULES['band.frequencyMHz'].value)).toBeCloseTo(91.2, 1);
  });

  it('chains a message across the bay with each boat as one hop', () => {
    const path = planRelayChain(PLAN);
    expect(path.hops.map((hop) => [hop.from, hop.to])).toEqual([
      ['cowork', 'pontoon-tip'],
      ['pontoon-tip', 'far-pontoon-tip'],
    ]);
    for (const hop of path.hops) expect(hop.state).not.toBe('none');
    expect(path.reached).toEqual(['cowork', 'pontoon-tip', 'far-pontoon-tip']);
    expect(path.firstBreak).toBeUndefined();
  });

  it('stops at the first hop through a ridge, and names it', () => {
    const ridge: SightWorld = { groundAt: (x) => (x > 500 && x < 1000 ? 400 : -30), seaLevelM: 0 };
    const path = planRelayChain({ ...PLAN, world: ridge });
    expect(path.hops).toHaveLength(1);
    expect(path.hops[0].state).toBe('none');
    expect(path.hops[0].cause).toBe('hill');
    expect(path.reached).toEqual(['cowork']);
    expect(path.firstBreak).toEqual({ from: 'cowork', to: 'pontoon-tip' });
  });

  it('turns a cut shot into two working hops with a boat off the end of the ridge', () => {
    // Distance alone is generous over water; terrain kills a hop. A 600 m ridge across the
    // middle cuts the direct line, and a boat off the ridge's end carries the message round it.
    const ridge: SightWorld = {
      groundAt: (x, z) => (x > 4000 && x < 8000 && z < 2000 ? 600 : -30),
      seaLevelM: 0,
    };
    const shore: RelayPoint = { id: 'cowork', kind: 'shore', x: 0, z: 0, heightM: 20 };
    const far: RelayPoint = { id: 'far-pontoon-tip', kind: 'boat', x: 12000, z: 0, heightM: 20 };
    const direct = planRelayChain({ hopBudgetM: 6000, points: [shore, far], keepClear: [], world: ridge });
    expect(direct.hops.map((hop) => hop.state)).toEqual(['none']);
    const lee: RelayPoint = { id: 'relay-1', kind: 'boat', x: 6000, z: 5000, heightM: 20 };
    const relayed = planRelayChain({ hopBudgetM: 12000, points: [shore, lee, far], keepClear: [], world: ridge });
    expect(relayed.reached).toHaveLength(3);
    expect(relayed.firstBreak).toBeUndefined();
  });

  it('breaks a sea hop past the joint radio horizon in the honest preset', () => {
    // Two 3 m whips 14 km apart: past their joint radio horizon with the earth bulge on.
    const low: readonly RelayPoint[] = [
      { id: 'a', kind: 'boat', x: 0, z: 0, heightM: 3 },
      { id: 'b', kind: 'boat', x: 14500, z: 0, heightM: 3 },
    ];
    const plan = { hopBudgetM: 20000, points: low, keepClear: [], world: sea };
    expect(planRelayChain(plan, undefined, linkRules(), REALISM.honest).firstBreak).toEqual({ from: 'a', to: 'b' });
    expect(planRelayChain(plan, undefined, linkRules(), REALISM.play).firstBreak).toBeUndefined();
  });
});

describe('placing the boats', () => {
  it('puts a boat between two points only when the shot is over budget', () => {
    expect(relayCandidates(POINTS[0], POINTS[1], HOP)).toEqual([]);
    const far = relayCandidates(POINTS[0], POINTS[2], HOP);
    expect(far).toHaveLength(1);
    expect(far[0][0]).toBeCloseTo(HOP, 6);
  });

  it('places boats on open water, out of the keep-clear circles, the same for the same seed', () => {
    const keepClear = [{ x: HOP, z: 0, radius: 200 }];
    const plan = {
      hopBudgetM: HOP,
      points: [POINTS[0], { id: 'far', kind: 'boat' as const, x: 3 * HOP, z: 0, heightM: 3 }],
      keepClear,
      world: sea,
      seed: 7,
    };
    const placed = placeRelayBoats(plan, 2);
    expect(placed).toHaveLength(2);
    for (const boat of placed) {
      expect(boat.heightM).toBe(RULES['radio.boatMastM'].value);
      for (const circle of keepClear) {
        expect(Math.hypot(boat.x - circle.x, boat.z - circle.z)).toBeGreaterThanOrEqual(circle.radius);
      }
    }
    expect(placeRelayBoats(plan, 2)).toEqual(placed);
  });

  it('leaves a boat out rather than place it on land', () => {
    const land: SightWorld = { groundAt: () => 25 };
    expect(placeRelayBoats({ ...PLAN, world: land, seed: 1 }, 2)).toEqual([]);
  });
});
