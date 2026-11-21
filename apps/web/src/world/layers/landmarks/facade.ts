/**
 * Funchal-style facades and roofs for the landmarks: plaster walls, basalt frames, socles and
 * corner pilasters, green shutters, iron balconies and tiled hip or gable roofs.
 */
import type { Vec2 } from '../../format';
import {
  frameBox,
  framePoint,
  frameQuad,
  hash01,
  type Frame,
  type MeshBuilder,
  type Tint,
  type V3,
} from './geometry';

/** How much a landmark mesh shows: full near detail, a lighter near mesh, or far massing. */
export type Detail = 'full' | 'lite' | 'far';

/** Colours of one building. */
export interface Palette {
  wall: number;
  stone: number;
  shutter: number;
  door: number;
  railing: number;
  roof: number;
  glass: number;
  /** Colours of lit windows at night; one is picked per window. */
  lit: readonly number[];
}

/** Opening in a wall from its bottom up to y1, between s0 and s1 along it. */
export interface Opening {
  s0: number;
  s1: number;
  y1: number;
}

/** Ground floor treatment. */
export type GroundFloor = 'doors' | 'windows' | 'tall' | 'blank';

/** One wall with its window grid. */
export interface FacadeSpec {
  frame: Frame;
  /** Bottom of the wall, below the lowest ground along it. */
  bottom: number;
  /** Floor heights of each storey, the last entry is the eave. */
  levels: readonly number[];
  palette: Palette;
  detail: Detail;
  /** Wanted bay width, metres. */
  bayM?: number;
  /** Plain wall at both ends, metres. */
  marginM?: number;
  ground?: GroundFloor;
  /** Upper storeys only: window share of the storey height. */
  windowShare?: number;
  /** Window width, metres. */
  windowM?: number;
  /** Share of bays with a balcony on the upper storeys. */
  balconies?: number;
  /** Share of windows lit at night. */
  litShare?: number;
  /** Corner pilasters in basalt. */
  pilasters?: boolean;
  openings?: readonly Opening[];
  /** No windows between these positions along the wall. */
  blank?: readonly (readonly [number, number])[];
  /** Ground height along the wall, for the socle; defaults to the bottom. */
  groundAt?: (x: number, z: number) => number;
}

/** Centres of the window bays along a wall of length l. */
export function bayCentres(length: number, bayM: number, marginM: number): number[] {
  const usable = length - 2 * marginM;
  if (usable < bayM * 0.6) return length > 2.2 ? [length / 2] : [];
  const count = Math.max(1, Math.floor(usable / bayM));
  const step = usable / count;
  return Array.from({ length: count }, (_, i) => marginM + step * (i + 0.5));
}

/** Wall surface between bottom and top, with holes where the openings are. */
function wallSurface(b: MeshBuilder, spec: FacadeSpec, top: number): void {
  const f = spec.frame;
  const cuts = new Set<number>([0, f.length]);
  for (const o of spec.openings ?? []) {
    cuts.add(Math.max(0, Math.min(f.length, o.s0)));
    cuts.add(Math.max(0, Math.min(f.length, o.s1)));
  }
  const xs = [...cuts].sort((a, c) => a - c);
  for (let i = 0; i + 1 < xs.length; i += 1) {
    const s0 = xs[i];
    const s1 = xs[i + 1];
    if (s1 - s0 < 1e-3) continue;
    const mid = (s0 + s1) / 2;
    const hole = (spec.openings ?? []).find((o) => mid > o.s0 && mid < o.s1);
    const y0 = hole ? hole.y1 : spec.bottom;
    if (top > y0) frameQuad(b, f, 'wall', s0, s1, y0, top, 0, spec.palette.wall);
  }
}

