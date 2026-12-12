/**
 * The white rabbit built in code (TECH-WALK section 5): a low-poly white rabbit at 1.5 times
 * life size, 0.6 m long, so it reads 12 m ahead. Body, head, tail, feet, eyes and nose are one
 * geometry with vertex colours; the ears are a second mesh that pivots at the head, so they lay
 * back with speed. A plain rabbit, no props, as the concept Felix approved on 2026-12-01
 * (assets-incoming/2d/b5-rb-*). About 340 triangles, two draw calls, one material with a faint
 * glow for dusk. Origin on the ground under the body, the nose looks +z.
 * poseRabbit puts a pose from rabbit.ts on it; a Meshy rabbit with separate ears can take the
 * same pose later.
 */
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RabbitPose } from './rabbit';

/** Colours of the rabbit. */
export const RABBIT_COLORS = {
  fur: 0xf4f1ea,
  feet: 0xe2ddd3,
  inner: 0xe8a2a8,
  eye: 0x1d1a1c,
} as const;

/** Sizes and joints of the model, metres and radians. */
export const RABBIT_BODY = {
  /** Tail to nose. */
  lengthM: 0.6,
  /** Back edge of the hind feet: the body pitches nose up about this line. */
  hindZ: -0.155,
  /** Front edge of the front paws: the body pitches nose down about this line. */
  frontZ: 0.14,
  /** Where the ears join the head. */
  earPivot: [0, 0.36, 0.18] as const,
  /** Length of an ear. */
  earM: 0.22,
  /** Sitting up raises the nose by this much; the front paws leave the ground. */
  sitRad: 0.2,
  /** Ears at full speed lie back by this much. */
  earBackRad: 1,
  /** A twitch flicks the ears sideways by up to this much. */
  earFlickRad: 0.12,
  /** Glow of the fur at dusk. */
  glow: 0.06,
} as const;

/** The rabbit's parts: place root, pitch pivot, lay back the ears. */
export interface RabbitModel {
  /** Ground position, heading and landing squash. */
  readonly root: Group;
  /** Pitches the body about the hind feet or the front paws. */
  readonly pivot: Group;
  readonly body: Mesh;
  /** Pivots where the ears join the head. */
  readonly ears: Mesh;
}

/** A primitive as a non-indexed part in one colour: scaled, turned, then moved. */
function part(
  geometry: BufferGeometry,
  color: number,
  at: readonly [number, number, number],
  scale: readonly [number, number, number] = [1, 1, 1],
  turn: readonly [number, number, number] = [0, 0, 0],
): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.scale(...scale);
  flat.rotateX(turn[0]);
  flat.rotateY(turn[1]);
  flat.rotateZ(turn[2]);
  flat.translate(...at);
  const c = new Color(color);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) colors.set([c.r, c.g, c.b], i * 3);
  flat.setAttribute('color', new Float32BufferAttribute(colors, 3));
  flat.deleteAttribute('uv');
  return flat;
}

/** A tapered flat strip facing +z from y 0 to height: the pink inside of an ear. */
function strip(bottomM: number, topM: number, heightM: number): BufferGeometry {
  const b = bottomM / 2;
  const t = topM / 2;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    -b, 0, 0, b, 0, 0, t, heightM, 0,
    -b, 0, 0, t, heightM, 0, -t, heightM, 0,
  ], 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Merge parts into one geometry; the round parts keep their smooth normals. */
