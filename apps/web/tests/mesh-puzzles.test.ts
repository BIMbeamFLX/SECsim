/**
 * Solvability of the mesh holes on the baked world under the rules of rules.data.ts. When
 * felix-bot corrects a number and a hole breaks, this fails by hole name: then perches, crate
 * or par move in puzzles.data.ts, never the physics. Skipped when public/world is missing.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { whyOf } from '../src/mesh/explain';
import { createNetwork, type Network } from '../src/mesh/network';
import { FIRST_LIGHT, HOLES, type Hole } from '../src/mesh/puzzles.data';
import { createRoofIndex, type RoofIndex } from '../src/mesh/roofs';
import { reachOf } from '../src/mesh/rules.data';
import { sightBetween, sightRules, type SightWorld } from '../src/mesh/sight';
import type { WorldData } from '../src/world/format';
import { gridFromWorld, heightBilinearAt, type HeightGrid, isWalkable } from '../src/world/heightfield';
import { applyLandmarkSites } from '../src/world/layers/landmarks/sites';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';
import { referenceSight } from './mesh-reference';

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));
if (!hasWorld) console.warn('mesh-puzzles: public/world is missing, solvability not checked');

describe.skipIf(!hasWorld)('mesh holes on the baked world', () => {
  let data: WorldData;
  let grid: HeightGrid;
  let roofs: RoofIndex;
  let world: SightWorld;
  const fresh = (hole: Hole): Network => createNetwork(hole, world);
  const plant = (net: Network, perchId: string) => net.plantNode({ x: 0, z: 0, perchId }, 0, 'test');

  beforeAll(async () => {
    data = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    applyLandmarkSites(data);
    grid = gridFromWorld(data);
    roofs = createRoofIndex(data.buildings);
    world = {
      groundAt: (x, z) => heightBilinearAt(grid, x, z),
      seaLevelM: grid.seaLevel,
      roofsAlong: roofs.roofsAlong,
    };
  }, 60000);

  for (const hole of HOLES) {
    describe(`hole ${hole.id}`, () => {
      it('targets sit on their places of locations.json', () => {
        for (const target of hole.targets) {
          const place = data.locations.find((location) => location.nr === target.nr);
          expect(place, `${hole.id}: place ${target.nr}`).toBeDefined();
          expect(Math.hypot(place!.x - target.x, place!.z - target.z), `${hole.id}: ${target.id}`).toBeLessThan(5);
        }
      });

      it('every perch can be stood at, and every target has a perch in reach', () => {
        for (const perch of hole.perches) {
          // A pier deck is not in the height grid; the headless playthrough stands on it.
          if (!perch.onDeck) expect(isWalkable(grid, perch.foot.x, perch.foot.z), `${hole.id}: foot of ${perch.id}`).toBe(true);
          expect(roofs.roofAt(perch.foot.x, perch.foot.z), `${hole.id}: foot of ${perch.id} is indoors`).toBeNull();
        }
        for (const target of hole.targets) {
          const near = hole.perches.filter((perch) => Math.hypot(perch.x - target.x, perch.z - target.z) <= hole.targetRadiusM);
          expect(near.length, `${hole.id}: perches at ${target.id}`).toBeGreaterThan(0);
        }
      });

      it('is solved at or under par by the listed solution, in one island', () => {
        const net = fresh(hole);
        expect(hole.parSolution.length).toBeLessThanOrEqual(hole.par);
        const results = hole.parSolution.map((id) => plant(net, id));
        expect(results.every((result) => result !== null), `${hole.id}: par solution plants`).toBe(true);
        const state = net.state();
        expect(state.targets.filter((target) => !target.onAir).map((target) => target.id), `${hole.id}: dark places`).toEqual([]);
        expect(state.complete).toBe(true);
        expect(results.at(-1)?.completed, `${hole.id}: last node completes`).toBe(true);
        expect(state.islands, `${hole.id}: islands`).toHaveLength(1);
        expect(state.planted).toBe(hole.parSolution.length);
      });

      it('is not solved by any three of the par nodes', () => {
        for (const left of hole.parSolution) {
          for (const also of hole.parSolution) {
            if (also <= left) continue;
            const net = fresh(hole);
            for (const id of hole.parSolution) if (id !== left && id !== also) plant(net, id);
            expect(net.state().complete, `${hole.id}: solved without ${left} and ${also}`).toBe(false);
          }
        }
      });

      it('every perch pair gets the answer of a 0.25 m brute-force march', () => {
        const rules = sightRules();
        const ends = hole.perches.map((perch) => ({
          id: perch.id,
          end: { x: perch.x, z: perch.z, y: world.groundAt(perch.x, perch.z) + perch.tipM, reachM: reachOf(perch.reachClass) },
        }));
        const differ: string[] = [];
        for (let i = 0; i < ends.length; i += 1) {
          for (let j = i + 1; j < ends.length; j += 1) {
            const exact = sightBetween(ends[i].end, ends[j].end, world, rules);
            const brute = referenceSight(ends[i].end, ends[j].end, world, roofs.roofAt, rules, 0.25);
            if (exact.state !== brute.state) differ.push(`${ends[i].id}-${ends[j].id}: ${exact.state} vs ${brute.state}`);
          }
        }
        expect(differ).toEqual([]);
      });

      it('trap perches end as a Bakery Net next to the finished network', () => {
        const net = fresh(hole);
        for (const id of hole.parSolution) plant(net, id);
        for (const perch of hole.perches.filter((item) => item.trap)) {
          const result = plant(net, perch.id);
          expect(result?.status, `${hole.id}: ${perch.id}`).toBe('bakery');
          expect(result?.why?.cause, `${hole.id}: ${perch.id}`).toBe('roof');
          expect(whyOf(result!)).toBe('low');
          // Each trap on its own: two of them in one lane may well hear each other.
          net.pickUp(result!.node.id);
        }
        expect(net.state().complete).toBe(true);
      });
    });
  }

  describe('First Light, the lessons', () => {
    it('the cowork antenna hears nobody until something stands on the cowork roof', () => {
      const net = fresh(FIRST_LIGHT);
      const tower = plant(net, 'cathedral-tower');
      expect(tower?.status).not.toBe('onAir');
      const roof = plant(net, 'cowork-roof');
      expect(roof?.status).toBe('onAir');
      expect(net.statusOf(tower!.node.id)).toBe('onAir');
      expect(net.hopsOf(tower!.node.id)).toBe(2);
    });

    it('the Barreirinha terrace cannot hear Monte; the church gallery can', () => {
      const net = fresh(FIRST_LIGHT);
      plant(net, 'cowork-roof');
      plant(net, 'monte-tower');
      const terrace = plant(net, 'barreirinha-terrace');
      expect(terrace?.links).toHaveLength(0);
      expect(terrace?.why?.cause).toBe('roof');
      expect(plant(net, 'socorro-gallery')?.status).toBe('onAir');
    });

    it('Monte is the high point: one node there hears the roofs of the whole bay', () => {
      const net = fresh(FIRST_LIGHT);
      for (const id of ['cowork-roof', 'cathedral-tower', 'market-roof', 'socorro-gallery']) plant(net, id);
      const monte = plant(net, 'monte-tower');
      expect(monte?.links.length).toBeGreaterThanOrEqual(4);
      expect(monte!.node.y).toBeGreaterThan(580);
      const longest = Math.max(...monte!.links.map((link) => link.distanceM));
      expect(longest).toBeGreaterThan(3000);
    });

    it('a stake behind the shoulder of Monte sees a hill, and the line breaks on the ridge', () => {
      const net = fresh(FIRST_LIGHT);
      for (const id of FIRST_LIGHT.parSolution) plant(net, id);
      const { x, z } = FIRST_LIGHT.probes.shoulder;
      const result = net.plantNode({ x, z }, 0, 'test');
      expect(result?.links).toHaveLength(0);
      expect(result?.status).toBe('alone');
      expect(result?.why?.cause).toBe('hill');
      const block = result!.why!.blockAt;
      // The break point lies on rising ground between the stake and Monte.
      expect(world.groundAt(block.x, block.z)).toBeGreaterThan(world.groundAt(x, z) + 2);
      expect(block.x).toBeLessThan(x);
    });

    it('thirty nodes are planted in well under a frame each', () => {
      const net = fresh(FIRST_LIGHT);
      for (const id of FIRST_LIGHT.parSolution) plant(net, id);
      const started = performance.now();
      for (let i = 0; i < 25; i += 1) net.plantNode({ x: 300 + i * 55, z: 1000 + (i % 5) * 20 }, i % 4, 'test');
      const perPlant = (performance.now() - started) / 25;
      expect(net.nodes).toHaveLength(31);
      expect(perPlant).toBeLessThan(30);
      const preview = performance.now();
      for (let i = 0; i < 20; i += 1) net.preview({ x: 700 + i, z: 1000 }, 1);
      expect((performance.now() - preview) / 20).toBeLessThan(10);
    });
  });
});
