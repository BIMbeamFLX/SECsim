/**
 * Static meshes that share one material, merged into one BatchedMesh: one draw call per pass
 * (WEBGL_multi_draw) instead of one per mesh, with per-instance visibility, frustum culling and
 * front-to-back sorting. The geometry is copied, so the source meshes leave the scene graph.
 */
import {
  BatchedMesh,
  type BatchedMeshGeometryRange,
  type Frustum,
  Matrix4,
  Sphere,
  type Material,
  type Mesh,
  type Object3D,
} from 'three';

/** Batches built from a set of meshes, and the instance that replaced each mesh. */
export interface MeshBatches {
  /** One BatchedMesh per group of compatible meshes, already added to the parent. */
  readonly batches: readonly BatchedMesh[];
  /** Meshes that were taken over by a batch. */
  readonly batched: ReadonlySet<Mesh>;
  /** Show or hide the instance of a batched mesh; false if the mesh is not batched. */
  setVisible(mesh: Mesh, visible: boolean): boolean;
  /** Remove the batches and free their buffers. */
  dispose(): void;
}

/** True for a plain single-material mesh whose geometry a BatchedMesh can take. */
export function isBatchable(mesh: Mesh): boolean {
  const flags = mesh as Mesh & {
    isInstancedMesh?: boolean;
    isSkinnedMesh?: boolean;
    isBatchedMesh?: boolean;
  };
  if (!mesh.isMesh || flags.isInstancedMesh || flags.isSkinnedMesh || flags.isBatchedMesh) {
    return false;
  }
  if (Array.isArray(mesh.material) || Object.hasOwn(mesh, 'onBeforeRender')) return false;
  const geometry = mesh.geometry;
  if (geometry.groups.length > 0 || Object.keys(geometry.morphAttributes).length > 0) return false;
  const position = geometry.getAttribute('position');
  if (!position || position.count === 0) return false;
  return Object.values(geometry.attributes).every(
    (attribute) => !(attribute as { isInterleavedBufferAttribute?: boolean })
      .isInterleavedBufferAttribute,
  );
}

/** Meshes with equal keys can share a batch: material, shadow flags, order and attributes. */
export function batchKey(mesh: Mesh): string {
  const geometry = mesh.geometry;
  const attributes = Object.keys(geometry.attributes)
    .sort()
    .map((name) => {
      const attribute = geometry.getAttribute(name);
      return `${name}:${attribute.itemSize}:${attribute.normalized ? 1 : 0}`;
    })
    .join(',');
  return [
    (mesh.material as Material).uuid,
    mesh.castShadow ? 1 : 0,
    mesh.receiveShadow ? 1 : 0,
    mesh.renderOrder,
    mesh.customDepthMaterial?.uuid ?? '',
    mesh.customDistanceMaterial?.uuid ?? '',
    geometry.index ? 'i' : 'n',
    attributes,
  ].join('|');
}

/**
 * Merge the batchable meshes among `meshes` into BatchedMeshes under `parent`. Groups with
 * fewer than `minGroup` meshes stay as they are. Each instance starts with the visibility of
 * its mesh; the caller then drives it through setVisible. Source geometries are not disposed.
 */
export function batchMeshes(
  meshes: Iterable<Mesh>,
  parent: Object3D,
  name: string,
  minGroup = 2,
): MeshBatches {
  const groups = new Map<string, Mesh[]>();
  for (const mesh of meshes) {
    if (!isBatchable(mesh)) continue;
    const key = batchKey(mesh);
    const list = groups.get(key);
    if (list) list.push(mesh);
    else groups.set(key, [mesh]);
  }
  parent.updateWorldMatrix(true, false);
  const toParent = parent.matrixWorld.clone().invert();
  const local = new Matrix4();
  const batches: BatchedMesh[] = [];
  const instances = new Map<Mesh, { batch: BatchedMesh; id: number }>();
  for (const list of groups.values()) {
    if (list.length < minGroup) continue;
    let vertices = 0;
    let indices = 0;
    for (const mesh of list) {
      vertices += mesh.geometry.getAttribute('position').count;
      indices += mesh.geometry.index?.count ?? 0;
    }
    const first = list[0];
    const material = first.material as Material;
    const batch = new BatchedMesh(list.length, vertices, Math.max(indices, 1), material);
    batch.name = `${name}-batch-${batches.length}`;
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.renderOrder = first.renderOrder;
    batch.customDepthMaterial = first.customDepthMaterial;
    batch.customDistanceMaterial = first.customDistanceMaterial;
    batch.matrixAutoUpdate = false;
    for (const mesh of list) {
      mesh.updateWorldMatrix(true, false);
      const id = batch.addInstance(batch.addGeometry(mesh.geometry));
      batch.setMatrixAt(id, local.multiplyMatrices(toParent, mesh.matrixWorld));
      batch.setVisibleAt(id, mesh.visible);
      instances.set(mesh, { batch, id });
      mesh.removeFromParent();
    }
    batch.computeBoundingBox();
    batch.computeBoundingSphere();
    parent.add(batch);
    batch.updateMatrixWorld();
    batches.push(batch);
  }
  return {
    batches,
    batched: new Set(instances.keys()),
    setVisible(mesh: Mesh, visible: boolean): boolean {
      const entry = instances.get(mesh);
      if (!entry) return false;
      if (entry.batch.getVisibleAt(entry.id) !== visible) {
        entry.batch.setVisibleAt(entry.id, visible);
      }
      return true;
    },
    dispose(): void {
      for (const batch of batches) {
        batch.removeFromParent();
        batch.dispose();
      }
      batches.length = 0;
      instances.clear();
    },
  };
}

const instanceMatrix = new Matrix4();
const sphere = new Sphere();
const range: BatchedMeshGeometryRange = {
  vertexStart: 0,
  vertexCount: 0,
  reservedVertexCount: 0,
  indexStart: 0,
  indexCount: 0,
  reservedIndexCount: 0,
  start: 0,
  count: 0,
};

/**
 * Triangles a BatchedMesh draws for a world-space frustum (null: all visible instances),
 * counted like three's per-instance culling. It draws in one call per pass.
 */
export function batchedTriangles(batch: BatchedMesh, frustum: Frustum | null): number {
  let triangles = 0;
  for (let id = 0; id < batch.instanceCount; id += 1) {
    if (!batch.getVisibleAt(id)) continue;
    const geometryId = batch.getGeometryIdAt(id);
    if (frustum && batch.perObjectFrustumCulled) {
      if (!batch.getBoundingSphereAt(geometryId, sphere)) continue;
      batch.getMatrixAt(id, instanceMatrix);
      sphere.applyMatrix4(instanceMatrix).applyMatrix4(batch.matrixWorld);
      if (!frustum.intersectsSphere(sphere)) continue;
    }
    batch.getGeometryRangeAt(geometryId, range);
    triangles += Math.floor(range.count / 3);
  }
  return triangles;
}
