/** Line of sight and link quality of the mesh gameplay on hand-built worlds. */
import { describe, expect, it } from 'vitest';
import { createRoofIndex } from '../src/mesh/roofs';
import { RULES } from '../src/mesh/rules.data';
import {
  fresnelRadiusM,
  radioHorizonM,
  sightBetween,
  type SightEnd,
  type SightRules,
  sightRules,
  type SightWorld,
} from '../src/mesh/sight';
import type { Building } from '../src/world/format';

const rules: SightRules = { ...sightRules(), mode: 'fresnel' };
const flat: SightWorld = { groundAt: () => 0 };
const end = (x: number, y: number, z = 0, reachM = 4000): SightEnd => ({ x, y, z, reachM });

/** A ridge across x = 500, topM high, with a flat top 30 m wide (wider than a sample step). */
const ridge = (topM: number): SightWorld => ({
  groundAt: (x) => Math.max(0, Math.min(topM, topM * (1.5 - Math.abs(x - 500) / 30))),
});

const house = (x0: number, x1: number, heightM: number, name?: string): Building => ({
  id: `h${x0}`,
  ring: [
    [x0, -10],
    [x1, -10],
    [x1, 10],
    [x0, 10],
  ],
  height_m: heightM,
  kind: 'yes',
  name,
});

describe('fresnelRadiusM', () => {
  it('matches the textbook form at the middle of a 1 km link on 868 MHz', () => {
    // r = 17.32 * sqrt(0.5 * 0.5 / (0.868 * 1)) = 9.29 m
    expect(fresnelRadiusM(500, 500, 868)).toBeCloseTo(9.295, 2);
  });

  it('is zero at the ends and largest in the middle', () => {
    expect(fresnelRadiusM(0, 1000, 868)).toBe(0);
    expect(fresnelRadiusM(100, 900, 868)).toBeLessThan(fresnelRadiusM(500, 500, 868));
  });
});

