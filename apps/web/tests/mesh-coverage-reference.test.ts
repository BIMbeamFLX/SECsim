/**
 * coverage.ts against felix-bot's independent Python viewshed (PR #4,
 * tools/balloon-maps/reference-viewshed.py and reference-rays.py). The Python shares no code
 * with the TypeScript; it crops the real island (data/madeira_height.png, 62.2 m cells) around
 * Pico do Arieiro and writes the crop, its coverage and 72 rays as fixtures.
 *
 * The rays are compared one by one, so two errors cannot cancel in the mean; the share is
 * compared too. The honest preset must be this geometry: the cheat words select it.
 */
import { describe, expect, it } from 'vitest';
import { type CoverageGrid, coverage, rayProfile } from '../src/mesh/coverage';
import { REALISM } from '../src/mesh/rules.data';
import reference from './fixtures/viewshed-reference.json';
import rays from './fixtures/viewshed-rays.json';

function crop(fixture: { heights: number[]; cols: number; rows: number; cell: number; seaLevel: number }): CoverageGrid {
  return {
    heights: Float32Array.from(fixture.heights),
    cols: fixture.cols,
    rows: fixture.rows,
    x0: 0,
    z0: 0,
    cell: fixture.cell,
    // The Python sets every cell at or below 0.5 m to 0 and counts land above 0.5 m.
    seaLevelM: fixture.seaLevel,
  };
}

describe('coverage against the Python viewshed, ray by ray', () => {
  const grid = crop(rays);
  const from = { x: rays.origin[1] * rays.cell, z: rays.origin[0] * rays.cell, mastM: 0 };

  it('carries the crop the Python wrote: Pico do Arieiro, 192 cells of 62.2 m', () => {
    expect(rays.rays).toHaveLength(72);
    expect(grid.cols).toBe(192);
    expect(grid.cell).toBeCloseTo(62.2, 6);
    expect(rays.origin).toEqual([161, 66]);
    expect(rays.maxRangeM).toBe(12_000);
  });

  it('finds the same maximum angle on every ray, to a millidegree', () => {
    let worst = 0;
    for (const ray of rays.rays) {
      const found = rayProfile(grid, from, (ray.azimuthDeg * Math.PI) / 180, rays.maxRangeM, 4 / 3);
      worst = Math.max(worst, Math.abs(found.angle - ray.angle));
    }
    expect(worst).toBeLessThan(1e-3);
  });

  it('finds the same cell on every ray, so the masks match and not just the angles', () => {
    const mismatches = rays.rays.filter((ray) => {
      const found = rayProfile(grid, from, (ray.azimuthDeg * Math.PI) / 180, rays.maxRangeM, 4 / 3);
      const cell = ray.cell as [number, number] | null;
      return !cell || cell[0] !== found.row || cell[1] !== found.col;
    });
    expect(mismatches).toEqual([]);
  });
});

describe('coverage against the Python viewshed, the share', () => {
  const grid = crop(reference);
  const from = { x: reference.origin[1] * reference.cell, z: reference.origin[0] * reference.cell, mastM: 0 };
  const run = (realism = REALISM.honest): number =>
    coverage(grid, from, {
      realism,
      targetM: 0,
      stepM: reference.cell,
      azimuths: reference.azimuths,
      maxRangeM: reference.maxRangeM,
    }).share;

  it('agrees in honest mode within sampling noise (3 % relative)', () => {
    const mine = run();
    expect(Math.abs(mine - reference.coverage) / reference.coverage).toBeLessThan(0.03);
  });

  it('keeps play clearly more generous than honest, but not runaway (felix-bot calibration)', () => {
    const honest = run();
    const play = run(REALISM.play);
    expect(play).toBeGreaterThan(honest);
    expect(play / honest).toBeLessThan(6);
    const old = run({ ...REALISM.play, viewerBonusM: 30 });
    expect(play).toBeLessThan(old);
  });
});
