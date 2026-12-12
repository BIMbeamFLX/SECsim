import {
  AnimationClip,
  AnimationMixer,
  Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  QuaternionKeyframeTrack,
  Scene,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
  VectorKeyframeTrack,
} from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config';
import { NPC } from '../src/npc/data';
import type { NpcDef } from '../src/npc/logic';
import {
  applySeatBend,
  buildSeatPose,
  type SeatPoseOptions,
  type SeatTail,
} from '../src/npc/seatPose';
import {
  aheadOf,
  ankleOnBall,
  edgeShiftM,
  type LegMeasure,
  type Seat,
  SIT,
  seatSurfaceY,
  sitMode,
  solveLeg,
  solveSeat,
  splitLook,
  yawTo,
} from '../src/npc/sit';
import { createNpcSystem, type NpcSystem } from '../src/npc/system';
import { SEAT_TAILS } from '../src/npc/tails.data';
import type { PhysicsWorld } from '../src/physics/world';
import { type CharacterAvatar, createCharacterAvatar } from '../src/player/avatar';
import { findJoints, type JointKey } from '../src/player/avatar/joints';
import { wrapAngle } from '../src/player/avatar/locomotion';
import type { CharacterModel } from '../src/player/avatar/model';

/** Leg of the stub rig below: hip joint 0.90 m, knee 0.48 m, ankle 0.08 m, ball 0.02 m. */
const LEG: LegMeasure = {
  thighM: 0.42,
  shinM: 0.4,
  ankleM: 0.08,
  footM: Math.hypot(0.06, 0.12),
  ballM: 0.02,
};

/** Turn of the idle's middle spine joint at its end, radians. */
const IDLE_SPINE_RAD = 0.015;

/** Optional parts of the stub rig. */
interface StubParts {
  legs?: boolean;
  skin?: boolean;
  hands?: boolean;
  /** Hands as boxes 0.42 m long, their middle far from the wrist (as FLX600's hand skin). */
  paws?: boolean;
  cuffs?: boolean;
  skirt?: boolean;
  wrap?: boolean;
  thick?: boolean;
  idle?: boolean;
}

/** A vertex of a stub mesh: its standing place and its bones by name with their weights. */
interface StubVertex {
  at: number[];
  on: [string, number][];
}

/**
 * A standing humanoid rig in metres, origin at the feet, looking +z; +x is its left. With skin,
 * a skinned mesh of two triangles: a tail skinned to the left thigh, its root behind the pelvis
 * and its end hanging behind the knee (the fox's file does this), and a patch on the belly
 * skinned to the hips. With hands, a box per hand 4 to 18 cm below the wrist joint, its top
 * corners blended with the forearm (figure files skin the hand well beyond the wrist). With
 * cuffs, two vertices per hand skinned to it 12 cm up the arm and 9 cm behind the wrist (fur
 * or a sleeve, as FLX600's file has). With skirt, cloth 14 cm behind the hips skinned to the
 * thighs, down to above the knees. With wrap, a triangulated sheet outside each thigh, skinned
 * to it, from 2 cm ahead of the hip joint to 22 cm behind it (a skirt's side). With thick,
 * the back of each thigh 16 cm behind its bone. With idle, a two-key idle that moves the hips,
 * a thigh, the middle spine joint and an arm.
 */
function stubRig(parts: StubParts = {}): CharacterModel {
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
  const hips = bone('Hips', scene, 0, 0.95, 0);
  if (parts.legs !== false) {
    for (const [side, x] of [
      ['Left', 0.09],
      ['Right', -0.09],
    ] as const) {
      const thigh = bone(`${side}UpLeg`, hips, x, -0.05, 0);
      const shin = bone(`${side}Leg`, thigh, 0, -0.42, 0);
      const foot = bone(`${side}Foot`, shin, 0, -0.4, 0);
      bone(`${side}ToeBase`, foot, 0, -0.06, 0.12);
    }
  }
  const low = bone('Spine02', hips, 0, 0.1, 0);
  const middle = bone('Spine01', low, 0, 0.12, 0);
  const chest = bone('Spine', middle, 0, 0.12, 0);
  const neck = bone('neck', chest, 0, 0.15, 0);
  bone('Head', neck, 0, 0.1, 0);
  for (const [side, x] of [
    ['Left', 1],
    ['Right', -1],
  ] as const) {
    const shoulder = bone(`${side}Shoulder`, chest, x * 0.05, 0.12, 0);
    const upper = bone(`${side}Arm`, shoulder, x * 0.12, 0, 0);
    const fore = bone(`${side}ForeArm`, upper, 0, -0.28, 0);
    bone(`${side}Hand`, fore, 0, -0.25, 0);
  }
  const joints: Partial<Record<JointKey, Bone>> = {};
  for (const [key, name] of Object.entries(findJoints(bones.map((b) => b.name)))) {
    joints[key as JointKey] = bones.find((b) => b.name === name);
  }
  object.updateMatrixWorld(true);
  if (parts.skin) {
    const geometry = new BufferGeometry();
    const corners = [
      [0.05, 0.85, -0.2],
      [0.08, 0.5, -0.18],
      [0.02, 0.5, -0.18],
      [0.05, 1.0, 0.1],
      [0.1, 1.0, 0.1],
      [0.05, 0.9, 0.1],
    ];
    geometry.setAttribute('position', new Float32BufferAttribute(corners.flat(), 3));
    const back = corners.map(() => [0, 0, -1]);
    geometry.setAttribute('normal', new Float32BufferAttribute(back.flat(), 3));
    const thigh = bones.findIndex((b) => b.name === 'LeftUpLeg');
    const skin = [thigh, thigh, thigh, 0, 0, 0].map((k) => [k, 0, 0, 0]);
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(skin.flat(), 4));
    const weights = corners.map(() => [1, 0, 0, 0]);
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights.flat(), 4));
    geometry.setIndex([0, 1, 2, 3, 4, 5]);
    const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial());
    mesh.name = 'stub-skin';
    scene.add(mesh);
    object.updateMatrixWorld(true);
    mesh.bind(new Skeleton(bones));
  }
  const addSkin = (name: string, vertices: StubVertex[], triangles?: number[]): void => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(vertices.flatMap((v) => v.at), 3));
    if (triangles) geometry.setIndex(triangles);
    const four = (values: number[]): number[] => [...values, 0, 0, 0, 0].slice(0, 4);
    const index = (name: string): number => bones.findIndex((b) => b.name === name);
    const skin = vertices.flatMap((v) => four(v.on.map(([bone]) => index(bone))));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(skin, 4));
    const weights = vertices.flatMap((v) => four(v.on.map(([, weight]) => weight)));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
    const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial());
    mesh.name = name;
    scene.add(mesh);
    object.updateMatrixWorld(true);
    mesh.bind(new Skeleton(bones));
  };
  const sides = [
    ['Left', 1],
    ['Right', -1],
  ] as const;
  if (parts.hands) {
    const boxes = sides.flatMap(([side, x]) =>
      [0.84, 0.7].flatMap((y) =>
        [-0.03, 0.03].flatMap((dx) =>
          [-0.03, 0.05].map(
            (z): StubVertex => ({
              at: [x * 0.17 + dx, y, z],
              on:
                y > 0.8
                  ? [
                      [`${side}Hand`, 0.7],
                      [`${side}ForeArm`, 0.3],
                    ]
                  : [[`${side}Hand`, 1]],
            }),
          ),
        ),
      ),
    );
    addSkin('stub-hands', boxes);
  }
  if (parts.paws) {
    const paws = sides.flatMap(([side, x]) =>
      [0.82, 0.4].flatMap((y) =>
        [-0.03, 0.03].flatMap((dx) =>
          [-0.03, 0.05].map(
            (z): StubVertex => ({ at: [x * 0.17 + dx, y, z], on: [[`${side}Hand`, 1]] }),
          ),
        ),
      ),
    );
    addSkin('stub-paws', paws);
  }
  if (parts.cuffs) {
    const cuffs = sides.flatMap(([side, x]) =>
      [-0.02, 0.02].map(
        (dx): StubVertex => ({ at: [x * 0.17 + dx, 1.0, -0.09], on: [[`${side}Hand`, 1]] }),
      ),
    );
    addSkin('stub-cuffs', cuffs);
  }
  if (parts.wrap) {
    const rows = [0.9, 0.78, 0.66, 0.54];
    const depths = [0.02, -0.04, -0.1, -0.16, -0.22];
    const sheet = sides.flatMap(([side, x]) =>
      rows.flatMap((y) =>
        depths.map((z): StubVertex => ({ at: [x * 0.2, y, z], on: [[`${side}UpLeg`, 1]] })),
      ),
    );
    const vertex = (s: number, r: number, c: number): number =>
      (s * rows.length + r) * depths.length + c;
    const triangles = [0, 1].flatMap((s) =>
      rows.slice(1).flatMap((_, r) =>
        depths.slice(1).flatMap((_, c) => [
          ...[vertex(s, r, c), vertex(s, r + 1, c), vertex(s, r, c + 1)],
          ...[vertex(s, r + 1, c), vertex(s, r + 1, c + 1), vertex(s, r, c + 1)],
        ]),
      ),
    );
    addSkin('stub-wrap', sheet, triangles);
  }
  if (parts.skirt) {
    const cloth = sides.flatMap(([side, x]) =>
      [0.92, 0.8, 0.68, 0.56].flatMap((y) =>
        [0.05, 0.13].map(
          (dx): StubVertex => ({ at: [x * dx, y, -0.14], on: [[`${side}UpLeg`, 1]] }),
        ),
      ),
    );
    addSkin('stub-skirt', cloth);
  }
  if (parts.thick) {
    const backs = sides.flatMap(([side, x]) =>
      [0.85, 0.75, 0.65].map(
        (y): StubVertex => ({ at: [x * 0.09, y, -0.16], on: [[`${side}UpLeg`, 1]] }),
      ),
    );
    addSkin('stub-thighs', backs);
  }
  const clips: AnimationClip[] = [];
  if (parts.idle) {
    const still = [0, 0, 0, 1];
    const turn = (x: number, y: number, z: number, angle: number): number[] => [
      ...still,
      ...new Quaternion().setFromAxisAngle(new Vector3(x, y, z), angle).toArray(),
    ];
    clips.push(
      new AnimationClip('idle', 1, [
        new VectorKeyframeTrack('Hips.position', [0, 1], [0, 0.95, 0, 0, 0.97, 0.02]),
        new QuaternionKeyframeTrack('Hips.quaternion', [0, 1], turn(0, 1, 0, 0.05)),
        new QuaternionKeyframeTrack('LeftUpLeg.quaternion', [0, 1], turn(1, 0, 0, 0.2)),
        new QuaternionKeyframeTrack('Spine01.quaternion', [0, 1], turn(1, 0, 0, IDLE_SPINE_RAD)),
        new QuaternionKeyframeTrack('LeftArm.quaternion', [0, 1], turn(0, 0, 1, 0.4)),
      ]),
    );
  }
  return {
    object,
    scene,
    clips,
    joints,
    bones,
    sourceHeight: 1.75,
    sourceYawRad: 0,
    dispose(): void {
      object.removeFromParent();
    },
  };
}

