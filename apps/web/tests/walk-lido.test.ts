import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { routeSide } from '../src/walk/route';
import { gridFromWorld, heightAt, isWalkable } from '../src/world/heightfield';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

it.skipIf(!existsSync(join(REAL_WORLD_DIR, 'meta.json')))(
  'keeps the rabbit and both wheel tracks on a connected climb above the Lido beach',
  async () => {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    const grid = gridFromWorld(world);
    const ramp = world.roads.find(r => r.id === 'w1423688027')!;
    const walk = world.roads.find(r => r.id === 'w166694551')!;
    expect(walk.points).toContainEqual(ramp.points.at(-1));
    // The beach below the old 141% switchback must stay down at the shore.
    expect(grid.heights[385724]).toBeLessThan(3);
    for (const lane of [-0.65, 0, 0.65]) {
      let previous = routeSide(207, lane);
      let y = heightAt(grid, previous.x, previous.z);
      let peak = 0;
      for (let s = 207.25; s <= 284.75; s += 0.25) {
        const p = routeSide(s, lane);
        const h = heightAt(grid, p.x, p.z);
        expect(isWalkable(grid, p.x, p.z)).toBe(true);
        expect(h).toBeGreaterThan(10);
        const run = Math.hypot(p.x - previous.x, p.z - previous.z);
        peak = Math.max(peak, Math.abs(h - y) / run);
        y = h;
        previous = p;
      }
      expect(peak).toBeLessThan(0.15);
    }
  },
);
