/**
 * The dinner table outside the Old Town flat, built in code (no asset): a wooden top on four
 * legs, three plates, Franchovy's pot and two stools. About 1.3 × 0.8 m, 0.76 m high.
 */
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';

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
  const geometries = [
    new BoxGeometry(1.3, 0.05, 0.8),
    new BoxGeometry(0.05, 0.72, 0.05),
    new CylinderGeometry(0.12, 0.11, 0.015, 20),
    new CylinderGeometry(0.15, 0.13, 0.16, 20),
    new CylinderGeometry(0.17, 0.17, 0.04, 16),
    new CylinderGeometry(0.03, 0.03, 0.44, 8),
  ];
  const [top, leg, dish, potBody, seat, stoolLeg] = geometries;
  const add = (geometry: BoxGeometry | CylinderGeometry, material: MeshStandardMaterial,
    x: number, y: number, z: number): void => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    object.add(mesh);
  };
  add(top, wood, 0, 0.745, 0);
  for (const sx of [-0.6, 0.6]) for (const sz of [-0.35, 0.35]) add(leg, wood, sx, 0.36, sz);
  add(dish, plate, -0.4, 0.78, 0.18);
  add(dish, plate, 0.4, 0.78, 0.18);
  add(dish, plate, 0, 0.78, -0.22);
  add(potBody, pot, 0, 0.85, 0.12);
  // Two stools at the short ends, where the flatmates stand.
  for (const sx of [-1.05, 1.05]) {
    add(seat, wood, sx, 0.46, 0);
    add(stoolLeg, wood, sx, 0.22, 0);
  }
  return {
    object,
    dispose(): void {
      object.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      wood.dispose();
      plate.dispose();
      pot.dispose();
    },
  };
}
