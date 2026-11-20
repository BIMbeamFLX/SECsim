import {
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Layer, WorldContext } from '../context';
import { isSea } from '../heightfield';

/** Deterministic pseudo random number in 0..1 for a tree index and channel. */
function hash(index: number, channel: number): number {
  let h = Math.imul(index + 1, 374761393) ^ Math.imul(channel + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Trees from features.trees: two instanced meshes (trunks and crowns). */
export function createVegetationLayer(): Layer {
  let trunks: InstancedMesh | null = null;
  let crowns: InstancedMesh | null = null;
  let scene: WorldContext['scene'] | null = null;
  return {
    name: 'vegetation',
    async init(ctx: WorldContext): Promise<void> {
      const all = ctx.data.features.trees;
      const stride = Math.max(1, Math.ceil(all.length / ctx.settings.maxTrees));
      const picked: number[] = [];
      for (let i = 0; i < all.length; i += stride) {
        if (!isSea(ctx.grid, all[i][0], all[i][1])) picked.push(i);
      }

      const trunkGeometry = new CylinderGeometry(0.5, 0.7, 1, 6, 1, true);
      trunkGeometry.translate(0, 0.5, 0);
      const crownGeometry = new IcosahedronGeometry(1, 1);
      const trunkMaterial = new MeshStandardMaterial({ color: 0x5a4632, roughness: 1 });
      const crownMaterial = new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.95,
        flatShading: true,
      });
      trunks = new InstancedMesh(trunkGeometry, trunkMaterial, picked.length);
      crowns = new InstancedMesh(crownGeometry, crownMaterial, picked.length);
      trunks.name = 'tree-trunks';
      crowns.name = 'tree-crowns';

      const matrix = new Matrix4();
      const position = new Vector3();
      const scale = new Vector3();
      const rotation = new Quaternion();
      const up = new Vector3(0, 1, 0);
      const colour = new Color();
      picked.forEach((treeIndex, slot) => {
        const [x, z] = all[treeIndex];
        const ground = ctx.heightAt(x, z) - 0.15;
        const height = 4.5 + 5 * hash(treeIndex, 0);
        const crownRadius = height * (0.28 + 0.12 * hash(treeIndex, 1));
        const trunkHeight = height - crownRadius * 1.2;
        rotation.setFromAxisAngle(up, hash(treeIndex, 2) * Math.PI * 2);

        position.set(x, ground, z);
        scale.set(0.22 + height * 0.02, trunkHeight, 0.22 + height * 0.02);
        trunks?.setMatrixAt(slot, matrix.compose(position, rotation, scale));

        position.set(x, ground + trunkHeight + crownRadius * 0.55, z);
        scale.set(crownRadius, crownRadius * (0.9 + 0.4 * hash(treeIndex, 3)), crownRadius);
        crowns?.setMatrixAt(slot, matrix.compose(position, rotation, scale));
        colour.setHSL(
          0.27 + 0.08 * hash(treeIndex, 4),
          0.42 + 0.2 * hash(treeIndex, 5),
          0.2 + 0.1 * hash(treeIndex, 6),
        );
        crowns?.setColorAt(slot, colour);
      });
      for (const mesh of [trunks, crowns]) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.castShadow = ctx.quality !== 'low';
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        mesh.computeBoundingBox();
      }
      scene = ctx.scene;
      scene.add(trunks, crowns);
    },
    dispose(): void {
      for (const mesh of [trunks, crowns]) {
        if (!mesh) continue;
        scene?.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as MeshStandardMaterial).dispose();
        mesh.dispose();
      }
      trunks = null;
      crowns = null;
    },
  };
}