describe('sightBetween', () => {
  it('blocks a link past both radio horizons, before reach or terrain (felix-bot)', () => {
    const far = 500_000;
    const sea = end(0, 3, 0, 1e9);
    const round: SightRules = { ...rules, earthBulge: true };
    // A 12 km balloon sees about 452 km, a 3 m mast about 7 km: 459 km in all, so 500 km fails.
    const sight = sightBetween(end(0, 12_000, 0, 1e9), end(far, 3, 0, 1e9), flat, round);
    expect(sight.state).toBe('none');
    expect(sight.cause).toBe('horizon');
    // Two 3 m masts 20 km apart are below each other's horizon too (about 14 km together).
    expect(sightBetween(sea, end(20_000, 3, 0, 1e9), flat, round).cause).toBe('horizon');
    // The flat sea of the play preset does not apply it.
    expect(sightBetween(sea, end(20_000, 3, 0, 1e9), flat, rules).cause).not.toBe('horizon');
  });

  it('does not let the horizon touch links on the island', () => {
    const sight = sightBetween(end(0, 30), end(1000, 30), flat, { ...rules, earthBulge: true });
    expect(sight.cause).not.toBe('horizon');
  });

  it('links two high antennas over flat ground', () => {
    const sight = sightBetween(end(0, 30), end(1000, 30), flat, rules);
    expect(sight.state).toBe('good');
    expect(sight.cause).toBe('clear');
    expect(sight.blockAt).toBeNull();
    expect(sight.distanceM).toBeCloseTo(1000, 6);
    expect(sight.clearance).toBeGreaterThan(1);
  });

  it('is shaky between two low stakes: the ground eats the elbow room', () => {
    const sight = sightBetween(end(0, 2, 0, 500), end(400, 2, 0, 500), flat, rules);
    expect(sight.state).toBe('shaky');
    expect(sight.cause).toBe('skim');
  });

  it('breaks on a hill between the antennas, at the hill', () => {
    const sight = sightBetween(end(0, 10), end(1000, 10), ridge(40), rules);
    expect(sight.state).toBe('none');
    expect(sight.cause).toBe('hill');
    expect(sight.blockAt?.x).toBeGreaterThan(455);
    expect(sight.blockAt?.x).toBeLessThan(500);
    expect(sight.blockAt?.y).toBeCloseTo(10, 6);
  });

  it('is shaky when the line only just clears the ridge, good when it clears it well', () => {
    const grazing = sightBetween(end(0, 42), end(1000, 42), ridge(40), rules);
    expect(grazing.state).toBe('shaky');
    expect(grazing.cause).toBe('skim');
    expect(grazing.clearance).toBeLessThan(1);
    const high = sightBetween(end(0, 60), end(1000, 60), ridge(40), rules);
    expect(high.state).toBe('good');
  });

  it('constant clearance mode uses the fixed elbow room', () => {
    const constant: SightRules = { ...rules, mode: 'constant', constM: 6 };
    expect(sightBetween(end(0, 44), end(1000, 44), ridge(40), constant).state).toBe('shaky');
    expect(sightBetween(end(0, 47), end(1000, 47), ridge(40), constant).state).toBe('good');
  });

  it('is too far beyond the reach and cuts the line where the reach ends', () => {
    const sight = sightBetween(end(0, 50, 0, 500), end(1000, 50, 0, 500), flat, rules);
    expect(sight.state).toBe('none');
    expect(sight.cause).toBe('far');
    expect(sight.blockAt?.x).toBeCloseTo(500, 6);
    expect(sight.reachM).toBe(500);
  });

  it('is limited by the weaker end', () => {
    const peak = end(0, 200, 0, 25000);
    const balcony = end(2000, 40, 0, 1200);
    expect(sightBetween(peak, balcony, flat, rules).cause).toBe('far');
    expect(sightBetween(peak, end(2000, 40, 0, 4000), flat, rules).state).toBe('good');
    const either: SightRules = { ...rules, weakerEnd: false };
    expect(sightBetween(peak, balcony, flat, either).state).toBe('good');
  });

  it('is shaky near the end of its reach', () => {
    const sight = sightBetween(end(0, 80, 0, 1000), end(900, 80, 0, 1000), flat, rules);
    expect(sight.state).toBe('shaky');
    expect(sight.cause).toBe('edge');
  });

  it('breaks on a roof between the antennas and names the house', () => {
    const roofs = createRoofIndex([house(200, 220, 15, 'Padaria')]);
    const world: SightWorld = { groundAt: () => 0, roofsAlong: roofs.roofsAlong };
    const sight = sightBetween(end(0, 8), end(400, 8), world, rules);
    expect(sight.state).toBe('none');
    expect(sight.cause).toBe('roof');
    expect(sight.blockAt?.x).toBeGreaterThanOrEqual(200);
    expect(sight.blockAt?.x).toBeLessThanOrEqual(220);
    expect(sight.blockRoof).toBe(0);
    // Without the building rule the same line is a link.
    const open: SightRules = { ...rules, buildingsBlock: false };
    expect(sightBetween(end(0, 8), end(400, 8), world, open).state).not.toBe('none');
  });

  it('does not let the house an antenna stands on block its own line', () => {
    const roofs = createRoofIndex([house(-10, 10, 15), house(390, 410, 12)]);
    const world: SightWorld = { groundAt: () => 0, roofsAlong: roofs.roofsAlong };
    expect(sightBetween(end(0, 17), end(400, 14), world, rules).state).not.toBe('none');
    // A balcony below the roof line, inside the outline, is blocked by its own house.
    expect(sightBetween(end(0, 8), end(400, 14), world, rules).cause).toBe('roof');
  });

  it('catches a roof corner far narrower than the terrain step, wherever it sits', () => {
    // A corner the line cuts for 0.3 m only, slid along the line: the answer never flips.
    const corner = (at: number): Building => ({
      id: `c${at}`,
      ring: [
        [at, -0.15],
        [at + 0.3, -0.15],
        [at + 0.3, 0.15],
        [at, 0.15],
      ],
      height_m: 20,
      kind: 'yes',
    });
    for (let at = 100; at < 116; at += 0.37) {
      const roofs = createRoofIndex([corner(at)]);
      const world: SightWorld = { groundAt: () => 0, roofsAlong: roofs.roofsAlong };
      const sight = sightBetween(end(0, 15), end(400, 15), world, rules);
      expect(sight.cause, `corner at ${at.toFixed(2)}`).toBe('roof');
      expect(sight.blockAt?.x).toBeCloseTo(at, 6);
    }
  });

  it('answers at the exact edge: just over a roof is a link, just under is blocked', () => {
    const roofs = createRoofIndex([house(200, 220, 15)]);
    const world: SightWorld = { groundAt: () => 0, roofsAlong: roofs.roofsAlong };
    const constant: SightRules = { ...rules, mode: 'constant', constM: 0.001 };
    expect(sightBetween(end(0, 15.01), end(400, 15.01), world, constant).state).not.toBe('none');
    expect(sightBetween(end(0, 14.99), end(400, 14.99), world, constant).cause).toBe('roof');
    // A slanted line enters a 15 m house high and leaves it lower: the exit point decides.
    expect(sightBetween(end(0, 30), end(400, 0.1), world, constant).cause).toBe('roof');
  });

  it('treats the sea surface as ground, not the seabed', () => {
    const bay: SightWorld = { groundAt: () => -60, seaLevelM: 0 };
    // Two 3 m masts 600 m apart: the water eats the elbow room, as over flat ground.
    const masts = sightBetween(end(0, 3, 0, 15000), end(600, 3, 0, 15000), bay, rules);
    const land = sightBetween(end(0, 3, 0, 15000), end(600, 3, 0, 15000), flat, rules);
    expect(masts.state).toBe('shaky');
    expect(masts.cause).toBe('skim');
    expect(masts.clearance).toBeCloseTo(land.clearance, 6);
    expect(masts.clearance).toBeLessThan(1);
    // A tip under water hears nothing, even towards a high mast.
    const sunk = sightBetween(end(0, -0.5, 0, 15000), end(600, 40, 0, 15000), bay, rules);
    expect(sunk.state).toBe('none');
    expect(sunk.cause).toBe('hill');
    expect(sunk.blockAt?.x).toBeCloseTo(0, 6);
    // A sea level of its own counts too.
    const high: SightWorld = { groundAt: () => -60, seaLevelM: 5 };
    expect(sightBetween(end(0, 4, 0, 15000), end(600, 40, 0, 15000), high, rules).state).toBe('none');
  });

  it('takes any two points in space: a drone seen from the ground', () => {
    const pilot = end(0, 1.7, 0, 25000);
    const drone = end(300, 120, 400, 25000);
    expect(sightBetween(pilot, drone, flat, rules).state).toBe('good');
    expect(sightBetween(pilot, end(1000, 20, 0, 25000), ridge(60), rules).cause).toBe('hill');
  });

  it('reads its numbers from the data file', () => {
    expect(sightRules().stepM).toBe(RULES['sight.sampleStepM'].value);
    expect(sightRules().fresnelShare).toBe(RULES['sight.fresnelShare'].value);
    expect(sightRules().frequencyMHz).toBe(RULES['band.frequencyMHz'].value);
  });
});