/** Where a bone of the model sits in its frame (origin at the feet, +z forward). */
function at(model: CharacterModel, name: string): Vector3 {
  const bone = model.bones.find((item) => item.name === name);
  if (!bone) throw new Error(`no bone ${name}`);
  model.object.updateMatrixWorld(true);
  return model.object.worldToLocal(bone.getWorldPosition(new Vector3()));
}

/** Pose the model with the clip at time 0, as the animator would. */
function posed(model: CharacterModel, options: SeatPoseOptions): ReturnType<typeof buildSeatPose> {
  const pose = buildSeatPose(model, options);
  const mixer = new AnimationMixer(model.object);
  mixer.clipAction(pose.clip).play();
  mixer.update(0);
  model.object.updateMatrixWorld(true);
  return pose;
}

const SEAT_OPTIONS: SeatPoseOptions = { seatY: 0.45, edgeM: 0.17, heightM: 1.75 };

/** The stub rig's tail lies behind the fox's depth. */
const TAIL: SeatTail = SEAT_TAILS.franchovy ?? { behindM: Number.NaN };

/** A seat deeper than the stub's tail hangs behind the pelvis: only a lift clears it. */
const DEEP: SeatPoseOptions = { ...SEAT_OPTIONS, edgeM: 0.3 };

/** A skinned mesh of a stub rig: the tail and belly ('stub-skin') or another part. */
function skinOf(
  object: { getObjectByName(name: string): unknown },
  name = 'stub-skin',
): SkinnedMesh {
  const mesh = object.getObjectByName(name);
  if (!(mesh instanceof SkinnedMesh)) throw new Error(`no ${name}`);
  return mesh;
}

/** Angle of the turn from a to b, radians; exact for tiny angles too, unlike angleTo. */
function turnBetween(a: Quaternion, b: Quaternion): number {
  const turn = a.clone().invert().multiply(b);
  return 2 * Math.atan2(Math.hypot(turn.x, turn.y, turn.z), Math.abs(turn.w));
}

/** Where the current pose puts every vertex of a stub mesh, in the frame of `frame`. */
function skinnedAll(mesh: SkinnedMesh, frame: Group | null = null): Vector3[] {
  const count = mesh.geometry.getAttribute('position').count;
  return Array.from({ length: count }, (_, i) => skinnedAt(mesh, i, frame));
}

/** Lowest point and middle of the stub's hand boxes, left then right. */
function handBoxes(mesh: SkinnedMesh, frame: Group): { lowest: number; middle: Vector3 }[] {
  const points = skinnedAll(mesh, frame);
  return [points.slice(0, 8), points.slice(8)].map((box) => ({
    lowest: Math.min(...box.map((point) => point.y)),
    middle: box.reduce((sum, point) => sum.add(point), new Vector3()).divideScalar(box.length),
  }));
}

/** Where the current pose puts vertex i of the stub skin, in the frame of `frame`. */
function skinnedAt(mesh: SkinnedMesh, i: number, frame: Group | null = null): Vector3 {
  mesh.updateMatrixWorld(true);
  const point = mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
  return frame ? frame.worldToLocal(point) : point;
}

/** Whether a point of the model frame is clear of the seat (or behind it) and the floor. */
const clearOfSeat = (point: Vector3, seat: SeatPoseOptions = SEAT_OPTIONS): boolean =>
  (point.y >= seat.seatY || point.z <= -seat.edgeM) && point.y >= 0;

