/**
 * The seated pose of a rigged figure on a seat, built on its skeleton from the idle pose: hip
 * joints on the seat surface plus the thigh's own depth (higher where the thighs would sink
 * deeper than SIT.thighSinkM into it), thighs on the seat, each foot on the floor beneath it
 * (npc/sit.ts solves the legs), the trunk leaning a little and turned towards
 * the look target, hands on a table or on the thighs. Any rig whose leg joints are known works
 * (player/avatar/joints.ts); without them `seated` is false and the clip holds the standing
 * pose. The clip breathes: the trunk rocks slowly between two poses.
 *
 * Many figure files skin the hand well beyond the wrist joint. On a table the pose therefore
 * places the hand's own vertices: the line from the wrist to their middle level, the middle a
 * little in from the near edge, the lowest vertex over the board just above the top (fur or a
 * sleeve skinned to the hand may hang lower off the board).
 *
 * What a figure file skins to a thigh behind the hips (npc/tails.data.ts) would swing with the
 * thigh through the seat. The pose moves it with the pelvis instead: a tail turns backwards and
 * up about its root until it clears seat and floor. Cloth (a coat's tails, a robe, a thin tail)
 * drapes: right behind the thigh it still turns with it; over SIT.tail.bandM further back it
 * goes over to moving with the pelvis, what would hang in or under the seat falling straight
 * back behind its back edge. What then lies in or under the seat goes up onto its top or onto a
 * 45 degree slope off its edges, so the cloth stretches there instead of tearing. `bends` holds
 * the new vertex positions, which the avatar writes into the geometry while the figure sits.
 */
import {
  AnimationClip,
  type Bone,
  DetachedBindMode,
  Matrix4,
  type Mesh,
  type Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  type SkinnedMesh,
  Vector3,
  VectorKeyframeTrack,
} from 'three';
import { reach, rotateBoneWorld } from '../cinematic/scenes/cabin/sit';
import type { CharacterModel } from '../player/avatar/model';
import type { RidePose } from '../player/avatar/pose';
import { type LegMeasure, type LegSolution, SIT, type SeatTable, solveSeat } from './sit';

/**
 * The seat as the pose sees it, in the model frame: origin on the floor under the middle of
 * the seat, the figure looking +z.
 */
export interface SeatPoseOptions {
  /** Seat surface above the origin, metres. */
  seatY: number;
  /** From the origin to the seat's front edge, metres; the back edge is as far behind. */
  edgeM: number;
  /** Body height of the figure, metres; tells the top of the seated figure. */
  heightM: number;
  /** Floor height under a point (x, z) of the model frame; default 0. */
  floorAt?: (x: number, z: number) => number;
  /** Trunk turn about the vertical, radians; positive turns towards +x. */
  trunkRad?: number;
  /**
   * Turn of the seat's front from the figure's forward about the vertical, radians, positive
   * towards +x: the figure sits turned on it. Its edges run square to it; default 0.
   */
  seatRad?: number;
  /** Table ahead: the hands rest on it; else on the thighs. */
  table?: SeatTable;
  /** What the figure file skins to a thigh behind the hips (npc/tails.data.ts). */
  tail?: SeatTail;
}

/** What a figure file skins to a thigh behind the hips: a tail, or cloth like a coat's tails. */
export interface SeatTail {
  /** It is every thigh vertex behind this depth in the standing pose, metres. */
  behindM: number;
  /** Cloth drapes over the seat; a tail (the default) turns as one piece. */
  drape?: boolean;
}

/** New places of some vertices of a mesh while the figure sits, in the geometry's own frame. */
export interface SeatBend {
  mesh: Mesh;
  /** The vertices that move. */
  indices: Uint32Array;
  /** Their positions, xyz per vertex. */
  positions: Float32Array;
  /** Their normals, likewise; null if the geometry has none. */
  normals: Float32Array | null;
}

/** The lower legs of a seated figure, model frame, metres. */
export interface SeatShins {
  /** The nearest knee joint ahead of the origin. */
  fromM: number;
  /** The furthest toe joint ahead of the origin. */
  toM: number;
}

