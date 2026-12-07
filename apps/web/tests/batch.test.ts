import {
  BatchedMesh,
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { batchedTriangles, batchMeshes, isBatchable } from '../src/render/batch';
import { measureObjects } from '../src/render/stats';
import { generateTexturePixelsAsync } from '../src/render/texgenPool';
import { generateTexturePixels } from '../src/render/texgen';
import { ChunkGroup } from '../src/world/chunks';
import { fitBlocksToBudget } from '../src/world/layers/buildings';

/** A box without material groups, like the meshes the layers build. */
function box(segments = 1): BoxGeometry {
  const geometry = new BoxGeometry(1, 1, 1, segments, segments, segments);
  geometry.clearGroups();
  return geometry;
}

function boxAt(x: number, material: MeshBasicMaterial | MeshStandardMaterial): Mesh {
  const mesh = new Mesh(box(), material);
  mesh.position.set(x, 0, 0);
  return mesh;
}

describe('mesh batches', () => {
  it('merge meshes of one material into one batch and leave single ones alone', () => {
    const parent = new Group();
    const shared = new MeshBasicMaterial();
    const lonely = new MeshBasicMaterial();
    const meshes = [boxAt(0, shared), boxAt(5, shared), boxAt(10, shared), boxAt(15, lonely)];
    for (const mesh of meshes) parent.add(mesh);
    const set = batchMeshes(meshes, parent, 'test');
    expect(set.batches).toHaveLength(1);
    expect(set.batched.size).toBe(3);
    expect(parent.children).toContain(meshes[3]);
    expect(parent.children).not.toContain(meshes[0]);
    const batch = set.batches[0];
    expect(batch.instanceCount).toBe(3);
    expect(batchedTriangles(batch, null)).toBe(36);
    expect(set.setVisible(meshes[1], false)).toBe(true);
    expect(set.setVisible(meshes[3], false)).toBe(false);
    expect(batchedTriangles(batch, null)).toBe(24);
    set.dispose();
    expect(parent.children).toEqual([meshes[3]]);
  });

  it('keep the world placement of every mesh', () => {
    const parent = new Group();
    parent.position.set(100, 0, 0);
    const material = new MeshBasicMaterial();
    const meshes = [boxAt(3, material), boxAt(-3, material)];
    for (const mesh of meshes) parent.add(mesh);
    parent.updateMatrixWorld(true);
    const before = meshes.map((mesh) => mesh.getWorldPosition(new Vector3()));
    const set = batchMeshes(meshes, parent, 'test');
    const batch = set.batches[0];
    const position = new Vector3();
    for (let id = 0; id < 2; id += 1) {
      const matrix = batch.getMatrixAt(id, meshes[0].matrix.clone());
      position.setFromMatrixPosition(matrix).applyMatrix4(parent.matrixWorld);
      expect(position.distanceTo(before[id])).toBeLessThan(1e-9);
    }
  });

  it('count only instances inside the camera frustum, in one draw call', () => {
    const parent = new Group();
    const material = new MeshStandardMaterial();
    const near = boxAt(0, material);
    near.position.set(0, 0, -10);
    const behind = boxAt(0, material);
    behind.position.set(0, 0, 10);
    parent.add(near, behind);
    const set = batchMeshes([near, behind], parent, 'test');
    const camera = new PerspectiveCamera(50, 1, 0.1, 100);
    camera.updateMatrixWorld();
    const stats = measureObjects([parent], camera);
    expect(stats).toEqual({ triangles: 12, drawCalls: 1, objects: 1 });
    set.dispose();
  });

  it('refuse meshes it cannot merge', () => {
    expect(isBatchable(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()))).toBe(false);
    expect(isBatchable(new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial()))).toBe(true);
    expect(isBatchable(new BatchedMesh(1, 4, 6, new MeshBasicMaterial()))).toBe(false);
  });
});

describe('batched chunk groups', () => {
  it('show the instances of the active level only, also after hideChunk', () => {
    const group = new ChunkGroup({ name: 'test' });
    const material = new MeshBasicMaterial();
    const fine = new Mesh(box(4), material);
    const coarse = new Mesh(box(), material);
    const chunk = group.add('0,0', [
      { object: fine, maxDistance: 50 },
      { object: coarse, maxDistance: 500 },
    ]);
    const batches = group.batch();
    expect(batches.batches).toHaveLength(1);
    const batch = batches.batches[0];
    expect(group.object.children).toEqual([batch]);
    expect(batchedTriangles(batch, null)).toBe(0);
    group.update(new Vector3(10, 0, 0));
    expect(chunk.active).toBe(0);
    expect(batchedTriangles(batch, null)).toBe(192);
    group.update(new Vector3(200, 0, 0));
    expect(chunk.active).toBe(1);
    expect(batchedTriangles(batch, null)).toBe(12);
    group.hideChunk(chunk);
    expect(chunk.active).toBe(-1);
    expect(batchedTriangles(batch, null)).toBe(0);
    let disposals = 0;
    material.addEventListener('dispose', () => disposals++);
    group.dispose();
    expect(disposals).toBe(1);
    expect(group.object.children).toHaveLength(0);
  });
});

describe('far building blocks within the budget', () => {
  it('keep the nearest blocks and drop the farthest that do not fit', () => {
    const blocks = [
      { triangles: 40, distance: 3000, drawn: false },
      { triangles: 40, distance: 1000, drawn: false },
      { triangles: 0, distance: 5000, drawn: false },
      { triangles: 40, distance: 2000, drawn: false },
    ];
    expect(fitBlocksToBudget(blocks, 0, 100)).toEqual([false, true, true, true]);
    expect(fitBlocksToBudget(blocks, 50, 100)).toEqual([false, true, true, false]);
  });

  it('let a drawn block use the full budget and a new one only 95 %', () => {
    const fresh = [{ triangles: 30, distance: 1000, drawn: false }];
    const shown = [{ triangles: 30, distance: 1000, drawn: true }];
    expect(fitBlocksToBudget(fresh, 68, 100)).toEqual([false]);
    expect(fitBlocksToBudget(shown, 68, 100)).toEqual([true]);
  });
});

describe('texture generation pool', () => {
  it('generates the same pixels without workers', async () => {
    const pooled = await generateTexturePixelsAsync('wood', 64);
    const direct = generateTexturePixels('wood', 64);
    expect(pooled.size).toBe(64);
    expect(pooled.albedo).toEqual(direct.albedo);
    expect(pooled.normal).toEqual(direct.normal);
  });
});
