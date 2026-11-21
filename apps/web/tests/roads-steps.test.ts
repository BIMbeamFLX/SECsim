import { describe, expect, it } from 'vitest';
import type { Road, Vec2 } from '../src/world/format';
import { heightAt } from '../src/world/heightfield';
import { MeshBuilder } from '../src/world/layers/roads/builder';
import { createDrapeGrid } from '../src/world/layers/roads/drape';
import { planRoads, type GroundAt } from '../src/world/layers/roads/network';
import { buildFarRibbons, farClassOf } from '../src/world/layers/roads/far';
import {
  buildStairRamp,
  buildStairRamps,
  buildSteps,
  createStairBlocker,
  layoutSteps,
  MAX_TREAD_DROP_M,
  rampProfile,
  stairSpan,
  TREAD_LIFT_M,
} from '../src/world/layers/roads/steps';
import { SURFACES } from '../src/world/layers/roads/style';
import { buildTileSurfaces } from '../src/world/layers/roads/surface';
import { makeGrid } from './helpers';

function road(kind: string, points: Vec2[], extra: Partial<Road> = {}): Road {
  return { id: kind, kind, width_m: 6.4, bridge: false, tunnel: false, points, ...extra };
}

// A street along x at z = 0 on a level shelf; below it the slope falls 0.3 m per metre and
// leans a little across the stairs. The OSM steps end on the centre line of the street.
const ground: GroundAt = (x, z) => 10 - 0.3 * Math.max(0, -6 - z) + 0.04 * x;
const street = road('residential', [[-40, 0], [40, 0]]);
const stairs = road('steps', [[0, -26], [0, 0]], { width_m: 2, id: 'stairs' });
/** Half width of the street surface: carriageway and pavement. */
const STREET_HALF_M = 3.2 + 1.5;

