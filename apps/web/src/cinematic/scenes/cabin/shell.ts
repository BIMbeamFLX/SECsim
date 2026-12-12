/**
 * The cabin's shell, written into the set's one static mesh and its one self-lit mesh: floor with
 * aisle runner, the lining with real window openings (the sun falls through them), bezels,
 * reveals and shades, overhead bins with a service unit per row, the ceiling with its light
 * coves, both bulkheads and the galley curtains. Painted occlusion sits in the vertex colours.
 */
import { Matrix4, Vector3 } from 'three';
import { createRng } from '../../../util/random';
import { cellUv, subUv } from './atlas';
import {
  FUSELAGE,
  LINER,
  linerX,
  PLAYER_ROW,
  ROW_Z,
  WINDOW,
  windowFrame,
} from './layout';
import { type Mesher, type ProfilePoint, rgb, type UvRect } from './mesher';

/** Seat pitch, metres. */
const PITCH = ROW_Z[1] - ROW_Z[0];
/** Half width of the aisle carpet, metres. */
export const AISLE_HALF = 0.25;
/** Lowest point of the bins over the seats, metres (heads stay below). */
export const BIN_UNDERSIDE_Y = 1.6;

const LINING = rgb(0xe4e1d9);
const LINING_LOW = rgb(0xcfcbc2);
const KICK = rgb(0x8f9196);
const TRIM = rgb(0xf0eee8);
const BIN = rgb(0xffffff);
const CEILING = rgb(0xedeae3);
const DARK = rgb(0x24262b);

/** Outline of a rounded rectangle as `perCorner * 4` points, counter-clockwise from the right. */
export function roundedOutline(w: number, h: number, r: number, perCorner = 3): [number, number][] {
  const points: [number, number][] = [];
  const corners: [number, number, number][] = [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, Math.PI * 1.5],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i < perCorner; i += 1) {
      const a = start + (i / (perCorner - 1)) * (Math.PI / 2);
      points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  return points;
}

/** z ranges of the lining panels: a front piece, one per row, a rear piece. */
export function panelSpans(): { z0: number; z1: number; row: number | null }[] {
  const spans: { z0: number; z1: number; row: number | null }[] = [];
  const first = ROW_Z[0] - WINDOW.aheadM - PITCH / 2;
  spans.push({ z0: FUSELAGE.frontZ, z1: first, row: null });
  ROW_Z.forEach((_, row) => {
    spans.push({ z0: first + row * PITCH, z1: first + (row + 1) * PITCH, row });
  });
  spans.push({ z0: first + ROW_Z.length * PITCH, z1: FUSELAGE.backZ, row: null });
  return spans;
}

/** How far each side window's shade is pulled down (0 open to 1 shut); the hero's is animated. */
export function shadeDrops(): Map<string, number> {
  const rng = createRng('intro:cabin:shades');
  const drops = new Map<string, number>();
  ROW_Z.forEach((_, row) => {
    for (const side of [-1, 1] as const) {
      const drop = rng.chance(0.3) ? rng.range(0.35, 1) : rng.range(0, 0.08);
      if (row === PLAYER_ROW && side === -1) continue;
      drops.set(`${row}:${side}`, drop);
    }
  });
  return drops;
}

function floor(m: Mesher): void {
  const half = linerX(0);
  const carpet = cellUv('carpet');
  const aisle = cellUv('aisle');
  const white: [number, number, number] = [1, 1, 1];
  const step = 0.9;
  for (let z = FUSELAGE.frontZ; z < FUSELAGE.backZ - 1e-6; z += step) {
    const z1 = Math.min(z + step, FUSELAGE.backZ);
    const k = (z1 - z) / step;
    const cut = (uv: UvRect): UvRect => [uv[0], uv[1], uv[2], uv[1] + (uv[3] - uv[1]) * k];
    // Aisle: lit from the ceiling; the seat bays darken towards the wall.
    m.quad(
      new Vector3(-AISLE_HALF, 0, z1),
      new Vector3(AISLE_HALF, 0, z1),
      new Vector3(AISLE_HALF, 0, z),
      new Vector3(-AISLE_HALF, 0, z),
      white,
      cut(aisle),
    );
    for (const side of [-1, 1] as const) {
      const xs = [AISLE_HALF, (AISLE_HALF + half) / 2, half];
      const shade = [0.78, 0.5, 0.36];
      for (let i = 0; i < 2; i += 1) {
        const xa = side * xs[i];
        const xb = side * xs[i + 1];
        const left = Math.min(xa, xb);
        const right = Math.max(xa, xb);
        const sl = side === 1 ? shade[i] : shade[i + 1];
        const sr = side === 1 ? shade[i + 1] : shade[i];
        m.quad(
          new Vector3(left, 0, z1),
          new Vector3(right, 0, z1),
          new Vector3(right, 0, z),
          new Vector3(left, 0, z),
          white,
          cut(carpet),
          [sl, sr, sr, sl],
        );
      }
    }
  }
}

