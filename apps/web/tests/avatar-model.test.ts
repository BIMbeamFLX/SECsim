import { Bone, BoxGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createCharacterAvatar } from '../src/player/avatar';
import { culledContent, cullLod } from '../src/render/distanceCull';
import { findJoints, type JointKey } from '../src/player/avatar/joints';
import { type FootSample, groundSpeed } from '../src/player/avatar/locomotion';
import { applyDepthFix, type CharacterModel } from '../src/player/avatar/model';
import { buildRidePose } from '../src/player/avatar/pose';
import { describeLoadError, modelWarnings } from '../src/player/avatar/warning';

/** A standing stick figure: hips at 0.9 m, thighs and shins 0.4 m, ankles 0.1 m above y = 0. */
function stubModel(): CharacterModel & { disposed: number } {
  const object = new Group();
  const scene = new Group();
  object.add(scene);
  const bones: Bone[] = [];
  const bone = (name: string, parent: Bone | Group, x: number, y: number, z: number): Bone => {
    const created = new Bone();
    created.name = name;
    created.position.set(x, y, z);
    parent.add(created);
    bones.push(created);
    return created;
  };
  const hips = bone('Hips', scene, 0, 0.9, 0);
  for (const [side, x] of [
    ['Left', 0.1],
    ['Right', -0.1],
  ] as const) {
    const thigh = bone(`${side}UpLeg`, hips, x, 0, 0);
    const shin = bone(`${side}Leg`, thigh, 0, -0.4, 0);
    const foot = bone(`${side}Foot`, shin, 0, -0.4, 0);
    bone(`${side}ToeBase`, foot, 0, -0.08, 0.12);
  }
  const names = findJoints(bones.map((b) => b.name));
  const joints: Partial<Record<JointKey, Bone>> = {};
  for (const [key, name] of Object.entries(names)) {
    joints[key as JointKey] = bones.find((b) => b.name === name);
  }
  object.updateMatrixWorld(true);
  const model = {
    object,
    scene,
    clips: [],
    joints,
    bones,
    sourceHeight: 1.75,
    sourceYawRad: 0,
    disposed: 0,
    dispose(): void {
      model.disposed += 1;
      object.removeFromParent();
    },
  };
  return model;
}

