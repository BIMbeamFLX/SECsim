import type RAPIER from '@dimforge/rapier3d-compat';
import {
  BackSide,
  BoxGeometry,
  DoubleSide,
  FrontSide,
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
import { createSoftOccluderProbe, segmentNear } from '../src/player/occlusion';
import { makeGrid } from './helpers';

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

  it('keeps exact ray hits when filtering detailed instances by triangle bands', () => {
    const geometry = new BoxGeometry(2, 2, 2, 12, 12, 12).translate(100, 0, 0);
    const mesh = new InstancedMesh(geometry, material, 1);
    mesh.setMatrixAt(0, new Matrix4().makeTranslation(-100, 2.5, 3.5));
    const trees = root('vegetation', mesh);
    const probe = createSoftOccluderProbe(() => [trees], PROBE);
    const hit = probe.nearestHit(target, camera);
    expect(hit).not.toBeNull();
    mesh.userData.staticCameraBounds = true;
    expect(probe.nearestHit(target, camera)).toBe(hit);
    trees.position.x = 10000;
    mesh.setMatrixAt(0, new Matrix4().makeTranslation(-10100, 2.5, 3.5));
    trees.updateMatrixWorld(true);
    expect(probe.nearestHit(target, camera)).toBe(hit);
  });

  it.each([FrontSide, BackSide, DoubleSide])('respects side %i and the camera endpoint', side => {
    const geometry = new BoxGeometry(2, 2, 2, 12, 12, 12).toNonIndexed();
    const mesh = new InstancedMesh(geometry, new MeshBasicMaterial({ side }), 1);
    mesh.setMatrixAt(0, new Matrix4().makeScale(1, 2, 1.5).setPosition(0, 2, 5));
    const trees = root('vegetation', mesh);
    const probe = createSoftOccluderProbe(() => [trees], PROBE);
    for (const endpoint of [new Vector3(0, 2, 2), new Vector3(0, 2, 8)]) {
      mesh.userData.staticCameraBounds = false;
      const reference = probe.nearestHit(target, endpoint);
      if (endpoint.z === 2) expect(reference).toBeNull();
      else expect(reference).not.toBeNull();
      mesh.userData.staticCameraBounds = true;
      expect(probe.nearestHit(target, endpoint)).toBe(reference);
    }
  });

  it('finds the entry of a crown between target and camera', () => {
    const crown = root('vegetation', box(2, 0, 2.5, 3.5));
    const probe = createSoftOccluderProbe(() => [crown], PROBE);
    const hit = probe.nearestHit(target, camera);
    expect(hit).not.toBeNull();
    expect(hit ?? 0).toBeGreaterThan(1.5);
    expect(hit ?? 0).toBeLessThan(3.5);
  });

  it('detects a frond entering diagonally beside the lens', () => {
    const group = root('vegetation', box(0.16, 0.39, 1.89, 6.5));
    const probe = createSoftOccluderProbe(() => [group], PROBE);
    const hit = probe.nearestHit(target, new Vector3(0, 1.5, 7));
    expect(hit).not.toBeNull();
    expect(hit!).toBeGreaterThan(6);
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

  it('pulls in before foliage while preserving the foreground projection', () => {
    const scene = new Scene();
    const camera = rigWith(scene);
    expect(camera.near).toBe(CONFIG.camera.nearM);
    // Default view: yaw 0, camera south (+z) of the player, about 7 m away.
    scene.add(root('vegetation', box(2, 0, 2.5, 4)));
    const clipped = rigWith(scene);
    const distance = clipped.position.distanceTo(new Vector3(0, CONFIG.camera.targetHeightM, 0));
    expect(clipped.near).toBe(CONFIG.camera.nearM);
    expect(distance).toBeLessThan(3.5);
    expect(distance).toBeGreaterThanOrEqual(CONFIG.camera.softKeepM - 1e-6);
  });

  it('recovers the wide orbit after riding past a tree', () => {
    const scene = new Scene();
    const tree = root('vegetation', box(2, 0, 2.5, 4));
    scene.add(tree);
    const camera = new PerspectiveCamera(50, 2, CONFIG.camera.nearM, CONFIG.camera.farM);
    const rig = createCameraRig(camera, physics, grid, exclude, scene);
    rig.setView({ distance: 30 });
    rig.update(0, feet);
    const target = new Vector3(0, CONFIG.camera.targetHeightM, 0);
    expect(camera.position.distanceTo(target)).toBeLessThan(4);
    scene.remove(tree);
    rig.update(0.11, feet);
    expect(camera.position.distanceTo(target)).toBeGreaterThan(4);
    expect(camera.position.distanceTo(target)).toBeLessThan(30);
    for (let i = 0; i < 180; i++) rig.update(1 / 60, feet);
    expect(camera.position.distanceTo(target)).toBeCloseTo(30);
    expect(camera.near).toBe(CONFIG.camera.nearM);
  });

  it('rechecks a clear orbit immediately after turning towards a tree', () => {
    const scene = new Scene();
    scene.add(root('vegetation', box(2, 4, CONFIG.camera.targetHeightM, 0)));
    const camera = new PerspectiveCamera(50, 2, CONFIG.camera.nearM, CONFIG.camera.farM);
    const rig = createCameraRig(camera, physics, grid, exclude, scene);
    rig.setView({ pitch: 0, distance: 7 });
    rig.update(0, feet);
    expect(camera.position.z).toBeCloseTo(7);
    rig.applyInput(-Math.PI / (2 * CONFIG.camera.rotateRadPerPx), 0, 0);
    rig.update(1 / 120, feet);
    expect(camera.position.x).toBeLessThan(3);
  });

  it('leaves the near plane alone for meshes outside the soft roots', () => {
    const scene = new Scene();
    scene.add(root('buildings', box(2, 0, 2.5, 4)));
    expect(rigWith(scene).near).toBe(CONFIG.camera.nearM);
  });
});
