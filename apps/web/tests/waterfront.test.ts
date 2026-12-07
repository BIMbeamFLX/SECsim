import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { passageWall } from '../src/world/waterfront-passages';
import { readFile } from 'node:fs/promises';
import { Raycaster, Vector3, type Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { groundPalace } from '../src/world/layers/landmarks/funchalForts';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

// The baked world is gitignored; a fresh checkout (CI) skips the tests that need it.
const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe('the harbour walk', () => {
  it.skipIf(!hasWorld)('keeps the Fontes de João Dinis path continuous up to Avenida Zarco', async () => {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    const grid = gridFromWorld(world);
    const path = world.roads.find(road => road.id === 'w167023136')!;
    let steepest = 0;
    for (let i = 1; i < path.points.length; i++) {
      const [x, z] = path.points[i - 1], [endX, endZ] = path.points[i];
      const length = Math.hypot(endX - x, endZ - z);
      const steps = Math.ceil(length);
      let last = heightAt(grid, x, z);
      for (let j = 1; j <= steps; j++) {
        const t = j / steps;
        const y = heightAt(grid, x + (endX - x) * t, z + (endZ - z) * t);
        steepest = Math.max(steepest, Math.abs(y - last) / (length / steps));
        last = y;
      }
    }
    expect(steepest).toBeLessThan(0.07);
  });
  it.skipIf(!hasWorld)('meets the graded seaward pavement with a single painted palace and bastion', async () => {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    const grid = gridFromWorld(world);
    const bytes = await readFile(new URL('../public/models/world/zona-velha-coast.glb', import.meta.url));
    // Other waterfront meshes include browser-only image textures.
    const loader = new GLTFLoader().register(parser => ({
      name: 'palace-test-scene',
      beforeRoot() {
        const nodes = parser.json.nodes as { name: string }[];
        parser.json.scenes = [{ nodes: [nodes.findIndex(n => n.name === 'Palacio de Sao Lourenco')] }];
        return null;
      },
    }));
    const coast = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
    groundPalace(world, grid, coast);
    const mesh = coast.scene.getObjectByName('Palacio_de_Sao_Lourenco') as Mesh;
    mesh.updateMatrixWorld();
    for (const x of [426, 445, 465, 480, 489]) {
      const wallZ = x === 489 ? 1105 : 1106.92 - (x - 420.23) * 3.8 / 62.39;
      const origin = new Vector3(x, heightAt(grid, x, wallZ) + 0.4, wallZ + 2);
      const ray = new Raycaster(origin, new Vector3(0, 0, -1), 0, 3);
      expect(ray.intersectObject(mesh).length).toBeGreaterThan(0);
    }
    for (const id of ['w490985447', 'w1571895529']) {
      expect(world.buildings.find(b => b.id === id)?.kind).toBe('landmark');
    }
  });
  it('opens both shells of the harbour passage and leaves the lintel above walking height', () => {
    for (const id of ['w746954604','w165551867']) {
      const gap = passageWall(id,[-40,1748],[-40,1764],() => 3.5);
      expect(gap).not.toBeNull();
      expect(gap!.right[1]-gap!.left[1]).toBeGreaterThan(3.5);
      expect(gap!.lintel).toBeCloseTo(6.8);
    }
    expect(passageWall('neighbour',[-40,1748],[-40,1764],() => 3.5)).toBeNull();
  });

  it('ships the palace, all three vaults and regional art with bounded geometry', async () => {
    const bytes = await readFile(new URL('../public/models/world/zona-velha-coast.glb',import.meta.url));
    const doc = JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    const names = doc.nodes.map((n: {name: string}) => n.name);
    expect(names.filter((name: string) => name.startsWith('SOLID arcade'))).toHaveLength(3);
    expect(names).toContain('Palacio de Sao Lourenco');
    expect(names.some((name: string) => name.startsWith('Santa Maria'))).toBe(true);
  });
});
