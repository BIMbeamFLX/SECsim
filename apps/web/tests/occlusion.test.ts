import type RAPIER from '@dimforge/rapier3d-compat';
import {
  BoxGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import type { PhysicsWorld } from '../src/physics/world';
import { createCameraRig, softOccluderRoots } from '../src/player/camera';
import { createSoftOccluderProbe, nearPlaneFor, segmentNear } from '../src/player/occlusion';
import { makeGrid } from './helpers';

const CLIP = { nearM: 0.3, keepM: 1.4, marginM: 0.5 };
const PROBE = { radiusM: 0.6, maxTriangles: 20000, maxSizeM: 60 };
const material = new MeshBasicMaterial({ side: DoubleSide });

function box(size: number, x: number, y: number, z: number): Mesh {
  const mesh = new Mesh(new BoxGeometry(size, size, size), material);
  mesh.position.set(x, y, z);
  mesh.updateMatrixWorld(true);
  return mesh;
}

function root(name: string, ...children: Mesh[]): Group {
  const group = new Group();
  group.name = name;
  group.add(...children);
  group.updateMatrixWorld(true);
  return group;
}

describe('nearPlaneFor', () => {
  it('keeps the normal near plane without an occluder', () => {
    expect(nearPlaneFor(7, null, CLIP)).toBe(0.3);
  });
  it('clips up to the occluder plus margin', () => {
    expect(nearPlaneFor(7, 4, CLIP)).toBeCloseTo(3.5);
  });
  it('never cuts into the space in front of the target', () => {
    expect(nearPlaneFor(7, 0, CLIP)).toBeCloseTo(5.6);
    expect(nearPlaneFor(1, 0, CLIP)).toBe(0.3);
  });
});

describe('segmentNear', () => {
  const origin = new Vector3(0, 0, 0);
  const dir = new Vector3(0, 0, 1);
  it('measures the distance to the segment, not the line', () => {
    expect(segmentNear(origin, dir, 5, new Vector3(1, 0, 3), 1.01)).toBe(true);
    expect(segmentNear(origin, dir, 5, new Vector3(1, 0, 8), 1.01)).toBe(false);
    expect(segmentNear(origin, dir, 5, new Vector3(0, 0, -2), 1.5)).toBe(false);
  });
});

describe('createSoftOccluderProbe', () => {
  const target = new Vector3(0, 1.5, 0);
  const camera = new Vector3(0, 3.5, 7);

  it('finds the entry of a crown between target and camera', () => {
    const crown = root('vegetation', box(2, 0, 2.5, 3.5));
    const probe = createSoftOccluderProbe(() => [crown], PROBE);
    const hit = probe.nearestHit(target, camera);
    expect(hit).not.toBeNull();
    expect(hit ?? 0).toBeGreaterThan(1.5);
    expect(hit ?? 0).toBeLessThan(3.5);
  });

  it('ignores meshes beside the view and hidden meshes', () => {
    const aside = box(1, 6, 2, 3);
    const hidden = box(2, 0, 2.5, 3.5);
    hidden.visible = false;
    const probe = createSoftOccluderProbe(() => [root('vegetation', aside, hidden)], PROBE);
    expect(probe.nearestHit(target, camera)).toBeNull();
  });

  it('tests every instance of an instanced mesh', () => {
    const mesh = new InstancedMesh(new BoxGeometry(2, 2, 2), material, 2);
    mesh.setMatrixAt(0, new Matrix4().makeTranslation(30, 0, 0));
    mesh.setMatrixAt(1, new Matrix4().makeTranslation(0, 2.5, 5));
    const group = root('props', mesh);
    const probe = createSoftOccluderProbe(() => [group], PROBE);
    expect(probe.nearestHit(target, camera)).not.toBeNull();
    mesh.count = 1;
    expect(probe.nearestHit(target, camera)).toBeNull();
  });

  it('uses the box for heavy meshes and skips huge occluders', () => {
    const heavy = { ...PROBE, maxTriangles: 1 };
    const hull = root('harbour', box(3, 0, 2.5, 4));
    expect(createSoftOccluderProbe(() => [hull], heavy).nearestHit(target, camera)).not.toBeNull();
    const quay = root('harbour', box(80, 0, 2.5, 4));
    expect(createSoftOccluderProbe(() => [quay], heavy).nearestHit(target, camera)).toBeNull();
  });

  it('skips instanced impostor batches whose geometry spans hundreds of metres', () => {
    const hitWith = (mesh: InstancedMesh): number | null =>
      createSoftOccluderProbe(() => [root('vegetation', mesh)], PROBE).nearestHit(target, camera);
    const batch = new InstancedMesh(new BoxGeometry(800, 20, 800), material, 1);
    batch.setMatrixAt(0, new Matrix4());
    expect(hitWith(batch)).toBeNull();
    const shrunk = new InstancedMesh(new BoxGeometry(100, 100, 100), material, 1);
    shrunk.setMatrixAt(0, new Matrix4().makeScale(0.02, 0.02, 0.02).setPosition(0, 2.5, 3.5));
    expect(hitWith(shrunk)).not.toBeNull();
  });
});

describe('camera rig with soft occluders', () => {
  const grid = makeGrid(11, 11, 10, 10, () => 0);
  const physics = { castRay: () => null } as unknown as PhysicsWorld;
  const exclude = {} as RAPIER.Collider;
  const feet = { x: 0, y: 0, z: 0 };

  function rigWith(scene: Scene): PerspectiveCamera {
    const camera = new PerspectiveCamera(50, 1, CONFIG.camera.nearM, CONFIG.camera.farM);
    const rig = createCameraRig(camera, physics, grid, exclude, scene);
    rig.update(0, feet);
    return camera;
  }

  it('picks only the configured roots', () => {
    const scene = new Scene();
    scene.add(root('vegetation'), root('buildings'), root('props'));
    expect(softOccluderRoots(scene).map((child) => child.name)).toEqual(['vegetation', 'props']);
  });

  it('moves the near plane past foliage behind the player', () => {
    const scene = new Scene();
    const camera = rigWith(scene);
    expect(camera.near).toBe(CONFIG.camera.nearM);
    // Default view: yaw 0, camera south (+z) of the player, about 7 m away.
    scene.add(root('vegetation', box(2, 0, 2.5, 4)));
    const clipped = rigWith(scene);
    const distance = clipped.position.distanceTo(new Vector3(0, CONFIG.camera.targetHeightM, 0));
    expect(clipped.near).toBeGreaterThan(distance - 4);
    expect(clipped.near).toBeLessThanOrEqual(distance - CONFIG.camera.softKeepM + 1e-6);
  });

  it('leaves the near plane alone for meshes outside the soft roots', () => {
    const scene = new Scene();
    scene.add(root('buildings', box(2, 0, 2.5, 4)));
    expect(rigWith(scene).near).toBe(CONFIG.camera.nearM);
  });
});
