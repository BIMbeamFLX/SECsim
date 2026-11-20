/**
 * Small craft of the harbour: fishing boats, sailing yachts and motor boats, built from code
 * and drawn instanced. Each boat carries its own two paint colours and rocks on the swell in
 * the vertex shader.
 */
import {
  type BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  type IUniform,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { extendMaterial, insertAfter } from '../../../render/shader';
import { wavesGlsl } from '../sea/waves';
import { type HullSpec, ModelBuilder, Paint, type Rgb, rgb } from './model';

/** Kinds of small craft. */
export const BOAT_TYPES = ['fishing', 'sail', 'motor'] as const;
/** Kind of a small craft. */
export type BoatType = (typeof BOAT_TYPES)[number];

/** Overall size of each boat type at scale 1, metres. */
export const BOAT_SIZE: Record<BoatType, { length: number; beam: number }> = {
  fishing: { length: 6.2, beam: 2.1 },
  sail: { length: 10.6, beam: 3.3 },
  motor: { length: 7.4, beam: 2.6 },
};

/** One boat in the water. */
export interface BoatPlacement {
  type: BoatType;
  x: number;
  z: number;
  /** Heading, radians: 0 = bow towards +z (south), PI / 2 = bow towards +x (east). */
  yaw: number;
  scale: number;
  /** sRGB hex of the hull and of the trim. */
  hull: string;
  accent: string;
  /** Share of the open sea swell that reaches the boat, 0..1. */
  swell: number;
}

const WOOD = rgb('#9a7448');
const WOOD_DARK = rgb('#5d4630');
const ANTIFOUL = rgb('#6e2a22');
const DECK = rgb('#e6e1d4');
const WHITE = rgb('#f3f1ea');
const GLASS = rgb('#1c2a33');
const METAL = rgb('#b9bcc0');
const RUBBER = rgb('#1a1a1c');
const PAINTED: Rgb = [1, 1, 1];

const PROFILE = [
  [0, 0],
  [0.52, 0.1],
  [0.86, 0.42],
  [0.975, 0.78],
  [1, 1],
] as const;

function strips(below: Rgb): HullSpec['strips'] {
  return [
    { colour: below, paint: Paint.Fixed },
    { colour: below, paint: Paint.Fixed },
    { colour: PAINTED, paint: Paint.Hull },
    { colour: PAINTED, paint: Paint.Accent },
  ];
}

const FISHING_HULL: HullSpec = {
  length: BOAT_SIZE.fishing.length,
  beam: BOAT_SIZE.fishing.beam,
  draft: 0.42,
  freeboard: 0.55,
  sheerBow: 0.62,
  sheerStern: 0.36,
  transom: 0,
  widest: 0.47,
  bowPower: 2.1,
  sternPower: 2.3,
  bowRake: 0.5,
  sternRake: 0.3,
  stations: 8,
  profile: PROFILE,
  strips: strips(ANTIFOUL),
};

const SAIL_HULL: HullSpec = {
  length: BOAT_SIZE.sail.length,
  beam: BOAT_SIZE.sail.beam,
  draft: 0.7,
  freeboard: 1.02,
  sheerBow: 0.28,
  sheerStern: 0.06,
  transom: 0.6,
  widest: 0.42,
  bowPower: 1.9,
  sternPower: 2,
  bowRake: 1.1,
  sternRake: 0.5,
  stations: 9,
  profile: PROFILE,
  strips: strips(rgb('#27384a')),
};

const MOTOR_HULL: HullSpec = {
  length: BOAT_SIZE.motor.length,
  beam: BOAT_SIZE.motor.beam,
  draft: 0.4,
  freeboard: 0.86,
  sheerBow: 0.34,
  sheerStern: 0,
  transom: 0.9,
  widest: 0.3,
  bowPower: 1.7,
  sternPower: 2,
  bowRake: 0.9,
  sternRake: 0,
  stations: 8,
  profile: PROFILE,
  strips: strips(rgb('#2a3a4c')),
};

function fishingBoat(detail: boolean): ModelBuilder {
  const spec = FISHING_HULL;
  const m = new ModelBuilder();
  m.hull(detail ? spec : { ...spec, stations: 5 });
  const half = spec.length / 2;
  m.deck(spec, 0.12, 0.88, 0.62, WOOD_DARK, Paint.Fixed, 0.8);
  m.box(0, spec.freeboard + 0.5, half + 0.42, 0.11, 0.55, 0.14, PAINTED, Paint.Accent);
  m.box(0, spec.freeboard + 0.28, -half - 0.24, 0.1, 0.34, 0.12, PAINTED, Paint.Accent);
  if (!detail) return m;
  for (const z of [-1.5, -0.2, 1.2]) {
    m.box(0, spec.freeboard - 0.2, z, spec.beam * 0.86, 0.05, 0.26, WOOD, Paint.Fixed);
  }
  m.box(0, spec.freeboard - 0.5, -2.1, 0.5, 0.42, 0.6, PAINTED, Paint.Accent);
  m.tube([0.45, spec.freeboard + 0.02, -0.9], [0.55, spec.freeboard + 0.1, 2], 0.03, 0.03, 4, WOOD);
  return m;
}

function sailBoat(detail: boolean): ModelBuilder {
  const spec = SAIL_HULL;
  const m = new ModelBuilder();
  m.hull(detail ? spec : { ...spec, stations: 5 });
  m.deck(spec, 0, 1, 0.06, DECK);
  const deckY = spec.freeboard - 0.06;
  m.box(0, deckY, 0.9, 1.9, 0.48, 3.4, WHITE, Paint.Fixed, {
    topScaleX: 0.82,
    topScaleZ: 0.86,
    noBottom: true,
  });
  m.box(0, deckY + 0.01, -3.3, 1.5, 0.03, 2.2, WOOD, Paint.Fixed, { noBottom: true });
  const mastZ = 1.1;
  const mastTop = deckY + 13.2;
  const sides = detail ? 5 : 3;
  m.tube([0, deckY, mastZ], [0, mastTop, mastZ], 0.085, 0.06, sides, METAL);
  m.tube([0, deckY + 1.5, mastZ], [0, deckY + 1.35, mastZ - 4.4], 0.06, 0.05, sides, METAL);
  m.tube(
    [0, deckY + 1.62, mastZ - 0.15],
    [0, deckY + 1.5, mastZ - 4.2],
    0.17,
    0.13,
    sides,
    PAINTED,
    Paint.Accent,
  );
  if (!detail) return m;
  for (const side of [-1, 1]) {
    m.box(side * 0.86, deckY + 0.16, 0.9, 0.03, 0.16, 2.5, GLASS);
    m.tube([side * 1.45, deckY, mastZ - 0.3], [0, mastTop - 1, mastZ], 0.018, 0.018, 3, METAL);
  }
  const bow = spec.length / 2 + spec.bowRake - 0.15;
  m.tube([0, deckY + 0.1, bow], [0, mastTop - 0.4, mastZ], 0.018, 0.018, 3, METAL);
  m.tube([0, deckY + 0.1, -spec.length / 2], [0, mastTop, mastZ], 0.018, 0.018, 3, METAL);
  m.tube([-1.1, deckY + 7.2, mastZ], [1.1, deckY + 7.2, mastZ], 0.03, 0.03, 3, METAL);
  m.tube([0, deckY, -4.1], [0, deckY + 0.95, -4.1], 0.04, 0.04, 4, METAL);
  m.tube([-0.38, deckY + 0.95, -4.1], [0.38, deckY + 0.95, -4.1], 0.035, 0.035, 4, METAL);
  return m;
}

function motorBoat(detail: boolean): ModelBuilder {
  const spec = MOTOR_HULL;
  const m = new ModelBuilder();
  m.hull(detail ? spec : { ...spec, stations: 5 });
  const deckY = spec.freeboard - 0.05;
  m.deck(spec, 0.52, 1, 0.05, DECK);
  m.deck(spec, 0, 0.52, 0.62, DECK, Paint.Fixed, 0.9);
  m.box(0, deckY - 0.57, 0.55, 1.9, 1.05, 1.5, WHITE, Paint.Fixed, {
    topScaleX: 0.9,
    topScaleZ: 0.7,
    topShiftZ: -0.2,
    noBottom: true,
  });
  m.box(0, deckY + 0.48, 0.42, 1.74, 0.5, 0.9, GLASS, Paint.Fixed, {
    topScaleX: 0.9,
    topScaleZ: 0.5,
    topShiftZ: -0.35,
    noBottom: true,
  });
  m.box(0, deckY - 0.3, -spec.length / 2 - 0.22, 0.42, 0.75, 0.5, RUBBER, Paint.Fixed, {
    topScaleX: 0.8,
    topScaleZ: 0.8,
  });
  if (!detail) return m;
  m.box(0, deckY + 0.98, 0.05, 1.8, 0.06, 1.7, PAINTED, Paint.Accent);
  for (const side of [-1, 1]) {
    m.tube([side * 0.8, deckY - 0.1, -0.7], [side * 0.8, deckY + 0.98, -0.7], 0.03, 0.03, 4, METAL);
  }
  m.box(0, deckY - 0.57, -1.9, 1.7, 0.42, 0.55, PAINTED, Paint.Accent);
  return m;
}

/** Model of a boat type; without detail the hull is coarser and fittings are left out. */
export function buildBoatModel(type: BoatType, detail = true): ModelBuilder {
  if (type === 'fishing') return fishingBoat(detail);
  if (type === 'sail') return sailBoat(detail);
  return motorBoat(detail);
}

/** GLSL: rock a floating instance on the long swell; needs uSecTime and aMotion. */
export const FLOAT_VERTEX = /* glsl */ `
#ifdef USE_INSTANCING
{
  vec3 secOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 secWave = secFloatWave(secOrigin.xz, uSecTime) * aMotion.x;
  vec3 secAxisX = normalize(instanceMatrix[0].xyz);
  vec3 secAxisZ = normalize(instanceMatrix[2].xyz);
  float secSize = length(instanceMatrix[0].xyz);
  float secRoll = dot(secWave.yz, secAxisX.xz) * aMotion.y
    + sin(uSecTime * aMotion.z + aMotion.w) * 0.022 * aMotion.y;
  float secPitch = dot(secWave.yz, secAxisZ.xz) + sin(uSecTime * 0.7 + aMotion.w * 1.7) * 0.008;
  vec3 secP = transformed;
  transformed.y += secWave.x / secSize + secRoll * secP.x + secPitch * secP.z;
  transformed.x -= secRoll * secP.y;
  transformed.z -= secPitch * secP.y;
}
#endif
`;

/** Material shared by all boats: vertex colours, two instance paints, floating motion. */
export function createBoatMaterial(time: IUniform<number>): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0,
    side: DoubleSide,
  });
  return extendMaterial(material, {
    key: 'harbour-boat',
    uniforms: { uSecTime: time },
    edit(shader) {
      shader.vertexShader = insertAfter(
        shader.vertexShader,
        'common',
        `uniform float uSecTime;
attribute float paint;
attribute vec3 aHull;
attribute vec3 aAccent;
attribute vec4 aMotion;
${wavesGlsl()}`,
      );
      shader.vertexShader = insertAfter(
        shader.vertexShader,
        'color_vertex',
        `#ifdef USE_INSTANCING
  if (paint > 1.5) vColor.rgb *= aAccent;
  else if (paint > 0.5) vColor.rgb *= aHull;
#endif`,
      );
      shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', FLOAT_VERTEX);
    },
  });
}

/** Instanced mesh of all boats of one type. Geometry is owned by the mesh. */
export function createBoatInstances(
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  boats: readonly BoatPlacement[],
  seaY: number,
  phase: (index: number) => number,
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, boats.length);
  const hull = new Float32Array(boats.length * 3);
  const accent = new Float32Array(boats.length * 3);
  const motion = new Float32Array(boats.length * 4);
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  const up = new Vector3(0, 1, 0);
  boats.forEach((boat, i) => {
    position.set(boat.x, seaY, boat.z);
    rotation.setFromAxisAngle(up, boat.yaw);
    scale.setScalar(boat.scale);
    mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
    hull.set(rgb(boat.hull), i * 3);
    accent.set(rgb(boat.accent), i * 3);
    const r = phase(i);
    const small = boat.type === 'fishing' ? 1.6 : 1;
    motion.set([boat.swell, small, 0.9 + r * 0.8, r * 6.2832], i * 4);
  });
  geometry.setAttribute('aHull', new InstancedBufferAttribute(hull, 3));
  geometry.setAttribute('aAccent', new InstancedBufferAttribute(accent, 3));
  geometry.setAttribute('aMotion', new InstancedBufferAttribute(motion, 4));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.computeBoundingBox();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