/** Lining of the positive side from the floor up to the ceiling's crown, as cross-sections. */
function lowerSection(): ProfilePoint[] {
  const points: ProfilePoint[] = [];
  const ys = [0.22, 0.4, 0.62, LINER.beltY0];
  const shades = [0.62, 0.74, 0.88, 0.96];
  ys.forEach((y, i) => points.push({ x: linerX(y), y, shade: shades[i] }));
  return points;
}

/** Bin, from the top of the window band to where the ceiling starts (positive side). */
const BIN_SECTION: readonly ProfilePoint[] = [
  { x: linerX(LINER.beltY1), y: LINER.beltY1, shade: 0.95 },
  { x: 1.71, y: 1.5, shade: 0.8 },
  { x: 1.66, y: BIN_UNDERSIDE_Y, shade: 0.7 },
];
const BIN_UNDER: readonly ProfilePoint[] = [
  { x: 1.66, y: BIN_UNDERSIDE_Y, shade: 0.72 },
  { x: 1.12, y: 1.655, shade: 0.82 },
  { x: 1.03, y: 1.7, shade: 0.9 },
];
/** The bin door: it bulges towards the aisle and meets the ceiling. */
const BIN_DOOR: readonly ProfilePoint[] = [
  { x: 1.03, y: 1.7 },
  { x: 0.97, y: 1.79 },
  { x: 0.955, y: 1.92 },
  { x: 0.97, y: 2.05 },
  { x: 1.01, y: 2.15 },
  { x: 1.06, y: 2.2 },
];
/** Ceiling from the light cove over the bin to the crown (positive side). */
const CEILING_SECTION: readonly ProfilePoint[] = [
  { x: 1.06, y: 2.2, shade: 0.85 },
  { x: 1.06, y: 2.245, shade: 1 },
  { x: 0.94, y: 2.245, shade: 1 },
  { x: 0.94, y: 2.212, shade: 1 },
  { x: 0.6, y: 2.27, shade: 1 },
  { x: 0.3, y: 2.3, shade: 0.97 },
  { x: 0, y: 2.31, shade: 0.95 },
];
/** x range of the ceiling light strip in its cove (positive side). */
const COVE_X = [0.95, 1.05] as const;