/** The built seated pose. */
export interface SeatPose extends RidePose {
  /** How far the pelvis moved forward from the middle of the seat, metres. */
  shiftM: number;
  /** Top of the seated figure above the origin, metres. */
  topM: number;
  /** Ankles ahead of the origin, metres (mean of both feet). */
  feetM: number;
  /** Where the lower legs reach; all zero without leg joints. */
  shins: SeatShins;
  /** Left and right leg; empty without leg joints. */
  legs: LegSolution[];
  /** False if a foot hangs above the floor. */
  grounded: boolean;
  /** Vertex moves that take a tail or cloth out of the seat (applySeatBend); may be empty. */
  bends: SeatBend[];
}

const SIDES = ['left', 'right'] as const;

/** Rounds of reaching, levelling and measuring that rest a hand on a table. */
const HAND_PASSES = 8;

/**
 * Share of the error across the board a round moves the wrist. A long hand (FLX600's skin
 * reaches 0.4 m past the wrist) swings with the forearm, so its middle moves further than the
 * wrist: a full step overshoots and never settles.
 */
const HAND_STEP = 0.5;

/** Rounds of posing the legs; the pelvis rises after each that sinks the thighs too deep. */
const SEAT_ROUNDS = 3;

/** Bones of the trunk that share its turn: from the lowest spine joint up to below the neck. */
function trunkChain(model: CharacterModel): Bone[] {
  const { spine, head } = model.joints;
  if (!spine) return [];
  const path: Bone[] = [];
  for (let bone = head?.parent as Bone | null; bone?.isBone; bone = bone.parent as Bone | null) {
    path.unshift(bone);
    if (bone === spine) break;
  }
  if (path[0] !== spine) return [spine];
  // The joint right under the head is the neck: it carries the head's own turn.
  return path.length > 1 ? path.slice(0, -1) : path;
}

/**
 * For a skinned mesh in the current pose (world matrices current), the matrix that takes the
 * geometry position of a vertex to its place in the frame of `object`. Weights sum to one, as
 * glTF requires. bindMatrixInverse is not used: an attached mesh refreshes it only when the
 * scene renders, and the figure may have moved since.
 */
function vertexSkin(
  object: Object3D,
  mesh: SkinnedMesh,
): (vertex: number, out: Matrix4) => Matrix4 {
  const after = object.matrixWorld.clone().invert();
  if (mesh.bindMode === DetachedBindMode) {
    after.multiply(mesh.matrixWorld).multiply(mesh.bindMatrix.clone().invert());
  }
  const { bones, boneInverses } = mesh.skeleton;
  const boneMatrices = bones.map((bone, k) =>
    new Matrix4().multiplyMatrices(bone.matrixWorld, boneInverses[k]),
  );
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const blend = new Matrix4();
  return (vertex, out) => {
    const sum = blend.elements.fill(0);
    for (let k = 0; k < 4; k += 1) {
      const weight = skinWeight.getComponent(vertex, k);
      const matrix = boneMatrices[skinIndex.getComponent(vertex, k)];
      if (weight === 0 || !matrix) continue;
      for (let e = 0; e < 16; e += 1) sum[e] += weight * matrix.elements[e];
    }
    return out.multiplyMatrices(after, blend).multiply(mesh.bindMatrix);
  };
}

/** Some vertices of a skinned mesh. */
interface MeshVertices {
  mesh: SkinnedMesh;
  indices: number[];
}

/** Per skinned mesh of the model, the vertices whose heaviest bone is one of `bones`. */
function verticesOn(model: CharacterModel, bones: ReadonlySet<Object3D>): MeshVertices[] {
  const found: MeshVertices[] = [];
  model.object.traverse((node) => {
    const mesh = node as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    if (!position || !skinIndex || !skinWeight) return;
    const indices: number[] = [];
    for (let i = 0; i < position.count; i += 1) {
      let heaviest = 0;
      for (let k = 1; k < 4; k += 1) {
        if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, heaviest)) heaviest = k;
      }
      if (bones.has(mesh.skeleton.bones[skinIndex.getComponent(i, heaviest)])) indices.push(i);
    }
    if (indices.length > 0) found.push({ mesh, indices });
  });
  return found;
}

