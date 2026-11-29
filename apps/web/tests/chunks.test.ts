import {
  Box3,
  BoxGeometry,
  Frustum,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  ChunkGroup,
  chunkCoord,
  chunkKey,
  chunkRect,
  chunksInRect,
  groupByChunk,
  selectLevel,
} from '../src/world/chunks';

describe('chunk helpers', () => {
  it('skips inactive transforms and catches up after a parent move on the first visible frame', () => {
    const group = new ChunkGroup();
    const mesh = new Group();
    const child = new Group();
    mesh.add(child);
    const update = vi.spyOn(child, 'updateMatrixWorld');
    group.add('tile', mesh, { bounds: new Box3(new Vector3(), new Vector3(1,1,1)), maxDistance: 20 });
    group.object.position.x = 14;
    group.object.updateMatrixWorld();
    expect(update).not.toHaveBeenCalled();
    group.update(new Vector3());
    group.object.updateMatrixWorld();
    expect(child.matrixWorld.elements[12]).toBe(14);
    expect(update).toHaveBeenCalledOnce();
  });

  it('maps points to chunks, also for negative coordinates', () => {
    expect(chunkCoord(0, 0)).toEqual({ cx: 0, cz: 0 });
    expect(chunkCoord(255.9, 256)).toEqual({ cx: 0, cz: 1 });
    expect(chunkCoord(-0.1, -256.1)).toEqual({ cx: -1, cz: -2 });
    expect(chunkCoord(99, 101, 100)).toEqual({ cx: 0, cz: 1 });
    expect(chunkRect(-1, 2, 100)).toEqual({ minX: -100, minZ: 200, maxX: 0, maxZ: 300 });
  });

  it('groups items by chunk in a deterministic order', () => {
    const items = [
      { id: 'a', x: 10, z: 10 },
      { id: 'b', x: 300, z: 10 },
      { id: 'c', x: 20, z: 20 },
      { id: 'd', x: -5, z: -5 },
    ];
    const buckets = groupByChunk(items, (item) => item);
    expect(buckets.map((bucket) => bucket.key)).toEqual(['-1,-1', '0,0', '1,0']);
    expect(buckets[1].items.map((item) => item.id)).toEqual(['a', 'c']);
    expect(buckets.reduce((sum, bucket) => sum + bucket.items.length, 0)).toBe(items.length);
    expect(chunkKey(1, 0)).toBe('1,0');
  });

  it('lists the chunks overlapping a rectangle', () => {
    expect(chunksInRect(-10, -10, 300, 10, 256)).toEqual([
      { cx: -1, cz: -1 },
      { cx: 0, cz: -1 },
      { cx: 1, cz: -1 },
      { cx: -1, cz: 0 },
      { cx: 0, cz: 0 },
      { cx: 1, cz: 0 },
    ]);
  });
});

describe('selectLevel', () => {
  const distances = [100, 400, 1500];

  it('picks the first level whose distance is not exceeded', () => {
    expect(selectLevel(0, distances)).toBe(0);
    expect(selectLevel(99, distances)).toBe(0);
    expect(selectLevel(100, distances)).toBe(1);
    expect(selectLevel(1499, distances)).toBe(2);
    expect(selectLevel(1500, distances)).toBe(-1);
    expect(selectLevel(5, [])).toBe(-1);
  });

  it('keeps the current level inside the hysteresis band', () => {
    expect(selectLevel(104, distances, 0, 0.1)).toBe(0);
    expect(selectLevel(111, distances, 0, 0.1)).toBe(1);
    expect(selectLevel(95, distances, 1, 0.1)).toBe(1);
    expect(selectLevel(89, distances, 1, 0.1)).toBe(0);
    expect(selectLevel(1600, distances, 2, 0.1)).toBe(2);
    expect(selectLevel(1700, distances, 2, 0.1)).toBe(-1);
    expect(selectLevel(1400, distances, -1, 0.1)).toBe(-1);
    expect(selectLevel(1300, distances, -1, 0.1)).toBe(2);
  });

  it('uses the same hysteresis thresholds with a partial level override', () => {
    const levels = distances.map(maxDistance => ({ object: new Group(), maxDistance }));
    const overrides: number[] = [];
    overrides[1] = 500;
    for (const active of [-1, 0, 1, 2]) {
      for (const d of [0, 110, 450, 500, 550, 1400, 1500, 1700]) {
        expect(selectLevel(d, levels, active, 0.1, 1, overrides))
          .toBe(selectLevel(d, [100, 500, 1500], active, 0.1));
      }
    }
  });
});

