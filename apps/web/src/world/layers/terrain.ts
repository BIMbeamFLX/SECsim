import { Mesh, MeshStandardMaterial } from 'three';
import type { Layer, WorldContext } from '../context';
import { geometryFromArrays } from '../mesh/geometry';
import { buildTerrainArrays } from '../mesh/terrain';

/** Terrain surface: one mesh, coloured per vertex by land cover and slope. */
export function createTerrainLayer(): Layer {
  let mesh: Mesh | null = null;
  let scene: WorldContext['scene'] | null = null;
  return {
    name: 'terrain',
    async init(ctx: WorldContext): Promise<void> {
      const arrays = buildTerrainArrays(ctx.grid, ctx.settings.terrainStride);
      const material = new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.96,
        metalness: 0,
      });
      mesh = new Mesh(geometryFromArrays(arrays), material);
      mesh.name = 'terrain';
      mesh.receiveShadow = true;
      mesh.castShadow = ctx.settings.terrainCastsShadow;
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