/** Where the current pose puts some vertices, in the frame of `object`. */
function skinnedPoints(object: Object3D, parts: readonly MeshVertices[]): Vector3[] {
  const points: Vector3[] = [];
  const matrix = new Matrix4();
  for (const { mesh, indices } of parts) {
    const skin = vertexSkin(object, mesh);
    const { position } = mesh.geometry.attributes;
    for (const i of indices) {
      points.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(skin(i, matrix)));
    }
  }
  return points;
}

/** Tail vertices of a mesh in the standing pose, in the model frame. */
interface TailPart {
  mesh: SkinnedMesh;
  indices: number[];
  points: Vector3[];
  normals: Vector3[] | null;
  /** Per vertex, how far it moves with the pelvis: 0 turns with the thigh, 1 is carried. */
  shares: number[];
}

/** The thigh bones of a rig. */
function thighBones(model: CharacterModel): Set<Object3D> {
  const thighs = new Set<Object3D>();
  for (const thigh of [model.joints.leftThigh, model.joints.rightThigh]) {
    if (thigh) thighs.add(thigh);
  }
  return thighs;
}

/**
 * The vertices behind tail.behindM whose heaviest bone is a thigh, standing. A tail moves with
 * the pelvis as one piece; cloth goes over to it across SIT.tail.bandM behind that depth.
 */
function standingTail(model: CharacterModel, tail: SeatTail): TailPart[] {
  const matrix = new Matrix4();
  const parts: TailPart[] = [];
  for (const { mesh, indices } of verticesOn(model, thighBones(model))) {
    const { position, normal } = mesh.geometry.attributes;
    const skin = vertexSkin(model.object, mesh);
    const part: TailPart = {
      mesh,
      indices: [],
      points: [],
      normals: normal ? [] : null,
      shares: [],
    };
    for (const i of indices) {
      const point = new Vector3().fromBufferAttribute(position, i).applyMatrix4(skin(i, matrix));
      if (point.z >= tail.behindM) continue;
      part.indices.push(i);
      part.points.push(point);
      part.shares.push(tail.drape ? Math.min((tail.behindM - point.z) / SIT.tail.bandM, 1) : 1);
      if (normal) {
        part.normals?.push(new Vector3().fromBufferAttribute(normal, i).transformDirection(matrix));
      }
    }
    if (part.indices.length > 0) parts.push(part);
  }
  return parts;
}

/** The seat's front direction in the model frame. */
function seatFront(options: SeatPoseOptions): Vector3 {
  const turn = options.seatRad ?? 0;
  return new Vector3(Math.sin(turn), 0, Math.cos(turn));
}

/** The vertices of parts that the tail does not hold. */
function withoutTail(parts: readonly MeshVertices[], tail: readonly TailPart[]): MeshVertices[] {
  return parts.map(({ mesh, indices }) => {
    const held = new Set(tail.flatMap((part) => (part.mesh === mesh ? part.indices : [])));
    return { mesh, indices: indices.filter((i) => !held.has(i)) };
  });
}

/** How deep the lowest of some vertices reaches below the seat surface over the seat, metres. */
function seatSinkM(
  object: Object3D,
  parts: readonly MeshVertices[],
  options: SeatPoseOptions,
): number {
  const front = seatFront(options);
  let sinkM = 0;
  for (const point of skinnedPoints(object, parts)) {
    if (Math.abs(point.dot(front)) >= options.edgeM) continue;
    sinkM = Math.max(sinkM, options.seatY - point.y);
  }
  return sinkM;
}

/**
 * The bends that put tail parts where `place` moves their standing points (model frame), given
 * where the seated skeleton alone puts each (`seated`) and its share (TailPart.shares); normals
 * turn with `turn` by that share. The skeleton must hold the seated pose, the geometry its own
 * positions.
 */
