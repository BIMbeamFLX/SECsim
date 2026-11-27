import { AnimationMixer, BufferAttribute, BufferGeometry, Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bankCuts, cutChannel, type BankSection } from './channel-cut';
import type { WorldData } from './format';
import type { HeightGrid } from './heightfield';
import { buildTerrainTileArrays } from './mesh/terrain';

interface Surface {
  vertices: Float32Array;
  indices: Uint32Array;
}

/** Register the original bridge approaches and excavate only the mapped river footprint. */
export async function loadSantaLuzia(data: Pick<WorldData, 'roads'>, grid: HeightGrid, appBase: string) {
  if (!data.roads.some(r => r.id === 'w110233700' && r.bridge) ||
      !data.roads.some(r => r.id === 'w110233698' && r.bridge)) return null;
  const gltf = await new GLTFLoader().loadAsync(appBase + 'models/world/santa-luzia.glb');
  const root = gltf.scene;
  let origin: number[] | undefined;
  let banks: BankSection[] | undefined;
  root.traverse(o => {
    if (o.userData.banks_xz) {
      origin = o.userData.world_origin_x_y_z;
      banks = o.userData.banks_xz;
    }
  });
  if (!origin || !banks) throw new Error('Missing Santa Luzia survey');
  const cuts = bankCuts(banks);
  root.name = 'Ribeira de Santa Luzia';
  root.position.set(origin[0], origin[1], origin[2]);
  root.updateMatrixWorld(true);
  const proxy = root.getObjectByName('COL_channel');
  if (!proxy) throw new Error('Missing Santa Luzia collision surface');
  proxy.visible = false;
  const surfaces: Surface[] = [];
  proxy.traverse(o => {
    if (!(o instanceof Mesh)) return;
    const geom = o.geometry.clone().applyMatrix4(o.matrixWorld);
    surfaces.push({ vertices: Float32Array.from(geom.attributes.position.array),
      indices: Uint32Array.from(geom.index!.array) });
    geom.dispose();
  });

  // Rapier uses a regular heightfield. Sink its local nodes and restore its original
  // triangles around the excavation, including the one-cell interpolation border.
  const col = (x: number) => (x + grid.sizeX / 2) / grid.cellX;
  const row = (z: number) => (z + grid.sizeZ / 2) / grid.cellZ;
  const c0 = Math.floor(col(Math.min(...cuts.map(c => c.minX))));
  const c1 = Math.ceil(col(Math.max(...cuts.map(c => c.maxX))));
  const r0 = Math.floor(row(Math.min(...cuts.map(c => c.minZ))));
  const r1 = Math.ceil(row(Math.max(...cuts.map(c => c.maxZ))));
  const rect = { col0: c0 - 1, row0: r0 - 1, cols: c1 - c0 + 2, rows: r1 - r0 + 2 };
  const original = buildTerrainTileArrays(grid, rect, 1, 0);
  const infill = new BufferGeometry();
  infill.setAttribute('position', new BufferAttribute(original.positions, 3));
  infill.setIndex(new BufferAttribute(original.indices, 1));
  cutChannel(infill, cuts);
  surfaces.push({ vertices: Float32Array.from(infill.attributes.position.array),
    indices: Uint32Array.from(infill.index!.array) });
  infill.dispose();
  const heights = grid.heights.slice();
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) heights[r * grid.cols + c] -= 10;
  }
  const crossings = new Set(['w110233700', 'w1270645214', 'w110233698', 'w1429088032', 'w1429088034', 'w1429088046']);
  for (const road of data.roads) {
    if (road.bridge && crossings.has(String(road.id))) road.channelBridge = true;
  }
  grid.channelCuts = cuts;
  const mixer = new AnimationMixer(root);
  for (const clip of gltf.animations) mixer.clipAction(clip).play();
  return { root, ground: { ...grid, heights }, surfaces, mixer,
    dispose(): void {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      const materials = new Set<import('three').Material>();
      root.traverse(o => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) materials.add(m);
      });
      for (const m of materials) m.dispose();
      root.removeFromParent();
    },
  };
}