/** One window: bezel ring on the lining, reveal down to the glass, and its shade. */
function windowUnit(m: Mesher, row: number, side: -1 | 1, drop: number | null): void {
  const f = windowFrame(row, side);
  const basis = new Matrix4()
    .makeBasis(new Vector3(...f.u), new Vector3(...f.v), new Vector3(...f.w))
    .setPosition(...f.centre);
  m.at(basis, () => {
    // The hero window fills the screen in s14: rounder corners there.
    const k = row === PLAYER_ROW && side === -1 ? 9 : 3;
    const outer = roundedOutline(0.38, 0.48, 0.12, k);
    const inner = roundedOutline(0.3, 0.4, 0.1, k);
    const edging = roundedOutline(0.368, 0.468, 0.116, k);
    const gasket = roundedOutline(WINDOW.widthM + 0.012, WINDOW.heightM + 0.012, 0.091, k);
    const glass = roundedOutline(WINDOW.widthM, WINDOW.heightM, 0.085, k);
    const depth = -LINER.revealM;
    const count = outer.length;
    for (let i = 0; i < count; i += 1) {
      const j = (i + 1) % count;
      const at = (p: [number, number], w: number): Vector3 => new Vector3(p[0], p[1], w);
      // Recessed moulding, with a thin shadow line at the wall and an inset rubber seal.
      m.quad(at(outer[i], 0.001), at(outer[j], 0.001),
        at(edging[j], 0.006), at(edging[i], 0.006), rgb(0x898e93));
      m.quad(at(edging[i], 0.006), at(edging[j], 0.006),
        at(inner[j], 0.012), at(inner[i], 0.012), TRIM);
      m.quad(at(inner[i], 0.012), at(inner[j], 0.012),
        at(gasket[j], depth + 0.006), at(gasket[i], depth + 0.006),
        rgb(0xe5f2ff), m.white, [0.83, 0.83, 1.22, 1.22]);
      m.quad(at(gasket[i], depth + 0.006), at(gasket[j], depth + 0.006),
        at(glass[j], depth), at(glass[i], depth), rgb(0x49515e));
    }
    if (drop === null) return;
    // Shade: pulled down from the top by `drop`, with a grip bar at its lower edge.
    const top = WINDOW.heightM / 2 + 0.02;
    const bottom = top - (WINDOW.heightM + 0.04) * Math.max(drop, 0.04);
    const half = WINDOW.widthM / 2 + 0.02;
    const w = depth * 0.55;
    m.quad(
      new Vector3(-half, bottom, w),
      new Vector3(half, bottom, w),
      new Vector3(half, top, w),
      new Vector3(-half, top, w),
      rgb(0xdedad1),
      m.white,
      [0.86, 0.86, 1, 1],
    );
    m.box(-half, bottom - 0.012, w, half, bottom + 0.004, w + 0.01, rgb(0xb9b6ae));
  });
}

/** The window band of one panel: the flat lining around the opening, or closed. */
function belt(m: Mesher, z0: number, z1: number, row: number | null, side: -1 | 1): void {
  const uv = cellUv('wall');
  const y0 = LINER.beltY0;
  const y1 = LINER.beltY1;
  const point = (z: number, y: number): Vector3 => new Vector3(side * linerX(y), y, z);
  const piece = (za: number, zb: number, ya: number, yb: number): void => {
    if (zb - za < 1e-6 || yb - ya < 1e-6) return;
    const u = (z: number): number => uv[0] + ((uv[2] - uv[0]) * (z - z0)) / (z1 - z0);
    const v = (y: number): number => uv[1] + ((uv[3] - uv[1]) * (y - y0)) / (y1 - y0);
    const rect: UvRect = [u(za), v(ya), u(zb), v(yb)];
    // Front towards the aisle: port walks +z to -z seen from inside, starboard the other way.
    if (side === -1) {
      m.quad(point(zb, ya), point(za, ya), point(za, yb), point(zb, yb), LINING,
        [rect[2], rect[1], rect[0], rect[3]]);
    } else {
      m.quad(point(za, ya), point(zb, ya), point(zb, yb), point(za, yb), LINING, rect);
    }
  };
  if (row === null) {
    piece(z0, z1, y0, y1);
    return;
  }
  // The band is straight, so heights along it map to y linearly.
  const f = windowFrame(row, side);
  const zc = f.centre[2];
  const hole = { halfZ: 0.155, halfV: 0.205 };
  const ya = f.centre[1] - hole.halfV * f.v[1];
  const yb = f.centre[1] + hole.halfV * f.v[1];
  piece(z0, zc - hole.halfZ, y0, y1);
  piece(zc + hole.halfZ, z1, y0, y1);
  piece(zc - hole.halfZ, zc + hole.halfZ, y0, ya);
  piece(zc - hole.halfZ, zc + hole.halfZ, yb, y1);
}

/** Mirror of a section to the negative side, walked the other way. */
function mirrored(section: readonly ProfilePoint[]): ProfilePoint[] {
  return section.map((p) => ({ ...p, x: -p.x })).reverse();
}

