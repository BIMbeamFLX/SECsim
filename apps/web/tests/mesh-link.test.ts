/** The dB link budget behind the range caps (based on felix-bot's PR #5, corrected to ITU). */
import { describe, expect, it } from 'vitest';
import {
  budgetReachM,
  diffractionDb,
  fsplDb,
  judge,
  knifeEdgeDb,
  linkBudget,
  linkRules,
  realismFromSearch,
  resolveRealism,
  withRealism,
} from '../src/mesh/link';
import { createNetwork } from '../src/mesh/network';
import { FIRST_LIGHT } from '../src/mesh/puzzles.data';
import { REALISM, reachOf, RULES } from '../src/mesh/rules.data';
import { sightBetween, type SightEnd, sightRules, type SightWorld } from '../src/mesh/sight';

const play = linkRules();
const end = (x: number, y: number, z = 0, reachM = 4000): SightEnd => ({ x, y, z, reachM });
const ridge = (topM: number): SightWorld => ({
  groundAt: (x) => Math.max(0, Math.min(topM, topM * (1.5 - Math.abs(x - 500) / 30))),
});

describe('free-space path loss', () => {
  it('matches 20 log10(d km) + 20 log10(f MHz) + 32.44', () => {
    expect(fsplDb(8000, 868)).toBeCloseTo(109.3, 1);
    expect(fsplDb(15000, 868)).toBeCloseTo(114.7, 1);
    // Every doubling of distance costs 6 dB.
    expect(fsplDb(16000, 868) - fsplDb(8000, 868)).toBeCloseTo(6.02, 2);
  });
});

describe('knife-edge diffraction, ITU-R P.526', () => {
  it('costs 6 dB at grazing and 16.3 dB one first-zone radius deep', () => {
    expect(knifeEdgeDb(0)).toBeCloseTo(6.0, 1);
    expect(knifeEdgeDb(Math.SQRT2)).toBeCloseTo(16.3, 1);
    expect(diffractionDb(0)).toBeCloseTo(6.0, 1);
    expect(diffractionDb(-1)).toBeCloseTo(16.3, 1);
  });

  it('is continuous: no step at grazing, nothing for a clear zone', () => {
    expect(Math.abs(diffractionDb(0.01) - diffractionDb(-0.01))).toBeLessThan(0.3);
    expect(diffractionDb(0.6)).toBe(0);
    expect(diffractionDb(Infinity)).toBe(0);
    expect(knifeEdgeDb(-0.78)).toBe(0);
    expect(knifeEdgeDb(-0.77)).toBeGreaterThanOrEqual(0);
  });
});

describe('linkBudget', () => {
  it('leaves the range caps in charge in play: a grazing peak link still has margin', () => {
    const budget = linkBudget(reachOf('peak'), 0, play);
    expect(budget.verdict).toBe('good');
    expect(budget.marginDb).toBeGreaterThan(RULES['link.worksFloorDb'].value);
  });

  it('reads the floors from the data file', () => {
    const tight = play;
    const reach = budgetReachM(0, tight);
    expect(linkBudget(reach * 0.999, Infinity, tight).verdict).toBe('shaky');
    expect(linkBudget(reach * 1.01, Infinity, tight).verdict).toBe('none');
    expect(linkBudget(reach * 0.5, Infinity, tight).verdict).toBe('good');
  });

  it('adds no hidden favour: the margin is the radio sheet minus the losses', () => {
    const budget = linkBudget(8000, Infinity, play);
    expect(budget.marginDb).toBeCloseTo(22 + 2 + 2 - fsplDb(8000, 868) + 141.5, 9);
  });
});

describe('presets', () => {
  it('resolves our and felix-bot cheat words to honest and leaves strangers on the data file preset', () => {
    for (const word of ['no-fudge', 'NO-FUDGE', 'honest', 'strict', 'straight-lines', 'show me the truth', 'cypherpunk-mode']) {
      expect(resolveRealism(word), word).toBe('honest');
    }
    expect(resolveRealism('play')).toBe('play');
    expect(resolveRealism('dream-bigger')).toBe(RULES['realism.preset'].value);
    expect(resolveRealism(null)).toBe('play');
    expect(realismFromSearch('?realism=no-fudge').id).toBe('honest');
    expect(realismFromSearch('?mesh=1').id).toBe('play');
  });

  it('honest turns the earth bulge on and forgives nothing; play keeps the data file', () => {
    expect(withRealism(sightRules(), REALISM.honest).earthBulge).toBe(true);
    expect(withRealism(sightRules(), REALISM.play).earthBulge).toBe(RULES['sight.earthBulge'].value);
    expect(REALISM.honest).toMatchObject({ viewerBonusM: 0, grazeToleranceRad: 0 });
    expect(REALISM.play.viewerBonusM).toBe(RULES['realism.viewerBonusM'].value);
  });
});

describe('judge', () => {
  const rules = { ...sightRules(), mode: 'fresnel' as const };

  it('leaves a solid string solid in play and gives it a margin', () => {
    const a = end(0, 60);
    const b = end(1000, 60);
    const judged = judge(sightBetween(a, b, ridge(40), rules), a, b, play);
    expect(judged.state).toBe('good');
    expect(judged.marginDb).toBeGreaterThan(40);
  });

  it('keeps a skimming string shaky: the budget never makes a string better', () => {
    const a = end(0, 42);
    const b = end(1000, 42);
    const sight = sightBetween(a, b, ridge(40), rules);
    expect(sight.state).toBe('shaky');
    expect(judge(sight, a, b, play).state).toBe('shaky');
    expect(sight.worstAt?.x).toBeGreaterThan(450);
    expect(sight.worstAt?.x).toBeLessThan(550);
  });

  it('reads too little margin as too far, with the sign where the budget runs out', () => {
    const deaf = { ...play, sensitivityDbm: -70 };
    const a = end(0, 30, 0, 1e9);
    const b = end(4000, 30, 0, 1e9);
    const judged = judge(sightBetween(a, b, { groundAt: () => 0 }, rules), a, b, deaf);
    expect(judged.state).toBe('none');
    expect(judged.cause).toBe('far');
    expect(judged.blockAt?.x).toBeGreaterThan(0);
    expect(judged.blockAt?.x).toBeLessThan(4000);
  });

  it('leaves First Light alone: play and honest give the same strings on the par solution', () => {
    const world: SightWorld = { groundAt: () => 0 };
    const playNet = createNetwork(FIRST_LIGHT, world, sightRules(), RULES['hops.budget'].value, play, REALISM.play);
    const plain = createNetwork(FIRST_LIGHT, world, sightRules(), RULES['hops.budget'].value, play, REALISM.honest);
    for (const id of FIRST_LIGHT.parSolution) {
      const perch = FIRST_LIGHT.perches.find((item) => item.id === id);
      if (!perch) throw new Error(id);
      playNet.plantNode({ x: perch.x, z: perch.z, perchId: id }, 0, 'test');
      plain.plantNode({ x: perch.x, z: perch.z, perchId: id }, 0, 'test');
    }
    expect(playNet.state().links.map((link) => link.state)).toEqual(plain.state().links.map((link) => link.state));
    expect(playNet.state().links.length).toBeGreaterThan(3);
    expect(playNet.state().links.every((link) => link.marginDb > 0)).toBe(true);
  });
});