/** Window or door with frame, shutters and an optional balcony. */
function opening(
  b: MeshBuilder,
  spec: FacadeSpec,
  s: number,
  w: number,
  y0: number,
  y1: number,
  kind: 'window' | 'door',
  storey: number,
  shutters: boolean,
  balcony: boolean,
): void {
  const f = spec.frame;
  const p = spec.palette;
  const s0 = s - w / 2;
  const s1 = s + w / 2;
  const lit = hash01(f.ox, f.oz, s, storey) < (spec.litShare ?? 0.5);
  if (kind === 'door') {
    frameQuad(b, f, 'paint', s0, s1, y0, y1, 0.012, p.door);
    if (spec.detail !== 'far') {
      // Fanlight over the door, lit at night like a window.
      frameQuad(b, f, lit ? 'lit' : 'glass', s0 + 0.08, s1 - 0.08, y1 - 0.5, y1 - 0.1, 0.018,
        lit ? pick(p.lit, s, storey) : p.glass);
    }
  } else {
    const part = lit ? 'lit' : 'glass';
    frameQuad(b, f, part, s0, s1, y0, y1, 0.015, lit ? pick(p.lit, s, storey) : p.glass);
    if (spec.detail !== 'far') {
      // Window bars: one mullion and one transom read as a sash window from afar.
      frameQuad(b, f, 'paint', s - 0.035, s + 0.035, y0, y1, 0.022, 0xf2efe6);
      const ym = y0 + (y1 - y0) * 0.62;
      frameQuad(b, f, 'paint', s0, s1, ym - 0.035, ym + 0.035, 0.022, 0xf2efe6);
    }
  }
  if (spec.detail === 'far') return;
  const t = 0.16;
  if (spec.detail === 'full') {
    frameBox(b, f, 'stone', s0 - t, s1 + t, y1, y1 + 0.22, 0, 0.1, p.stone);
    frameBox(b, f, 'stone', s0 - t, s0, y0, y1, 0, 0.08, p.stone);
    frameBox(b, f, 'stone', s1, s1 + t, y0, y1, 0, 0.08, p.stone);
    if (kind === 'window') frameBox(b, f, 'stone', s0 - t - 0.05, s1 + t + 0.05, y0 - 0.12, y0,
      0, 0.16, p.stone);
  } else {
    frameQuad(b, f, 'stone', s0 - t, s1 + t, y0 - (kind === 'window' ? 0.12 : 0), y1 + 0.22,
      0.008, p.stone);
  }
  if (shutters) {
    const sw = w / 2;
    if (spec.detail === 'full') {
      frameBox(b, f, 'paint', s0 - t - sw, s0 - t - 0.02, y0, y1, 0.02, 0.07, p.shutter);
      frameBox(b, f, 'paint', s1 + t + 0.02, s1 + t + sw, y0, y1, 0.02, 0.07, p.shutter);
    } else {
      frameQuad(b, f, 'paint', s0 - t - sw, s0 - t - 0.02, y0, y1, 0.03, p.shutter);
      frameQuad(b, f, 'paint', s1 + t + 0.02, s1 + t + sw, y0, y1, 0.03, p.shutter);
    }
  }
  if (balcony) {
    const bw0 = s0 - t - 0.25;
    const bw1 = s1 + t + 0.25;
    const depth = 0.75;
    frameBox(b, f, 'stone', bw0, bw1, y0 - 0.16, y0, 0, depth, p.stone);
    const rail = p.railing;
    frameBox(b, f, 'paint', bw0, bw1, y0 + 0.95, y0 + 1.0, depth - 0.06, depth, rail);
    frameBox(b, f, 'paint', bw0, bw1, y0 + 0.1, y0 + 0.14, depth - 0.06, depth, rail);
    if (spec.detail === 'full') {
      const posts = Math.max(3, Math.round((bw1 - bw0) / 0.35));
      for (let i = 0; i <= posts; i += 1) {
        const ps = bw0 + ((bw1 - bw0) * i) / posts;
        frameBox(b, f, 'paint', ps - 0.015, ps + 0.015, y0, y0 + 0.95, depth - 0.05, depth - 0.02,
          rail);
      }
      for (const side of [bw0, bw1 - 0.04]) {
        frameBox(b, f, 'paint', side, side + 0.04, y0 + 0.95, y0 + 1.0, 0.05, depth, rail);
      }
    }
  }
}

