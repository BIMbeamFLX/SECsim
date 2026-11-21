/** Render statistics per group of objects, computed on demand from the scene graph. */
import {
  Frustum,
  Matrix4,
  type BatchedMesh,
  type BufferGeometry,
  type Camera,
  type InstancedMesh,
  type Material,
  type Object3D,
} from 'three';
import { batchedTriangles } from './batch';

/** What a set of objects contributes to the main render pass. */
export interface RenderStats {
  /** Triangles of visible meshes inside the camera frustum, instances included. */
  triangles: number;
  /** Draw calls of those meshes (one per material group), plus lines, points and sprites. */
  drawCalls: number;
  /** Renderable objects that passed the visibility and frustum tests. */
  objects: number;
}

type Renderable = Object3D & {
  geometry?: BufferGeometry;
  material?: Material | Material[];
  isMesh?: boolean;
  isLine?: boolean;
  isPoints?: boolean;
  isSprite?: boolean;
  isInstancedMesh?: boolean;
  isBatchedMesh?: boolean;
};

/** Triangles one mesh submits per draw, honouring index, draw range and instancing. */
export function meshTriangles(mesh: Renderable): number {
  const geometry = mesh.geometry;
  if (!geometry) return 0;
  const total = geometry.index ? geometry.index.count : (geometry.attributes.position?.count ?? 0);
  const start = Math.min(geometry.drawRange.start, total);
  const count = Math.min(geometry.drawRange.count, total - start);
  let instances = 1;
  if (mesh.isInstancedMesh) instances = (mesh as unknown as InstancedMesh).count;
  const instanced = (geometry as BufferGeometry & { instanceCount?: number }).instanceCount;
  if (instanced !== undefined && Number.isFinite(instanced)) instances = instanced;
  return Math.floor(Math.max(count, 0) / 3) * instances;
}

/** Statistics of the given root objects as seen by a camera; no camera means no frustum test. */
export function measureObjects(roots: readonly Object3D[], camera?: Camera): RenderStats {
  const stats: RenderStats = { triangles: 0, drawCalls: 0, objects: 0 };
  let frustum: Frustum | null = null;
  if (camera) {
    camera.updateMatrixWorld();
    frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
  }
  function visit(node: Renderable): void {
    if (!node.visible) return;
    if (camera && !node.layers.test(camera.layers)) return;
    const drawable = node.isMesh || node.isLine || node.isPoints || node.isSprite;
    if (node.isBatchedMesh) {
      const triangles = batchedTriangles(node as unknown as BatchedMesh, frustum);
      if (triangles > 0) {
        stats.objects += 1;
        stats.drawCalls += 1;
        stats.triangles += triangles;
      }
    } else if (drawable) {
      const inView =
        !frustum ||
        !node.frustumCulled ||
        (node.isSprite ? frustum.intersectsSprite(node as never) : frustum.intersectsObject(node));
      if (inView) {
        stats.objects += 1;
        const groups = Array.isArray(node.material) ? (node.geometry?.groups.length ?? 1) : 1;
        stats.drawCalls += Math.max(groups, 1);
        if (node.isMesh) stats.triangles += meshTriangles(node);
        else if (node.isSprite) stats.triangles += 2;
      }
    }
    for (const child of node.children) visit(child);
  }
  for (const root of roots) visit(root);
  return stats;
}
