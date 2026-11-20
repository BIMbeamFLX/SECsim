import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createTrailerModel, TRAILER_BED, TRAILER_NODES } from '../src/cinematic/assets/trailer';
import {
  createTrailerFollower,
  followHitch,
  hitchPoint,
  straightBehind,
  TRAILER,
  type TowPose,
  type TrailerState,
} from '../src/vehicles/trailer';

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function drawbar(state: TrailerState, tow: TowPose): number {
  const hitch = hitchPoint(tow);
  return Math.hypot(hitch.x - state.x, hitch.z - state.z);
}

describe('trailer kinematics', () => {
  it('starts straight behind the hitch', () => {
    const tow: TowPose = { x: 10, y: 0, z: -4, heading: 0.7 };
    const state = straightBehind(tow);
    expect(state.yaw).toBeCloseTo(0.7, 9);
    expect(drawbar(state, tow)).toBeCloseTo(TRAILER.drawbarM, 9);
    const hitch = hitchPoint(tow);
    expect(Math.hypot(hitch.x - tow.x, hitch.z - tow.z)).toBeCloseTo(TRAILER.hitchBackM, 9);
  });

  it('keeps the drawbar length and never folds past the limit in a tight circle', () => {
    let tow: TowPose = { x: 0, y: 0, z: 0, heading: 0 };
    let state = straightBehind(tow);
    for (let i = 0; i < 2000; i += 1) {
      tow = { ...tow, heading: tow.heading + 0.08 };
      tow.x += Math.sin(tow.heading) * 0.1;
      tow.z += Math.cos(tow.heading) * 0.1;
      state = followHitch(state, tow);
      expect(drawbar(state, tow)).toBeCloseTo(TRAILER.drawbarM, 6);
      expect(Math.abs(wrap(state.yaw - tow.heading))).toBeLessThanOrEqual(
        TRAILER.maxAngleRad + 1e-9,
      );
    }
  });

  it('lines up again after a turn when driving straight', () => {
    let tow: TowPose = { x: 0, y: 0, z: 0, heading: 0 };
    let state = straightBehind(tow);
    for (let i = 0; i < 40; i += 1) {
      tow = { ...tow, heading: tow.heading + 0.04 };
      tow.x += Math.sin(tow.heading) * 0.2;
      tow.z += Math.cos(tow.heading) * 0.2;
      state = followHitch(state, tow);
    }
    expect(Math.abs(wrap(state.yaw - tow.heading))).toBeGreaterThan(0.1);
    for (let i = 0; i < 200; i += 1) {
      const x = tow.x + Math.sin(tow.heading) * 0.2;
      tow = { ...tow, x, z: tow.z + Math.cos(tow.heading) * 0.2 };
      state = followHitch(state, tow);
    }
    expect(Math.abs(wrap(state.yaw - tow.heading))).toBeLessThan(0.01);
  });

  it('poses the object on the ground, pitches the drawbar and spins the wheels', () => {
    const object = new Object3D();
    const wheel = new Object3D();
    const follower = createTrailerFollower(object, (x) => x * 0.05, { wheels: [wheel] });
    const tow: TowPose = { x: 0, y: 0, z: 0, heading: Math.PI / 2 };
    follower.place(tow);
    expect(object.position.y).toBeCloseTo(follower.state.x * 0.05, 9);
    expect(object.rotation.x).not.toBe(0);
    follower.update({ ...tow, x: 1 });
    expect(wheel.rotation.x).toBeCloseTo(1 / TRAILER.wheelRadiusM, 6);
    const flat = createTrailerFollower(new Object3D(), () => 0);
    flat.place({ x: 0, y: 5, z: 0, heading: 0 });
    expect(Math.abs(flat.object.rotation.x)).toBeCloseTo(TRAILER.maxPitchRad, 9);
  });
});

describe('trailer model', () => {
  it('puts the hitch where the kinematics expect it and exposes its nodes', () => {
    const model = createTrailerModel({ labels: false });
    const hitch = model.node(TRAILER_NODES.hitch).getWorldPosition(new Vector3());
    expect(hitch.z).toBeCloseTo(TRAILER.drawbarM, 9);
    expect(hitch.y).toBeCloseTo(TRAILER.hitchHeightM, 9);
    expect(model.wheels).toHaveLength(2);
    for (const name of Object.values(TRAILER_NODES)) expect(() => model.node(name)).not.toThrow();
    const seat = model.node(TRAILER_NODES.seat).getWorldPosition(new Vector3());
    expect(seat.y).toBeCloseTo(TRAILER_BED.floorY + TRAILER_BED.seatTopM, 9);
    const slot = model.node(TRAILER_NODES.suitcaseSlot).getWorldPosition(new Vector3());
    expect(Math.abs(slot.x)).toBeLessThan(TRAILER_BED.halfWidthM);
    expect(slot.z).toBeGreaterThan(TRAILER_BED.rearZ);
    model.dispose();
  });
});
