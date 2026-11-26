/**
 * Peak coverage on synthetic grids, and felix-bot's occlusion and optimism cases (PR #4) on
 * the one sight core: the earth bulge, the ridge, and the declared optimism.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type CoverageGrid, coverage, gridFrom } from '../src/mesh/coverage';
import { PEAK_NODES } from '../src/mesh/puzzles.data';
import { REALISM } from '../src/mesh/rules.data';
import { sightBetween, type SightWorld, sightRules } from '../src/mesh/sight';

/** A 4 km square on a 25 m grid, ground from a function of (x, z). */
function grid(ground: (x: number, z: number) => number, seaLevelM = 0): CoverageGrid {
  return gridFrom({ groundAt: ground, seaLevelM }, -2000, -2000, 161, 161, 25);
}

describe('coverage', () => {
  it('sees all the land of a flat plain from a short mast', () => {
    const result = coverage(grid(() => 10), { x: 0, z: 0, mastM: 2 }, { maxRangeM: 1500 });
    expect(result.share).toBeGreaterThan(0.99);
    expect(result.landM2 / 1e6).toBeCloseTo(Math.PI * 1.5 ** 2, 1);
  });

  it('counts land only: the sea is neither seen nor in the denominator', () => {
    // West half sea (seabed -40 m), east half a 10 m plain.
    const result = coverage(grid((x) => (x < 0 ? -40 : 10)), { x: 500, z: 0, mastM: 2 }, { maxRangeM: 1500 });
    expect(result.share).toBeGreaterThan(0.99);
    expect(result.landM2 / 1e6).toBeLessThan(Math.PI * 1.5 ** 2 * 0.75);
  });

  it('loses the land behind a 200 m wall', () => {
    const wall = grid((_x, z) => (Math.abs(z + 500) < 40 ? 200 : 10));
    const result = coverage(wall, { x: 0, z: 0, mastM: 2 }, { maxRangeM: 1900 });
    expect(result.share).toBeLessThan(0.8);
    expect(result.share).toBeGreaterThan(0.4);
    // A cell well behind the wall (north, z -1500) is dark; one in front (south) is lit.
    const at = (x: number, z: number): number => result.seen[Math.round((z + 2000) / 25) * 161 + Math.round((x + 2000) / 25)];
    expect(at(0, -1500)).toBe(0);
    expect(at(0, 1500)).toBe(1);
  });

  it('uses the target height: a 1 m kerb hides the ground but not a hand-held node', () => {
    const kerb = grid((_x, z) => (z > 200 && z < 230 ? 11 : 10));
    const ground = coverage(kerb, { x: 0, z: 0, mastM: 0.5 }, { maxRangeM: 1000, targetM: 0, realism: REALISM.honest });
    const hand = coverage(kerb, { x: 0, z: 0, mastM: 0.5 }, { maxRangeM: 1000, targetM: 1.5, realism: REALISM.honest });
    expect(hand.share).toBeGreaterThan(ground.share);
  });

  it('uses the mast height: a cone peak sees more from a mast than from the cairn', () => {
    // A cone 600 m high with a shoulder: the bare summit is blocked by its own flank.
    const cone = grid((x, z) => {
      const r = Math.hypot(x, z);
      return Math.max(10, 600 - r * 0.4 + (r > 100 && r < 160 ? 25 : 0));
    });
    const cairn = coverage(cone, { x: 0, z: 0, mastM: 0 }, { maxRangeM: 1900 });
    const mast = coverage(cone, { x: 0, z: 0, mastM: 30 }, { maxRangeM: 1900 });
    expect(mast.share).toBeGreaterThan(cairn.share);
  });
});

describe('the earth bulge in sight.ts (felix-bot PR #4 case)', () => {
  it('lowers the line by d1 d2 / 2kR, so a 30 m mound mid-way blocks a 100 km link', () => {
    // 160 m masts 100 km apart clear the bare horizon (2 x 52.1 km); mid-way the earth bulges
    // 147 m, leaving 13 m over a 30 m mound.
    const mound: SightWorld = { groundAt: (x) => (Math.abs(x - 50_000) < 100 ? 30 : 0) };
    const rules = { ...sightRules(), earthBulge: true, stepM: 50 };
    const a = { x: 0, y: 160, z: 0, reachM: 1e6 };
    const b = { x: 100_000, y: 160, z: 0, reachM: 1e6 };
    expect(sightBetween(a, b, mound, rules).state).toBe('none');
    expect(sightBetween(a, b, mound, { ...rules, earthBulge: false }).state).not.toBe('none');
  });
});