describe('seat math', () => {
  it('lets rigs with legs sit, short bodies perch, floating bodies hover, the rest stand', () => {
    expect(sitMode({ heightM: 1.8 }, true)).toBe('sit');
    expect(sitMode({ heightM: 0.48 }, null)).toBe('perch');
    expect(sitMode({ heightM: 0.8, hoverM: 0.7 }, true)).toBe('hover');
    expect(sitMode({ heightM: 1.8 }, false)).toBe('stand');
    // While the rig loads nobody knows its legs: stand until it is there.
    expect(sitMode({ heightM: 1.8 }, null)).toBe('stand');
  });

  it("puts a seat's surface over the higher ground it is built on", () => {
    const ground = (x: number, z: number): number => 10 + 0.1 * x - 0.2 * z;
    const seat: Seat = {
      id: 's',
      x: 0,
      z: 0,
      surface: { aboveM: 0.47, over: [{ x: -2, z: 0 }, { x: 2, z: 0 }] },
      edgeM: 0.17,
      yaw: 0,
      look: { x: 0, z: 5 },
      stand: { x: 0, z: -0.6 },
    };
    expect(seatSurfaceY(seat, ground)).toBeCloseTo(10.2 + 0.47, 9);
    expect(seatSurfaceY({ ...seat, surface: { aboveM: 0.4, over: [] } }, ground)).toBeCloseTo(
      10.4,
      9,
    );
  });

  it('measures yaw like the NPCs: 0 looks +z, PI / 2 looks +x', () => {
    const from = { x: 1, z: 2 };
    expect(yawTo(from, { x: 1, z: 5 })).toBeCloseTo(0, 9);
    expect(yawTo(from, { x: 4, z: 2 })).toBeCloseTo(Math.PI / 2, 9);
    const ahead = aheadOf(from, 0.7, 2);
    expect(yawTo(from, ahead)).toBeCloseTo(0.7, 9);
    expect(Math.hypot(ahead.x - from.x, ahead.z - from.z)).toBeCloseTo(2, 9);
    expect(aheadOf(from, 0, 0, 0.5)).toEqual({ x: 1.5, z: 2 });
  });

  it('splits a look between trunk and head within natural limits, the short way round', () => {
    const small = splitLook(0, 0.4);
    expect(small.trunkRad).toBeCloseTo(0.4 * SIT.look.trunkShare, 9);
    expect(small.trunkRad + small.headRad).toBeCloseTo(0.4, 9);
    const wide = splitLook(0, -2.8);
    expect(wide.trunkRad).toBeCloseTo(-SIT.look.trunkMaxRad, 9);
    expect(wide.headRad).toBeCloseTo(-SIT.look.headMaxRad, 9);
    // From 3.0 to -3.0 is 0.28 rad on, not 6 rad back.
    const across = splitLook(3, -3);
    expect(across.trunkRad + across.headRad).toBeCloseTo(2 * Math.PI - 6, 9);
  });

  it('keeps the thigh level and the foot flat when the seat fits the leg', () => {
    const fit = solveLeg(LEG.shinM + LEG.ankleM, LEG);
    expect(fit).toMatchObject({ thighRad: 0, shinRad: 0, toeRad: 0, grounded: true });
    expect(fit.ankle.up).toBeCloseTo(LEG.ankleM, 9);
    expect(fit.knee.forward).toBeCloseTo(LEG.thighM, 9);
  });

  it('leans the shin, then raises the knee on a low seat; the foot stays on the floor', () => {
    const lean = solveLeg(0.45, LEG);
    expect(lean.thighRad).toBe(0);
    expect(lean.shinRad).toBeGreaterThan(0);
    expect(lean.shinRad).toBeLessThanOrEqual(SIT.leg.shinLeanMaxRad);
    expect(lean.ankle.up).toBeCloseTo(LEG.ankleM, 9);
    const low = solveLeg(0.3, LEG);
    expect(low.thighRad).toBeLessThan(0);
    expect(low.thighRad).toBeGreaterThanOrEqual(-SIT.leg.thighRiseMaxRad);
    expect(low.ankle.up).toBeCloseTo(LEG.ankleM, 9);
    expect(low.grounded).toBe(true);
  });

  it('drops the thigh, then points the toes on a high seat, and lets the feet hang beyond', () => {
    const high = solveLeg(0.6, LEG);
    expect(high.thighRad).toBeGreaterThan(0);
    expect(high.thighRad).toBeLessThanOrEqual(SIT.leg.thighDropMaxRad);
    expect(high.ankle.up).toBeCloseTo(LEG.ankleM, 9);
    const higher = solveLeg(0.72, LEG);
    expect(higher.thighRad).toBeCloseTo(SIT.leg.thighDropMaxRad, 9);
    expect(higher.toeRad).toBeGreaterThan(0);
    expect(higher.toeRad).toBeLessThanOrEqual(SIT.leg.toePointMaxRad);
    // The ball of the foot is on the floor: the pointed foot holds the ankle up.
    expect(higher.ankle.up).toBeCloseTo(ankleOnBall(LEG, higher.toeRad), 9);
    expect(higher.grounded).toBe(true);
    const hanging = solveLeg(1.2, LEG);
    expect(hanging.grounded).toBe(false);
    expect(hanging.toeRad).toBeCloseTo(SIT.leg.toePointMaxRad, 9);
  });

  it('moves the pelvis towards the front edge only as far as dropping thighs need', () => {
    expect(edgeShiftM(0, 0.17)).toBe(0);
    const some = edgeShiftM(0.1, 0.17);
    expect(some).toBeGreaterThan(0);
    expect(edgeShiftM(0.15, 0.17)).toBeGreaterThan(some);
    expect(edgeShiftM(1.4, 0.17)).toBeCloseTo(0.17 - SIT.edgeKeepM, 9);
    expect(edgeShiftM(0.4, 0.03)).toBe(0);
  });

  it('puts the hips on the seat surface and each foot on the floor beneath it', () => {
    const floorAt = (_x: number, z: number): number => 0.15 * z;
    const legs = [
      { x: 0.09, z: 0, leg: LEG },
      { x: -0.09, z: 0, leg: LEG },
    ];
    const solved = solveSeat({ seatY: 0.45, edgeM: 0.17, liftM: 0.1, legs, floorAt });
    expect(solved.hipY).toBeCloseTo(0.55, 9);
    for (const { solution, floorY, slopeRad } of solved.legs) {
      const footZ = solved.shiftM + solution.ankle.forward;
      expect(floorY).toBeCloseTo(floorAt(0, footZ), 3);
      expect(solution.ankle.up).toBeCloseTo(LEG.ankleM, 9);
      expect(slopeRad).toBeCloseTo(Math.atan(0.15), 9);
      expect(solution.grounded).toBe(true);
    }
    // A high seat drops the thighs and moves the pelvis forward, never off the seat.
    const high = solveSeat({ seatY: 0.62, edgeM: 0.17, liftM: 0.1, legs, floorAt: () => 0 });
    expect(high.shiftM).toBeGreaterThan(0);
    expect(high.shiftM).toBeLessThanOrEqual(0.17 - SIT.edgeKeepM + 1e-9);
  });
});

