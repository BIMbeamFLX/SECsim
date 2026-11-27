import type { Mesh, Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { WorldData } from '../../format';
import { heightAt, type HeightGrid } from '../../heightfield';

/** Install the surveyed fort shells and collect the walkable surfaces in both waterfront art sets. */
export async function prepareFunchalForts(data: WorldData, grid: HeightGrid, coast: GLTF | null, base: string) {
  const forts = data.buildings.some(b => b.id === 'w1571749618')
    ? await new GLTFLoader().loadAsync(base + 'models/world/funchal-forts.glb')
      .catch(error => { console.warn('Fort terraces unavailable', error); return null; })
    : null;
  const memorial = forts?.scene.getObjectByName('JacksonAtSocorro');
  if (memorial) memorial.position.y = heightAt(grid, memorial.position.x, memorial.position.z);
  const fortIds = new Set(['w1571749618', 'w165551867', 'w746954604']);
  if (forts) for (const building of data.buildings) {
    if (fortIds.has(String(building.id))) building.kind = 'landmark';
  }
  // Ground the hauled-out skiffs on the graded shingle before registering their collisions.
  coast?.scene.traverse(node => {
    if (!node.name.startsWith('SOLID_fishing_skiff') && !node.name.startsWith('SOLID fishing skiff')) return;
    node.traverse(child => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox!;
      const x = (bounds.min.x + bounds.max.x) / 2, z = (bounds.min.z + bounds.max.z) / 2;
      mesh.geometry.translate(0, heightAt(grid, x, z) - bounds.min.y - 0.10, 0);
    });
  });
  const passageMeshes: {vertices: Float32Array; indices: Uint32Array}[] = [];
  for (const art of [coast, forts]) art?.scene.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    let parent: Object3D | null = node;
    while (parent && !parent.name.startsWith('SOLID')) parent = parent.parent;
    if (!parent) return;
    const positions = mesh.geometry.getAttribute('position');
    const indices = mesh.geometry.index;
    passageMeshes.push({ vertices: Float32Array.from(positions.array), indices: indices
      ? Uint32Array.from(indices.array) : Uint32Array.from({ length: positions.count }, (_, i) => i) });
  });
  return { forts, passageMeshes, collisionBuildings:
    forts ? data.buildings.filter(b => !fortIds.has(String(b.id))) : data.buildings };
}
