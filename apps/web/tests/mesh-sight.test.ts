/** Line of sight and link quality of the mesh gameplay on hand-built worlds. */
import { describe, expect, it } from 'vitest';
import { createRoofIndex } from '../src/mesh/roofs';
import { RULES } from '../src/mesh/rules.data';
import {
  fresnelRadiusM,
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
    const world: SightWorld = { groundAt: () => 0, roofAt: roofs.roofAt };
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
    const world: SightWorld = { groundAt: () => 0, roofAt: roofs.roofAt };
    expect(sightBetween(end(0, 17), end(400, 14), world, rules).state).not.toBe('none');
    // A balcony below the roof line, inside the outline, is blocked by its own house.
    expect(sightBetween(end(0, 8), end(400, 14), world, rules).cause).toBe('roof');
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

  it('skips buildings without height or outline', () => {
    expect(createRoofIndex([{ ...house(0, 10, 0) }, { ...house(0, 10, 5), ring: [] }]).count).toBe(0);
  });
});