function frustumOf(camera: PerspectiveCamera): Frustum {
  camera.updateMatrixWorld();
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
}

describe('ChunkGroup', () => {
  function makeGroup(): { group: ChunkGroup; near: Mesh; far: Mesh } {
    const group = new ChunkGroup({ hysteresis: 0 });
    const near = new Mesh(new BoxGeometry(10, 10, 10));
    const far = new Mesh(new BoxGeometry(10, 10, 10));
    group.add('0,0', [
      { object: near, maxDistance: 100 },
      { object: far, maxDistance: 500 },
    ]);
    return { group, near, far };
  }

  it('switches levels by camera distance', () => {
    const { group, near, far } = makeGroup();
    expect(near.visible || far.visible).toBe(false);
    group.update(new Vector3(0, 0, 50));
    expect([near.visible, far.visible]).toEqual([true, false]);
    group.update(new Vector3(0, 0, 300));
    expect([near.visible, far.visible]).toEqual([false, true]);
    group.update(new Vector3(0, 0, 900));
    expect([near.visible, far.visible]).toEqual([false, false]);
    expect(group.visibleCount()).toBe(0);
  });

  it('honours setLodDistance, setLodScale and explicit bounds', () => {
    const { group, near, far } = makeGroup();
    group.setLodDistance(0, 400);
    group.update(new Vector3(0, 0, 300));
    expect([near.visible, far.visible]).toEqual([true, false]);
    group.setLodScale(0.5);
    group.update(new Vector3(0, 0, 220));
    expect([near.visible, far.visible]).toEqual([false, true]);

    const single = new ChunkGroup();
    const mesh = new Mesh(new BoxGeometry(1, 1, 1));
    const bounds = new Box3(new Vector3(0, 0, 0), new Vector3(256, 50, 256));
    const chunk = single.add('a', mesh, { bounds, maxDistance: 1000 });
    single.update(new Vector3(128, 10, 128));
    expect(chunk.distance).toBe(0);
    expect(mesh.visible).toBe(true);
    single.update(new Vector3(-100, 0, 0));
    expect(chunk.distance).toBeCloseTo(100, 6);
  });

  it('hides chunks outside the frustum beyond the cull margin', () => {
    const group = new ChunkGroup({ cullMarginM: 5 });
    const mesh = new Mesh(new BoxGeometry(10, 10, 10));
    group.add('a', mesh);
    const camera = new PerspectiveCamera(50, 1, 0.1, 1000);
    camera.position.set(0, 0, 100);
    camera.lookAt(0, 0, 0);
    group.update(camera.position, frustumOf(camera));
    expect(mesh.visible).toBe(true);
    camera.lookAt(0, 0, 200);
    group.update(camera.position, frustumOf(camera));
    expect(mesh.visible).toBe(false);
  });

  it('dispose frees geometries and empties the group', () => {
    const { group, near } = makeGroup();
    let disposed = 0;
    near.geometry.addEventListener('dispose', () => {
      disposed += 1;
    });
    group.dispose();
    expect(disposed).toBe(1);
    expect(group.chunks.length).toBe(0);
    expect(group.object.children.length).toBe(0);
  });

  it('dispose frees the instance buffers of instanced meshes', () => {
    const group = new ChunkGroup();
    const geometry = new BoxGeometry(1, 1, 1);
    const instanced = new InstancedMesh(geometry, new MeshBasicMaterial(), 4);
    const holder = new Group();
    holder.add(instanced);
    group.add('a', holder);
    let instancesFreed = 0;
    let geometryFreed = 0;
    instanced.addEventListener('dispose', () => {
      instancesFreed += 1;
    });
    geometry.addEventListener('dispose', () => {
      geometryFreed += 1;
    });
    group.dispose();
    expect(instancesFreed).toBe(1);
    expect(geometryFreed).toBe(1);
  });
});
