import { readFile } from 'node:fs/promises';
import { BufferAttribute, BufferGeometry } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { bankCuts, cutChannel } from '../src/world/channel-cut';
import type { Road } from '../src/world/format';
import { loadSantaLuzia } from '../src/world/santa-luzia';
import { makeGrid } from './helpers';

it('cuts a vertical terrain skirt without leaving a curtain across the stream', () => {
  const mesh = new BufferGeometry();
  mesh.setAttribute('position', new BufferAttribute(new Float32Array([
    -3, 1, 0, 3, 1, 0, -3, -2, 0, 3, -2, 0,
  ]), 3));
  mesh.setIndex([0, 1, 2, 2, 1, 3]);
  cutChannel(mesh, bankCuts([[-1, -1, 1, -1], [-1, 1, 1, 1]]));
  const p = mesh.getAttribute('position');
  let area = 0;
  for (let i = 0; i < mesh.index!.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => mesh.index!.getX(i + k));
    area += Math.abs((p.getX(b)-p.getX(a))*(p.getY(c)-p.getY(a)) -
      (p.getY(b)-p.getY(a))*(p.getX(c)-p.getX(a))) / 2;
  }
  expect(area).toBeCloseTo(12);
});

it('keeps a walkable bridge and a separate streambed at both mapped crossings', async () => {
  const bytes = await readFile(new URL('../public/models/world/santa-luzia.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const roads: Road[] = [
    { id: 'w110233700', kind: 'secondary_link', width_m: 6.4, tunnel: false, bridge: true,
      points: [[712.68,802.52],[715.17,802.55],[719.55,800.42],[721.21,798.55],[722.71,794.78]] },
    { id: 'w110233698', kind: 'secondary_link', width_m: 3.2, tunnel: false, bridge: true,
      points: [[744.73,847.37],[750.97,843.13],[754.81,840.35]] },
  ];
  try {
    const grid = makeGrid(251, 251, 8, 8, (_x, z) => 27.67 - .035 * (z-784));
    const reach = await loadSantaLuzia({ roads }, grid, './');
    expect(reach).toBeTruthy();
    await initRapier();
    const physics = createPhysicsWorld(grid, [], [], roads, reach);
    try {
      for (const [x,z] of [[718.535,800.914], [749.792,843.93]]) {
        const deck = physics.groundBelow(x,z);
        const bed = physics.groundBelow(x,z,deck-3);
        expect(deck-bed).toBeGreaterThan(3.5);
        expect(deck-bed).toBeLessThan(5);
      }
    } finally {
      physics.dispose();
      reach!.dispose();
    }
  } finally {
    loader.mockRestore();
  }
});