describe('optimism is one declared knob (felix-bot PR #4)', () => {
  // A ridge one cell wide between the antenna and a plain behind it.
  const ridged = grid((_x, z) => (Math.abs(z + 600) < 12 ? 13 : 10));
  const from = { x: 0, z: 0, mastM: 2 };

  it('play sees more than honest, and every share says which preset made it', () => {
    const honest = coverage(ridged, from, { maxRangeM: 1900, targetM: 0, realism: REALISM.honest });
    const play = coverage(ridged, from, { maxRangeM: 1900, targetM: 0, realism: REALISM.play });
    expect(play.share).toBeGreaterThan(honest.share);
    expect([honest.realism, play.realism]).toEqual(['honest', 'play']);
  });

  it('honest is strict geometry: no bonus, no graze', () => {
    const strict = coverage(ridged, from, {
      maxRangeM: 1900,
      targetM: 0,
      realism: { id: 'honest', earthBulge: true, viewerBonusM: 0, grazeToleranceRad: 0 },
    });
    expect(coverage(ridged, from, { maxRangeM: 1900, targetM: 0, realism: REALISM.honest }).share).toBe(strict.share);
  });

  it('stays inside 0..1 even with a big bonus', () => {
    const big = coverage(ridged, from, {
      maxRangeM: 1900,
      realism: { id: 'play', earthBulge: false, viewerBonusM: 120, grazeToleranceRad: 0.02 },
    });
    expect(big.share).toBeLessThanOrEqual(1);
    expect(big.share).toBeGreaterThan(0.9);
  });
});
const COLLAGE = new URL('../public/world-collage/', import.meta.url);
const hasCollage = existsSync(new URL('height.u16', COLLAGE));

describe.skipIf(!hasCollage)('peak nodes on the baked collage (round 16 design facts)', () => {
  const meta = hasCollage ? JSON.parse(readFileSync(new URL('meta.json', COLLAGE), 'utf8')) : null;
  const bytes = hasCollage ? readFileSync(new URL('height.u16', COLLAGE)) : Buffer.alloc(0);
  const { cols, rows, cell_m: cell, x0_m: x0, z0_m: z0 } = meta?.grid ?? {};
  const heights = new Float32Array(cols * rows);
  for (let i = 0; i < heights.length; i += 1) heights[i] = bytes.readUInt16LE(i * 2) * 0.1 - 100;
  const node = (x: number, z: number): number => heights[Math.round((z - z0) / cell) * cols + Math.round((x - x0) / cell)];
  const collage: SightWorld = {
    groundAt: (x, z) => {
      const fc = Math.min(Math.max((x - x0) / cell, 0), cols - 1.001);
      const fr = Math.min(Math.max((z - z0) / cell, 0), rows - 1.001);
      const c = Math.floor(fc);
      const r = Math.floor(fr);
      const tc = fc - c;
      const tr = fr - r;
      const at = (rr: number, cc: number): number => heights[rr * cols + cc];
      return (at(r, c) * (1 - tc) + at(r, c + 1) * tc) * (1 - tr) + (at(r + 1, c) * (1 - tc) + at(r + 1, c + 1) * tc) * tr;
    },
    seaLevelM: 0,
  };
  const rules = { ...sightRules(), earthBulge: true };
  // Over water the antenna stands on the surface (the harbour place lies on the water).
  const mast = (x: number, z: number, m: number) => ({ x, y: Math.max(collage.groundAt(x, z), 0) + m, z, reachM: 1e6 });
  const cathedral = mast(634.5, 971.2, 1.5);
  const harbour = mast(440.3, 1267.9, 1.5);
  const cowork = mast(174.0, 728.0, 1.5);

  it('has the bake heights at the peak nodes', () => {
    expect(node(PEAK_NODES.ruivo.x, PEAK_NODES.ruivo.z)).toBeCloseTo(PEAK_NODES.ruivo.groundM, 0);
    expect(node(PEAK_NODES.arieiroTop.x, PEAK_NODES.arieiroTop.z)).toBeCloseTo(PEAK_NODES.arieiroTop.groundM, 0);
  });

  it('never lets Ruivo see Funchal, and blocks the Arieiro OSM point by its own shoulder', () => {
    const ruivo = mast(PEAK_NODES.ruivo.x, PEAK_NODES.ruivo.z, 2);
    expect(sightBetween(ruivo, cathedral, collage, rules).state).toBe('none');
    const osm = mast(-1279.3, -5088.2, 2);
    expect(sightBetween(osm, cathedral, collage, rules).state).toBe('none');
  });

  it('sees the Cathedral, the harbour and the cowork from the Arieiro south lip', () => {
    const lip = mast(PEAK_NODES.arieiroLip.x, PEAK_NODES.arieiroLip.z, 2);
    for (const target of [cathedral, harbour, cowork]) {
      expect(sightBetween(lip, target, collage, rules).cause).not.toBe('hill');
    }
  });
});