/** Basalt steps from a door at height top down a drop to the ground in front of it. */
function steps(
  b: MeshBuilder,
  f: Frame,
  s: number,
  w: number,
  top: number,
  drop: number,
  p: Palette,
): void {
  const count = Math.min(14, Math.ceil(drop / 0.18));
  const rise = drop / count;
  for (let i = 0; i < count; i += 1) {
    const y1 = top - i * rise;
    frameBox(b, f, 'stone', s - w / 2, s + w / 2, y1 - rise - 0.3, y1, 0, 0.32 * (i + 1),
      p.stone);
  }
}

function pick(colours: readonly number[], s: number, storey: number): number {
  return colours[Math.floor(hash01(s, storey, 7) * colours.length) % colours.length];
}

/** Draw a wall with its storeys of windows, socle, cornice and pilasters. */
export function facade(b: MeshBuilder, spec: FacadeSpec): void {
  const f = spec.frame;
  const p = spec.palette;
  const levels = spec.levels;
  const eave = levels[levels.length - 1];
  const floor = levels[0];
  wallSurface(b, spec, eave);
  const bays = bayCentres(f.length, spec.bayM ?? 3.2, spec.marginM ?? 1.2);
  const isBlank = (s: number, w: number): boolean =>
    (spec.blank ?? []).some(([a, c]) => s + w / 2 > a && s - w / 2 < c) ||
    (spec.openings ?? []).some((o) => s + w / 2 > o.s0 - 0.3 && s - w / 2 < o.s1 + 0.3);
  const w = spec.windowM ?? 1.1;
  for (let k = 0; k + 1 < levels.length; k += 1) {
    const y0 = levels[k];
    const h = levels[k + 1] - y0;
    for (const [i, s] of bays.entries()) {
      if (k === 0) {
        const ground = spec.ground ?? 'windows';
        if (ground === 'blank') continue;
        if (ground === 'doors' || ground === 'tall') {
          const dw = ground === 'tall' ? Math.min(2.6, w * 2) : w * 1.15;
          if (isBlank(s, dw)) continue;
          let door = ground === 'doors' && i % 2 === 0;
          const top = ground === 'tall' ? y0 + h - 0.7 : y0 + Math.min(2.9, h - 0.6);
          if (door && spec.groundAt) {
            const foot = framePoint(f, s, 0, 0.6);
            const below = y0 - spec.groundAt(foot[0], foot[2]);
            // A door the slope buries becomes a window; one above the street gets steps.
            if (below < -0.25) door = false;
            else if (below > 0.15 && spec.detail !== 'far') steps(b, f, s, dw + 0.6, y0, below, p);
          }
          opening(b, spec, s, dw, door ? y0 : y0 + 0.5, top, door ? 'door' : 'window', k,
            false, false);
          continue;
        }
      }
      if (isBlank(s, w)) continue;
      const wh = h * (spec.windowShare ?? 0.56);
      const sill = y0 + (h - wh) * 0.55;
      const upper = k > 0;
      const balcony = upper && hash01(f.ox, f.oz, i, 3) < (spec.balconies ?? 0);
      opening(b, spec, s, w, balcony ? y0 + 0.02 : sill, sill + wh, balcony ? 'door' : 'window',
        k, upper && p.shutter !== 0, balcony);
    }
  }
  const lowest = socleBottom(spec);
  const solid = solidSpans(f.length, spec.openings ?? []);
  if (spec.detail === 'far') {
    for (const [s0, s1] of solid) frameQuad(b, f, 'stone', s0, s1, lowest, floor + 0.5, 0.012,
      p.stone);
    frameBox(b, f, 'stone', -0.3, f.length + 0.3, eave - 0.35, eave, 0, 0.35, p.stone);
    return;
  }
  for (const [s0, s1] of solid) frameBox(b, f, 'stone', s0, s1, lowest, floor + 0.55, 0, 0.06,
    p.stone);
  frameBox(b, f, 'stone', -0.35, f.length + 0.35, eave - 0.4, eave, 0, 0.4, p.stone);
  if (spec.detail === 'full') {
    for (let k = 1; k + 1 < levels.length; k += 1) {
      frameBox(b, f, 'stone', 0, f.length, levels[k] - 0.18, levels[k], 0, 0.05, p.stone);
    }
  }
  if (spec.pilasters !== false) {
    frameBox(b, f, 'stone', 0, 0.55, lowest, eave - 0.4, 0, 0.08, p.stone);
    frameBox(b, f, 'stone', f.length - 0.55, f.length, lowest, eave - 0.4, 0, 0.08, p.stone);
  }
}