function bendParts(
  model: CharacterModel,
  parts: readonly TailPart[],
  place: (point: Vector3, seated: Vector3, share: number) => Vector3,
  turn: Matrix4,
): SeatBend[] {
  const matrix = new Matrix4();
  const back = new Matrix4();
  const moved = new Vector3();
  const seated = new Vector3();
  return parts.map((part) => {
    const skin = vertexSkin(model.object, part.mesh);
    const { position, normal } = part.mesh.geometry.attributes;
    const positions = new Float32Array(part.indices.length * 3);
    const normals = part.normals && normal ? new Float32Array(part.indices.length * 3) : null;
    part.indices.forEach((vertex, i) => {
      back.copy(skin(vertex, matrix)).invert();
      const share = part.shares[i];
      seated.fromBufferAttribute(position, vertex).applyMatrix4(matrix);
      place(moved.copy(part.points[i]), seated, share).applyMatrix4(back);
      positions.set([moved.x, moved.y, moved.z], i * 3);
      const standing = part.normals?.[i];
      if (!normals || !standing) return;
      seated.fromBufferAttribute(normal, vertex).transformDirection(matrix);
      moved.copy(standing).transformDirection(turn).lerp(seated, 1 - share);
      moved.transformDirection(back);
      normals.set([moved.x, moved.y, moved.z], i * 3);
    });
    return { mesh: part.mesh, indices: Uint32Array.from(part.indices), positions, normals };
  });
}

/**
 * The bends that carry a standing tail with the pelvis (follow) and turn it backwards and up
 * about its root, the tail point nearest the hip joint (joint, standing), by the least angle
 * that clears seat (or reaches behind it) and floor.
 */
function liftTail(
  model: CharacterModel,
  follow: Matrix4,
  joint: Vector3,
  parts: readonly TailPart[],
  options: SeatPoseOptions,
): SeatBend[] {
  const floorAt = options.floorAt ?? ((): number => 0);
  const { stepRad, maxRad, clearM } = SIT.tail;
  const front = seatFront(options);
  let root = parts[0].points[0];
  for (const part of parts) {
    for (const point of part.points) {
      if (point.distanceToSquared(joint) < root.distanceToSquared(joint)) root = point;
    }
  }
  const pivot = root.clone().applyMatrix4(follow);
  const carried = parts.flatMap((part) => part.points.map((p) => p.clone().applyMatrix4(follow)));
  const clear = (point: Vector3): boolean =>
    (point.y >= options.seatY + clearM || point.dot(front) <= -options.edgeM - clearM) &&
    point.y >= floorAt(point.x, point.z) + clearM;
  // About the seat's sideways axis: what hangs below the root swings back and up.
  const across = new Vector3(front.z, 0, -front.x);
  const turned = new Vector3();
  let lift = new Matrix4();
  for (let angle = 0; ; angle = Math.min(angle + stepRad, maxRad)) {
    lift = new Matrix4()
      .makeTranslation(pivot.x, pivot.y, pivot.z)
      .multiply(new Matrix4().makeRotationAxis(across, angle))
      .multiply(new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    if (angle >= maxRad || carried.every((p) => clear(turned.copy(p).applyMatrix4(lift)))) break;
  }
  const total = lift.multiply(follow);
  return bendParts(model, parts, (point) => point.applyMatrix4(total), total);
}

/**
 * The bends that drape cloth over the seat. Carried with the pelvis (follow), what would hang
 * in or under the seat falls straight back behind its back edge; each vertex goes its share of
 * the way there from where the thigh turns it. Whatever then lies in or under the seat goes up
 * onto its top, or onto a 45 degree slope off its front and back edges, so neighbours that go
 * different ways stay joined; nothing goes below the floor.
 */
function drapeTail(
  model: CharacterModel,
  follow: Matrix4,
  parts: readonly TailPart[],
  options: SeatPoseOptions,
): SeatBend[] {
  const floorAt = options.floorAt ?? ((): number => 0);
  const { clearM } = SIT.tail;
  const front = seatFront(options);
  const top = options.seatY + clearM;
  const behind = -options.edgeM - clearM;
  const floor = (point: Vector3): number => floorAt(point.x, point.z) + clearM;
  const place = (point: Vector3, seated: Vector3, share: number): Vector3 => {
    point.applyMatrix4(follow);
    const depth = point.dot(front);
    if (point.y < top && depth > behind && depth < options.edgeM) {
      point.addScaledVector(front, behind - depth);
    }
    point.y = Math.max(point.y, floor(point));
    point.lerp(seated, 1 - share);
    const off = Math.max(Math.abs(point.dot(front)) - options.edgeM, 0);
    point.y = Math.max(point.y, top - off, floor(point));
    return point;
  };
  return bendParts(model, parts, place, follow);
}

/**
 * Write a bend into its mesh's geometry (shared by every detail level); returns the bend that
 * puts the old vertices back.
 */
export function applySeatBend(bend: SeatBend): SeatBend {
  const { position, normal } = bend.mesh.geometry.attributes;
  const undo: SeatBend = {
    mesh: bend.mesh,
    indices: bend.indices,
    positions: new Float32Array(bend.positions.length),
    normals: bend.normals && normal ? new Float32Array(bend.normals.length) : null,
  };
  bend.indices.forEach((vertex, i) => {
    const at = i * 3;
    undo.positions.set([position.getX(vertex), position.getY(vertex), position.getZ(vertex)], at);
    position.setXYZ(vertex, bend.positions[at], bend.positions[at + 1], bend.positions[at + 2]);
    if (!undo.normals || !bend.normals || !normal) return;
    undo.normals.set([normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex)], at);
    normal.setXYZ(vertex, bend.normals[at], bend.normals[at + 1], bend.normals[at + 2]);
  });
  position.needsUpdate = true;
  if (undo.normals && normal) normal.needsUpdate = true;
  return undo;
}

