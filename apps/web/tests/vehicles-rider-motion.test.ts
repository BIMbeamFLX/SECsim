import { Bone, Group, type Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { KICK, SCOOTER } from '../src/vehicles/config';
import type { ScooterState } from '../src/vehicles/dynamics';
import { createKickModel } from '../src/vehicles/kick';
import { SCOOTER_NODES } from '../src/vehicles/model';
import { createRiderRig } from '../src/vehicles/rider';
import { createRiderMotion } from '../src/vehicles/riderMotion';

const rest: ScooterState = { x: 0, y: 0, z: 0, heading: 0, speed: 0, steer: 0, pitch: 0, lean: 0 };
const dt = 1 / 60;

describe('rider weight transfer', () => {
  it('leads turns with the head and banks less than the handlebars', () => {
    function curve(side: number) {
      const driver = createRiderMotion();
      const state = { ...rest, speed: 9, steer: side * 0.07, lean: side * 0.3 };
      return driver.update(0.1, state, true, false, side * 0.18);
    }
    const right = curve(1);
    const left = curve(-1);
    expect(right.hipX).toBeLessThan(0);
    expect(right.headYaw).toBeLessThan(right.spineYaw);
    expect(right.headRoll).toBeLessThan(0);
    expect(right.headYaw).toBeCloseTo(-left.headYaw);
    expect(right.hipX).toBeCloseTo(-left.hipX);
    expect(right.spinePitch).toBeCloseTo(left.spinePitch);
  });

  it('bends the knees on braking, braces for a kerb and resets on a new ride', () => {
    const motion = createRiderMotion();
    const coast = { ...motion.update(dt, { ...rest, speed: 5 }, true, false, 0) };
    const brake = { ...motion.update(0.1, { ...rest, speed: 4.4 }, true, false, 0) };
    expect(brake.hipZ).toBeLessThan(coast.hipZ);
    expect(brake.hipY).toBeLessThan(coast.hipY);
    const bump = motion.update(0.1, { ...rest, speed: 4.4, y: 0.3 }, true, false, 0);
    expect(bump.hipY).toBeLessThan(brake.hipY);
    motion.reset();
    expect(motion.update(dt, { ...rest, speed: 5 }, true, false, 0)).toEqual(coast);
    const drive = motion.update(0.1, { ...rest, speed: 5.3 }, true, false, 0);
    expect(drive.spinePitch).toBeGreaterThan(coast.spinePitch + 0.04);
  });

  it('tucks in flight and absorbs the landing independently of frame rate', () => {
    function jump(fps: number) {
      const motion = createRiderMotion();
      const state = { ...rest, speed: 12 };
      const standing = motion.update(0, state, false, false, 0).spinePitch;
      for (let i = 1; i < fps; i++) motion.update(1 / fps, state, false, true, 0);
      expect(motion.update(1 / fps, state, false, true, 0).spinePitch).toBeGreaterThan(standing + 0.1);
      return motion.update(1 / fps, state, false, false, 0).hipY;
    }
    expect(jump(30)).toBeCloseTo(jump(144), 5);
    expect(jump(60)).toBeLessThan(-0.01);
  });

  it('keeps wrists on turning grips and both ankles on deck, then releases the bones', () => {
    const model = createKickModel();
    const scooter = model.instantiate();
    scooter.position.set(2, 4, -3);
    scooter.rotation.set(0.2, 0.7, 0.22, 'YXZ');
    const node = (name: string) => scooter.getObjectByName(name)!;
    const figure = new Group();
    node(SCOOTER_NODES.seat).add(figure);
    const bone = (parent: Object3D, name: string, x: number, y: number, z: number) => {
      const joint = new Bone();
      joint.name = name;
      joint.position.set(x, y, z);
      parent.add(joint);
      return joint;
    };
    const spine = bone(figure, 'spine', 0, 1, 0);
    const head = bone(spine, 'head', 0, 0.51, 0);
    const contacts: [Bone, string, number, number][] = [];
    for (const side of ['Left', 'Right'] as const) {
      const sign = side === 'Left' ? 1 : -1;
      const arm = bone(spine, side + 'Arm', sign * 0.17, 0.31, 0);
      const elbow = bone(arm, side + 'ForeArm', sign * 0.08, -0.27, 0.04);
      const hand = bone(elbow, side + 'Hand', 0, -0.22, 0.18);
      const leg = bone(figure, side + 'UpLeg', sign * 0.1, 0.84, 0);
      const knee = bone(leg, side + 'Leg', 0, -0.37, 0.02);
      const foot = bone(knee, side + 'Foot', 0, -0.37, -0.02);
      contacts.push([hand, SCOOTER_NODES[`grip${side}`], SCOOTER.rider.wristAboveGripM,
        SCOOTER.rider.wristBehindGripM], [foot, SCOOTER_NODES[`foot${side}`], SCOOTER.rider.ankleHeightM, 0]);
    }
    const rig = createRiderRig(figure);
    const driver = createRiderMotion();
    for (const angle of [-0.24, 0.24, 0]) {
      node(SCOOTER_NODES.steer).rotation.y = -angle;
      const pose = driver.update(0.1, { ...rest, steer: angle, speed: 3 }, true, false, angle);
      figure.rotation.x = KICK.stance.leanRad;
      figure.position.set(pose.hipX, pose.hipY, pose.hipZ);
      rig.apply(scooter, pose);
      for (const [joint, anchor, up, back] of contacts) {
        const goal = node(anchor).localToWorld(new Vector3(0, up, -back));
        expect(joint.getWorldPosition(new Vector3()).distanceTo(goal)).toBeLessThan(0.001);
      }
      expect(spine.quaternion.w).toBeLessThan(1);
      rig.restore();
      expect(spine.quaternion.w).toBe(1);
      expect(head.quaternion.w).toBe(1);
      for (const [joint] of contacts) expect(joint.quaternion.w).toBe(1);
    }
    model.dispose();
  });
});
