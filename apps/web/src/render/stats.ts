/** Render statistics per group of objects, computed on demand from the scene graph. */
import {
  Frustum,
  Matrix4,
  Sphere,
  Vector3,
  type BatchedMesh,
  type BatchedMeshGeometryRange,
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

/** Upper edges of the distance bands the debug statistics sort triangles into, metres. */
export const DISTANCE_BANDS_M: readonly number[] = [50, 150, 400, 1000];

/** Triangles and draw calls of a set of objects by distance from the camera. */
export interface DistanceStats {
  /** Upper band edges, metres; the last band is everything beyond the last edge. */
  bandsM: number[];
  /** Triangles per band (bandsM.length + 1 entries), by triangle or instance centre. */
  triangles: number[];
  /** Draw calls per band, each counted where most of its triangles are. */
  drawCalls: number[];
  /** With `objects` set: the drawables with the most triangles, by name. */
  objects?: { name: string; triangles: number[]; drawCalls: number }[];
}

/** Index of the band a distance falls into. */
export function distanceBand(distanceM: number, bandsM: readonly number[]): number {
  let band = 0;
  while (band < bandsM.length && distanceM >= bandsM[band]) band += 1;
  return band;
}

/** Row name of a drawable: its name without numbers, except a detail level (`-lod1`). */
export function rowName(name: string): string {
  const level = /lod(\d+)$/.exec(name);
  const base = name.replace(/[-\d,:. /]+/g, ' ').trim();
  return level ? `${base.replace(/ ?lod$/, '')} lod${level[1]}` : base;
}

const bandSphere = new Sphere();
const bandMatrix = new Matrix4();
const bandPoint = new Vector3();
const bandRange: BatchedMeshGeometryRange = {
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
 * Like measureObjects, but sorted by distance from the camera: merged meshes by the centre of
 * each triangle, instanced and batched meshes by the centre of each instance. A debug tool: it
 * walks every vertex in view, so call it on demand, never per frame.
 */
export function measureByDistance(
  roots: readonly Object3D[],
  camera: Camera,
  bandsM: readonly number[] = DISTANCE_BANDS_M,
  objects = 0,
): DistanceStats {
  const count = bandsM.length + 1;
  const stats: DistanceStats = {
    bandsM: [...bandsM],
    triangles: new Array<number>(count).fill(0),
    drawCalls: new Array<number>(count).fill(0),
  };
  camera.updateMatrixWorld();
  const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld);
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  /** Add one drawable's triangles per band and its calls to the band holding most of them. */
  const rows = new Map<string, { name: string; triangles: number[]; drawCalls: number }>();
  let current = '';
  const credit = (own: readonly number[], calls: number): void => {
    if (objects > 0) {
      const row = rows.get(current) ?? {
        name: current,
        triangles: new Array<number>(count).fill(0),
        drawCalls: 0,
      };
      own.forEach((value, band) => {
        row.triangles[band] += value;
      });
      row.drawCalls += calls;
      rows.set(current, row);
    }
    let best = 0;
    for (let band = 0; band < count; band += 1) {
      if (own[band] > own[best]) best = band;
      stats.triangles[band] += own[band];
    }
    stats.drawCalls[best] += calls;
  };
  function visit(node: Renderable): void {
    if (!node.visible) return;
    if (!node.layers.test(camera.layers)) return;
    current = rowName(node.name || node.parent?.name || node.type);
    if (node.isBatchedMesh) {
      const own = new Array<number>(count).fill(0);
      const batch = node as unknown as BatchedMesh;
      for (let id = 0; id < batch.instanceCount; id += 1) {
        if (!batch.getVisibleAt(id)) continue;
        const geometryId = batch.getGeometryIdAt(id);
        if (!batch.getBoundingSphereAt(geometryId, bandSphere)) continue;
        batch.getMatrixAt(id, bandMatrix);
        bandSphere.applyMatrix4(bandMatrix).applyMatrix4(batch.matrixWorld);
        if (batch.perObjectFrustumCulled && !frustum.intersectsSphere(bandSphere)) continue;
        batch.getGeometryRangeAt(geometryId, bandRange);
        own[distanceBand(bandSphere.center.distanceTo(eye), bandsM)] += Math.floor(
          bandRange.count / 3,
        );
      }
      if (own.some((value) => value > 0)) credit(own, 1);
    } else if (node.isMesh && node.geometry) {
      if (!node.frustumCulled || frustum.intersectsObject(node)) {
        const own = new Array<number>(count).fill(0);
        const geometry = node.geometry;
        const groups = Array.isArray(node.material) ? Math.max(geometry.groups.length, 1) : 1;
        const all = meshTriangles(node);
        if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
        const sphere = geometry.boundingSphere as Sphere;
        const instanced = node as unknown as InstancedMesh;
        if (node.isInstancedMesh && instanced.count > 0) {
          const each = Math.floor(all / instanced.count);
          for (let i = 0; i < instanced.count; i += 1) {
            instanced.getMatrixAt(i, bandMatrix);
            // The instance origin: scattered meshes carry bounds of the whole chunk.
            bandPoint.setFromMatrixPosition(bandMatrix).applyMatrix4(node.matrixWorld);
            own[distanceBand(bandPoint.distanceTo(eye), bandsM)] += each;
          }
        } else if (!node.isInstancedMesh) {
          bandPoint.copy(sphere.center).applyMatrix4(node.matrixWorld);
          const centre = bandPoint.distanceTo(eye);
          const reach = sphere.radius * node.matrixWorld.getMaxScaleOnAxis();
          const position = geometry.attributes.position;
          const index = geometry.index;
          const total = index ? index.count : (position?.count ?? 0);
          const start = Math.min(geometry.drawRange.start, total);
          const end = start + Math.min(geometry.drawRange.count, total - start);
          const plain = Math.floor(Math.max(end - start, 0) / 3) === all;
          const oneBand =
            distanceBand(Math.max(centre - reach, 0), bandsM) ===
            distanceBand(centre + reach, bandsM);
          const skinned = (node as { isSkinnedMesh?: boolean }).isSkinnedMesh === true;
          if (oneBand || skinned || !plain || !position) {
            own[distanceBand(centre, bandsM)] += all;
          } else {
            const e = node.matrixWorld.elements;
            for (let i = start; i + 2 < end; i += 3) {
              let x = 0;
              let y = 0;
              let z = 0;
              for (let k = 0; k < 3; k += 1) {
                const v = index ? index.getX(i + k) : i + k;
                x += position.getX(v);
                y += position.getY(v);
                z += position.getZ(v);
              }
              x /= 3;
              y /= 3;
              z /= 3;
              const wx = e[0] * x + e[4] * y + e[8] * z + e[12] - eye.x;
              const wy = e[1] * x + e[5] * y + e[9] * z + e[13] - eye.y;
              const wz = e[2] * x + e[6] * y + e[10] * z + e[14] - eye.z;
              own[distanceBand(Math.hypot(wx, wy, wz), bandsM)] += 1;
            }
          }
        }
        credit(own, groups);
      }
    } else if (node.isLine || node.isPoints || node.isSprite) {
      const inView =
        !node.frustumCulled ||
        (node.isSprite ? frustum.intersectsSprite(node as never) : frustum.intersectsObject(node));
      if (inView) {
        bandPoint.setFromMatrixPosition(node.matrixWorld);
        const band = distanceBand(bandPoint.distanceTo(eye), bandsM);
        if (node.isSprite) stats.triangles[band] += 2;
        stats.drawCalls[band] += 1;
      }
    }
    for (const child of node.children) visit(child);
  }
  for (const root of roots) visit(root);
  if (objects > 0) {
    const total = (row: { triangles: number[] }): number =>
      row.triangles.reduce((sum, value) => sum + value, 0);
    stats.objects = [...rows.values()].sort((a, b) => total(b) - total(a)).slice(0, objects);
  }
  return stats;
}