/** A hand's own vertices, measured standing: per mesh, and their middle in the hand's frame. */
interface HandShape {
  parts: MeshVertices[];
  middle: Vector3;
}

/** The vertices whose heaviest bone is the hand; null if it has none. */
function handShape(model: CharacterModel, hand: Bone): HandShape | null {
  const parts = verticesOn(model, new Set([hand]));
  const points = skinnedPoints(model.object, parts);
  if (points.length === 0) return null;
  const middle = points.reduce((sum, point) => sum.add(point), new Vector3());
  middle.divideScalar(points.length);
  return { parts, middle: hand.worldToLocal(model.object.localToWorld(middle)) };
}

/**
 * Build the seated pose from the skeleton's current pose (set it to the idle pose first). The
 * bones are put back afterwards: a mixer only rewrites values that change.
 */
export function buildSeatPose(model: CharacterModel, options: SeatPoseOptions): SeatPose {
  const { joints, bones, object } = model;
  const floorAt = options.floorAt ?? ((): number => 0);
  const before = bones.map((bone) => ({
    bone,
    quaternion: bone.quaternion.clone(),
    position: bone.position.clone(),
  }));
  const restore = (): void => {
    for (const saved of before) {
      saved.bone.quaternion.copy(saved.quaternion);
      saved.bone.position.copy(saved.position);
    }
    object.updateMatrixWorld(true);
  };
  object.updateWorldMatrix(true, true);
  const local = (bone: Object3D): Vector3 =>
    object.worldToLocal(bone.getWorldPosition(new Vector3()));
  const toWorld = (point: Vector3): Vector3 => object.localToWorld(point.clone());
  const axis = (x: number, y: number, z: number): Vector3 =>
    new Vector3(x, y, z).transformDirection(object.matrixWorld);
  const turn = (along: Vector3, angle: number): Quaternion =>
    new Quaternion().setFromAxisAngle(along, angle);
  const hips = joints.hips;
  const legBones = SIDES.map((side) => ({
    thigh: joints[`${side}Thigh`],
    shin: joints[`${side}Shin`],
    foot: joints[`${side}Foot`],
    toe: joints[`${side}Toe`],
  }));
  const headStanding = joints.head ? local(joints.head).y : options.heightM;
  const seated =
    !!hips?.parent && legBones.every((leg) => !!leg.thigh && !!leg.shin && !!leg.foot);
  const tail = seated && options.tail ? standingTail(model, options.tail) : [];
  const sinking = seated ? withoutTail(verticesOn(model, thighBones(model)), tail) : [];
  const hipsStanding = hips ? object.matrixWorld.clone().invert().multiply(hips.matrixWorld) : null;
  const hands = SIDES.map((side) => {
    const hand = joints[`${side}Hand`];
    return seated && options.table && hand ? handShape(model, hand) : null;
  });

  let shiftM = 0;
  let legs: LegSolution[] = [];
  let feetM = 0;
  let shins: SeatShins = { fromM: 0, toM: 0 };
  const snapshot = (): { q: number[][]; p: number[][] } => ({
    q: bones.map((bone) => bone.quaternion.toArray()),
    p: bones.map((bone) => bone.position.toArray()),
  });
  let rest = snapshot();
  let breath = rest;
  let bends: SeatBend[] = [];
  if (seated && hips?.parent) {
    const measured = legBones.map((leg) => {
      const hip = local(leg.thigh as Bone);
      const knee = local(leg.shin as Bone);
      const ankle = local(leg.foot as Bone);
      const ball = leg.toe
        ? local(leg.toe)
        : ankle.clone().add(new Vector3(0, -0.6 * ankle.y, 0.1));
      const measure: LegMeasure = {
        thighM: hip.distanceTo(knee),
        shinM: knee.distanceTo(ankle),
        ankleM: ankle.y,
        footM: Math.max(ankle.distanceTo(ball), 1e-3),
        ballM: Math.max(ball.y, 0),
      };
      const footWorld = (leg.foot as Bone).getWorldQuaternion(new Quaternion());
      return { hip, measure, footWorld, out: Math.sign(hip.x) || 1 };
    });
    const thighM = measured.reduce((sum, leg) => sum + leg.measure.thighM, 0) / measured.length;
    const right = axis(1, 0, 0);
    const up = axis(0, 1, 0);
    let liftM = SIT.hipLiftShare * thighM;
    for (let round = 0; ; round += 1) {
      const solution = solveSeat({
        seatY: options.seatY,
        edgeM: options.edgeM,
        liftM,
        legs: measured.map((leg) => ({ x: leg.hip.x, z: leg.hip.z, leg: leg.measure })),
        floorAt,
      });
      shiftM = solution.shiftM;
      legs = solution.legs.map((item) => item.solution);

      // Pelvis down onto the seat and forward to the edge if the thighs drop over it.
      const hipStandingY = measured.reduce((sum, leg) => sum + leg.hip.y, 0) / measured.length;
      const pelvis = local(hips).add(new Vector3(0, solution.hipY - hipStandingY, shiftM));
      hips.position.copy(hips.parent.worldToLocal(toWorld(pelvis)));
      object.updateMatrixWorld(true);

      // Trunk: a slight forward lean, then the turn towards the look target up the spine.
      const lean = options.table ? SIT.leanAtTableRad : SIT.leanRad;
      if (joints.spine) rotateBoneWorld(joints.spine, turn(right, lean));
      const chain = trunkChain(model);
      const trunkRad = options.trunkRad ?? 0;
      for (const bone of chain) rotateBoneWorld(bone, turn(up, trunkRad / chain.length));

      // Legs: each ankle where the solution puts it, the knee bending forwards and a little out.
      let ankles = 0;
      measured.forEach((leg, i) => {
        const parts = legBones[i];
        const { solution: solved, floorY, slopeRad } = solution.legs[i];
        const spread = leg.out * SIT.kneeSpread * leg.measure.thighM;
        const ankle = new Vector3(
          leg.hip.x + spread,
          floorY + solved.ankle.up,
          leg.hip.z + shiftM + solved.ankle.forward,
        );
        ankles += ankle.z;
        reach(
          parts.thigh as Bone,
          parts.shin as Bone,
          parts.foot as Bone,
          toWorld(ankle),
          axis(leg.out * 0.25, 0.35, 1),
        );
        // The sole back to its standing angle, then pointed by the toes and laid on the slope.
        const foot = parts.foot as Bone;
        const now = foot.getWorldQuaternion(new Quaternion());
        rotateBoneWorld(foot, leg.footWorld.clone().multiply(now.invert()));
        rotateBoneWorld(foot, turn(right, solved.toeRad - slopeRad));
      });
      feetM = ankles / measured.length;
      object.updateMatrixWorld(true);
      // Thick thighs, or a seat the figure sits turned on, sink deeper: the pelvis rises.
      const sinkM = seatSinkM(object, sinking, options);
      if (round + 1 === SEAT_ROUNDS || sinkM <= SIT.thighSinkM) break;
      liftM += sinkM - SIT.thighSinkM;
      restore();
    }
    const knees = legBones.map((leg) => local(leg.shin as Bone));
    const toes = legBones.map((leg) => local(leg.toe ?? (leg.foot as Bone)));
    shins = {
      fromM: Math.min(...knees.map((knee) => knee.z)),
      toM: Math.max(...toes.map((toe) => toe.z)),
    };

    // Hands on the table, or on the thighs towards the knees.
    SIDES.forEach((side, i) => {
      const upper = joints[`${side}UpperArm`];
      const fore = joints[`${side}ForeArm`];
      const hand = joints[`${side}Hand`];
      if (!upper || !fore || !hand) return;
      const out = Math.sign(local(upper).x) || measured[i].out;
      const pole = axis(out * 0.9, -0.5, -0.5);
      if (!options.table) {
        const hip = local(legBones[i].thigh as Bone);
        const target = hip
          .clone()
          .lerp(local(legBones[i].shin as Bone), SIT.hands.lapAlong)
          .add(new Vector3(0, SIT.hands.lapUpM, 0));
        reach(upper, fore, hand, toWorld(target), pole);
        return;
      }
      // The wrist first; then the hand's own vertices, levelled, onto the board.
      const { tableApartM, tableUpM, tableInM, middleInM, clearM } = SIT.hands;
      const top = options.seatY + options.table.aboveM;
      const near = options.table.edgeM;
      const wrist = new Vector3(out * tableApartM, top + tableUpM, near + tableInM);
      const shape = hands[i];
      for (let pass = 0; ; pass += 1) {
        reach(upper, fore, hand, toWorld(wrist), pole);
        if (!shape) break;
        const at = hand.getWorldPosition(new Vector3());
        const along = hand.localToWorld(shape.middle.clone()).sub(at);
        const level = along.clone().addScaledVector(up, -along.dot(up));
        if (level.lengthSq() > 1e-8 && along.lengthSq() > 1e-8) {
          rotateBoneWorld(
            hand,
            new Quaternion().setFromUnitVectors(along.normalize(), level.normalize()),
          );
        }
        if (pass === HAND_PASSES) break;
        const points = skinnedPoints(object, shape.parts);
        const middle = new Vector3();
        for (const point of points) middle.add(point);
        middle.divideScalar(points.length);
        // Fur or a sleeve skinned to the hand may hang lower off the board: the board decides.
        const over = points.filter((point) => point.z > near);
        let lowest = Infinity;
        for (const point of over.length > 0 ? over : points) lowest = Math.min(lowest, point.y);
        const shift = new Vector3(
          out * tableApartM - middle.x,
          top + clearM - lowest,
          near + middleInM - middle.z,
        );
        if (shift.lengthSq() < 4e-6) break;
        shift.x *= HAND_STEP;
        shift.z *= HAND_STEP;
        wrist.add(shift);
      }
    });
    rest = snapshot();
    object.updateMatrixWorld(true);
    if (tail.length > 0 && hipsStanding && options.tail) {
      const follow = object.matrixWorld
        .clone()
        .invert()
        .multiply(hips.matrixWorld)
        .multiply(hipsStanding.clone().invert());
      const joint = new Vector3().setFromMatrixPosition(hipsStanding);
      bends = options.tail.drape
        ? drapeTail(model, follow, tail, options)
        : liftTail(model, follow, joint, tail, options);
    }
    // Breathing: the trunk rocks a little; the head keeps level.
    if (joints.spine) {
      rotateBoneWorld(joints.spine, turn(right, -0.014));
      if (joints.head) rotateBoneWorld(joints.head, turn(right, 0.02));
    }
    breath = snapshot();
    for (let i = 0; i < bones.length; i += 1) {
      bones[i].quaternion.fromArray(rest.q[i]);
      bones[i].position.fromArray(rest.p[i]);
    }
    object.updateMatrixWorld(true);
  }
  const hipHeightM = hips ? local(hips).y : 0;
  const headSeated = joints.head ? local(joints.head).y : headStanding;
  const topM = options.heightM - (headStanding - headSeated);

  const breathS = SIT.breathS;
  const times = [0, breathS / 2, breathS];
  const tracks = bones.flatMap((bone, i) => [
    new QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, [
      ...rest.q[i],
      ...breath.q[i],
      ...rest.q[i],
    ]),
    new VectorKeyframeTrack(`${bone.name}.position`, times, [
      ...rest.p[i],
      ...rest.p[i],
      ...rest.p[i],
    ]),
  ]);
  restore();
  return {
    clip: new AnimationClip('seat', breathS, tracks),
    seated,
    hipHeightM,
    shiftM,
    topM,
    feetM,
    shins,
    legs,
    grounded: legs.every((leg) => leg.grounded),
    bends,
  };
}
