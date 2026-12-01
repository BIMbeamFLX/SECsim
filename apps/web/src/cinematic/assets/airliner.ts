/**
 * Procedural narrow-body airliner for the intro: fuselage, low swept wings with winglets, two
 * underwing engines, tail, painted windows and doors, lights and retractable gear.
 *
 * Invented livery, no airline: white body, an orange line under the windows, grey belly and an
 * invented tail mark (an orange disc with a white wave). No name, no type badge.
 *
 * Plane frame, metres: nose towards -z, up +y, right wing towards +x; origin on the fuselage
 * axis halfway along the body. Three detail levels in one LOD object.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  LOD,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  Vector2,
  Vector3,
} from 'three';
import { type Art2dKey, withArt2d } from '../../art2d';

/** Main dimensions and attachment points, metres, plane frame. */
export const AIRLINER = {
  lengthM: 36,
  spanM: 34,
  fuselageRadiusM: 1.98,
  /** Fuselage axis above the ground with the gear down and the plane level. */
  axisHeightM: 3.9,
  /** Ground contact point of the main gear (centre between both legs). */
  mainGearContact: new Vector3(0, -3.9, 1.2),
  /** Camera distance at which the levels switch, metres. */
  lodDistancesM: [0, 650, 2600] as const,
  /** Eye point of a left window seat behind the wing, plane frame. */
  leftWindowEye: new Vector3(-1.5, 0.35, 5.5),
} as const;

/** Colours of the invented livery, sRGB hex. */
export const LIVERY = {
  body: '#f6f7f8',
  belly: '#c9ced3',
  stripe: '#f0801a',
  stripeDark: '#c95f0a',
  window: '#1d2630',
  wing: '#d9dde1',
  metal: '#8c939a',
  tyre: '#0d0d0e',
} as const;

/** Options of createAirliner. */
export interface AirlinerOptions {
  /** Paint the livery on a canvas texture (needs a DOM); default true when a DOM exists. */
  textures?: boolean;
}

/** Light switches of the airliner. */
export interface AirlinerLights {
  /** Landing and taxi lights in the wing roots and on the nose gear. */
  landing: boolean;
}

/** The airliner with its animation controls. */
export interface Airliner {
  /** Put this in the scene; it holds the LOD levels. */
  readonly object: LOD;
  /** Gear extension, 0 retracted .. 1 down and locked. */
  setGear(extension: number): void;
  /** Turn the wheels by an angle, radians (rolling on the runway). */
  setWheelSpin(angle: number): void;
  setLights(lights: AirlinerLights): void;
  /** Blink beacons and strobes; seconds of any steady clock. */
  update(timeS: number): void;
  /** Triangles of each level, finest first. */
  triangles(): number[];
  dispose(): void;
}

type Ring = Vector3[];

/** Detail of one level. */
interface Detail {
  rings: number;
  segments: number;
  airfoil: number;
  lathe: number;
  gear: boolean;
  lights: boolean;
}

const DETAILS: readonly Detail[] = [
  { rings: 56, segments: 40, airfoil: 18, lathe: 28, gear: true, lights: true },
  { rings: 26, segments: 18, airfoil: 10, lathe: 14, gear: true, lights: true },
  { rings: 10, segments: 8, airfoil: 6, lathe: 8, gear: false, lights: false },
];

const HALF_LENGTH = AIRLINER.lengthM / 2;
const R = AIRLINER.fuselageRadiusM;
/** Share of the length taken by the nose and by the tail cone. */
const NOSE_SHARE = 0.12;
const TAIL_SHARE = 0.34;

/** Fuselage cross-section at a share t of the length (0 nose .. 1 tail). */
export function fuselageSection(t: number): { rx: number; ry: number; cy: number } {
  if (t < NOSE_SHARE) {
    const s = t / NOSE_SHARE;
    const f = Math.sqrt(Math.max(0, 1 - (1 - s) ** 2.3));
    return { rx: R * f, ry: R * 1.04 * f, cy: -0.32 * (1 - s) ** 2 };
  }
  if (t <= 1 - TAIL_SHARE) return { rx: R, ry: R * 1.04, cy: 0 };
  const s = (t - (1 - TAIL_SHARE)) / TAIL_SHARE;
  const top = R * 1.04 - 0.3 * s * s;
  const bottom = -R * 1.04 + (R * 1.04 + 0.95) * s ** 1.45;
  return { rx: R * (1 - 0.86 * s ** 1.25), ry: (top - bottom) / 2, cy: (top + bottom) / 2 };
}

