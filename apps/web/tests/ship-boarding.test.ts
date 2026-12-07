import { readFile } from 'node:fs/promises';
import { Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createPlayerController } from '../src/player/controller';
import { createShipAccess } from '../src/world/layers/harbour/boarding';
import type { PropPart } from '../src/world/layers/props/library';
import { makeGrid } from './helpers';

it('walks from a quay onto the committed ship, up to the stern and back', async () => {
  const bytes = await readFile('public/models/world/funchal-carrack/lod1.glb');
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const parts: PropPart[] = [];
  gltf.scene.traverse(node => {
    if (node instanceof Mesh) parts.push({ geometry: node.geometry, material: node.material });
  });
  await initRapier();
  const grid = makeGrid(81, 81, 2, 2, () => -5);
  const physics = createPhysicsWorld(grid, []);
  const { rapier } = physics;
  const quay = physics.addWalkable(rapier.ColliderDesc.cuboid(6, 1, 18).setTranslation(-12, 0, 0));
  physics.step(1 / 60);
  const piers = { surfaceAt: (x: number) => x <= -6 ? 1 : null };
  const access = createShipAccess({ x: 0, z: 0, yaw: 0 }, 0, piers, physics, parts);
  expect(access).toBeTruthy();
  physics.step(1 / 60);
  const player = createPlayerController(physics, grid, -12, 2.5);
  const route = [[-12, 2.5], [-3.6, 2.5], [1.9, 2.5], [1.9, 1.1], [1.9, -7.15],
    [1.9, -10.55], [1.9, -13.55], [0, -14.15]];
  function walk(points: number[][]): void {
    for (const [x, z] of points) {
      for (let i = 0; i < 420; i++) {
        const dx = x - player.state.x, dz = z - player.state.z, d = Math.hypot(dx, dz);
        if (d < 0.13) break;
        player.update(1 / 60, { x: dx / d, z: dz / d, sprint: false });
        physics.step(1 / 60);
      }
      expect(Math.hypot(x - player.state.x, z - player.state.z)).toBeLessThan(0.14);
    }
  }
  try {
    walk(route);
    expect(player.state.y).toBeCloseTo(9.1, 1);
    walk(route.reverse());
    expect(player.state.y).toBeCloseTo(1, 1);
    access!.release();
    physics.step(1 / 60);
    expect(physics.onStructure(0, -14, 10)).toBe(false);
  } finally {
    player.dispose();
    quay();
    physics.dispose();
  }
});

it.each([0, 1])('preserves the three oak deck faces in carrack LOD %i', async lod => {
  const bytes = await readFile(`public/models/world/funchal-carrack/lod${lod}.glb`);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const decks = [3.6, 7.0, 9.1];
  const found = new Set<number>();
  scene.traverse(node => {
    if (!(node instanceof Mesh) || node.material.name !== 'Tar, oak and painted linen') return;
    const position = node.geometry.getAttribute('position');
    const normal = node.geometry.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      if (normal.getY(i) <= 0.98) continue;
      const deck = decks.find(y => Math.abs(position.getY(i) - y) < 0.012);
      if (deck !== undefined) found.add(deck);
    }
  });
  expect(found).toEqual(new Set(decks));
});