describe('createRoofIndex', () => {
  const withYard: Building = {
    ...house(0, 40, 12),
    ring: [
      [0, 0],
      [40, 0],
      [40, 40],
      [0, 40],
    ],
    holes: [
      [
        [15, 15],
        [25, 15],
        [25, 25],
        [15, 25],
      ],
    ],
  };
  const roofs = createRoofIndex([withYard, house(100, 120, 7)]);

  it('finds the roof over a point inside an outline', () => {
    expect(roofs.roofAt(5, 5)).toMatchObject({ id: 0, heightM: 12 });
    expect(roofs.roofAt(110, 0)).toMatchObject({ id: 1, heightM: 7 });
  });

  it('finds none outside and none in a courtyard', () => {
    expect(roofs.roofAt(60, 5)).toBeNull();
    expect(roofs.roofAt(20, 20)).toBeNull();
    expect(roofs.roofAt(-500, 900)).toBeNull();
  });

  it('lists where a segment runs inside a house, exact at the outline, courtyards left out', () => {
    const spans = roofs.roofsAlong(-10, 20, 130, 20).sort((p, q) => p.t0 - q.t0);
    const metres = spans.map((span) => [span.id, span.t0 * 140 - 10, span.t1 * 140 - 10]);
    expect(metres).toHaveLength(2);
    expect(metres[0][0]).toBe(0);
    expect(metres[0][1]).toBeCloseTo(0, 9);
    expect(metres[0][2]).toBeCloseTo(15, 9);
    expect(metres[1][1]).toBeCloseTo(25, 9);
    expect(metres[1][2]).toBeCloseTo(40, 9);
    // Building 1 spans z -10 to 10 only, so z = 20 misses it; z = 0 hits both.
    const both = roofs.roofsAlong(130, 0, -10, 0);
    expect(new Set(both.map((span) => span.id))).toEqual(new Set([0, 1]));
    expect(roofs.roofsAlong(60, -50, 60, 50)).toEqual([]);
  });

  it('finds a house on a long diagonal across many index cells', () => {
    const far = createRoofIndex([{ ...house(2000, 2010, 9), ring: [[2000, 1000], [2010, 1000], [2010, 1010], [2000, 1010]] }]);
    const spans = far.roofsAlong(-3000, -1495, 5000, 2505);
    expect(spans).toHaveLength(1);
    expect(far.roofsAlong(-3000, -1400, 5000, 2600)).toEqual([]);
  });

  it('skips buildings without height or outline', () => {
    expect(createRoofIndex([{ ...house(0, 10, 0) }, { ...house(0, 10, 5), ring: [] }]).count).toBe(0);
  });
});

