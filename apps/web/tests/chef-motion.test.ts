import {
  Bone, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  Quaternion, Ray, Scene, Vector3, type Object3D,
} from 'three';
import { describe, expect, it } from 'vitest';
import { chefProps } from '../src/npc/chefProps';
import { chefStation, greetChef, poseChef, restoreChef } from '../src/npc/chef';

function joint(parent: Object3D, name: string, x: number, y: number, z: number): Bone {
  const node = new Bone();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

function cook(drum: boolean) {
  const scene = new Scene();
  const actor = new Group();
  actor.name = 'npc-figure:ze';
  const root = new Group();
  root.add(actor);
  scene.add(root);
  root.rotation.y = drum ? Math.atan2(2.4, 2.6) : 0;
  const station = drum ? { x: 0.9, y: 0.95, z: 1, drum } : { x: 0, y: 0.96, z: 1.5, drum };
  chefStation(scene, station);
  const guest = { x: 1, z: 2 };
  poseChef(actor, 0, guest); // Waiting on the rig.
  expect(actor.getObjectByName('chef-skewer')).toBeUndefined();
  const back = joint(actor, 'Spine02', 0, 1, 0);
  const chest = joint(back, 'Spine', 0, 0.13, 0);
  joint(chest, 'Head', 0, 0.41, 0.08);
  for (const side of ['Left', 'Right']) {
    const sign = side === 'Left' ? 1 : -1;
    const arm = joint(chest, side + 'Arm', sign * 0.18, 0.25, 0.06);
    const elbow = joint(arm, side + 'ForeArm', sign * 0.06, -0.25, -0.05);
    joint(elbow, side + 'Hand', sign * 0.03, -0.24, 0.12);
  }
  poseChef(actor, 0, guest);
  return { actor, guest, back, scene, station };
}

describe('Zé at the coals', () => {
  it('limits the sage colour to the polo, leaving the other three atlas tiles alone', () => {
    const actor = new Mesh(new BufferGeometry(), new MeshStandardMaterial());
    actor.material.name = 'atlas:pax_dad';
    const uv = [0.25, 0.75, 0.75, 0.75, 0.25, 0.25, 0.75, 0.25];
    actor.geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    const props = chefProps(actor, actor, actor, actor);
    const colors = actor.geometry.getAttribute('color');
    expect(actor.material.vertexColors).toBe(true);
    expect(colors.getX(0)).toBeCloseTo(16.26);
    expect(Array.from(colors.array).slice(3)).toEqual(Array(9).fill(1));
    props.dispose();
    actor.geometry.dispose();
    actor.material.dispose();
  });

  it.each([false, true])('holds the skewer throughout the turn (drum %s)', (drum) => {
    const { actor, guest, back, scene, station } = cook(drum);
    const skewer = actor.getObjectByName('chef-skewer')!;
    const hand = actor.getObjectByName('LeftHand')!;
    const start = skewer.getWorldQuaternion(new Quaternion());
    const rest = skewer.getWorldPosition(new Vector3());
    const ray = new Ray(rest, skewer.getWorldDirection(new Vector3()));
    const coals = new Vector3(drum ? station.x : 0.2, station.y, station.z);
    expect(ray.distanceToPoint(coals)).toBeLessThan(1e-5);
    for (const dt of [1.9, 2.2]) {
      restoreChef(actor);
      expect(back.quaternion.angleTo(new Quaternion())).toBeLessThan(1e-5);
      poseChef(actor, dt, guest);
      const palm = hand.localToWorld(new Vector3(0, 0.084, 0.018));
      expect(palm.distanceTo(skewer.getWorldPosition(new Vector3()))).toBeLessThan(1e-5);
      if (dt === 1.9) expect(palm.y).toBeGreaterThan(rest.y + 0.15);
    }
    expect(start.angleTo(skewer.getWorldQuaternion(new Quaternion()))).toBeGreaterThan(3);
    const free = actor.getObjectByName('RightHand')!;
    const initial = free.getWorldPosition(new Vector3());
    greetChef(actor);
    poseChef(actor, 1.05, guest);
    expect(free.getWorldPosition(new Vector3()).y).toBeGreaterThan(initial.y + 0.2);
    chefStation(scene, null);
    expect(skewer.parent).toBeNull();
    expect(back.quaternion.angleTo(new Quaternion())).toBeLessThan(1e-5);
  });
});
