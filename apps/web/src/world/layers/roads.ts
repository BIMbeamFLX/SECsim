import { Mesh, MeshStandardMaterial } from 'three';
import { CONFIG } from '../../config';
import type { Layer, WorldContext } from '../context';
import { geometryFromArrays } from '../mesh/geometry';
import { buildRoadArrays } from '../mesh/roads';

/** Roads: ribbons draped onto the terrain, merged into one mesh. */
export function createRoadsLayer(): Layer {
  let mesh: Mesh | null = null;
  let scene: WorldContext['scene'] | null = null;
  return {
    name: 'roads',
    async init(ctx: WorldContext): Promise<void> {
      const arrays = buildRoadArrays(ctx.data.roads, ctx.heightAt, {
        sampleSpacingM: CONFIG.roads.sampleSpacingM,
        stripWidthM: CONFIG.roads.stripWidthM,
        liftM: CONFIG.roads.liftM,
      });
      const material = new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      mesh = new Mesh(geometryFromArrays(arrays), material);
      mesh.name = 'roads';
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