describe('createCharacterAvatar', () => {
  it('uses fewer indices for a tiny actor and restores the close-up geometry', async () => {
    const model = stubModel();
    const full = new SphereGeometry(1, 100, 60);
    const mesh = new Mesh(full, new MeshBasicMaterial());
    model.object.add(mesh);
    const avatar = createCharacterAvatar({ name: 'stub', url: '', load: async () => model });
    const select = cullLod(avatar.object)!.onScreenSize!;
    await avatar.ready;
    select(30, 50);
    await vi.waitFor(() => expect(mesh.geometry).not.toBe(full));
    const middle = mesh.geometry;
    select(8, 200);
    await vi.waitFor(() => expect(mesh.geometry.index!.count).toBeLessThan(middle.index!.count));
    expect(mesh.geometry.attributes.uv).toBe(full.attributes.uv);
    select(30, 50);
    expect(mesh.geometry).toBe(middle);
    select(400, 2);
    expect(mesh.geometry).toBe(full);
    avatar.dispose();
    mesh.material.dispose();
    full.dispose();
  });

  it('shows the placeholder, then the model, and keeps a stance set before loading', async () => {
    const model = stubModel();
    const load = vi.fn(async () => model);
    const avatar = createCharacterAvatar({ name: 'stub', url: 'stub.glb', heightM: 1.7, load });
    expect(load).toHaveBeenCalledWith('stub.glb', 1.7, undefined);
    expect(avatar.info()).toMatchObject({ model: 'placeholder', loaded: false, clip: 'none' });
    expect(culledContent(avatar.object)?.children).toHaveLength(1);
    avatar.setPose('ride');
    avatar.update(0.016, { x: 1, y: 2, z: 3, speed: 0, heading: 0, onGround: true });
    expect(avatar.object.position.toArray()).toEqual([1, 2, 3]);

    expect(await avatar.ready).toBe(true);
    expect(culledContent(avatar.object)?.children).toEqual([model.object]);
    const info = avatar.info();
    expect(info).toMatchObject({ model: 'stub', loaded: true, failed: false, stance: 'ride' });
    expect(info.clip).toBe('ride');
    expect(info.rideHipHeightM).toBeGreaterThan(0.3);
    expect(info.rideHipHeightM).toBeLessThan(0.9);

    avatar.setPose('stand', true);
    avatar.tick(0.016, 2);
    expect(avatar.info().stance).toBe('stand');
    avatar.dispose();
    avatar.dispose();
    expect(model.disposed).toBeGreaterThanOrEqual(1);
    expect(() => avatar.update(0.016, { x: 0, y: 0, z: 0, speed: 1, heading: 0, onGround: true }))
      .not.toThrow();
  });

  it('layers a nod and arm gesture on the idle without accumulating joint rotation', async () => {
    const model = stubModel();
    const head = new Bone();
    const arm = new Bone();
    const elbow = new Bone();
    model.scene.add(head, arm);
    arm.add(elbow);
    Object.assign(model.joints, { head, rightUpperArm: arm, rightForeArm: elbow });
    const avatar = createCharacterAvatar({ name: 'stub', url: 'stub.glb', load: async () => model });
    await avatar.ready;
    avatar.setHeadYaw(0.3);
    avatar.tick(0.1);
    const neutral = head.quaternion.clone();
    const relaxed = elbow.quaternion.clone();
    for (let i = 0; i < 3; ++i) {
      avatar.gesture?.();
      avatar.tick(0.36);
      expect(head.quaternion.angleTo(neutral)).toBeGreaterThan(0.1);
      avatar.tick(0.42);
      expect(elbow.quaternion.angleTo(relaxed)).toBeGreaterThan(0.45);
      avatar.tick(1);
      expect(head.quaternion.angleTo(neutral)).toBeCloseTo(0, 6);
      expect(elbow.quaternion.angleTo(relaxed)).toBeCloseTo(0, 6);
    }
    avatar.dispose();
  });

  it('keeps the placeholder and reports once when loading fails', async () => {
    const onError = vi.fn();
    const avatar = createCharacterAvatar({
      name: 'gone',
      url: 'gone.glb',
      onError,
      load: async () => {
        throw new SyntaxError('Unexpected token \'<\', "<!doctype "... is not valid JSON');
      },
    });
    expect(await avatar.ready).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(
      'Avatar "gone" could not be loaded: file is missing or not a glTF',
    );
    expect(avatar.info()).toMatchObject({ model: 'placeholder', loaded: false, failed: true });
    expect(culledContent(avatar.object)?.children).toHaveLength(1);
    expect(() => {
      avatar.setPose('ride');
      avatar.setHeadYaw(0.3);
      avatar.tick(0.016, 1);
      avatar.update(0.016, { x: 0, y: 0, z: 0, speed: 1, heading: 1, onGround: true });
    }).not.toThrow();
    avatar.dispose();
  });

  it('drops a model that arrives after dispose and stays silent', async () => {
    const model = stubModel();
    const onError = vi.fn();
    const avatar = createCharacterAvatar({
      name: 'late',
      url: 'late.glb',
      onError,
      load: async () => model,
    });
    avatar.dispose();
    expect(await avatar.ready).toBe(false);
    expect(model.disposed).toBe(1);
    expect(onError).not.toHaveBeenCalled();
    expect(avatar.info().loaded).toBe(false);
  });
});

it('groups missing fixture models while preserving island and unexpected errors', () => {
  const show = vi.fn();
  const missing = describeLoadError(new Error('404'));
  const fixture = modelWarnings(true, show);
  fixture(`Builder: ${missing}`);
  fixture(`Jin: ${missing}`);
  fixture('Animation failed');
  expect(show.mock.calls).toEqual([
    ['Test world · Using stand-in characters'], ['Animation failed'],
  ]);
  const island = modelWarnings(false, show);
  island(`Jin: ${missing}`);
  expect(show).toHaveBeenLastCalledWith(`Jin: ${missing}`);
});

