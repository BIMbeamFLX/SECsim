import { Bone, Euler, Group, Quaternion, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCharacterAvatar } from '../src/player/avatar';

/** The source skeleton faces sideways. The effects must follow the corrected character. */
async function runner(playerMotion = true) {
  const object = new Group();
  const scene = new Group();
  scene.rotation.y = Math.PI / 2;
  object.add(scene);
  const hips = new Bone(), spine = new Bone(), head = new Bone(), foot = new Bone();
  scene.add(hips);
  hips.add(spine, foot);
  spine.add(head);
  hips.position.y = 0.9;
  spine.position.y = 0.1;
  head.position.y = 0.6;
  foot.position.set(0.1, -0.9, 0.14);
  const bones = [hips, spine, head, foot];
  bones.forEach((bone, i) => { bone.name = 'bone' + i; });
  const actor = createCharacterAvatar({
    name: 'runner', url: '', playerMotion,
    load: async () => ({
      object, scene, bones, joints: { hips, spine, head, leftFoot: foot }, clips: [],
      sourceHeight: 1.75, sourceYawRad: -Math.PI / 2, dispose() {},
    }),
  });
  await actor.ready;
  const pose = { x: 0, y: 0, z: 0, speed: 0, heading: 0, onGround: true };
  const step = (speed: number, heading = 0, dt = 1 / 60) => {
    pose.heading = heading;
    pose.speed = speed;
    pose.x += dt * Math.sin(heading) * speed;
    pose.z += dt * Math.cos(heading) * speed;
    actor.update(dt, pose);
  };
  const offset = (bone: Bone) => new Euler().setFromQuaternion(
    object.getWorldQuaternion(new Quaternion()).invert()
      .multiply(bone.getWorldQuaternion(new Quaternion())).multiply(scene.quaternion.clone().invert()),
    'YXZ',
  );
  const planted = () => object.worldToLocal(foot.getWorldPosition(new Vector3()));
  step(0);
  return { actor, pose, step, planted, spine: () => offset(spine), head: () => offset(head) };
}

afterEach(() => vi.unstubAllGlobals());

describe('player motion on foot', () => {
  it('leans into a sprint, checks momentum on a stop and recovers without drift', async () => {
    const r = await runner();
    const planted = r.planted();
    for (let i = 0; i < 6; i++) r.step(8);
    expect(r.spine().x).toBeGreaterThan(0.14);
    expect(Math.abs(r.head().x)).toBeLessThan(0.035);
    for (let i = 0; i < 240; i++) r.step(8);
    expect(r.spine().x).toBeCloseTo(0.09, 5);
    for (let i = 0; i < 6; i++) r.step(0);
    expect(r.spine().x).toBeLessThan(-0.04);
    for (let i = 0; i < 120; i++) r.step(0);
    expect(r.spine().x).toBeCloseTo(0, 8);
    expect(r.planted().distanceTo(planted)).toBeLessThan(1e-8);
    r.actor.dispose();
  });

  it('banks through the heading seam, keeps the gaze level and leaves the legs alone', async () => {
    const r = await runner();
    const planted = r.planted();
    for (let i = 0; i < 31; i++) r.step(8, (2 + i / 15 + Math.PI) % (2 * Math.PI) - Math.PI);
    expect(r.spine().z).toBeLessThan(-0.17);
    expect(Math.abs(r.head().z)).toBeLessThan(0.03);
    expect(r.head().y).toBeGreaterThan(0.12);
    expect(r.planted().distanceTo(planted)).toBeLessThan(1e-8);
    for (let i = 0; i < 31; i++) r.step(8, 4 - i / 15);
    expect(r.spine().z).toBeGreaterThan(0.17);
    r.actor.dispose();
  });

  it('clears the layer across cuts, pauses, mounts and changes to reduced motion', async () => {
    const media = { matches: false };
    vi.stubGlobal('matchMedia', () => media);
    const r = await runner();
    r.step(8);
    r.pose.x += 100;
    r.step(0);
    expect(r.spine().x).toBeCloseTo(0);
    r.step(8);
    r.step(0, 0, 0);
    expect(r.spine().x).toBeCloseTo(0);
    r.step(8);
    r.actor.setPose('kick', true);
    expect(r.spine().x).toBeCloseTo(0);
    r.actor.setPose('stand', true);
    r.step(0);
    r.step(8);
    expect(r.spine().x).toBeGreaterThan(0.05);
    media.matches = true;
    r.step(8);
    expect(r.spine().x).toBeCloseTo(0);
    r.actor.dispose();
  });

  it('leaves other actors on their original clips', async () => {
    const npc = await runner(false);
    for (let i = 0; i < 30; i++) npc.step(8, i / 16);
    expect(npc.spine().x).toBeCloseTo(0);
    expect(npc.spine().z).toBeCloseTo(0);
    npc.actor.dispose();
  });
});