describe('buildSeatPose', () => {
  it('seats the rig: hip joints on the surface, thighs on the seat, ankles on the floor', () => {
    const model = stubRig();
    const standing = model.bones.map((bone) => bone.quaternion.toArray().join());
    const pose = posed(model, SEAT_OPTIONS);
    expect(pose.seated).toBe(true);
    expect(pose.grounded).toBe(true);
    // The pose is built aside: the bones are as they were until the clip plays.
    const lift = SIT.hipLiftShare * LEG.thighM;
    for (const side of ['Left', 'Right']) {
      const hip = at(model, `${side}UpLeg`);
      const knee = at(model, `${side}Leg`);
      const ankle = at(model, `${side}Foot`);
      expect(hip.y).toBeCloseTo(SEAT_OPTIONS.seatY + lift, 2);
      expect(hip.z).toBeLessThanOrEqual(SEAT_OPTIONS.edgeM - SIT.edgeKeepM + 1e-6);
      expect(knee.z).toBeGreaterThan(hip.z + 0.3);
      expect(knee.y).toBeLessThanOrEqual(hip.y + 1e-6);
      expect(knee.y).toBeGreaterThan(SEAT_OPTIONS.seatY);
      expect(ankle.y).toBeCloseTo(LEG.ankleM, 2);
      expect(ankle.z).toBeGreaterThan(SEAT_OPTIONS.edgeM);
    }
    expect(pose.topM).toBeLessThan(1.75 - 0.3);
    expect(pose.hipHeightM).toBeLessThan(0.7);
    expect(model.bones.map((bone) => bone.quaternion.toArray().join())).not.toEqual(standing);
  });

  it('puts the bones back after building', () => {
    const model = stubRig();
    const state = (): number[][] =>
      model.bones.map((bone) => [...bone.position.toArray(), ...bone.quaternion.toArray()]);
    const before = state();
    buildSeatPose(model, SEAT_OPTIONS);
    expect(state()).toEqual(before);
  });

  it('keeps the ball of the foot on the floor on a high seat', () => {
    const model = stubRig();
    const pose = posed(model, { ...SEAT_OPTIONS, seatY: 0.6 });
    expect(pose.grounded).toBe(true);
    expect(pose.shiftM).toBeGreaterThan(0);
    for (const side of ['Left', 'Right']) {
      expect(at(model, `${side}ToeBase`).y).toBeCloseTo(LEG.ballM, 2);
    }
  });

  it('stands the feet on a sloping floor', () => {
    const model = stubRig();
    const floorAt = (_x: number, z: number): number => 0.15 * z;
    posed(model, { ...SEAT_OPTIONS, seatY: 0.52, floorAt });
    for (const side of ['Left', 'Right']) {
      const ankle = at(model, `${side}Foot`);
      expect(ankle.y).toBeCloseTo(floorAt(ankle.x, ankle.z) + LEG.ankleM, 2);
    }
  });

  it('without hand vertices, puts the wrists on the near edge of a table ahead', () => {
    const model = stubRig();
    const table = { edgeM: 0.4, aboveM: 0.31 };
    posed(model, { ...SEAT_OPTIONS, table });
    for (const side of ['Left', 'Right']) {
      const hand = at(model, `${side}Hand`);
      expect(hand.y).toBeCloseTo(SEAT_OPTIONS.seatY + table.aboveM + SIT.hands.tableUpM, 2);
      expect(hand.z).toBeCloseTo(table.edgeM + SIT.hands.tableInM, 2);
    }
  });

  it("rests the hand's own vertices on a table: just above the top, in from the near edge", () => {
    const model = stubRig({ hands: true });
    const table = { edgeM: 0.4, aboveM: 0.31 };
    posed(model, { ...SEAT_OPTIONS, table });
    const top = SEAT_OPTIONS.seatY + table.aboveM;
    const boxes = handBoxes(skinOf(model.object, 'stub-hands'), model.object);
    boxes.forEach(({ lowest, middle }, i) => {
      // No hand vertex in the board; the lowest rests on it.
      expect(lowest).toBeGreaterThan(top);
      expect(lowest).toBeLessThan(top + SIT.hands.clearM + 0.005);
      expect(Math.abs(middle.x - (i === 0 ? 1 : -1) * SIT.hands.tableApartM)).toBeLessThan(0.01);
      expect(Math.abs(middle.z - (table.edgeM + SIT.hands.middleInM))).toBeLessThan(0.01);
    });
  });

  it('rests a long hand on the board too, though its middle swings with the forearm', () => {
    const model = stubRig({ paws: true });
    const table = { edgeM: 0.4, aboveM: 0.31 };
    posed(model, { ...SEAT_OPTIONS, table });
    const top = SEAT_OPTIONS.seatY + table.aboveM;
    const boxes = handBoxes(skinOf(model.object, 'stub-paws'), model.object);
    boxes.forEach(({ lowest, middle }, i) => {
      expect(lowest).toBeGreaterThan(top);
      expect(lowest).toBeLessThan(top + SIT.hands.clearM + 0.005);
      expect(Math.abs(middle.x - (i === 0 ? 1 : -1) * SIT.hands.tableApartM)).toBeLessThan(0.01);
      expect(Math.abs(middle.z - (table.edgeM + SIT.hands.middleInM))).toBeLessThan(0.01);
    });
  });

  it('rests the hand on the board even where fur skinned to it hangs lower off the board', () => {
    const model = stubRig({ hands: true, cuffs: true });
    const table = { edgeM: 0.4, aboveM: 0.31 };
    posed(model, { ...SEAT_OPTIONS, table });
    const top = SEAT_OPTIONS.seatY + table.aboveM;
    const cuffs = skinnedAll(skinOf(model.object, 'stub-cuffs'), model.object);
    const boxes = handBoxes(skinOf(model.object, 'stub-hands'), model.object);
    boxes.forEach(({ lowest }, i) => {
      for (const cuff of cuffs.slice(i * 2, i * 2 + 2)) {
        expect(cuff.z).toBeLessThan(table.edgeM);
        expect(cuff.y).toBeLessThan(lowest);
      }
      expect(lowest).toBeGreaterThan(top);
      expect(lowest).toBeLessThan(top + SIT.hands.clearM + 0.005);
    });
  });

  it('turns the trunk towards the look target', () => {
    const model = stubRig();
    posed(model, { ...SEAT_OPTIONS, trunkRad: 0.35 });
    const left = at(model, 'LeftArm');
    const right = at(model, 'RightArm');
    // Turned towards +x: the shoulder line rotates, the left shoulder moves back.
    expect(left.z).toBeLessThan(right.z);
  });

  it('would swing a tail skinned to a thigh through the seat', () => {
    const model = stubRig({ skin: true });
    const pose = posed(model, SEAT_OPTIONS);
    expect(pose.bends).toEqual([]);
    const mesh = skinOf(model.object);
    expect([1, 2].some((i) => !clearOfSeat(skinnedAt(mesh, i, model.object)))).toBe(true);
  });

  it('carries such a tail with the pelvis and lifts it back over the seat', () => {
    const model = stubRig({ skin: true });
    const mesh = skinOf(model.object);
    const root = skinnedAt(mesh, 0, model.object);
    const hips = at(model, 'Hips');
    const standing = [...(mesh.geometry.getAttribute('position').array as Float32Array)];
    const pose = posed(model, { ...DEEP, tail: TAIL });
    expect(pose.bends).toHaveLength(1);
    expect([...pose.bends[0].indices]).toEqual([0, 1, 2]);
    expect(clearOfSeat(skinnedAt(mesh, 1, model.object), DEEP)).toBe(false);
    const undo = applySeatBend(pose.bends[0]);
    for (const i of [0, 1, 2]) {
      expect(clearOfSeat(skinnedAt(mesh, i, model.object), DEEP)).toBe(true);
    }
    // The root turns about itself: it only goes where the pelvis takes it.
    const carried = root.clone().add(at(model, 'Hips').sub(hips));
    expect(skinnedAt(mesh, 0, model.object).distanceTo(carried)).toBeLessThan(1e-5);
    // A rigid turn: the normals keep their angle to the tail.
    const thigh = mesh.skeleton.bones.findIndex((b) => b.name === 'LeftUpLeg');
    const skin = new Matrix4().multiplyMatrices(
      mesh.skeleton.bones[thigh].matrixWorld,
      mesh.skeleton.boneInverses[thigh],
    );
    const normal = new Vector3()
      .fromBufferAttribute(mesh.geometry.getAttribute('normal'), 1)
      .transformDirection(skin);
    const along = skinnedAt(mesh, 1, model.object).sub(skinnedAt(mesh, 0, model.object));
    const standingDot = -new Vector3(0.03, -0.35, 0.02).normalize().z;
    expect(normal.dot(along.normalize())).toBeCloseTo(standingDot, 5);
    // The belly is not part of the tail; undoing puts every vertex back.
    applySeatBend(undo);
    expect([...(mesh.geometry.getAttribute('position').array as Float32Array)]).toEqual(standing);
  });

  it('drapes cloth skinned to the thighs out of the seat, on a turned seat too', () => {
    const bare = stubRig({ skirt: true });
    posed(bare, SEAT_OPTIONS);
    const swung = skinnedAll(skinOf(bare.object, 'stub-skirt'), bare.object);
    expect(swung.some((point) => !clearOfSeat(point))).toBe(true);
    // Just behind the drape depth the skirt still turns with the thighs; a band further behind
    // it, it moves with the pelvis and falls back behind the back edge.
    const turned: SeatTail = { behindM: -0.12, drape: true };
    const carried: SeatTail = { behindM: -0.14 + SIT.tail.bandM, drape: true };
    for (const cloth of [turned, carried]) {
      for (const seatRad of [0, 0.3, -0.3]) {
        const options = { ...SEAT_OPTIONS, seatRad, tail: cloth };
        const model = stubRig({ skirt: true });
        const mesh = skinOf(model.object, 'stub-skirt');
        const pose = posed(model, options);
        expect(pose.bends.map((bend) => bend.mesh)).toEqual([mesh]);
        for (const bend of pose.bends) applySeatBend(bend);
        const front = new Vector3(Math.sin(seatRad), 0, Math.cos(seatRad));
        for (const point of skinnedAll(mesh, model.object)) {
          const depth = point.dot(front);
          // Not in or under the seat: above its surface or off its edges (carried: behind its
          // back edge), above the floor.
          const off = cloth === carried ? -depth : Math.abs(depth);
          expect(point.y >= options.seatY || off >= options.edgeM).toBe(true);
          expect(point.y).toBeGreaterThan(0);
          // No further back than the edge needs: it hangs in the gap to a table behind.
          expect(depth).toBeGreaterThan(-options.edgeM - SIT.tail.clearM - 1e-6);
        }
      }
    }
  });

  it('blends cloth that crosses the drape depth instead of tearing it there', () => {
    const cloth: SeatTail = { behindM: -0.12, drape: true };
    for (const seatRad of [0, 0.3]) {
      const options = { ...SEAT_OPTIONS, seatRad, tail: cloth };
      const model = stubRig({ wrap: true });
      const mesh = skinOf(model.object, 'stub-wrap');
      const standing = skinnedAll(mesh, model.object);
      const pose = posed(model, options);
      for (const bend of pose.bends) applySeatBend(bend);
      const seated = skinnedAll(mesh, model.object);
      const index = mesh.geometry.getIndex()?.array ?? [];
      const longest = (points: Vector3[], t: number): number =>
        Math.max(
          ...[0, 1, 2].map((k) =>
            points[index[t + k]].distanceTo(points[index[t + ((k + 1) % 3)]]),
          ),
        );
      for (let t = 0; t < index.length; t += 3) {
        expect(longest(seated, t)).toBeLessThan(3 * longest(standing, t));
      }
      const front = new Vector3(Math.sin(seatRad), 0, Math.cos(seatRad));
      for (const point of seated) {
        expect(point.y >= options.seatY || Math.abs(point.dot(front)) >= options.edgeM).toBe(true);
      }
    }
  });

  it('raises the pelvis where thick thighs would sink through the seat', () => {
    const lift = SIT.hipLiftShare * LEG.thighM;
    const model = stubRig({ thick: true });
    posed(model, SEAT_OPTIONS);
    const backs = skinnedAll(skinOf(model.object, 'stub-thighs'), model.object);
    const over = backs.filter((point) => Math.abs(point.z) < SEAT_OPTIONS.edgeM);
    expect(over.length).toBeGreaterThan(0);
    const sinkM = SEAT_OPTIONS.seatY - Math.min(...over.map((point) => point.y));
    expect(sinkM).toBeLessThan(SIT.thighSinkM + 0.004);
    expect(at(model, 'LeftUpLeg').y).toBeGreaterThan(SEAT_OPTIONS.seatY + lift + 0.01);
    // Thin thighs keep the lift.
    const thin = stubRig();
    posed(thin, SEAT_OPTIONS);
    expect(at(thin, 'LeftUpLeg').y).toBeCloseTo(SEAT_OPTIONS.seatY + lift, 2);
  });

  it('bends nothing without a tail behind the given depth', () => {
    const model = stubRig({ skin: true });
    expect(buildSeatPose(model, { ...SEAT_OPTIONS, tail: { behindM: -0.5 } }).bends).toEqual([]);
    expect(buildSeatPose(stubRig(), { ...SEAT_OPTIONS, tail: TAIL }).bends).toEqual([]);
  });

  it('cannot seat a rig without legs: the clip holds the standing pose', () => {
    const model = stubRig({ legs: false });
    const head = at(model, 'Head').y;
    const pose = posed(model, SEAT_OPTIONS);
    expect(pose.seated).toBe(false);
    expect(pose.legs).toEqual([]);
    expect(at(model, 'Head').y).toBeCloseTo(head, 6);
  });
});

