/**
 * The rental kick e-scooter of the Monday Walk (TECH-WALK section 3, W1-DEMO-SPEC 5.1): a
 * ScooterModel built in code with the SCOOTER_NODES names, so the fleet's body, steering, wheels
 * and rider rig drive it like the orange scooter. The glTF kick (models/monte-mercado) is one mesh
 * that can neither steer nor spin its wheels. Rental livery after the rental sign (b6-mw-rental):
 * white, a sea-green band, a yellow "Lightning here" sticker with a bolt. About 270 triangles,
 * one material with vertex colours.
 *
 * Also the port the Walk asks for its kick (provideKickRental, kickRental): the week 1 context
 * has no vehicles, so createVehicles registers its rental here.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Shape,
  ShapeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KICK } from './config';
import { SCOOTER_NODES, type ScooterModel } from './model';

/** Colours of the rental livery. */
export const KICK_COLORS = {
  white: 0xf2f0ea,
  /** The band of the rental sign (b6-mw-rental). */
  green: 0x2a9d8f,
  dark: 0x2b2d31,
  grip: 0x1d1e21,
  sticker: 0xf5c242,
} as const;

/** The kick's frame: +z forward, +y up, +x left, the origin on the ground between the axles. */
export const KICK_LAYOUT = {
  wheelRadiusM: 0.1,
  frontAxle: [0, 0.1, KICK.wheelbaseM / 2] as const,
  rearAxle: [0, 0.1, -KICK.wheelbaseM / 2] as const,
  /** The steering turns about the stem, upright, through this point. */
  steerPivot: [0, KICK.stance.deckM, KICK.wheelbaseM / 2 - 0.03] as const,
  /** Bar height and the grips' half spread. */
  barM: 1,
  gripX: 0.2,
} as const;

/** A primitive as a non-indexed part in one colour: turned, then moved. */
function part(
  geometry: BufferGeometry,
  color: number,
  at: readonly [number, number, number],
  turn: readonly [number, number, number] = [0, 0, 0],
): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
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