describe('stairs joining a street', () => {
  const plans = planRoads([street, stairs], ground);
  const plan = plans[1];
  const onWay = createStairBlocker(plans);

  it('stops the flight at the edge of the street', () => {
    expect(plan.mode).toBe('steps');
    expect(stairSpan(plan)).toEqual({ from: 0, to: plan.length });
    const span = stairSpan(plan, onWay);
    expect(span.from).toBe(0);
    expect(plan.length - span.to).toBeGreaterThan(STREET_HALF_M - 0.01);
    expect(plan.length - span.to).toBeLessThan(STREET_HALF_M + 0.2);
    const steps = layoutSteps(plan, ground, span);
    const last = steps[steps.length - 1];
    expect(last.at + last.run).toBeCloseTo(span.to, 6);

    const before = new MeshBuilder();
    buildSteps(plan, ground, before);
    const old = before.toArrays().positions;
    let reach = -Infinity;
    for (let i = 2; i < old.length; i += 3) reach = Math.max(reach, old[i]);
    expect(reach).toBeGreaterThan(-0.01);

    const builder = new MeshBuilder();
    expect(buildSteps(plan, ground, builder, undefined, onWay)).toBe(steps.length);
    const { positions } = builder.toArrays();
    for (let i = 2; i < positions.length; i += 3) {
      expect(positions[i]).toBeLessThan(-STREET_HALF_M + 0.11);
    }
  });

  it('makes the top tread flush with the street at the joint', () => {
    const builder = new MeshBuilder();
    buildSteps(plan, ground, builder, undefined, onWay);
    const { positions, normals } = builder.toArrays();
    const edge = -STREET_HALF_M - 0.1;
    let corners = 0;
    for (let v = 0; v < positions.length / 3; v += 1) {
      const [x, y, z] = [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
      if (normals[v * 3 + 1] < 0.9 || z < edge) continue;
      expect(y - ground(x, z)).toBeCloseTo(TREAD_LIFT_M, 6);
      corners += 1;
    }
    expect(corners).toBe(2);
  });

  it('trims the walking ramp of the physics world the same way', () => {
    const [ramp] = buildStairRamps([street, stairs], ground);
    let reach = -Infinity;
    for (let i = 2; i < ramp.vertices.length; i += 3) reach = Math.max(reach, ramp.vertices[i]);
    expect(reach).toBeLessThan(-STREET_HALF_M + 0.11);
    expect(reach).toBeGreaterThan(-STREET_HALF_M - 0.2);
  });

  it('draws no paved ribbon under the stairs', () => {
    const grid = makeGrid(41, 41, 8, 8, ground);
    const terrain = (x: number, z: number): number => heightAt(grid, x, z);
    const drape = createDrapeGrid(grid, 1);
    const range = { c0: 0, c1: 40, r0: 0, r1: 40 };
    const only = planRoads([stairs], terrain);
    const surfaces = buildTileSurfaces(only, [0], drape, range, terrain);
    for (const surface of SURFACES) expect(surfaces[surface]).toBeUndefined();
    const both = planRoads([street, stairs], terrain);
    expect(buildTileSurfaces(both, [0, 1], drape, range, terrain).asphalt).toBeDefined();
  });
});

describe('stair treads over falling ground', () => {
  it('splits a landing above a drop and runs the ramp down to the ground at the foot', () => {
    const ledge: GroundAt = (x) => (x < 11 ? 5 : 5 - 0.4 * (x - 11));
    const [plan] = planRoads([road('steps', [[0, 0], [12, 0]], { width_m: 2 })], ledge);
    const steps = layoutSteps(plan, ledge);
    for (const step of steps) {
      const low = Math.min(ledge(step.at, 0), ledge(step.at + step.run, 0));
      expect(step.level - TREAD_LIFT_M - low).toBeLessThanOrEqual(MAX_TREAD_DROP_M + 1e-9);
    }
    const last = steps[steps.length - 1];
    expect(last.at + last.run).toBeCloseTo(12, 6);
    const profile = rampProfile(plan, ledge);
    const end = profile[profile.length - 1];
    expect(end.y).toBeCloseTo(ledge(12, 0) + TREAD_LIFT_M, 6);
    expect(profile[0].y).toBeCloseTo(steps[0].level, 6);
  });
});

describe('stairs at mid and far range', () => {
  const plans = planRoads([street, stairs], ground);
  const plan = plans[1];
  const onWay = createStairBlocker(plans);
  const steps = layoutSteps(plan, ground, stairSpan(plan, onWay));

  it('stands in a shaded ramp with fewer triangles for the flight at mid range', () => {
    const full = new MeshBuilder();
    buildSteps(plan, ground, full, undefined, onWay);
    const ramp = new MeshBuilder();
    expect(buildStairRamp(plan, ground, ramp, undefined, onWay)).toBe(steps.length);
    expect(ramp.triangleCount).toBeLessThan(full.triangleCount * 0.5);
    const { positions, normals, colors } = ramp.toArrays();
    const low = steps[0].level - TREAD_LIFT_M - 0.3;
    const high = steps[steps.length - 1].level + 0.01;
    const shades = new Set<number>();
    for (let v = 0; v < positions.length / 3; v += 1) {
      if (normals[v * 3 + 1] < 0.5) continue;
      expect(positions[v * 3 + 1]).toBeGreaterThanOrEqual(low);
      expect(positions[v * 3 + 1]).toBeLessThanOrEqual(high);
      expect(positions[v * 3 + 2]).toBeLessThan(-STREET_HALF_M + 0.11);
      shades.add(Math.round(colors[v * 3] * 20));
    }
    expect(shades.size).toBeGreaterThan(2);
  });

  it('builds each tread once when a flight crosses tiles', () => {
    const north = new MeshBuilder();
    const south = new MeshBuilder();
    const a = buildStairRamp(plan, ground, north, (_x, z) => z < -12, onWay);
    const b = buildStairRamp(plan, ground, south, (_x, z) => z >= -12, onWay);
    expect(a + b).toBe(steps.length);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(0);
  });

  it('keeps a band of every flight in the far ribbons', () => {
    expect(farClassOf(plan)).toBe('minor');
    const colours = { asphalt: [0, 0, 0], cobble: [1, 1, 1] } as unknown as Parameters<
      typeof buildFarRibbons
    >[3];
    const options = { sampleSpacingM: 10, stripWidthM: 6.5, liftM: 0.5 };
    const only = planRoads([stairs], ground);
    const tiles = buildFarRibbons(only, 'minor', ground, colours, options);
    expect(tiles.length).toBe(1);
    expect(tiles[0].arrays.indices.length).toBeGreaterThan(0);
    expect(buildFarRibbons(only, 'major', ground, colours, options)).toEqual([]);
  });
});
