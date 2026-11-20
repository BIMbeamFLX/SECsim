/**
 * Draw-call reduction for procedural sets: static meshes that share a material are baked into
 * one mesh. Moving parts opt out with `userData.keep = true` (the node and its subtree).
 */
import { type BufferGeometry, type Material, Matrix4, Mesh, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Meshes outside kept subtrees, before and after mergeStaticMeshes. */
export interface MergeStats {
  before: number;
  after: number;
}

function signature(geometry: BufferGeometry): string {
  const names = Object.keys(geometry.attributes).sort().join(',');
  return `${names}|${geometry.index ? 'i' : 'n'}|${geometry.morphAttributes.position ? 'm' : ''}`;
}

/**
 * Merge every static, opaque, single-material mesh under root by material. Geometries are
 * baked in the frame of root; track receives the merged geometries (e.g. a kit). The old
 * geometries are not disposed here (their owner does that).
 */
export function mergeStaticMeshes(
  root: Object3D,
  track: (geometry: BufferGeometry) => BufferGeometry = (geometry) => geometry,
): MergeStats {
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map<string, { material: Material; meshes: Mesh[] }>();
  const materialIds = new Map<Material, number>();
  let before = 0;
  const visit = (node: Object3D): void => {
    if (node !== root && node.userData.keep === true) return;
    for (const child of node.children) visit(child);
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    before += 1;
    const material = mesh.material;
    if (Array.isArray(material) || material.transparent || !mesh.visible) return;
    if (mesh.children.length > 0 || (mesh as Mesh & { isInstancedMesh?: boolean }).isInstancedMesh) {
      return;
    }
    if (!materialIds.has(material)) materialIds.set(material, materialIds.size);
    const key = [
      materialIds.get(material),
      signature(mesh.geometry),
      mesh.castShadow ? 'c' : '',
      mesh.receiveShadow ? 'r' : '',
    ].join('|');
    const group = groups.get(key) ?? { material, meshes: [] };
    group.meshes.push(mesh);
    groups.set(key, group);
  };
  visit(root);
  let removed = 0;
  let added = 0;
  for (const { material, meshes } of groups.values()) {
    if (meshes.length < 2) continue;
    const baked = meshes.map((mesh) => {
      const matrix = new Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld);
      return mesh.geometry.clone().applyMatrix4(matrix);
    });
    const merged = mergeGeometries(baked, false);
    for (const geometry of baked) geometry.dispose();
    if (!merged) continue;
    const mesh = new Mesh(track(merged), material);
    mesh.name = 'merged';
    mesh.castShadow = meshes[0].castShadow;
    mesh.receiveShadow = meshes[0].receiveShadow;
    root.add(mesh);
    for (const old of meshes) old.removeFromParent();
    removed += meshes.length;
    added += 1;
  }
  return { before, after: before - removed + added };
}