describe('CharacterAvatar.sit', () => {
  it('holds the seated pose once loaded and stands up with sit(null)', async () => {
    const load = async (): Promise<CharacterModel> => stubRig();
    const avatar = createCharacterAvatar({ name: 'sitter', url: 's.glb', load });
    expect(avatar.sit(SEAT_OPTIONS)).toBeNull();
    expect(await avatar.ready).toBe(true);
    const pose = avatar.sit(SEAT_OPTIONS);
    expect(pose?.seated).toBe(true);
    avatar.tick(0.016);
    expect(avatar.info()).toMatchObject({ stance: 'sit', clip: 'seat' });
    expect(avatar.sit(null)).toBeNull();
    avatar.tick(0.016);
    expect(avatar.info()).toMatchObject({ stance: 'stand', clip: 'idle' });
    avatar.dispose();
  });

  it('writes a lifted tail into the geometry while seated and puts it back standing', async () => {
    const model = stubRig({ skin: true });
    const avatar = createCharacterAvatar({ name: 'tail', url: 't.glb', load: async () => model });
    await avatar.ready;
    const position = skinOf(model.object).geometry.getAttribute('position');
    const standing = [...(position.array as Float32Array)];
    avatar.sit({ ...SEAT_OPTIONS, tail: TAIL });
    const seated = [...(position.array as Float32Array)];
    expect(seated).not.toEqual(standing);
    expect(seated.slice(9)).toEqual(standing.slice(9));
    // Sitting again measures the standing tail, not the lifted one.
    avatar.sit({ ...SEAT_OPTIONS, tail: TAIL });
    expect([...(position.array as Float32Array)]).toEqual(seated);
    avatar.sit(null);
    expect([...(position.array as Float32Array)]).toEqual(standing);
    avatar.dispose();
  });

  it('plays the idle over the seat: hips, legs, arms hold, the trunk moves', async () => {
    const model = stubRig({ hands: true, idle: true });
    const avatar = createCharacterAvatar({ name: 'idler', url: 'i.glb', load: async () => model });
    await avatar.ready;
    const table = { edgeM: 0.4, aboveM: 0.31 };
    const pose = avatar.sit({ ...SEAT_OPTIONS, table });
    if (!pose) throw new Error('not seated');
    const held = (name: string): number[] =>
      Array.from(pose.clip.tracks.find((track) => track.name === name)?.values ?? []).slice(0, 4);
    const local = (name: string): Quaternion =>
      (model.object.getObjectByName(name) as Bone).quaternion.clone();
    // The breath turns the lowest spine joint; the middle one holds still in the seat clip.
    const spineTrack = pose.clip.tracks.find((track) => track.name === 'Spine01.quaternion');
    const spineKeys = Array.from(spineTrack?.values ?? []);
    expect(spineKeys.slice(8, 12)).toEqual(spineKeys.slice(0, 4));
    const seatSpine = new Quaternion().fromArray(spineKeys);
    const top = SEAT_OPTIONS.seatY + table.aboveM;
    let moved = 0;
    for (let step = 0; step < 12; step += 1) {
      avatar.tick(0.13);
      model.object.updateMatrixWorld(true);
      const hips = model.object.getObjectByName('Hips') as Bone;
      expect(hips.position.toArray()).toEqual(
        held('Hips.position')
          .slice(0, 3)
          .map((value) => expect.closeTo(value, 6)),
      );
      for (const name of ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftArm', 'LeftForeArm']) {
        const expected = new Quaternion().fromArray(held(`${name}.quaternion`));
        expect(turnBetween(local(name), expected)).toBeLessThan(1e-5);
      }
      // The trunk: the seat's value times the idle's own turn since its first frame.
      const delta = seatSpine.clone().invert().multiply(local('Spine01'));
      const angle = turnBetween(seatSpine, local('Spine01'));
      expect(angle).toBeLessThan(IDLE_SPINE_RAD + 1e-5);
      expect(Math.hypot(delta.y, delta.z)).toBeLessThan(1e-6);
      moved = Math.max(moved, angle);
      for (const [i, { lowest, middle }] of handBoxes(
        skinOf(model.object, 'stub-hands'),
        model.object,
      ).entries()) {
        expect(Math.abs(lowest - (top + SIT.hands.clearM))).toBeLessThan(0.01);
        expect(Math.abs(middle.x - (i === 0 ? 1 : -1) * SIT.hands.tableApartM)).toBeLessThan(0.01);
        expect(Math.abs(middle.z - (table.edgeM + SIT.hands.middleInM))).toBeLessThan(0.01);
      }
    }
    expect(moved).toBeGreaterThan(IDLE_SPINE_RAD / 4);
    avatar.dispose();
  });

  it('does not sit a rig without legs', async () => {
    const avatar = createCharacterAvatar({
      name: 'legless',
      url: 'l.glb',
      load: async () => stubRig({ legs: false }),
    });
    await avatar.ready;
    expect(avatar.sit(SEAT_OPTIONS)).toBeNull();
    expect(avatar.info().stance).toBe('stand');
    avatar.dispose();
  });
});

