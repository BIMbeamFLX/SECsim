import { describe, expect, it } from 'vitest';
import { createRng } from '../src/util/random';
import { pointInRing } from '../src/world/footprints';
import type { Vec2 } from '../src/world/format';
import { heightAt, isWalkable } from '../src/world/heightfield';
import { planArmour } from '../src/world/layers/harbour/armour';
import { APRON, apronPoint, buildApronMesh, planAprons } from '../src/world/mesh/apron';
import {
  buildCrownPaving,
  buildPierMeshes,
  buildPierSolid,
  isCrown,
  PIER,
  pierSurfaceHeight,
  planPiers,
  quaySiteOf,
} from '../src/world/mesh/piers';
import { makeGrid } from './helpers';

/** A mole: a 2.2 m plateau 24 m wide along x, sea of 3 m depth on both sides. */
const grid = makeGrid(61, 41, 8, 8, (x, z) =>
  Math.abs(z) <= 12 && Math.abs(x) <= 160 ? 2.2 : -3,
);
const groundAt = (x: number, z: number): number => heightAt(grid, x, z);
/** OSM-like breakwater along the seaward (south, +z) edge, its outline out in the water. */
const RING: Vec2[] = [
  [-100, 4],
  [100, 4],
  [100, 17],
  [-100, 17],
];
const plans = planPiers([{ kind: 'breakwater', ring: RING }], grid);
const breakwater = plans[0];

describe('mole crown and armour apron', () => {
  it('paves the crown flat and keeps rubble only on the slope', () => {
    expect(breakwater.kind).toBe('breakwater');
    expect(isCrown(breakwater, groundAt, 0, 6)).toBe(true);
    expect(pierSurfaceHeight(breakwater, groundAt, 0, 6)).toBeCloseTo(2.2 + PIER.crownLiftM, 5);
    expect(isCrown(breakwater, groundAt, 0, 16)).toBe(false);
    const solid = buildPierSolid(breakwater, groundAt, grid);
    const meshes = buildPierMeshes([solid], groundAt, { concrete: 3, wall: 3, wood: 2, rock: 4 });
    // The crown is drawn by the paving, not as rock.
    expect(meshes.rock).toBeDefined();
    const rock = meshes.rock?.positions ?? new Float32Array();
    let crownRock = 0;
    for (let t = 0; t < (meshes.rock?.indices.length ?? 0); t += 3) {
      const ids = [0, 1, 2].map((k) => (meshes.rock?.indices[t + k] ?? 0) * 3);
      if (ids.every((o) => isCrown(breakwater, groundAt, rock[o], rock[o + 2]))) crownRock += 1;
    }
    expect(crownRock).toBe(0);
  });

  it('lays the paving exactly on the plateau near the breakwater', () => {
    const paving = buildCrownPaving(plans, grid, 3);
    expect(paving.indices.length).toBeGreaterThan(0);
    let area = 0;
    const p = paving.positions;
    for (let i = 0; i < p.length; i += 3) {
      expect(p[i + 1]).toBeCloseTo(groundAt(p[i], p[i + 2]) + PIER.crownLiftM, 4);
      expect(groundAt(p[i], p[i + 2])).toBeGreaterThanOrEqual(PIER.crownLandM - 1e-3);
    }
    for (let t = 0; t < paving.indices.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => paving.indices[t + k] * 3);
      area += Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) -
        (p[c] - p[a]) * (p[b + 2] - p[a + 2])) / 2;
    }
    // The plateau within reach: about 200 m + 2 x 30 m long, 18 m between the 1.5 m contours.
    expect(area).toBeGreaterThan(230 * 16);
    expect(area).toBeLessThan(260 * 20);
  });

  it('runs the apron from the seaward outline down to the foot, none on the land side', () => {
    const strips = planAprons(plans, groundAt);
    expect(strips.length).toBeGreaterThan(0);
    for (const strip of strips) {
      for (const column of strip.columns) {
        // Only the seaward edge and its corners: the outline points face south or sideways.
        expect(column.z).toBeGreaterThan(4 - 1e-6);
        expect(column.nz).toBeGreaterThan(-1e-6);
        const foot = apronPoint(column, 1);
        expect(pointInRing(RING, foot.x, foot.z)).toBe(false);
        expect(foot.y).toBeLessThanOrEqual(breakwater.seaY + APRON.footM + 1e-6 + 0.05 +
          Math.max(0, groundAt(foot.x, foot.z) - (breakwater.seaY + APRON.footM)));
        expect(column.heights[0]).toBeCloseTo(
          pierSurfaceHeight(breakwater, groundAt, column.x, column.z),
          5,
        );
      }
    }
    const mesh = buildApronMesh(strips, 4);
    const count = mesh.positions.length / 3;
    expect(mesh.indices.every((i) => i < count)).toBe(true);
    for (let i = 1; i < mesh.normals.length; i += 3) expect(mesh.normals[i]).toBeGreaterThan(0);
  });

  it('leaves out the quay wall on the seaward waterline, keeps it on the far side', () => {
    const site = quaySiteOf(plans, grid);
    expect(site.covered(0, 18.5)).toBe(true);
    expect(site.covered(0, -13)).toBe(false);
  });

  it('keeps the seaward quay wall for a tier that draws no apron', () => {
    const site = quaySiteOf(plans, grid, false);
    expect(site.covered(0, 18.5)).toBe(false);
    expect(site.covered(0, -13)).toBe(false);
  });

  it('keeps the quay along a berth where the outline of the mole lies inland', () => {
    // The outline runs on the plateau, 3 m short of the waterline: no apron there, so the quay
    // just outside it stays (it used to go with every breakwater within 3 m).
    const inland = planPiers([{ kind: 'breakwater', ring: [[-100, -7.5], [100, -7.5], [100, 7.5],
      [-100, 7.5]] }], grid);
    expect(planAprons(inland, groundAt)).toHaveLength(0);
    const site = quaySiteOf(inland, grid);
    expect(groundAt(0, 10.4)).toBeLessThan(inland[0].seaY + 1);
    expect(site.covered(0, 10.4)).toBe(false);
  });

  it('puts tetrapods and blocks on the apron, off the walkable crown, within the counts', () => {
    const strips = planAprons(plans, groundAt);
    const counts = { rocks: 120, tetrapods: 80 };
    const sets = planArmour(plans, grid, groundAt, counts, createRng('mole'), strips);
    const units = sets.filter((set) => set.unit).flatMap((set) => set.pieces);
    const rocks = sets.filter((set) => !set.unit).flatMap((set) => set.pieces);
    expect(units.length).toBeGreaterThan(20);
    expect(units.length).toBeLessThanOrEqual(counts.tetrapods);
    expect(rocks.length).toBeLessThanOrEqual(counts.rocks);
    for (const piece of [...units, ...rocks]) {
      expect(isWalkable(grid, piece.x, piece.z)).toBe(false);
    }
    // Some units stand out of the water, as on a real armour slope.
    expect(units.some((piece) => piece.y > breakwater.seaY + 0.5)).toBe(true);
  });
});