/** Stretches of a wall of length l between its openings. */
export function solidSpans(length: number, openings: readonly Opening[]): [number, number][] {
  const spans: [number, number][] = [];
  let start = 0;
  for (const o of [...openings].sort((a, c) => a.s0 - c.s0)) {
    if (o.s0 > start) spans.push([start, Math.min(o.s0, length)]);
    start = Math.max(start, o.s1);
  }
  if (start < length) spans.push([start, length]);
  return spans;
}

/** Lowest ground along the wall less a margin, or the bottom if no sampler is given. */
function socleBottom(spec: FacadeSpec): number {
  if (!spec.groundAt) return spec.bottom;
  let low = Infinity;
  for (let s = 0; s <= spec.frame.length; s += 2) {
    const p = framePoint(spec.frame, s, 0, 0.3);
    low = Math.min(low, spec.groundAt(p[0], p[2]));
  }
  const end = framePoint(spec.frame, spec.frame.length, 0, 0.3);
  low = Math.min(low, spec.groundAt(end[0], end[2]));
  return Math.max(spec.bottom, low - 0.4);
}

/** Centroid of a ring. */
export function centroid(ring: readonly Vec2[]): Vec2 {
  let x = 0;
  let z = 0;
  for (const p of ring) {
    x += p[0];
    z += p[1];
  }
  return [x / ring.length, z / ring.length];
}

/**
 * Move each edge of a convex ring outwards by its own distance and return the new corners.
 * Edge i runs from ring[i] to ring[i + 1].
 */
export function offsetRing(ring: readonly Vec2[], distances: readonly number[]): Vec2[] {
  const c = centroid(ring);
  const n = ring.length;
  const lines = ring.map((p, i) => {
    const q = ring[(i + 1) % n];
    const dx = q[0] - p[0];
    const dz = q[1] - p[1];
    const length = Math.hypot(dx, dz) || 1;
    let nx = dz / length;
    let nz = -dx / length;
    if ((c[0] - p[0]) * nx + (c[1] - p[1]) * nz > 0) {
      nx = -nx;
      nz = -nz;
    }
    const d = distances[i] ?? 0;
    return { px: p[0] + nx * d, pz: p[1] + nz * d, dx: dx / length, dz: dz / length };
  });
  return ring.map((_, i) => {
    const a = lines[(i + n - 1) % n];
    const b = lines[i];
    const det = a.dx * b.dz - a.dz * b.dx;
    if (Math.abs(det) < 1e-9) return [b.px, b.pz] as Vec2;
    const t = ((b.px - a.px) * b.dz - (b.pz - a.pz) * b.dx) / det;
    return [a.px + a.dx * t, a.pz + a.dz * t] as Vec2;
  });
}

function mid(a: Vec2, b: Vec2): Vec2 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Polygon with its front turned upwards (or downwards). */
export function upward(
  b: MeshBuilder,
  part: 'roof' | 'wall' | 'stone' | 'paint',
  points: V3[],
  tint: Tint,
  down = false,
): void {
  let ny = 0;
  for (let i = 1; i + 1 < points.length; i += 1) {
    const ax = points[i][0] - points[0][0];
    const az = points[i][2] - points[0][2];
    const bx = points[i + 1][0] - points[0][0];
    const bz = points[i + 1][2] - points[0][2];
    ny += az * bx - ax * bz;
  }
  b.polygon(part, ny >= 0 !== down ? points : [...points].reverse(), tint);
}