/** Merge parts into one geometry and free them; the round parts keep their smooth normals. */
function merged(parts: BufferGeometry[]): BufferGeometry {
  const geometry = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The deck, its grip tape and band, the neck to the stem and the rear fender. */
function bodyParts(): BufferGeometry[] {
  const C = KICK_COLORS;
  const deck = KICK.stance.deckM;
  const rearZ = KICK_LAYOUT.rearAxle[2];
  return [
    part(new BoxGeometry(0.15, 0.035, 0.58), C.white, [0, deck - 0.0175, -0.01]),
    part(new BoxGeometry(0.13, 0.004, 0.5), C.grip, [0, deck + 0.002, -0.02]),
    part(new BoxGeometry(0.154, 0.012, 0.56), C.green, [0, deck - 0.022, -0.01]),
    part(new BoxGeometry(0.06, 0.05, 0.1), C.white, [0, deck, KICK_LAYOUT.steerPivot[2] - 0.05]),
    part(new BoxGeometry(0.07, 0.015, 0.2), C.white, [0, 0.215, rearZ - 0.01], [0.25, 0, 0]),
  ];
}

/** The kickstand on the left, down to the ground behind the deck's middle. */
function standParts(): BufferGeometry[] {
  const leg = new BoxGeometry(0.018, 0.018, 0.2);
  return [part(leg, KICK_COLORS.dark, [0.085, 0.05, -0.12], [0.5, 0, 0])];
}

/** A bolt outline, 1 unit tall, centred. */
function boltShape(): Shape {
  const s = new Shape();
  s.moveTo(0.1, 0.5);
  s.lineTo(-0.25, -0.05);
  s.lineTo(0.02, -0.05);
  s.lineTo(-0.1, -0.5);
  s.lineTo(0.25, 0.08);
  s.lineTo(-0.02, 0.08);
  s.closePath();
  return s;
}

/** Stem, band, fork, bar, grips and the sticker, in the steer frame (origin at the pivot). */
function steerParts(): BufferGeometry[] {
  const C = KICK_COLORS;
  // The stem runs from the pivot on the deck up to the bar.
  const stem = KICK_LAYOUT.barM - KICK_LAYOUT.steerPivot[1];
  const across: [number, number, number] = [0, 0, Math.PI / 2];
  const gripX = KICK_LAYOUT.gripX;
  const grip = (): BufferGeometry => new CylinderGeometry(0.021, 0.021, 0.1, 6, 1, true);
  const bolt = new ShapeGeometry(boltShape());
  bolt.scale(0.05, 0.05, 1);
  return [
    part(new CylinderGeometry(0.022, 0.024, stem, 8, 1, true), C.white, [0, stem / 2, 0]),
    part(new CylinderGeometry(0.025, 0.025, 0.24, 8, 1, true), C.green, [0, stem * 0.55, 0]),
    part(new BoxGeometry(0.06, 0.16, 0.03), C.dark, [0, 0.02, 0.03]),
    part(new CylinderGeometry(0.016, 0.016, 0.46, 8, 1, true), C.dark, [0, stem, 0], across),
    part(grip(), C.grip, [gripX, stem, 0], across),
    part(grip(), C.grip, [-gripX, stem, 0], across),
    part(new BoxGeometry(0.05, 0.07, 0.008), C.sticker, [0, stem * 0.78, 0.026]),
    part(bolt, C.dark, [0, stem * 0.78, 0.031]),
  ];
}

/** One wheel about its axle: a dark tyre with light hubs. */
function wheelPart(): BufferGeometry {
  const r = KICK_LAYOUT.wheelRadiusM;
  const tyre = new CylinderGeometry(r, r, 0.05, 12, 1, false);
  return part(tyre, KICK_COLORS.dark, [0, 0, 0], [0, 0, Math.PI / 2]);
}

/** The whole kick at rest in one geometry, for the parked rental row (one instanced draw). */
export function kickGeometry(): BufferGeometry {
  const [px, py, pz] = KICK_LAYOUT.steerPivot;
  const steer = steerParts().map((g) => g.translate(px, py, pz));
  return merged([
    ...bodyParts(),
    ...standParts(),
    ...steer,
    wheelPart().translate(...KICK_LAYOUT.frontAxle),
    wheelPart().translate(...KICK_LAYOUT.rearAxle),
  ]);
}

/** A kick the NPC rig can ride, drawn as one mesh (KickRiderModel.instantiate). */
export interface KickRiderModel {
  /** A new kick: one mesh named KICK_RIDER_MESH and the seat, foot and grip nodes. */
  instantiate(): Group;
  dispose(): void;
}

/** Name of the one mesh of a rider's kick. */
export const KICK_RIDER_MESH = 'kick-rider';

/**
 * The kick of an NPC rider: body, stem and wheels merged into one draw, the stand folded away.
 * Its steer never turns and the plain dark tyres show no spin, so the parts need no own nodes;
 * three riders cost three draws instead of fifteen.
 */
export function createKickRiderModel(): KickRiderModel {
  const [px, py, pz] = KICK_LAYOUT.steerPivot;
  const geometry = merged([
    ...bodyParts(),
    ...steerParts().map((g) => g.translate(px, py, pz)),
    wheelPart().translate(...KICK_LAYOUT.frontAxle),
    wheelPart().translate(...KICK_LAYOUT.rearAxle),
  ]);
  const material = kickMaterial();
  const { deckM, footFrontM, footRearM, footSideM } = KICK.stance;
  return {
    instantiate(): Group {
      const root = new Group();
      root.name = 'kick';
      const mesh = new Mesh(geometry, material);
      mesh.name = KICK_RIDER_MESH;
      mesh.castShadow = true;
      root.add(
        mesh,
        node(SCOOTER_NODES.gripLeft, [KICK_LAYOUT.gripX, KICK_LAYOUT.barM, pz]),
        node(SCOOTER_NODES.gripRight, [-KICK_LAYOUT.gripX, KICK_LAYOUT.barM, pz]),
        node(SCOOTER_NODES.footLeft, [footSideM, deckM, footFrontM]),
        node(SCOOTER_NODES.footRight, [-footSideM, deckM, footRearM]),
        node(SCOOTER_NODES.seat, [0, deckM, (footFrontM + footRearM) / 2]),
      );
      root.updateMatrixWorld(true);
      return root;
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** The shared material of every kick. */
export function kickMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
}

/** A node at a point of the kick's frame. */
function node(name: string, at: readonly [number, number, number]): Object3D {
  const o = new Object3D();
  o.name = name;
  o.position.set(...at);
  return o;
}

/** The kick as a ScooterModel: steer, wheels, grips, feet and the deck as the seat. */
export function createKickModel(): ScooterModel {
  const material = kickMaterial();
  const geometries = {
    body: merged(bodyParts()),
    stand: merged(standParts()),
    steer: merged(steerParts()),
    wheel: merged([wheelPart()]),
  };
  const mesh = (geometry: BufferGeometry, name: string): Mesh => {
    const m = new Mesh(geometry, material);
    m.name = name;
    m.castShadow = true;
    return m;
  };
  const root = new Group();
  root.name = 'kick';
  root.add(mesh(geometries.body, SCOOTER_NODES.body));
  root.add(mesh(geometries.stand, SCOOTER_NODES.stand));

  const [px, py, pz] = KICK_LAYOUT.steerPivot;
  const steer = new Group();
  steer.name = SCOOTER_NODES.steer;
  steer.position.set(px, py, pz);
  steer.add(mesh(geometries.steer, 'kick-stem'));
  const front = new Group();
  front.name = SCOOTER_NODES.frontWheel;
  front.position.set(0, KICK_LAYOUT.frontAxle[1] - py, KICK_LAYOUT.frontAxle[2] - pz);
  front.add(mesh(geometries.wheel, 'kick-wheel'));
  const bar = KICK_LAYOUT.barM - py;
  steer.add(
    front,
    node(SCOOTER_NODES.gripLeft, [KICK_LAYOUT.gripX, bar, 0]),
    node(SCOOTER_NODES.gripRight, [-KICK_LAYOUT.gripX, bar, 0]),
  );
  const rear = new Group();
  rear.name = SCOOTER_NODES.rearWheel;
  rear.position.set(...KICK_LAYOUT.rearAxle);
  rear.add(mesh(geometries.wheel, 'kick-wheel'));

  const { deckM, footFrontM, footRearM, footSideM } = KICK.stance;
  root.add(
    steer,
    rear,
    // Regular stance: the left foot in front, the right behind it.
    node(SCOOTER_NODES.footLeft, [footSideM, deckM, footFrontM]),
    node(SCOOTER_NODES.footRight, [-footSideM, deckM, footRearM]),
    node(SCOOTER_NODES.seat, [0, deckM, (footFrontM + footRearM) / 2]),
  );
  root.updateMatrixWorld(true);

  return {
    template: root,
    fallback: false,
    error: null,
    steerAxis: new Vector3(0, 1, 0),
    frontRadiusM: KICK_LAYOUT.wheelRadiusM,
    rearRadiusM: KICK_LAYOUT.wheelRadiusM,
    decalCount: 0,
    instantiate(shadowLayer?: number): Group {
      const object = root.clone(true);
      if (shadowLayer !== undefined) {
        object.traverse((child) => {
          if (child instanceof Mesh) child.layers.enable(shadowLayer);
        });
      }
      return object;
    },
    dispose(): void {
      for (const geometry of Object.values(geometries)) geometry.dispose();
      material.dispose();
    },
  };
}

/**
 * The rental's slow zone: like a real rental app's geofence, it brakes the kick down to the
 * zone's speed at this rate while it is faster, m/s². It never pushes.
 */
export const KICK_ZONE = { decelMps2: 5 } as const;

/** What the Walk asks of the vehicles: the rental kick under the player. */
export interface KickRental {
  /** Put the rental kick at (x, z), heading (0 looks +z), and mount it; false if it cannot. */
  ride(x: number, z: number, heading: number): boolean;
  /** Get off if on it and take the kick out of the world. */
  giveBack(): void;
  /** True while the player stands on the rental kick. */
  readonly riding: boolean;
  /** The slow zone's speed for the rental kick, m/s, or null for none (KICK_ZONE). */
  limit(mps: number | null): void;
}

let rental: KickRental | null = null;

/** createVehicles registers its rental; returns the undo. */
export function provideKickRental(port: KickRental): () => void {
  rental = port;
  return () => {
    if (rental === port) rental = null;
  };
}

/** The registered rental, or null in a world without vehicles (tests, the intro). */
export function kickRental(): KickRental | null {
  return rental;
}
