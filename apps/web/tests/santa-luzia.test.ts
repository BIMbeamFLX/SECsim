import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BatchedMesh, BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Texture, Vector2, type Material } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { SCOOTER } from '../src/vehicles/config';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { bankCuts, cutChannel } from '../src/world/channel-cut';
import type { Road } from '../src/world/format';
import { loadSantaLuzia } from '../src/world/santa-luzia';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

// The baked world is gitignored; a fresh checkout (CI) skips the test that needs it.
const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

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

it.skipIf(!hasWorld)('keeps a walkable bridge and a separate streambed at both mapped crossings', async () => {
  const bytes = await readFile(new URL('../public/models/world/santa-luzia.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const network = await readFile(new URL('../public/models/world/funchal-rivers.glb', import.meta.url));
  const length = network.readUInt32LE(12);
  const doc = JSON.parse(network.subarray(20, 20 + length).toString());
  // Headless geometry test: the browser test exercises the embedded masonry texture.
  for (const material of doc.materials) delete material.pbrMetallicRoughness.baseColorTexture;
  const header = Buffer.from(JSON.stringify(doc));
  const padded = Buffer.alloc(Math.ceil(header.length / 4) * 4, 0x20);
  header.copy(padded);
  const stripped = Buffer.concat([network.subarray(0, 20), padded, network.subarray(20 + length)]);
  stripped.writeUInt32LE(stripped.length, 8);
  stripped.writeUInt32LE(padded.length, 12);
  const channels = await new GLTFLoader().parseAsync(Uint8Array.from(stripped).buffer, '');
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync')
    .mockResolvedValueOnce(gltf).mockResolvedValueOnce(channels);
  const roads: Road[] = [
    { id: 'w110233700', kind: 'secondary_link', width_m: 6.4, tunnel: false, bridge: true,
      points: [[712.68,802.52],[715.17,802.55],[719.55,800.42],[721.21,798.55],[722.71,794.78]] },
    { id: 'w110233698', kind: 'secondary_link', width_m: 3.2, tunnel: false, bridge: true,
      points: [[744.73,847.37],[750.97,843.13],[754.81,840.35]] },
  ];
  try {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    const grid = gridFromWorld(world);
    const market = world.roads.filter(r => ['w1429088046', 'w564839208', 'w700960933'].includes(String(r.id)));
    expect(market).toHaveLength(3);
    roads.push(...market);
    const original = grid.heights.slice();
    const reach = await loadSantaLuzia({ roads }, grid, './');
    expect(reach).toBeTruthy();
    // Santa Luzia and the Mercado crossings used to fold down by up to 4 m.
    for (const i of [282148, 283911, 286262, 287438, 283940, 287460]) {
      const grade = (original[i - 1] + original[i + 1]) / 2;
      expect(Math.abs(grid.heights[i] - grade)).toBeLessThan(0.3);
      expect(world.heights[i]).toBe(grid.heights[i]);
    }
    expect(grid.heights[283911 - 3]).toBe(original[283911 - 3]);
    for (const asset of [gltf, channels]) {
      for (const clip of asset.animations) {
        for (const track of clip.tracks) expect(track.name).toContain('.morphTargetInfluences');
      }
    }
    const animated: Mesh[] = [];
    gltf.scene.traverseVisible(node => {
      if (node instanceof Mesh && node.morphTargetInfluences?.length) animated.push(node);
    });
    expect(animated).toHaveLength(1);
    const weights = [...animated[0].morphTargetInfluences!];
    reach!.update(0.37);
    expect(animated[0].morphTargetInfluences).not.toEqual(weights);
    expect(animated[0].matrixAutoUpdate).toBe(false);
    // Cross the pavement from the carriageway to the wall at its former deepest dip.
    const crossfall = heightAt(grid, 728.5, 831.5) - heightAt(grid, 731.2, 828.7);
    expect(Math.abs(crossfall)).toBeLessThan(0.15);
    const apron = channels.scene.getObjectByName('Bank_landings') as Mesh;
    const masonry = new Set<string>();
    channels.scene.traverseVisible(node => {
      if (!(node instanceof BatchedMesh)) return;
      expect(node.instanceCount).toBeGreaterThan(1);
      masonry.add((node.material as Material).name);
    });
    expect(masonry).toEqual(new Set(['basalt', 'cap', 'cover']));
    const apronCollider = channels.scene.getObjectByName('Bank_landing_collision') as Mesh;
    expect(apron.geometry).toBe(apronCollider.geometry);
    const positions = apron.geometry.getAttribute('position');
    const edge: number[] = [];
    for (let i = 0; i < positions.count; i++) {
      if (Math.hypot(positions.getX(i) - 732.06, positions.getZ(i) - 829.97) < 0.02) {
        edge.push(positions.getY(i));
      }
    }
    expect(Math.max(...edge)).toBeCloseTo(heightAt(grid, 732.06, 829.97) - 0.05, 2);
    expect(Math.max(...edge) - Math.min(...edge)).toBeCloseTo(0.38, 2);
    const bankMaterials = new Set<string>();
    gltf.scene.traverseVisible(node => {
      if (node instanceof Mesh) bankMaterials.add(node.material.name);
    });
    expect(bankMaterials.has('Passeio')).toBe(false);
    expect(bankMaterials.has('Reflexo de corrente')).toBe(false);
    expect(bankMaterials.has('Laje de coroamento')).toBe(true);
    // Sightlines through the two exposed gravel steps at Praça da Autonomia.
    const camera = new PerspectiveCamera(62, 16 / 9, 0.1, 10000);
    camera.position.set(923, 28, 1093);
    camera.lookAt(939, 2, 1113);
    camera.updateMatrixWorld();
    const beds: Mesh[] = [];
    reach!.root.traverseVisible(node => {
      if (node instanceof Mesh && node.material.name === 'gravel') beds.push(node);
    });
    const ray = new Raycaster();
    const pebbleSet = () => ({ map: new Texture(), roughnessMap: new Texture(), normalMap: new Texture(), repeatMeters: 1.5 });
    const low = pebbleSet(), high = pebbleSet();
    reach!.setBasaltTexture(low);
    reach!.setBasaltTexture(high);
    const stoneTints = new Set<string>();
    let wallCount = 0;
    gltf.scene.traverseVisible(node => {
      if (!(node instanceof Mesh) || !node.material.name.startsWith('Basalto ')) return;
      expect(node.geometry.getAttribute('uv').count).toBe(node.geometry.getAttribute('position').count);
      expect(node.material.normalMap).toBe(high.normalMap);
      if (node.name !== 'Santa Luzia basalt blocks') return;
      wallCount++;
      const tint = node.geometry.getAttribute('color');
      for (let i = 0; i < tint.count; i++) {
        stoneTints.add([tint.getX(i), tint.getY(i), tint.getZ(i)].join('/'));
      }
    });
    expect(wallCount).toBe(1);
    expect(stoneTints.size).toBe(8);
    const disposeMap = vi.spyOn(high.map, 'dispose');
    const bedUv = beds[0].geometry.getAttribute('uv');
    const initialU = bedUv.getX(0);
    reach!.setBedTexture(low);
    reach!.setBedTexture(high);
    expect(bedUv.getX(0)).toBeCloseTo(initialU / high.repeatMeters);
    for (const bed of beds) {
      expect(bed.material).toBeInstanceOf(MeshStandardMaterial);
      expect((bed.material as MeshStandardMaterial).map).toBe(high.map);
    }
    for (const [x, y] of [[559.5, 975.5], [551.5, 785.5], [582.5, 775.5], [529.5, 797.5]]) {
      ray.setFromCamera(new Vector2(x / 960 - 1, 1 - y / 540), camera);
      expect(ray.intersectObjects(beds, false)[0]?.point.y).toBeGreaterThan(0);
    }
    const waterSheets = new Set<string>();
    reach!.root.traverse(node => {
      if (!(node instanceof Mesh)) return;
      for (const material of [node.material].flat() as Material[]) {
        if (material.transparent && material.forceSinglePass) waterSheets.add(material.name);
      }
    });
    expect(waterSheets).toEqual(new Set(['flow', 'Água corrente · 58%']));
    const survey = channels.scene.children.find(o => o.userData.channels)!.userData;
    expect(survey.channels).toHaveLength(7); // Santa Luzia continues on either side of the original asset.
    expect(survey.bridges).toContain('w79576544'); // Ponte do Bom Jesus, upstream of the original reach.
    const mouths = survey.channels.map((sections: number[][]) => sections.at(-1)!);
    for (const [x, z] of [[944,1123], [346,1333], [2143,1160], [-691,1752], [1280,1220]]) {
      expect(mouths.some((m: number[]) => Math.hypot((m[0]+m[2])/2-x, (m[1]+m[3])/2-z) < 20)).toBe(true);
    }
    await initRapier();
    const physics = createPhysicsWorld(grid, [], [], roads, reach);
    try {
      for (const road of market) {
        const [x, z] = road.points[0];
        const [endX, endZ] = road.points.at(-1)!;
        const span = Math.hypot(endX - x, endZ - z);
        const { radiusM, skinM } = SCOOTER.collision;
        const profile = Array.from({ length: 31 }, (_, i) => {
          const t = (i - 5) / 20;
          return physics.groundBelow(x + (endX - x) * t, z + (endZ - z) * t);
        });
        for (let i = 1; i < profile.length; i++) {
          // A downward ray alone misses a vertical wall across the entrance.
          const t = (i - 6) / 20;
          const hit = physics.castRay(
            { x: x + (endX - x) * t, z: z + (endZ - z) * t, y: profile[i - 1] + radiusM + skinM },
            { x: (endX - x) / span, z: (endZ - z) / span, y: 0 }, span / 20, undefined, radiusM,
          );
          expect(hit, String(road.id)).toBeNull();
          expect(Math.abs(profile[i] - profile[i - 1]), String(road.id)).toBeLessThan(0.15);
        }
      }
      for (const [x,z] of [[718.535,800.914], [749.792,843.93]]) {
        const deck = physics.groundBelow(x,z);
        // Start the downward ray below the bridge, clear of its underside.
        const bed = physics.groundBelow(x, z, deck - 3, { reachM: 0 });
        expect(deck-bed).toBeGreaterThan(3.5);
        expect(deck-bed).toBeLessThan(5);
      }
    } finally {
      physics.dispose();
      reach!.dispose();
      expect(disposeMap).not.toHaveBeenCalled();
      for (const set of [low, high]) {
        set.map.dispose();
        set.normalMap.dispose();
        set.roughnessMap.dispose();
      }
    }
  } finally {
    loader.mockRestore();
  }
});