/** Indexed surface through rings of equal length; closed around, open along. */
function loft(rings: readonly Ring[], closed: boolean, uAround = true): BufferGeometry {
  const count = rings[0].length;
  const columns = closed ? count + 1 : count;
  const positions = new Float32Array(rings.length * columns * 3);
  const uvs = new Float32Array(rings.length * columns * 2);
  rings.forEach((ring, i) => {
    for (let j = 0; j < columns; j += 1) {
      const p = ring[j % count];
      const o = i * columns + j;
      positions.set([p.x, p.y, p.z], o * 3);
      const along = i / (rings.length - 1);
      const around = j / (columns - 1);
      uvs.set(uAround ? [along, around] : [around, along], o * 2);
    }
  });
  const indices: number[] = [];
  for (let i = 0; i < rings.length - 1; i += 1) {
    for (let j = 0; j < columns - 1; j += 1) {
      const a = i * columns + j;
      const b = a + columns;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Fan cap closing a ring at its centroid. */
function cap(ring: Ring, flip: boolean): BufferGeometry {
  const centre = ring.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(ring.length);
  const positions = [centre, ...ring].flatMap((p) => [p.x, p.y, p.z]);
  const indices: number[] = [];
  for (let j = 0; j < ring.length; j += 1) {
    const a = 1 + j;
    const b = 1 + ((j + 1) % ring.length);
    if (flip) indices.push(0, b, a);
    else indices.push(0, a, b);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array((ring.length + 1) * 2), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Mirror a geometry across x = 0 and keep its faces pointing outwards. */
export function mirrorX(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone();
  geometry.scale(-1, 1, 1);
  const index = geometry.getIndex();
  if (index) {
    const array = index.array;
    for (let i = 0; i < array.length; i += 3) {
      const swap = array[i + 1];
      array[i + 1] = array[i + 2];
      array[i + 2] = swap;
    }
    index.needsUpdate = true;
  }
  geometry.computeVertexNormals();
  return geometry;
}

function fuselageGeometry(detail: Detail): BufferGeometry {
  const rings: Ring[] = [];
  for (let i = 0; i < detail.rings; i += 1) {
    // Denser rings at the nose and the tail, where the shape changes fast.
    const u = i / (detail.rings - 1);
    const t = u < 0.5 ? 0.5 * (2 * u) ** 1.35 : 1 - 0.5 * (2 - 2 * u) ** 1.15;
    const { rx, ry, cy } = fuselageSection(t);
    const z = -HALF_LENGTH + t * AIRLINER.lengthM;
    const ring: Ring = [];
    for (let j = 0; j < detail.segments; j += 1) {
      // Angle from the top, clockwise seen from behind: 90 degrees is the right side (+x).
      const a = (j / detail.segments) * Math.PI * 2;
      ring.push(new Vector3(rx * Math.sin(a), cy + ry * Math.cos(a), z));
    }
    rings.push(ring);
  }
  return loft(rings, true);
}

// Chord runs 0 (leading edge) .. 1 (trailing edge); thickness and camber are shares of it.
/** Closed airfoil outline in the (chord, thickness) plane, upper surface first. */
export function airfoil(points: number, thickness: number, camber: number): Vector2[] {
  const half = Math.max(3, Math.floor(points / 2));
  const out: Vector2[] = [];
  const shape = (c: number): number =>
    5 * thickness * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 -
      0.1036 * c ** 4);
  const mean = (c: number): number => camber * 4 * c * (1 - c);
  for (let i = 0; i <= half; i += 1) {
    const c = 1 - (1 - Math.cos((i / half) * Math.PI)) / 2;
    out.push(new Vector2(c, mean(c) + shape(c)));
  }
  for (let i = 1; i < half; i += 1) {
    const c = (1 - Math.cos((i / half) * Math.PI)) / 2;
    out.push(new Vector2(c, mean(c) - shape(c)));
  }
  return out;
}

/** One lifting-surface section: leading edge point, chord along +z, thickness axis. */
interface Section {
  lead: Vector3;
  chord: number;
  /** Unit vector of the thickness direction (up for wings, sideways for the fin). */
  normal: Vector3;
}

function surfaceGeometry(
  sections: readonly Section[],
  points: number,
  thickness: number,
  camber: number,
): BufferGeometry[] {
  const outline = airfoil(points, thickness, camber);
  const rings = sections.map((s) =>
    outline.map((p) => s.lead.clone().add(new Vector3(0, 0, p.x * s.chord)).addScaledVector(
      s.normal,
      p.y * s.chord,
    )),
  );
  return [loft(rings, true, false), cap(rings[0], true), cap(rings[rings.length - 1], false)];
}

/** Right wing from the root (inside the fuselage) to the tip, plus the winglet. */
function wingGeometry(detail: Detail): BufferGeometry[] {
  const dihedral = Math.tan((5 * Math.PI) / 180);
  const sweep = Math.tan((25 * Math.PI) / 180);
  const up = new Vector3(0, 1, 0);
  const station = (x: number, chord: number): Section => ({
    lead: new Vector3(x, -1.25 + x * dihedral, -4.2 + x * sweep),
    chord,
    normal: up,
  });
  const tipX = AIRLINER.spanM / 2 - 0.25;
  const wing = surfaceGeometry(
    [station(0.6, 7.4), station(2.2, 6.6), station(6.2, 4.3), station(tipX, 1.55)],
    detail.airfoil,
    0.12,
    0.025,
  );
  const tip = station(tipX, 1.55);
  const winglet = surfaceGeometry(
    [
      { lead: tip.lead.clone().add(new Vector3(-0.05, 0.02, 0.05)), chord: 1.5, normal: up },
      {
        lead: tip.lead.clone().add(new Vector3(0.28, 0.55, 0.45)),
        chord: 1.15,
        normal: new Vector3(-0.75, 0.66, 0).normalize(),
      },
      {
        lead: tip.lead.clone().add(new Vector3(0.45, 2.3, 1.25)),
        chord: 0.55,
        normal: new Vector3(-1, 0.1, 0).normalize(),
      },
    ],
    detail.airfoil,
    0.08,
    0,
  );
  return [...wing, ...winglet];
}

function stabiliserGeometry(detail: Detail): BufferGeometry[] {
  const dihedral = Math.tan((6 * Math.PI) / 180);
  const sweep = Math.tan((31 * Math.PI) / 180);
  const up = new Vector3(0, 1, 0);
  const station = (x: number, chord: number): Section => ({
    lead: new Vector3(x, 0.75 + x * dihedral, 13.3 + x * sweep),
    chord,
    normal: up,
  });
  return surfaceGeometry([station(0.3, 3.6), station(6.2, 1.35)], detail.airfoil, 0.1, 0);
}

function finGeometry(detail: Detail): BufferGeometry[] {
  const sweep = Math.tan((36 * Math.PI) / 180);
  const side = new Vector3(1, 0, 0);
  const station = (y: number, chord: number): Section => ({
    lead: new Vector3(0, y, 11.0 + (y - 1.6) * sweep),
    chord,
    normal: side,
  });
  return surfaceGeometry(
    [station(1.25, 6.3), station(2.0, 5.6), station(7.6, 2.2)],
    detail.airfoil,
    0.11,
    0,
  );
}

/** Planar UVs from two axes, scaled to a box: for the fin and its painted mark. */
function planarUv(geometry: BufferGeometry, axisU: 'x' | 'y' | 'z', axisV: 'x' | 'y' | 'z'): void {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const position = geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  if (!box) return;
  const min = box.min;
  const size = box.getSize(new Vector3());
  for (let i = 0; i < position.count; i += 1) {
    const p = new Vector3().fromBufferAttribute(position, i);
    uv[i * 2] = (p[axisU] - min[axisU]) / Math.max(size[axisU], 1e-6);
    uv[i * 2 + 1] = (p[axisV] - min[axisV]) / Math.max(size[axisV], 1e-6);
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
}

/** Nacelle profile (radius, position along the axis from the inlet), metres. */
const NACELLE: readonly [number, number][] = [
  [0.86, 0.0],
  [0.98, -0.06],
  [1.06, -0.3],
  [1.08, -1.0],
  [1.04, -2.2],
  [0.9, -3.4],
  [0.7, -4.2],
  [0.55, -4.25],
];

function nacelleGeometry(detail: Detail): BufferGeometry {
  const profile = NACELLE.map(([r, y]) => new Vector2(r, y));
  const geometry = new LatheGeometry(profile, detail.lathe);
  // Lathe axis is +y; the inlet must face forward (-z).
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/**
 * Side profile of the pylon (z back from the inlet, y up from the engine axis), metres: it sits
 * on the top of the nacelle, follows it back to the exhaust and sweeps up into the underside of
 * the wing (about 1.4 m above the axis there), with a curved leading edge. The old one was a
 * 4 m box standing proud of the wing's leading edge (audit 2026-11-26, s18).
 */
const PYLON = {
  base: [[0.9, 0.98], [2.4, 0.96], [3.6, 0.86], [4.35, 0.62]] as const,
  top: [[5.7, 1.5], [2.9, 1.5]] as const,
  nose: [1.35, 1.32] as const,
  widthM: 0.26,
  bevelM: 0.05,
} as const;

function pylonGeometry(): BufferGeometry {
  const shape = new Shape();
  const [first, ...rest] = PYLON.base;
  shape.moveTo(first[0], first[1]);
  for (const [z, y] of rest) shape.lineTo(z, y);
  for (const [z, y] of PYLON.top) shape.lineTo(z, y);
  shape.quadraticCurveTo(PYLON.nose[0], PYLON.nose[1], first[0], first[1]);
  const geometry = new ExtrudeGeometry(shape, {
    depth: PYLON.widthM - 2 * PYLON.bevelM,
    bevelEnabled: true,
    bevelThickness: PYLON.bevelM,
    bevelSize: PYLON.bevelM * 0.6,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Shape x is the engine's z, its y is up; the extrusion becomes the width across x.
  geometry.rotateY(-Math.PI / 2);
  geometry.translate((PYLON.widthM - 2 * PYLON.bevelM) / 2, 0, 0);
  return geometry;
}

/**
 * A tyre turned on the lathe: rounded shoulders, the sidewall stepping in to the rim, axis
 * along x. Plain cylinders read as wooden discs at 3 m (s18).
 */
function tyreGeometry(radiusM: number, widthM: number, segments: number): BufferGeometry {
  const w = widthM / 2;
  const profile = [
    [radiusM * 0.62, -w * 0.9],
    [radiusM * 0.8, -w],
    [radiusM * 0.95, -w * 0.92],
    [radiusM, -w * 0.6],
    [radiusM, w * 0.6],
    [radiusM * 0.95, w * 0.92],
    [radiusM * 0.8, w],
    [radiusM * 0.62, w * 0.9],
  ].map(([r, y]) => new Vector2(r, y));
  return new LatheGeometry(profile, segments).rotateZ(Math.PI / 2);
}

/** The wheel inside a tyre: a dished rim, the hub and its cap. */
function rimGeometry(radiusM: number, widthM: number, segments: number): BufferGeometry {
  const w = widthM / 2;
  const profile = [
    [0.001, -w * 0.55],
    [radiusM * 0.22, -w * 0.55],
    [radiusM * 0.26, -w * 0.7],
    [radiusM * 0.5, -w * 0.62],
    [radiusM * 0.64, -w * 0.9],
    [radiusM * 0.64, w * 0.9],
    [radiusM * 0.5, w * 0.62],
    [radiusM * 0.26, w * 0.7],
    [radiusM * 0.22, w * 0.55],
    [0.001, w * 0.55],
  ].map(([r, y]) => new Vector2(r, y));
  const geometry = new LatheGeometry(profile, segments).rotateZ(Math.PI / 2);
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  const diameter = 1.28 * radiusM;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, 0.5 + position.getZ(i) / diameter, 0.5 + position.getY(i) / diameter);
  }
  return geometry;
}

/** Engine centre, right side; the left one is mirrored. */
const ENGINE_CENTRE = new Vector3(5.75, -2.25, -4.7);

interface Materials {
  livery: MeshStandardMaterial;
  wing: MeshStandardMaterial;
  fin: MeshStandardMaterial;
  nacelle: MeshStandardMaterial;
  metal: MeshStandardMaterial;
  rim: MeshStandardMaterial;
  dark: MeshStandardMaterial;
  tyre: MeshStandardMaterial;
  red: MeshBasicMaterial;
  green: MeshBasicMaterial;
  white: MeshBasicMaterial;
  landing: MeshBasicMaterial;
}

/** Draw the fuselage livery: x along the body (nose left), y around it from the top. */
function paintLivery(canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const w = canvas.width;
  const h = canvas.height;
  const along = (t: number): number => t * w;
  const around = (deg: number): number => (deg / 360) * h;
  g.fillStyle = LIVERY.body;
  g.fillRect(0, 0, w, h);
  g.fillStyle = LIVERY.belly;
  g.fillRect(0, around(128), w, around(232) - around(128));
  const blend = g.createLinearGradient(0, around(118), 0, around(128));
  blend.addColorStop(0, LIVERY.body);
  blend.addColorStop(1, LIVERY.belly);
  g.fillStyle = blend;
  g.fillRect(0, around(118), w, around(10));
  g.fillRect(0, around(232), w, around(10));
  // Orange line under the windows on both sides, rising into the tail.
  for (const side of [1, -1]) {
    g.fillStyle = LIVERY.stripe;
    g.beginPath();
    const base = side > 0 ? 96 : 264;
    const width = 7;
    g.moveTo(along(0.06), around(base));
    g.lineTo(along(0.66), around(base));
    g.quadraticCurveTo(along(0.86), around(base), along(0.99), around(base - side * 62));
    g.lineTo(along(0.99), around(base - side * 62 + side * width));
    g.quadraticCurveTo(along(0.86), around(base + side * width), along(0.66),
      around(base + side * width));
    g.lineTo(along(0.06), around(base + side * width));
    g.closePath();
    g.fill();
    g.fillStyle = LIVERY.stripeDark;
    g.fillRect(along(0.06), around(base + side * width), along(0.6), side * around(1.2));
  }
  // Cabin windows: rounded, 0.53 m pitch, both sides.
  const pitch = 0.53 / AIRLINER.lengthM;
  g.fillStyle = LIVERY.window;
  for (const deg of [74, 286]) {
    for (let t = 0.165; t < 0.63; t += pitch) {
      if (Math.abs(t - 0.405) < 0.012 || Math.abs(t - 0.435) < 0.012) continue;
      const ww = (0.25 / AIRLINER.lengthM) * w;
      const wh = around(11);
      roundRect(g, along(t) - ww / 2, around(deg) - wh / 2, ww, wh, ww * 0.45);
    }
  }
  // Cockpit windows.
  for (const deg of [26, 334, 56, 304]) {
    const ww = (0.75 / AIRLINER.lengthM) * w;
    roundRect(g, along(0.085) - ww / 2, around(deg) - around(7), ww, around(14), 6);
  }
  // Door outlines.
  g.strokeStyle = '#9aa2aa';
  g.lineWidth = 2;
  for (const deg of [74, 286]) {
    for (const t of [0.148, 0.405, 0.435, 0.645]) {
      const dw = ((t > 0.3 && t < 0.5 ? 0.55 : 0.85) / AIRLINER.lengthM) * w;
      const dh = around(t > 0.3 && t < 0.5 ? 22 : 44);
      g.beginPath();
      g.roundRect(along(t) - dw / 2, around(deg) - dh * 0.4, dw, dh, 8);
      g.stroke();
    }
  }
}

function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

/** The painted tail mark (ORDERS-b4.md `b4-cb-fin-mark`): the disc fills its square but 4 %. */
export const FIN_MARK_ART = 'cabin-fin-mark' satisfies Art2dKey;

/** The tail mark on the fin texture, as fractions of its side: centre and disc radius. */
export const FIN_MARK = { u: 0.68, v: 0.5, radius: 0.17, margin: 0.04 } as const;

/**
 * Invented tail mark: an orange disc with a white wave, centred on the fin; the painted decal
 * (alpha) once it has loaded, the code's disc until then. The stripes stay code.
 */
function paintFin(canvas: HTMLCanvasElement, image: CanvasImageSource | null = null): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const s = canvas.width;
  g.fillStyle = LIVERY.body;
  g.fillRect(0, 0, s, s);
  // u runs along the fin chord (nose to tail), v up the fin; the mark sits high on it.
  const cx = s * FIN_MARK.u;
  const cy = s * FIN_MARK.v;
  const r = s * FIN_MARK.radius;
  if (image) {
    // The disc meets the code disc's radius; its 4 % margin lies outside.
    const half = r / (1 - 2 * FIN_MARK.margin);
    g.drawImage(image, cx - half, cy - half, half * 2, half * 2);
    g.fillStyle = LIVERY.stripe;
    g.fillRect(0, s * 0.94, s, s * 0.06);
    return;
  }
  g.fillStyle = LIVERY.stripe;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.clip();
  g.strokeStyle = '#ffffff';
  g.lineWidth = r * 0.24;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i <= 40; i += 1) {
    const x = cx - r * 1.1 + (i / 40) * r * 2.2;
    const y = cy + Math.sin((i / 40) * Math.PI * 2.2) * r * 0.22;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.restore();
  g.fillStyle = LIVERY.stripe;
  g.fillRect(0, s * 0.94, s, s * 0.06);
}

function canvasTexture(width: number, height: number, paint: (c: HTMLCanvasElement) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Face-on paint for both sides of the rim. The recesses rotate with the wheel at touchdown. */
function paintWheel(canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const r = canvas.width / 2;
  g.translate(r, r);
  g.scale(r, r);
  g.fillStyle = '#a8acac';
  g.fillRect(-1, -1, 2, 2);
  for (let i = 0; i < 8; i++) {
    g.rotate(Math.PI / 4);
    g.fillStyle = '#43494b';
    g.beginPath();
    g.ellipse(.60, 0, .11, .135, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#cdd1ce';
    g.beginPath();
    g.arc(.36, .14, .045, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#666d70';
  g.lineWidth = .028;
  g.beginPath();
  g.arc(0, 0, .86, 0, Math.PI * 2);
  g.stroke();
}

function createMaterials(useTextures: boolean): { materials: Materials; textures: Texture[] } {
  const textures: Texture[] = [];
  const livery = new MeshStandardMaterial({ color: LIVERY.body, roughness: 0.38, metalness: 0.1 });
  const fin = new MeshStandardMaterial({ color: LIVERY.body, roughness: 0.38, metalness: 0.1 });
  const rim = new MeshStandardMaterial({color: LIVERY.metal, roughness: .44, metalness: .50});
  if (useTextures) {
    const body = canvasTexture(2048, 512, paintLivery);
    const mark = canvasTexture(512, 512, (canvas) => paintFin(canvas));
    void withArt2d(FIN_MARK_ART, (_url, image) => {
      paintFin(mark.image as HTMLCanvasElement, image);
      mark.needsUpdate = true;
    });
    livery.map = body;
    livery.color.set('#ffffff');
    fin.map = mark;
    fin.color.set('#ffffff');
    rim.map = canvasTexture(128, 128, paintWheel);
    rim.color.set('#ffffff');
    textures.push(body, mark, rim.map);
  }
  const light = (hex: string): MeshBasicMaterial => {
    const material = new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(6) });
    material.toneMapped = false;
    return material;
  };
  return {
    materials: {
      livery,
      rim,
      wing: new MeshStandardMaterial({ color: LIVERY.wing, roughness: 0.45, metalness: 0.15 }),
      fin,
      nacelle: new MeshStandardMaterial({ color: LIVERY.body, roughness: 0.3, metalness: 0.2 }),
      metal: new MeshStandardMaterial({ color: LIVERY.metal, roughness: 0.35, metalness: 0.8 }),
      dark: new MeshStandardMaterial({ color: '#2a2e33', roughness: 0.6, metalness: 0.4 }),
      tyre: new MeshStandardMaterial({ color: LIVERY.tyre, roughness: 0.9, metalness: 0 }),
      red: light('#ff2a1a'),
      green: light('#26ff5a'),
      white: light('#ffffff'),
      landing: light('#fff4dc'),
    },
    textures,
  };
}

/** Gear leg with wheels; pivot at the group origin, the leg hangs along -y. */
function gearLeg(
  materials: Materials,
  lengthM: number,
  wheelRadiusM: number,
  wheelGapM: number,
  segments: number,
): { leg: Group; wheels: Group } {
  const leg = new Group();
  const barrel = [
    new Vector2(.13, -lengthM), new Vector2(.13, -.62 * lengthM),
    new Vector2(.21, -.62 * lengthM), new Vector2(.21, -.54 * lengthM),
    new Vector2(.17, -.54 * lengthM), new Vector2(.17, 0),
  ];
  const strut = new Mesh(new LatheGeometry(barrel, segments), materials.metal);
  leg.add(strut);
  const wheels = new Group();
  wheels.position.y = -lengthM;
  const axle = new Mesh(
    new CylinderGeometry(0.09, 0.09, wheelGapM + 0.4, segments).rotateZ(Math.PI / 2),
    materials.metal,
  );
  wheels.add(axle);
  const tyreShape = tyreGeometry(wheelRadiusM, 0.36, segments * 2);
  const rimShape = rimGeometry(wheelRadiusM, 0.36, segments * 2);
  for (const side of [-1, 1]) {
    const tyre = new Mesh(tyreShape, materials.tyre);
    tyre.position.x = (side * wheelGapM) / 2;
    const hub = new Mesh(rimShape, materials.rim);
    hub.name = 'wheel-rim';
    hub.position.x = tyre.position.x;
    wheels.add(tyre, hub);
  }
  leg.add(wheels);
  return { leg, wheels };
}

interface Level {
  root: Group;
  gear: { pivot: Group; retracted: 'in-left' | 'in-right' | 'forward' }[];
  wheels: Group[];
  beacons: Mesh[];
  strobes: Mesh[];
  landing: Mesh[];
}

function buildLevel(detail: Detail, m: Materials): Level {
  const root = new Group();
  const level: Level = { root, gear: [], wheels: [], beacons: [], strobes: [], landing: [] };
  const add = (geometry: BufferGeometry, material: Material, name: string): Mesh => {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  add(fuselageGeometry(detail), m.livery, 'fuselage');
  for (const part of wingGeometry(detail)) {
    add(part, m.wing, 'wing-right');
    add(mirrorX(part), m.wing, 'wing-left');
  }
  for (const part of stabiliserGeometry(detail)) {
    add(part, m.wing, 'stabiliser-right');
    add(mirrorX(part), m.wing, 'stabiliser-left');
  }
  for (const part of finGeometry(detail)) {
    planarUv(part, 'z', 'y');
    add(part, m.fin, 'fin');
  }
  const nacelle = nacelleGeometry(detail);
  const pylonShape = pylonGeometry();
  for (const side of [1, -1]) {
    const engine = new Group();
    engine.position.set(ENGINE_CENTRE.x * side, ENGINE_CENTRE.y, ENGINE_CENTRE.z);
    const shell = new Mesh(nacelle, m.nacelle);
    shell.castShadow = true;
    shell.name = 'nacelle';
    const fan = new Mesh(new CylinderGeometry(0.84, 0.84, 0.05, detail.lathe), m.dark);
    fan.rotation.x = Math.PI / 2;
    fan.position.z = 0.45;
    const spinner = new Mesh(
      new SphereGeometry(0.3, detail.lathe / 2, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      m.metal,
    );
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = 0.42;
    const exhaust = new Mesh(new CylinderGeometry(0.3, 0.52, 0.9, detail.lathe), m.dark);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.z = 4.5;
    // Pylon: a blade from the top of the nacelle up into the underside of the wing.
    const pylon = new Mesh(pylonShape, m.wing);
    pylon.name = 'pylon';
    pylon.castShadow = true;
    engine.add(shell, fan, spinner, exhaust, pylon);
    root.add(engine);
  }
  if (detail.gear) {
    const segments = Math.max(6, detail.lathe / 2);
    for (const side of [1, -1]) {
      const pivot = new Group();
      pivot.name = side > 0 ? 'gear-right' : 'gear-left';
      pivot.position.set(side * 3.8, -1.55, AIRLINER.mainGearContact.z);
      const { leg, wheels } = gearLeg(m, 1.78, 0.58, 0.95, segments);
      pivot.add(leg);
      root.add(pivot);
      level.gear.push({ pivot, retracted: side > 0 ? 'in-right' : 'in-left' });
      level.wheels.push(wheels);
    }
    const nose = new Group();
    nose.name = 'gear-nose';
    nose.position.set(0, -1.7, -13.4);
    const { leg, wheels } = gearLeg(m, 1.8, 0.4, 0.42, segments);
    nose.add(leg);
    root.add(nose);
    level.gear.push({ pivot: nose, retracted: 'forward' });
    level.wheels.push(wheels);
    const taxi = new Mesh(new SphereGeometry(0.1, 6, 4), m.landing);
    taxi.position.set(0, -1.1, 0.05);
    leg.add(taxi);
    level.landing.push(taxi);
  }
  if (detail.lights) {
    const tipX = AIRLINER.spanM / 2 - 0.2;
    const tipY = -1.25 + tipX * Math.tan((5 * Math.PI) / 180);
    const tipZ = -4.2 + tipX * Math.tan((25 * Math.PI) / 180);
    const dot = (material: Material, x: number, y: number, z: number, r: number): Mesh => {
      const mesh = new Mesh(new SphereGeometry(r, 6, 4), material);
      mesh.position.set(x, y, z);
      root.add(mesh);
      return mesh;
    };
    dot(m.green, tipX, tipY, tipZ + 0.3, 0.12);
    dot(m.red, -tipX, tipY, tipZ + 0.3, 0.12);
    dot(m.white, 0, 1.0, HALF_LENGTH - 0.05, 0.1);
    level.strobes.push(dot(m.white, tipX, tipY, tipZ + 1.2, 0.1));
    level.strobes.push(dot(m.white, -tipX, tipY, tipZ + 1.2, 0.1));
    level.beacons.push(dot(m.red, 0, R * 1.04 + 0.05, 0.5, 0.13));
    level.beacons.push(dot(m.red, 0, -R * 1.04 - 0.05, 2.5, 0.13));
    for (const side of [1, -1]) {
      const lamp = dot(m.landing, side * 2.6, -1.05, -3.9, 0.16);
      level.landing.push(lamp);
    }
  }
  return level;
}

/** Create the airliner; see AIRLINER for its frame and dimensions. */
export function createAirliner(options: AirlinerOptions = {}): Airliner {
  const useTextures = options.textures ?? typeof document !== 'undefined';
  const { materials, textures } = createMaterials(useTextures);
  const lod = new LOD();
  lod.name = 'airliner';
  const levels = DETAILS.map((detail) => buildLevel(detail, materials));
  levels.forEach((level, i) => lod.addLevel(level.root, AIRLINER.lodDistancesM[i]));
  let landing = false;
  let gearExtension = 1;

  const api: Airliner = {
    object: lod,
    setGear(extension: number): void {
      gearExtension = Math.min(Math.max(extension, 0), 1);
      const folded = (1 - gearExtension) * (Math.PI / 2);
      for (const level of levels) {
        for (const { pivot, retracted } of level.gear) {
          pivot.visible = gearExtension > 0.02;
          pivot.rotation.set(0, 0, 0);
          if (retracted === 'in-right') pivot.rotation.z = folded;
          else if (retracted === 'in-left') pivot.rotation.z = -folded;
          else pivot.rotation.x = -folded;
        }
      }
      api.setLights({ landing });
    },
    setWheelSpin(angle: number): void {
      for (const level of levels) for (const wheels of level.wheels) wheels.rotation.x = angle;
    },
    setLights(lights: AirlinerLights): void {
      landing = lights.landing;
      for (const level of levels) {
        for (const lamp of level.landing) lamp.visible = landing && gearExtension > 0.5;
      }
    },
    update(timeS: number): void {
      const beaconOn = timeS % 1.2 < 0.12;
      const strobeOn = timeS % 1.0 < 0.05 || (timeS % 1.0 > 0.12 && timeS % 1.0 < 0.17);
      for (const level of levels) {
        for (const beacon of level.beacons) beacon.visible = beaconOn;
        for (const strobe of level.strobes) strobe.visible = strobeOn;
      }
    },
    triangles(): number[] {
      return levels.map((level) => {
        let count = 0;
        level.root.traverse((child: Object3D) => {
          if (child instanceof Mesh) {
            const geometry = child.geometry as BufferGeometry;
            count += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
          }
        });
        return Math.round(count);
      });
    },
    dispose(): void {
      const geometries = new Set<BufferGeometry>();
      lod.traverse((child: Object3D) => {
        if (child instanceof Mesh) geometries.add(child.geometry as BufferGeometry);
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of Object.values(materials)) (material as Material).dispose();
      for (const texture of textures) texture.dispose();
      lod.removeFromParent();
    },
  };
  api.setGear(1);
  api.setLights({ landing: false });
  api.update(0);
  return api;
}