describe('radioHorizonM (from felix-bot PRs #1 to #5)', () => {
  it('matches sqrt(2kRh + h^2) on the 4/3 earth of sight.earthK', () => {
    expect(RULES['sight.earthK'].value).toBeCloseTo(4 / 3, 12);
    // Pico Ruivo, a 12 km float height, a 15 m mast.
    expect(radioHorizonM(1862) / 1000).toBeCloseTo(177.9, 1);
    expect(radioHorizonM(12000) / 1000).toBeCloseTo(451.7, 1);
    expect(radioHorizonM(15) / 1000).toBeCloseTo(16.0, 1);
    // The 4.12 sqrt(h) rule of thumb, and nothing below the sea.
    expect(radioHorizonM(100) / 1000).toBeCloseTo(41.2, 1);
    expect(radioHorizonM(0)).toBe(0);
    expect(radioHorizonM(-5)).toBe(0);
  });

  it('agrees with the earth bulge of sightBetween: two masts at their joint horizon graze the sea', () => {
    const h = 15;
    const span = 2 * radioHorizonM(h);
    const bulge = { ...rules, earthBulge: true, mode: 'constant' as const, constM: 0 };
    const sea: SightWorld = { groundAt: () => -60, seaLevelM: 0 };
    const inside = sightBetween(end(0, h, 0, 1e9), end(span * 0.98, h, 0, 1e9), sea, bulge);
    const past = sightBetween(end(0, h, 0, 1e9), end(span * 1.02, h, 0, 1e9), sea, bulge);
    expect(inside.state).not.toBe('none');
    expect(past.state).toBe('none');
    expect(past.cause).toBe('horizon');
  });

  it('reports the free room in Fresnel radii for the link budget', () => {
    const clear = sightBetween(end(0, 60), end(1000, 60), ridge(40), rules);
    // Ridge top 40 m, line at 60 m, r1 at the middle of 1 km on 868 MHz is 9.29 m.
    expect(clear.fresnelRoom).toBeCloseTo(20 / 9.295, 1);
    const blocked = sightBetween(end(0, 10), end(1000, 10), ridge(40), rules);
    expect(blocked.fresnelRoom).toBe(0);
  });
});