function lining(m: Mesher, glow: Mesher): void {
  const drops = shadeDrops();
  const lower = lowerSection();
  const kick: ProfilePoint[] = [
    { x: linerX(0), y: 0, shade: 0.5 },
    { x: linerX(0.22) - 0.012, y: 0.21, shade: 0.75 },
    { x: linerX(0.22), y: 0.22, shade: 0.6 },
  ];
  for (const span of panelSpans()) {
    for (const side of [-1, 1] as const) {
      // Sections are given for the positive side walking up; starboard faces -x, so its front is
      // on the left of that walk; port is the mirror, walked down.
      const place = (section: readonly ProfilePoint[]): ProfilePoint[] =>
        side === 1 ? [...section] : mirrored(section);
      const wall = cellUv('wall');
      m.sweep(place(kick), span.z0, span.z1, KICK, { flat: true });
      m.sweep(place(lower), span.z0, span.z1, LINING_LOW, { uv: wall });
      belt(m, span.z0, span.z1, span.row, side);
      m.sweep(place(BIN_SECTION), span.z0, span.z1, LINING);
      m.sweep(place(BIN_UNDER), span.z0, span.z1, BIN, { flat: true });
      const door = cellUv('bin');
      m.sweep(place(BIN_DOOR), span.z0 + 0.004, span.z1 - 0.004, BIN, {
        // The picture's top is the door's top on both sides.
        uv: side === 1 ? [door[0], door[1], door[2], door[3]] : [door[0], door[3], door[2], door[1]],
      });
      if (span.row !== null) {
        windowUnit(m, span.row, side, drops.get(`${span.row}:${side}`) ?? null);
        serviceUnit(m, glow, ROW_Z[span.row], side);
      }
    }
    m.sweep([...CEILING_SECTION, ...mirrored(CEILING_SECTION).slice(1)], span.z0, span.z1, CEILING);
  }
  // Light coves: one strip each side between bin and ceiling, and a wash light under the bins.
  for (const side of [-1, 1] as const) {
    const x0 = side * COVE_X[0];
    const x1 = side * COVE_X[1];
    const left = Math.min(x0, x1);
    const right = Math.max(x0, x1);
    glow.quad(
      new Vector3(left, 2.24, FUSELAGE.frontZ),
      new Vector3(right, 2.24, FUSELAGE.frontZ),
      new Vector3(right, 2.24, FUSELAGE.backZ),
      new Vector3(left, 2.24, FUSELAGE.backZ),
      rgb(0xfff4e0),
    );
    // Floor path marking along the aisle.
    const fx = side * (AISLE_HALF + 0.012);
    glow.quad(
      new Vector3(fx - 0.008, 0.003, FUSELAGE.backZ),
      new Vector3(fx + 0.008, 0.003, FUSELAGE.backZ),
      new Vector3(fx + 0.008, 0.003, FUSELAGE.frontZ),
      new Vector3(fx - 0.008, 0.003, FUSELAGE.frontZ),
      rgb(0x9fd8b0, 0.55),
    );
  }
}

/** Service unit under the bin of a row: vents, reading lights, call button, the lit signs. */
function serviceUnit(m: Mesher, glow: Mesher, rowZ: number, side: -1 | 1): void {
  // On the bin's underside, which rises from the wall towards the aisle.
  const a = BIN_UNDER[0];
  const b = BIN_UNDER[1];
  const at = (k: number, z: number, lift: number): Vector3 =>
    new Vector3(side * (a.x + (b.x - a.x) * k), a.y + (b.y - a.y) * k - lift, z);
  const z0 = rowZ - 0.42;
  const z1 = rowZ + 0.12;
  const quad = (target: Mesher, k0: number, k1: number, za: number, zb: number, lift: number,
    uv: UvRect, color = rgb(0xffffff)): void => {
    // Faces down: seen from below, the wall side is k0.
    if (side === 1) {
      target.quad(at(k0, za, lift), at(k0, zb, lift), at(k1, zb, lift), at(k1, za, lift), color,
        [uv[2], uv[3], uv[0], uv[1]]);
    } else {
      target.quad(at(k0, zb, lift), at(k0, za, lift), at(k1, za, lift), at(k1, zb, lift), color,
        [uv[0], uv[3], uv[2], uv[1]]);
    }
  };
  quad(m, 0.3, 0.58, z0, z1, 0.004, cellUv('psu'));
  quad(glow, 0.64, 0.76, z0 + 0.08, z1 - 0.08, 0.006, cellUv('belt'));
}

