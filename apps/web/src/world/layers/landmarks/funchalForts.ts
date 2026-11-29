import type { Mesh, Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { extendMaterial, insertAfter } from '../../../render/shader';
import type { WorldData } from '../../format';
import { heightAt, type HeightGrid } from '../../heightfield';
import { buildTiagoShore } from './tiagoShore';

/** Limewashed sea battery between São Tiago's three basalt corners. */
function paintTiagoBattery(scene: Object3D): void {
  const upper = scene.getObjectByName('SOLID_TiagoTerraces');
  const curtain = scene.getObjectByName('SOLID_Curtainw1571749618');
  const lime = upper?.children.map(node => (node as Mesh).material)
    .find(material => material && !Array.isArray(material) && material.name === 'Ochre limewash');
  if (!lime || Array.isArray(lime)) return;
  curtain?.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || mesh.material.name !== 'Salt-weathered basalt') return;
    const geometry = mesh.geometry;
    const index = geometry.index;
    if (!index) return;
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    const stone: number[] = [], plaster: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      const front = [a, b, c].every(vertex => {
        const x = position.getX(vertex);
        return normal.getZ(vertex) > 0.85 && position.getZ(vertex) > 1161.5 &&
          ((x > 1515.6 && x < 1538.2) || (x > 1539.6 && x < 1556.6));
      });
      (front ? plaster : stone).push(a, b, c);
    }
    if (!plaster.length) return;
    geometry.setIndex(stone.concat(plaster));
    geometry.clearGroups();
    geometry.addGroup(0, stone.length, 0);
    geometry.addGroup(stone.length, plaster.length, 1);
    const wash = extendMaterial(lime.clone(), {
      key: 'tiago-sea-battery',
      edit(shader) {
        shader.vertexShader = insertAfter(shader.vertexShader, 'common', 'varying float batteryHeight;');
        shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', 'batteryHeight = position.y;');
        shader.fragmentShader = insertAfter(shader.fragmentShader, 'common', 'varying float batteryHeight;');
        shader.fragmentShader = insertAfter(shader.fragmentShader, 'color_fragment', `
          float footprint = max(fwidth(batteryHeight), 0.015);
          float belt = clamp((min(batteryHeight + 0.5 * footprint, 9.58)
            - max(batteryHeight - 0.5 * footprint, 9.30)) / footprint, 0.0, 1.0);
          diffuseColor.rgb *= mix(0.69, 1.16, smoothstep(1.1, 4.5, batteryHeight));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.066, 0.064), belt);
        `);
      },
    });
    mesh.material = [mesh.material, wash];
  });
}

/** Install the surveyed fort shells and collect the walkable surfaces in both waterfront art sets. */
export async function prepareFunchalForts(data: WorldData, grid: HeightGrid, coast: GLTF | null, base: string) {
  const forts = data.buildings.some(b => b.id === 'w1571749618')
    ? await new GLTFLoader().loadAsync(base + 'models/world/funchal-forts.glb')
      .catch(error => { console.warn('Fort terraces unavailable', error); return null; })
    : null;
  const memorial = forts?.scene.getObjectByName('JacksonAtSocorro');
  if (forts) {
    paintTiagoBattery(forts.scene);
    forts.scene.add(buildTiagoShore());
  }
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
