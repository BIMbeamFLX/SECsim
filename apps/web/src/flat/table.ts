/**
 * The dinner table in the Old Town courtyard, built in code (no asset): a wooden top on four
 * legs, three plates, Franchovy's pot and two stools. About 1.3 × 0.8 m, 0.76 m high.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** The table set; dispose() frees its geometry and materials. */
export interface DinnerTable {
  readonly object: Group;
  dispose(): void;
}

/** Build the table, its front along +z. */
export function createDinnerTable(): DinnerTable {
  const object = new Group();
  object.name = 'flat-dinner-table';
  const wood = new MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.8 });
  const plate = new MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.5 });
  const pot = new MeshStandardMaterial({ color: 0xf7931a, roughness: 0.45, metalness: 0.2 });
  const timber: BufferGeometry[] = [new BoxGeometry(1.3, 0.05, 0.8).translate(0, 0.745, 0)];
  for (const x of [-0.6, 0.6]) for (const z of [-0.35, 0.35]) {
    timber.push(new BoxGeometry(0.05, 0.72, 0.05).translate(x, 0.36, z));
  }
  // Two stools at the short ends, where the flatmates stand.
  for (const sx of [-1.05, 1.05]) {
    timber.push(new CylinderGeometry(0.17, 0.17, 0.04, 16).translate(sx, 0.46, 0));
    timber.push(new CylinderGeometry(0.03, 0.03, 0.44, 8).translate(sx, 0.22, 0));
  }
  const dishes = [[-0.4, 0.18], [0.4, 0.18], [0, -0.22]].map(([x, z]) =>
    new CylinderGeometry(0.12, 0.11, 0.015, 20).translate(x, 0.78, z));
  const meshes = [
    new Mesh(mergeGeometries(timber), wood),
    new Mesh(mergeGeometries(dishes), plate),
    new Mesh(new CylinderGeometry(0.15, 0.13, 0.16, 20).translate(0, 0.85, 0.12), pot),
  ];
  for (const part of [...timber, ...dishes]) part.dispose();
  for (const mesh of meshes) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    object.add(mesh);
  }
  return {
    object,
    dispose(): void {
      object.removeFromParent();
      for (const mesh of meshes) mesh.geometry.dispose();
      wood.dispose();
      plate.dispose();
      pot.dispose();
    },
  };
}