function merged(parts: BufferGeometry[]): BufferGeometry {
  const geometry = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** One ear on side sx (1 left of the nose, -1 right), from the ear pivot. */
function ear(sx: number): BufferGeometry[] {
  const C = RABBIT_COLORS;
  const tilt: [number, number, number] = [-0.12, 0, -sx * 0.15];
  const length = RABBIT_BODY.earM;
  const outer = new CylinderGeometry(0.018, 0.03, length, 6, 1);
  outer.translate(0, length / 2, 0);
  const inner = strip(0.03, 0.012, length * 0.8);
  inner.translate(0, 0.02, 0.0155);
  return [
    part(outer, C.fur, [sx * 0.032, 0, 0], [1, 1, 0.45], tilt),
    part(inner, C.inner, [sx * 0.032, 0, 0], [1, 1, 1], tilt),
  ];
}

/** The body and the ears as two geometries, metres, in the model's frame. */
export function createRabbitGeometries(): { body: BufferGeometry; ears: BufferGeometry } {
  const C = RABBIT_COLORS;
  // Haunches, chest and head, then the tail and the nose.
  const body = [
    part(new SphereGeometry(1, 8, 5), C.fur, [0, 0.14, -0.1], [0.125, 0.13, 0.14]),
    part(new SphereGeometry(1, 8, 5), C.fur, [0, 0.17, 0.06], [0.095, 0.1, 0.12]),
    part(new SphereGeometry(1, 8, 5), C.fur, [0, 0.3, 0.2], [0.08, 0.08, 0.095]),
    part(new IcosahedronGeometry(0.05, 0), C.fur, [0, 0.19, -0.255]),
    part(new OctahedronGeometry(0.014, 0), C.inner, [0, 0.305, 0.293]),
  ];
  for (const sx of [1, -1]) {
    body.push(
      part(new BoxGeometry(0.055, 0.04, 0.15), C.feet, [sx * 0.075, 0.02, -0.08]),
      part(new BoxGeometry(0.035, 0.11, 0.04), C.feet, [sx * 0.045, 0.055, 0.12]),
      part(new OctahedronGeometry(0.02, 0), C.eye, [sx * 0.062, 0.325, 0.24], [0.5, 1, 1]),
    );
  }
  return { body: merged(body), ears: merged([...ear(1), ...ear(-1)]) };
}

/** Matte white fur with a faint glow, colours from the vertices. */
export function createRabbitMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    emissive: 0xffffff,
    emissiveIntensity: RABBIT_BODY.glow,
  });
}

/** The rabbit, sitting at the origin; two draw calls sharing the material. */
export function createRabbitModel(material = createRabbitMaterial()): RabbitModel {
  const geometries = createRabbitGeometries();
  const root = new Group();
  root.name = 'white-rabbit';
  const pivot = new Group();
  const body = new Mesh(geometries.body, material);
  const ears = new Mesh(geometries.ears, material);
  ears.position.set(...RABBIT_BODY.earPivot);
  for (const mesh of [body, ears]) mesh.castShadow = true;
  pivot.add(body, ears);
  root.add(pivot);
  return { root, pivot, body, ears };
}

/**
 * Put a pose from rabbit.ts on the model; groundY is the ground under it. The body pitches
 * nose up about the hind feet and nose down about the front paws, so no foot sinks in, and a
 * landing squash keeps the volume.
 */
export function poseRabbit(model: RabbitModel, pose: RabbitPose, groundY: number): void {
  const { root, pivot, ears } = model;
  root.visible = pose.visible;
  if (!pose.visible) return;
  root.position.set(pose.x, groundY + pose.lift, pose.z);
  root.rotation.set(0, pose.yaw, 0);
  const wide = 1 / Math.sqrt(pose.squash);
  root.scale.set(wide, pose.squash, wide);
  const up = pose.pitch + RABBIT_BODY.sitRad * pose.sit;
  // three.js turns +z down for a positive x rotation; the pivot line stays where it is.
  const a = -up;
  const pivotZ = up >= 0 ? RABBIT_BODY.hindZ : RABBIT_BODY.frontZ;
  pivot.rotation.set(a, 0, 0);
  pivot.position.set(0, pivotZ * Math.sin(a), pivotZ * (1 - Math.cos(a)));
  ears.rotation.set(
    -RABBIT_BODY.earBackRad * pose.ears,
    0,
    RABBIT_BODY.earFlickRad * pose.twitch,
  );
}

/** Free the rabbit's geometries and its material (also one passed to createRabbitModel). */
export function disposeRabbitModel(model: RabbitModel): void {
  model.body.geometry.dispose();
  model.ears.geometry.dispose();
  (model.body.material as MeshStandardMaterial).dispose();
}