/** Bulkhead at one end with its curtain, sign and the dark galley behind. */
function bulkhead(m: Mesher, glow: Mesher, z: number, facing: 1 | -1, sign: 'exit' | 'lavatory'):
  void {
  // Built facing +z at z = 0, then turned for the rear end.
  const place = new Matrix4().makeTranslation(0, 0, z);
  if (facing === -1) place.multiply(new Matrix4().makeRotationY(Math.PI));
  const doorHalf = 0.44;
  const doorTop = 1.98;
  m.at(place, () => {
    const wall = cellUv('bulkhead');
    for (const side of [-1, 1] as const) {
      const xa = side === 1 ? doorHalf : -1.86;
      const xb = side === 1 ? 1.86 : -doorHalf;
      m.quad(
        new Vector3(xa, 0, 0),
        new Vector3(xb, 0, 0),
        new Vector3(xb, doorTop + 0.1, 0),
        new Vector3(xa, doorTop + 0.1, 0),
        rgb(0xffffff),
        side === 1 ? wall : [wall[2], wall[1], wall[0], wall[3]],
        [0.7, 0.7, 0.95, 0.95],
      );
      // Door post.
      m.box(side * doorHalf - 0.025, 0, 0, side * doorHalf + 0.025, doorTop, 0.035, rgb(0xb5b2aa),
        0.7);
    }
    // Header over the doorway and the wall up to the crown.
    m.quad(
      new Vector3(-1.86, doorTop + 0.1, 0),
      new Vector3(1.86, doorTop + 0.1, 0),
      new Vector3(1.86, 2.4, 0),
      new Vector3(-1.86, 2.4, 0),
      rgb(0xd4d0c7),
      m.white,
      [0.9, 0.9, 0.75, 0.75],
    );
    m.quad(
      new Vector3(-doorHalf, doorTop, 0),
      new Vector3(doorHalf, doorTop, 0),
      new Vector3(doorHalf, doorTop + 0.1, 0),
      new Vector3(-doorHalf, doorTop + 0.1, 0),
      rgb(0xd4d0c7),
    );
    // The galley beyond: dark.
    m.quad(
      new Vector3(-doorHalf, 0, -0.5),
      new Vector3(doorHalf, 0, -0.5),
      new Vector3(doorHalf, doorTop, -0.5),
      new Vector3(-doorHalf, doorTop, -0.5),
      DARK,
    );
    // Curtain: folds across the doorway, on a rail.
    const folds = 10;
    const uv = cellUv('curtain');
    for (let i = 0; i < folds; i += 1) {
      const x0 = -doorHalf + ((2 * doorHalf) * i) / folds;
      const x1 = -doorHalf + ((2 * doorHalf) * (i + 1)) / folds;
      const wave = (k: number): number => 0.03 + 0.022 * Math.sin(k * 2.4);
      const u0 = uv[0] + ((uv[2] - uv[0]) * i) / folds;
      const u1 = uv[0] + ((uv[2] - uv[0]) * (i + 1)) / folds;
      m.quad(
        new Vector3(x0, 0.05, wave(i)),
        new Vector3(x1, 0.05, wave(i + 1)),
        new Vector3(x1, doorTop - 0.02, wave(i + 1)),
        new Vector3(x0, doorTop - 0.02, wave(i)),
        rgb(0xffffff),
        [u0, uv[1], u1, uv[3]],
        [0.75, 0.75, 1, 1],
      );
    }
    m.box(-doorHalf, doorTop - 0.03, 0.02, doorHalf, doorTop - 0.005, 0.07, rgb(0x8d9095));
    const s = cellUv(sign);
    const sy = doorTop + 0.14;
    signQuad(glow, place, -0.19, sy, 0.19, sy + 0.13, 0.012, s);
  });
}

function signQuad(glow: Mesher, place: Matrix4, x0: number, y0: number, x1: number, y1: number,
  z: number, uv: UvRect): void {
  glow.at(place, () => {
    glow.quad(
      new Vector3(x0, y0, z),
      new Vector3(x1, y0, z),
      new Vector3(x1, y1, z),
      new Vector3(x0, y1, z),
      rgb(0xffffff),
      uv,
    );
  });
}

/** Write the whole shell: `m` is the lit static mesh, `glow` the self-lit one. */
export function writeShell(m: Mesher, glow: Mesher): void {
  floor(m);
  lining(m, glow);
  bulkhead(m, glow, FUSELAGE.frontZ, 1, 'exit');
  bulkhead(m, glow, FUSELAGE.backZ, -1, 'lavatory');
}

/** uv of the part of the safety card or magazine that peeks out of a pocket. */
export function peekUv(name: 'card' | 'magazine'): UvRect {
  return subUv(name, 0, 0.55, 1, 1);
}