/**
 * Hip roof over a convex quad: the two shorter opposite edges get the hip triangles. The ring
 * is widened by the overhang; returns the ridge height.
 */
export function hipRoof(
  b: MeshBuilder,
  ring: readonly Vec2[],
  eave: number,
  pitch: number,
  overhang: number,
  tint: Tint,
): number {
  const q = offsetRing(ring, [overhang, overhang, overhang, overhang]);
  const len = (i: number): number =>
    Math.hypot(q[(i + 1) % 4][0] - q[i][0], q[(i + 1) % 4][1] - q[i][1]);
  const start = len(0) + len(2) <= len(1) + len(3) ? 0 : 1;
  const [p0, p1, p2, p3] = [q[start], q[(start + 1) % 4], q[(start + 2) % 4], q[(start + 3) % 4]];
  const m0 = mid(p0, p1);
  const m2 = mid(p2, p3);
  const half = (len(start) + len(start + 2)) / 4;
  const axis = Math.hypot(m2[0] - m0[0], m2[1] - m0[1]) || 1;
  const t = Math.min(0.5, half / axis);
  const r0: Vec2 = [m0[0] + (m2[0] - m0[0]) * t, m0[1] + (m2[1] - m0[1]) * t];
  const r1: Vec2 = [m2[0] + (m0[0] - m2[0]) * t, m2[1] + (m0[1] - m2[1]) * t];
  const ridge = eave + half * pitch;
  const at = (p: Vec2, y: number): V3 => [p[0], y, p[1]];
  upward(b, 'roof', [at(p0, eave), at(p1, eave), at(r0, ridge)], tint);
  upward(b, 'roof', [at(p1, eave), at(p2, eave), at(r1, ridge), at(r0, ridge)], tint);
  upward(b, 'roof', [at(p2, eave), at(p3, eave), at(r1, ridge)], tint);
  upward(b, 'roof', [at(p3, eave), at(p0, eave), at(r0, ridge), at(r1, ridge)], tint);
  // Soffit, so the overhang does not show the sky from below.
  upward(b, 'wall', q.map((p) => at(p, eave - 0.02)), 0xf3efe6, true);
  return ridge;
}

/**
 * Gable roof over a convex quad whose ridge runs from the middle of edge e to the middle of
 * the opposite edge; the gable ends stand flush with the walls. Returns the ridge height.
 */
export function gableRoof(
  b: MeshBuilder,
  ring: readonly Vec2[],
  endEdge: number,
  eave: number,
  pitch: number,
  overhang: number,
  roofTint: Tint,
  gableTint: Tint,
): number {
  const d = [0, 0, 0, 0];
  d[(endEdge + 1) % 4] = overhang;
  d[(endEdge + 3) % 4] = overhang;
  const q = offsetRing(ring, d);
  const p0 = q[endEdge];
  const p1 = q[(endEdge + 1) % 4];
  const p2 = q[(endEdge + 2) % 4];
  const p3 = q[(endEdge + 3) % 4];
  const half = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 2;
  const ridge = eave + half * pitch;
  const m0 = mid(p0, p1);
  const m2 = mid(p2, p3);
  const at = (p: Vec2, y: number): V3 => [p[0], y, p[1]];
  upward(b, 'roof', [at(p1, eave), at(p2, eave), at(m2, ridge), at(m0, ridge)], roofTint);
  upward(b, 'roof', [at(p3, eave), at(p0, eave), at(m0, ridge), at(m2, ridge)], roofTint);
  const r0 = ring[endEdge];
  const r1 = ring[(endEdge + 1) % 4];
  const r2 = ring[(endEdge + 2) % 4];
  const r3 = ring[(endEdge + 3) % 4];
  // Gable ends are drawn from both sides, so their winding does not matter.
  for (const [a, e] of [
    [r0, r1],
    [r2, r3],
  ] as const) {
    const tri: V3[] = [at(a, eave), at(e, eave), at(mid(a, e), ridge)];
    b.polygon('wall', tri, gableTint);
    b.polygon('wall', [...tri].reverse(), gableTint);
  }
  return ridge;
}
