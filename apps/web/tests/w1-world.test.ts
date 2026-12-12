import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { DECK_MARGIN_M } from '../src/world/layers/roads/bridges';
import { planRibbon, planRoads, ribbonEdges } from '../src/world/layers/roads/network';
import { picnicTableProxy, TECH_SPECS } from '../src/world/layers/landmarks/coworkTech';
import { CONFIG } from '../src/config';
import { buildRoadGraph } from '../src/navigation/graph';
import { findRoute } from '../src/navigation/route';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { SCOOTER } from '../src/vehicles/config';
import { gridFromWorld, heightAt, isWalkable } from '../src/world/heightfield';
import { pergolaPosts } from '../src/world/layers/landmarks/cowork';
import { applyLandmarkSites } from '../src/world/layers/landmarks/sites';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

it('keeps four feet on the paving and a solid tabletop inside the low-tier budget', () => {
  const mesh = picnicTableProxy();
  const pos = mesh.getAttribute('position');
  const feet = new Set<string>();
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0.02) feet.add(Math.sign(pos.getX(i)) + '/' + Math.sign(pos.getZ(i)));
  }
  expect(feet.size).toBe(4);
  expect(mesh.index!.count / 3).toBeLessThanOrEqual(TECH_SPECS.picnic_table.triangles[1]);
  mesh.computeBoundingBox();
  expect(mesh.boundingBox!.max.y).toBeCloseTo(TECH_SPECS.picnic_table.box[4], 3);
  mesh.dispose();
});

it.skipIf(!hasWorld)('keeps the Lido stair above the cliff and fits the Mercado approaches to both abutments', async () => {
  const data = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
  const grid = gridFromWorld(data);
  const roads = data.roads.filter(r => ['w564839208', 'w702827868', 'w702827869'].includes(String(r.id)));
  const bridge = roads.find(r => r.bridge)!;
  bridge.channelBridge = true;
  const plans = planRoads(roads, (x, z) => heightAt(grid, x, z));
  const deck = plans.find(p => p.mode === 'bridge')!;
  const edges = ribbonEdges(deck, DECK_MARGIN_M);
  for (const [id, first] of [['w702827869', true], ['w702827868', false]] as const) {
    const lane = planRibbon(plans.find(p => p.road.id === id)!);
    const i = first ? 0 : deck.line.length - 1;
    const q = Array.from(lane.quads);
    expect(q.slice(first ? 2 : 0, first ? 4 : 2)).toEqual(edges.left[i]);
    expect(q.slice(first ? 4 : 6, first ? 6 : 8)).toEqual(edges.right[i]);
  }
  const stairs = data.roads.find(r => r.id === 'w164971668')!;
  expect(data.roads.find(r => r.id === 'w454235086')!.points.at(-1)).toEqual(stairs.points[0]);
  expect(data.roads.find(r => r.id === 'w1483980892')!.kind).toBe('footway');
  for (let i = 1; i < stairs.points.length; i++) {
    const [x, z] = stairs.points[i - 1], [u, v] = stairs.points[i];
    const span = Math.hypot(u - x, v - z);
    let prev = heightAt(grid, x, z);
    for (let k = 1; k <= 40; k++) {
      const y = heightAt(grid, x + (u - x) * k / 40, z + (v - z) * k / 40);
      expect(y).toBeGreaterThan(10);
      expect(Math.abs(y - prev)).toBeLessThan(span / 40 * 0.25);
      prev = y;
    }
  }
});

it('keeps the drum grill in view from the table aisle and the masonry hood clear of timber', () => {
  for (const [x, z] of pergolaPosts()) {
    if (z > 741) expect(x).toBeGreaterThan(150.7);
    else expect(x + 0.22 < 152 || x > 155.5).toBe(true);
  }
});

it.skipIf(!hasWorld)('routes both walking and riding down the south gate lane to Rua da Carreira', async () => {
  const data = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
  applyLandmarkSites(data);
  const grid = gridFromWorld(data);
  const graph = buildRoadGraph(data.roads);
  await initRapier();
  // Include the neighbouring slopes and facades without rebuilding the entire island in Rapier.
  const nearby = ([x, z]: number[]) => x > 105 && x < 200 && z > 716 && z < 928;
  const physics = createPhysicsWorld(grid, data.buildings.filter(b => b.ring.some(nearby)),
    [], data.roads.filter(r => r.points.some(nearby)));
  try {
    for (const mode of ['foot', 'ride'] as const) {
      const route = findRoute(graph, {
        from: { x: 159.25, z: 742.1 }, to: { x: 138.64, z: 907.18 }, mode,
      })!;
      expect(route.length).toBeLessThan(180);
      const ways = route.roads.map(i => data.roads[i]?.id);
      expect(ways).toContain('cowork-descent');
      expect(ways).toContain('w700560171');
      const { radiusM, skinM } = mode === 'foot' ? CONFIG.player : SCOOTER.collision;
      for (let i = 1; i < route.points.length; i++) {
        const a = route.points[i - 1], b = route.points[i];
        const dx = b.x - a.x, dz = b.z - a.z;
        const length = Math.hypot(dx, dz);
        if (length < 0.001) continue;
        const n = Math.ceil(length / 0.4);
        for (const offset of [-0.65, 0, 0.65]) {
          let prev = Infinity;
          for (let k = 0; k <= n; k++) {
            const x = a.x + dx * k / n + dz * offset / length;
            const z = a.z + dz * k / n - dx * offset / length;
            const y = physics.groundBelow(x, z);
            if (physics.blockedAt(x, y + 0.65, z, radiusM + skinM) || !isWalkable(grid, x, z)) {
              throw new Error(`${mode} blocked at ${x}, ${z}`);
            }
            if (k && Math.abs(prev - y) > length / n * 0.4) {
              throw new Error(`Abrupt grade on ${mode} route at ${x}, ${z}`);
            }
            prev = y;
          }
        }
      }
    }
  } finally {
    physics.dispose();
  }
});