describe('describeLoadError', () => {
  it('replaces parser noise and shortens long reasons', () => {
    expect(describeLoadError(new Error('fetch for "x.glb" responded with 404: Not Found'))).toBe(
      'file is missing or not a glTF',
    );
    expect(describeLoadError('boom')).toBe('boom');
    expect(describeLoadError(new Error('x'.repeat(200))).length).toBe(80);
  });
});

describe('buildRidePose', () => {
  it('bends the legs, lowers the hips onto the soles and puts the bones back', () => {
    const model = stubModel();
    const before = model.bones.map((b) => b.quaternion.clone());
    const pose = buildRidePose(model);
    expect(pose.seated).toBe(true);
    expect(pose.hipHeightM).toBeGreaterThan(0.3);
    expect(pose.hipHeightM).toBeLessThan(0.8);
    expect(pose.clip.tracks).toHaveLength(model.bones.length * 2);
    model.bones.forEach((b, i) => expect(b.quaternion.angleTo(before[i])).toBeCloseTo(0, 9));
    expect(model.joints.hips?.position.y).toBeCloseTo(0.9, 9);
  });

  it('only freezes the pose without leg joints', () => {
    const model = stubModel();
    const bare = { ...model, joints: { hips: model.joints.hips } };
    expect(buildRidePose(bare).seated).toBe(false);
    expect(buildRidePose(bare).hipHeightM).toBeCloseTo(0.9, 9);
  });
});

describe('applyDepthFix', () => {
  it('shifts the rear face and flattens the depth in front of it', () => {
    const mesh = new Mesh(new BoxGeometry(1, 1, 0.2), new MeshBasicMaterial());
    mesh.position.set(0, 1, 0.5);
    mesh.rotation.y = Math.PI;
    mesh.scale.setScalar(0.5);
    mesh.updateMatrixWorld(true);
    applyDepthFix(mesh, { mesh: 'any', shiftM: -0.1, flatten: 0.5 });
    const position = mesh.geometry.attributes.position;
    let min = Infinity;
    let max = -Infinity;
    const point = new Vector3();
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      min = Math.min(min, point.z);
      max = Math.max(max, point.z);
      expect(Math.abs(point.x)).toBeCloseTo(0.25, 6);
    }
    expect(min).toBeCloseTo(0.35, 6);
    expect(max).toBeCloseTo(0.4, 6);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
});

describe('groundSpeed on a foot that rolls over its ball', () => {
  /** Ball planted for half the cycle; the ankle sits on a lever that pitches forwards. */
  function rollingFeet(speed: number, duration: number, n: number, joint: 'toe' | 'ankle') {
    const lever = 0.18;
    const foot = (phase: number): FootSample => {
      const p = ((phase % 1) + 1) % 1;
      const half = (speed * duration) / 4;
      const planted = p < 0.5;
      const swing = (p - 0.5) / 0.5;
      const ball = planted
        ? { y: 0, z: half - speed * duration * p }
        : { y: 0.12 * Math.sin(Math.PI * swing) + 0.03, z: -half + 2 * half * swing };
      if (joint === 'toe') return ball;
      const pitch = planted ? 0.3 + (p / 0.5) * 0.9 : 1.2 - 0.9 * swing;
      return { y: ball.y + 0.05 + lever * Math.sin(pitch), z: ball.z - lever * Math.cos(pitch) };
    };
    const left = Array.from({ length: n }, (_, i) => foot(i / n));
    const right = Array.from({ length: n }, (_, i) => foot(i / n + 0.5));
    return { left, right };
  }

  it('is exact at the ball and too slow at the ankle', () => {
    const speed = 5;
    const duration = 0.7;
    const toe = rollingFeet(speed, duration, 48, 'toe');
    const ankle = rollingFeet(speed, duration, 48, 'ankle');
    expect(groundSpeed(toe.left, toe.right, duration)).toBeCloseTo(speed, 1);
    expect(groundSpeed(ankle.left, ankle.right, duration)).toBeLessThan(speed - 0.1);
  });
});
