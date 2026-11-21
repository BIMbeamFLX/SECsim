/**
 * Quays of the baked world: no cap stands as a block or wedge over the land behind it.
 * Skipped when the generated world is missing.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { gridFromWorld, heightAt, type HeightGrid } from '../src/world/heightfield';
import { loadWorld } from '../src/world/load';
import { planWorldPiers, quaySiteOf } from '../src/world/mesh/piers';
import { buildQuays, QUAY, type QuaySolid } from '../src/world/mesh/quay';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const BASE = 'real:/';
const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

/** Highest step a land-side quay face may show above the ground, metres. */
const MAX_LAND_STEP_M = 0.3;

describe.skipIf(!hasWorld)('quays of the baked world', () => {
  let grid: HeightGrid;
  let solid: QuaySolid;

  beforeAll(async () => {
    const world = await loadWorld(BASE, dirFetch(REAL_WORLD_DIR, BASE));
    grid = gridFromWorld(world);
    solid = buildQuays(quaySiteOf(planWorldPiers(world, grid), grid));
  }, 60000);

  it('builds sea faces along the waterfront', () => {
    expect(solid.faces.filter((f) => f.sea).length).toBeGreaterThan(500);
  });

  it('leaves no land-side face more than a kerb above the ground', () => {
    const steps = solid.faces
      .filter((f) => !f.sea)
      .map((f) => {
        const mx = (f.ax + f.bx) / 2;
        const mz = (f.az + f.bz) / 2;
        return {
          at: `${mx.toFixed(0)},${mz.toFixed(0)}`,
          step: Math.max(
            f.topA - heightAt(grid, f.ax, f.az),
            f.topB - heightAt(grid, f.bx, f.bz),
            (f.topA + f.topB) / 2 - heightAt(grid, mx, mz),
          ),
        };
      })
      .filter((s) => s.step > MAX_LAND_STEP_M);
    expect(steps.map((s) => `${s.at}: ${s.step.toFixed(2)} m`)).toEqual([]);
  });

  it('keeps the caps between the ground and the quay level', () => {
    const v = solid.vertices;
    for (let i = 0; i < v.length; i += 3) {
      const ground = heightAt(grid, v[i], v[i + 2]);
      expect(v[i + 1]).toBeGreaterThanOrEqual(ground - 0.05);
      expect(v[i + 1]).toBeLessThanOrEqual(grid.seaLevel + QUAY.harbourTopM + 1e-4);
    }
  });
});
