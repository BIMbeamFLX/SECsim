import { Mesh, MeshStandardMaterial } from 'three';
import { CONFIG } from '../../config';
import type { Layer, WorldContext } from '../context';
import { buildBuildingArrays } from '../mesh/buildings';
import { geometryFromArrays } from '../mesh/geometry';

/** Buildings: extruded footprints standing on the terrain, merged into one mesh. */
export function createBuildingsLayer(): Layer {
  let mesh: Mesh | null = null;
  let scene: WorldContext['scene'] | null = null;
  return {
    name: 'buildings',
    async init(ctx: WorldContext): Promise<void> {
      const arrays = buildBuildingArrays(
        ctx.data.buildings,
        ctx.heightAt,
        CONFIG.physics.foundationM,
      );
      const material = new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0,
      });
      mesh = new Mesh(geometryFromArrays(arrays), material);
      mesh.name = 'buildings';
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene = ctx.scene;
      scene.add(mesh);
    },
    dispose(): void {
      if (!mesh) return;
      scene?.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      mesh = null;
    },
  };
}