/** Ground of the NPC tests: falls 5 cm per metre towards +z. */
const ground = (_x: number, z: number): number => 10 - 0.05 * z;

const BENCH: Seat = {
  id: 'test-bench',
  x: 0,
  z: 0,
  surface: { aboveM: 0.45, over: [{ x: -1, z: 0 }, { x: 1, z: 0 }] },
  edgeM: 0.17,
  yaw: 0,
  // Far to the right and a little behind: more than trunk and head can turn.
  look: { x: 3, z: -1 },
  stand: { x: 0, z: -0.6 },
};

/** A stub collider that remembers its shape and place. */
interface ColliderStub {
  half: number;
  at: { x: number; y: number; z: number };
  enabled: boolean;
}

describe('NpcSystem.sit', () => {
  let npcs: NpcSystem;
  let scene: Scene;
  const figures = new Map<string, CharacterAvatar>();
  const heads = new Map<string, number>();
  const colliders: ColliderStub[] = [];
  let release: (model: CharacterModel) => void = () => {};

  const def = (id: string, extra: Partial<NpcDef> = {}): NpcDef => ({
    id,
    name: id,
    model: `${id}.glb`,
    x: 5,
    z: 5,
    facing: 0,
    lines: ['Hello.'],
    ...extra,
  });

  beforeEach(async () => {
    const element = {
      style: { cssText: '', display: '' },
      className: '',
      textContent: '',
      remove: () => {},
      getContext: () => null,
    };
    vi.stubGlobal('document', { createElement: () => element });
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
    // A roster id brings a name tag portrait; it never loads here.
    vi.stubGlobal('Image', class {});
    figures.clear();
    heads.clear();
    colliders.length = 0;
    const late = new Promise<CharacterModel>((resolve) => {
      release = resolve;
    });
    const physics = {
      rapier: {
        ColliderDesc: {
          capsule: (half: number) => ({
            half,
            at: { x: 0, y: 0, z: 0 },
            setTranslation(x: number, y: number, z: number) {
              this.at = { x, y, z };
              return this;
            },
          }),
        },
      },
      world: {
        createCollider(desc: { half: number; at: ColliderStub['at'] }) {
          const collider: ColliderStub & Record<string, unknown> = {
            half: desc.half,
            at: desc.at,
            enabled: true,
            setHalfHeight(half: number) {
              collider.half = half;
            },
            setTranslation(next: ColliderStub['at']) {
              collider.at = { ...next };
            },
            setEnabled(enabled: boolean) {
              collider.enabled = enabled;
            },
          };
          colliders.push(collider);
          return collider;
        },
        removeCollider: () => {},
      },
    } as unknown as PhysicsWorld;
    scene = new Scene();
    npcs = createNpcSystem({
      scene,
      physics,
      hudContainer: { append: () => {} } as unknown as HTMLElement,
      heightAt: ground,
      arrivalOf: () => null,
      nearestFree: (x, z) => ({ x, z }),
      defs: [
        def('test-sitter', { heightM: 1.75 }),
        def('test-legless', { heightM: 1.75 }),
        def('test-broken', { heightM: 1.75 }),
        def('test-crab', { heightM: 0.48 }),
        def('test-orb', { heightM: 0.8, hoverM: 0.7 }),
        def('test-late', { heightM: 1.75 }),
        def('franchovy', { heightM: 1.75 }),
        def('shadrach', { heightM: 1.75 }),
        def('test-idler', { heightM: 1.75 }),
      ],
      createFigure: (options) => {
        const load = async (): Promise<CharacterModel> => {
          if (options.name === 'test-broken') throw new Error('gone');
          if (options.name === 'test-late') return late;
          return stubRig({
            legs: options.name !== 'test-legless',
            skin: options.name === 'franchovy',
            skirt: options.name === 'shadrach',
            idle: options.name === 'test-idler',
          });
        };
        const figure = createCharacterAvatar({ ...options, storyActor: false, load });
        const setHeadYaw = figure.setHeadYaw.bind(figure);
        figure.setHeadYaw = (yaw: number): void => {
          heads.set(options.name, yaw);
          setHeadYaw(yaw);
        };
        figures.set(options.name, figure);
        return figure;
      },
    });
    await Promise.all(
      [...figures].filter(([name]) => name !== 'test-late').map(([, figure]) => figure.ready),
    );
  });

  afterEach(() => {
    npcs.dispose();
    vi.unstubAllGlobals();
  });

  const root = (id: string): Vector3 =>
    (scene.getObjectByName(`npc:${id}`) as Group).position.clone();
  const figureOf = (id: string): CharacterAvatar => figures.get(id) as CharacterAvatar;
  const worldOf = (id: string, bone: string): Vector3 => {
    const found = figureOf(id).object.getObjectByName(bone);
    if (!found) throw new Error(`no bone ${bone}`);
    scene.updateMatrixWorld(true);
    return found.getWorldPosition(new Vector3());
  };
  const far = { x: 100, z: 100 };

  const lane = {
    from: { x: 2, z: BENCH.stand.z },
    delayS: 0.25,
    speed: 1.4,
    trigger: BENCH.stand,
    rangeM: 4,
  };

  it('waits for the player, walks into the bench and only then enables seated collisions', () => {
    npcs.sit('test-sitter', BENCH, lane);
    npcs.setHidden('test-sitter', false);
    npcs.update(5, far);
    expect(npcs.list()[0]).toMatchObject({ ...lane.from, seat: BENCH.id });
    expect(colliders[0].enabled).toBe(false);
    npcs.update(0.2, lane.trigger);
    expect(root('test-sitter').x).toBe(2);
    // Once started the approach carries on even if the player walks away.
    npcs.update(0.9, far);
    expect(root('test-sitter').x).toBeGreaterThan(0);
    expect(root('test-sitter').x).toBeLessThan(2);
    let previous = root('test-sitter');
    for (let i = 0; i < 120; i++) {
      npcs.update(1 / 60, far);
      const current = root('test-sitter');
      expect(current.distanceTo(previous)).toBeLessThan(0.04);
      if (current.z < -0.001) {
        expect(colliders[0].enabled).toBe(false);
        expect(colliders[1].enabled).toBe(false);
      }
      previous = current;
    }
    expect(npcs.seated('test-sitter')).toMatchObject({ mode: 'sit', grounded: true });
    expect(root('test-sitter').toArray()).toEqual([0, 10, 0]);
    expect(colliders[0].enabled && colliders[1].enabled).toBe(true);
  });

  it('cancels an approach when another scene takes the figure', () => {
    npcs.sit('test-sitter', BENCH, lane);
    npcs.update(1, lane.trigger);
    npcs.moveTo('test-sitter', 2, 3, 1);
    npcs.update(5, far);
    expect(npcs.list()[0]).toMatchObject({ x: 2, z: 3, seat: null });
    expect(colliders[0].enabled).toBe(true);
    expect(colliders[1].enabled).toBe(false);
  });

  it('starts directly in the final seated pose for reduced motion', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' }));
    npcs.sit('test-sitter', BENCH, lane);
    expect(root('test-sitter').toArray()).toEqual([0, 10, 0]);
    expect(npcs.seated('test-sitter')?.mode).toBe('sit');
  });

  it('sits a rig with legs on the seat: pelvis on the surface, feet on the floor', () => {
    expect(npcs.sit('test-sitter', BENCH)).toBe(true);
    npcs.update(0.016, far);
    const info = npcs.seated('test-sitter');
    expect(info).toMatchObject({ seat: 'test-bench', mode: 'sit', waiting: false, grounded: true });
    expect(info?.surfaceY).toBeCloseTo(10.45, 9);
    expect(info?.floorY).toBeCloseTo(10, 9);
    expect(root('test-sitter').toArray()).toEqual([0, 10, 0]);
    expect(figureOf('test-sitter').info()).toMatchObject({ stance: 'sit', clip: 'seat' });
    const lift = SIT.hipLiftShare * LEG.thighM;
    for (const side of ['Left', 'Right']) {
      expect(worldOf('test-sitter', `${side}UpLeg`).y).toBeCloseTo(10.45 + lift, 2);
      const ankle = worldOf('test-sitter', `${side}Foot`);
      expect(ankle.y).toBeCloseTo(ground(ankle.x, ankle.z) + LEG.ankleM, 2);
    }
    // The collider shrinks to the seated body, from the seat up.
    const collider = colliders[0];
    expect(collider.at.y - collider.half).toBeGreaterThan(10.45);
    expect(collider.half).toBeLessThan(1.75 / 2 - 0.3);
    // A second one stands around the lower legs, from the floor to the top of the figure.
    const legs = colliders[1];
    const radius = NPC.colliderRadiusM;
    expect(legs.enabled).toBe(true);
    const floor = ground(legs.at.x, legs.at.z);
    expect(legs.at.y - legs.half - radius).toBeCloseTo(floor, 6);
    expect(legs.at.y + legs.half + radius).toBeCloseTo(collider.at.y + collider.half + radius, 6);
    // Too tall to step onto: a stepping player meets its straight side, not its round top.
    const { stepHeightM, radiusM } = CONFIG.player;
    expect(legs.at.y + legs.half).toBeGreaterThan(floor + stepHeightM + radiusM);
    for (const side of ['Left', 'Right']) {
      for (const bone of [`${side}Leg`, `${side}Foot`, `${side}ToeBase`]) {
        const point = worldOf('test-sitter', bone);
        expect(Math.hypot(point.x - legs.at.x, point.z - legs.at.z)).toBeLessThan(radius + 0.15);
        expect(point.y).toBeLessThan(legs.at.y + legs.half + radius);
      }
    }
    const listed = npcs.list().find((npc) => npc.id === 'test-sitter');
    expect(listed).toMatchObject({ x: 0, z: 0, facing: 0, seat: 'test-bench' });
  });

  it('turns the head towards the look target, no further than the limit', () => {
    npcs.sit('test-sitter', BENCH);
    for (let i = 0; i < 200; i += 1) npcs.update(0.05, far);
    const head = heads.get('test-sitter') ?? 0;
    const look = splitLook(BENCH.yaw, yawTo(BENCH, BENCH.look));
    expect(look.headRad).toBeCloseTo(SIT.look.headMaxRad, 9);
    expect(head).toBeCloseTo(look.headRad, 3);
    expect(Math.abs(head)).toBeLessThanOrEqual(SIT.look.headMaxRad + 1e-9);
    // The body keeps the seat's yaw while seated, whoever passes by.
    npcs.update(0.5, { x: 0.5, z: 1 });
    expect(figureOf('test-sitter').object.rotation.y).toBeCloseTo(BENCH.yaw, 9);
  });

  it('stands up where it sat, then is no longer seated', () => {
    npcs.sit('test-sitter', BENCH);
    expect(npcs.stand('test-sitter')).toBe(true);
    expect(npcs.seated('test-sitter')).toBeNull();
    expect(npcs.stand('test-sitter')).toBe(false);
    expect(root('test-sitter').toArray()).toEqual([0, ground(0, -0.6), -0.6]);
    figureOf('test-sitter').tick(0.016);
    expect(figureOf('test-sitter').info().stance).toBe('stand');
    const listed = npcs.list().find((npc) => npc.id === 'test-sitter');
    expect(listed).toMatchObject({ x: 0, z: -0.6, seat: null });
    expect(colliders[0].half).toBeCloseTo(1.75 / 2 - 0.3, 9);
    expect(colliders[1].enabled).toBe(false);
  });

  it('stands a seated figure up before moveTo and home', () => {
    npcs.sit('test-sitter', BENCH);
    expect(npcs.moveTo('test-sitter', 2, 3, 1)).toBe(true);
    expect(npcs.seated('test-sitter')).toBeNull();
    expect(root('test-sitter').toArray()).toEqual([2, ground(2, 3), 3]);
    figureOf('test-sitter').tick(0.016);
    expect(figureOf('test-sitter').info().stance).toBe('stand');
    expect(colliders[0].at).toEqual({ x: 2, y: ground(2, 3) + 1.75 / 2, z: 3 });
    expect(colliders[1].enabled).toBe(false);

    npcs.sit('test-sitter', BENCH);
    expect(npcs.home('test-sitter')).toBe(true);
    expect(npcs.seated('test-sitter')).toBeNull();
    expect(root('test-sitter').toArray()).toEqual([5, ground(5, 5), 5]);
    expect(npcs.list().find((npc) => npc.id === 'test-sitter')?.seat).toBeNull();
  });

  it('turns the head to look at the target while the idle plays over the seat', () => {
    const seat: Seat = { ...BENCH, id: 'test-bench-look', look: { x: 4, z: 10 } };
    expect(npcs.sit('test-idler', seat)).toBe(true);
    for (let i = 0; i < 200; i += 1) npcs.update(0.05, far);
    const head = figureOf('test-idler').object.getObjectByName('Head');
    if (!head) throw new Error('no head');
    scene.updateMatrixWorld(true);
    const forward = new Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new Quaternion()));
    const at = head.getWorldPosition(new Vector3());
    const wanted = Math.atan2(seat.look.x - at.x, seat.look.z - at.z);
    // Within 3 degrees; the trunk takes its share, the head the rest.
    expect(Math.abs(wrapAngle(Math.atan2(forward.x, forward.z) - wanted))).toBeLessThan(0.052);
  });

  it('drapes a listed coat out of a bench it sits turned on, not past the gap behind', () => {
    // Like table B: the body turns towards the speaker, the bench still faces -z.
    const turned: Seat = {
      ...BENCH,
      id: 'test-bench-out',
      yaw: Math.PI + 0.3,
      frontYaw: Math.PI,
      look: { x: -3, z: -10 },
      stand: { x: 0, z: -0.6 },
    };
    const mesh = skinOf(figureOf('shadrach').object, 'stub-skirt');
    const position = mesh.geometry.getAttribute('position');
    const standing = [...(position.array as Float32Array)];
    expect(SEAT_TAILS.shadrach?.drape).toBe(true);
    expect(npcs.sit('shadrach', turned)).toBe(true);
    npcs.update(0.016, far);
    const surface = npcs.seated('shadrach')?.surfaceY ?? Number.NaN;
    for (const point of skinnedAll(mesh)) {
      // The bench faces -z: its back edge is edgeM towards +z.
      const depth = -(point.z - turned.z);
      expect(point.y >= surface || Math.abs(depth) >= turned.edgeM).toBe(true);
      if (point.y < surface) expect(depth).toBeGreaterThan(-turned.edgeM - SIT.tail.clearM - 1e-6);
      expect(point.y).toBeGreaterThan(ground(point.x, point.z));
    }
    npcs.stand('shadrach');
    expect([...(position.array as Float32Array)]).toEqual(standing);
  });

  it('perches a short body on the seat surface, kept back from a table', () => {
    npcs.sit('test-crab', BENCH);
    expect(npcs.seated('test-crab')?.mode).toBe('perch');
    expect(root('test-crab').toArray()).toEqual([0, 10.45, 0]);
    const table = { ...BENCH, table: { edgeM: 0.4, aboveM: 0.31 } };
    npcs.sit('test-crab', table);
    expect(root('test-crab').z).toBeCloseTo(-SIT.bodyBackM, 9);
    expect(root('test-crab').y).toBeCloseTo(10.45, 9);
  });

  it('floats a floating body just above the seat and faces the look target', () => {
    npcs.sit('test-orb', BENCH);
    expect(npcs.seated('test-orb')?.mode).toBe('hover');
    expect(root('test-orb').y).toBeCloseTo(10.45, 9);
    for (let i = 0; i < 40; i += 1) {
      npcs.update(0.1, far);
      const lift = figureOf('test-orb').object.position.y;
      expect(lift).toBeGreaterThan(0);
      expect(lift).toBeLessThan(SIT.hoverGapM + 0.1);
    }
    expect(figureOf('test-orb').object.rotation.y).toBeCloseTo(yawTo(BENCH, BENCH.look), 9);
    npcs.stand('test-orb');
    npcs.update(0.016, far);
    expect(figureOf('test-orb').object.position.y).toBeGreaterThan(0.6);
  });

  it('stands any other figure at the seat\'s stand spot, facing the look target', () => {
    for (const id of ['test-legless', 'test-broken']) {
      expect(npcs.sit(id, BENCH)).toBe(true);
      expect(npcs.seated(id)).toMatchObject({ mode: 'stand', waiting: false });
      expect(root(id).toArray()).toEqual([0, ground(0, -0.6), -0.6]);
      for (let i = 0; i < 100; i += 1) npcs.update(0.05, far);
      const facing = yawTo(BENCH.stand, BENCH.look);
      expect(wrapAngle(figureOf(id).object.rotation.y - facing)).toBeCloseTo(0, 2);
      expect(npcs.list().find((npc) => npc.id === id)).toMatchObject({ x: 0, z: 0 });
    }
  });

  it('waits standing while the rig loads, then sits', async () => {
    npcs.sit('test-late', BENCH);
    expect(npcs.seated('test-late')).toMatchObject({ mode: 'stand', waiting: true });
    expect(root('test-late').z).toBeCloseTo(-0.6, 9);
    release(stubRig());
    await figureOf('test-late').ready;
    npcs.update(0.016, far);
    expect(npcs.seated('test-late')).toMatchObject({ mode: 'sit', waiting: false });
    expect(root('test-late').toArray()).toEqual([0, 10, 0]);
  });

  it("lifts a listed figure's tail over the seat, whichever way the seat faces", () => {
    const turned: Seat = {
      ...BENCH,
      id: 'test-bench-turned',
      yaw: Math.PI / 2,
      look: { x: 3, z: 0 },
      stand: { x: -0.6, z: 0 },
    };
    const mesh = skinOf(figureOf('franchovy').object);
    const position = mesh.geometry.getAttribute('position');
    const standing = [...(position.array as Float32Array)];
    expect(npcs.sit('franchovy', turned)).toBe(true);
    npcs.update(0.016, far);
    const surface = npcs.seated('franchovy')?.surfaceY ?? Number.NaN;
    for (const i of [0, 1, 2]) {
      const point = skinnedAt(mesh, i);
      // The turned seat faces +x: behind it is -x.
      expect(point.y >= surface || point.x - turned.x <= -turned.edgeM).toBe(true);
      expect(point.y).toBeGreaterThan(ground(point.x, point.z));
    }
    npcs.stand('franchovy');
    expect([...(position.array as Float32Array)]).toEqual(standing);
  });

  it('knows no unknown id', () => {
    expect(npcs.sit('nobody', BENCH)).toBe(false);
    expect(npcs.stand('nobody')).toBe(false);
    expect(npcs.seated('nobody')).toBeNull();
    expect(npcs.seated('test-sitter')).toBeNull();
  });
});
