/**
 * Building geometry in three detail levels. Pure: plain arrays in, plain arrays out.
 * Walls stand exactly on the outline and reach from footprint.baseY to footprint.roofY, the
 * same solid the physics uses (mesh/buildings.ts buildWallTiles). Everything above the eave
 * (roofs, parapets, towers) is decoration without collision.
 */
import { ShapeUtils, Vector2 } from 'three';
import { mulberry32 } from '../../../util/random';
import { pointInRing } from '../../footprints';
import type { Building, Vec2 } from '../../format';
import { prepareFootprint, type Footprint, type GroundSampler } from '../../mesh/buildings';
import {
  coverByRects,
  insetRing,
  orientedBox,
  rectPoint,
  ringArea,
  ringCentre,
  type RoofRect,
} from './roof';
import {
  buildingSeed,
  Facade,
  Flag,
  styleBuilding,
  Surface,
  type BuildingStyle,
  type Rgb,
  type RoofKind,
  type Zoning,
} from './style';

/** Detail level: 0 full, 1 simplified roofs, 2 massing only. */
export type Detail = 0 | 1 | 2;

/** A building with everything decided, ready to be meshed at any detail level. */
export interface BuildingPlan {
  building: Building;
  footprint: Footprint;
  style: BuildingStyle;
  /** Roof that is actually built; may differ from style.roofKind. */
  roofKind: RoofKind;
  box: RoofRect;
  /** Rectangles that carry pitched roofs. */
  rects: RoofRect[];
  /** Inner ring of a perimeter roof or of a parapet, same vertex order as the outline. */
  inset: Vec2[] | null;
  insetM: number;
  /** Mean of the outline vertices. */
  x: number;
  z: number;
  seed32: number;
  /** Cached triangulation of the roof cap, indices into [outer, ...holes]. */
  cap: number[] | null;
}

/** Vertex and index data of one chunk at one detail level. */
export interface BuildingArrays {
  positions: Float32Array;
  /** Unit normals scaled to -127..127. */
  normals: Int8Array;
  /** Metres: (along the wall, world height) on walls, (along the eave, up the slope) on roofs. */
  uvs: Float32Array;
  /** eave height, floor height, wall edge length (in 1/16 m), ground height at the wall. */
  params: Float32Array;
  /** surface + 16 * facade, levels, flags, seed. */
  styles: Uint16Array;
  /** sRGB colour and weathering. */
  tints: Uint8Array;
  /** sRGB colour of shutters and doors, alpha unused. */
  accents: Uint8Array;
  indices: Uint32Array;
}

const FASCIA_M = 0.1;
const RIDGE_HALF_WIDTH_M = 0.15;
const RIDGE_LIFT_M = 0.04;
const MAX_RISE_M = 4.5;
const PARAPET_THICKNESS_M = 0.22;

type Vec3 = [number, number, number];

/** Decide style, roof type and roof layout of one building; null if the outline is unusable. */
export function planBuilding(
  building: Building,
  groundAt: GroundSampler,
  foundationM: number,
  zoning: Zoning,
  worldSeed: number,
): BuildingPlan | null {
  const footprint = prepareFootprint(building, groundAt, foundationM);
  if (!footprint) return null;
  const outer = footprint.outer;
  const areaM2 = ringArea(outer);
  const box = orientedBox(outer);
  const boxArea = box.halfL * box.halfW * 4;
  const fill = boxArea > 0 ? Math.min(1, areaM2 / boxArea) : 0;
  const [x, z] = ringCentre(outer);
  const style = styleBuilding(
    building,
    { x, z, groundY: footprint.groundMinY, areaM2, fill, hasHoles: footprint.holes.length > 0 },
    zoning,
    worldSeed,
  );

  let roofKind = style.roofKind;
  let rects: RoofRect[] = [];
  let inset: Vec2[] | null = null;
  let insetM = 0;
  if (roofKind === 'hip' || roofKind === 'gable' || roofKind === 'skillion') {
    if (box.halfW * 2 < 2.2) roofKind = 'flat';
    else if (fill >= 0.8) rects = [box];
    else {
      rects = coverByRects(outer, box);
      if (rects.length === 0) roofKind = 'perimeter';
      else if (rects.length > 1 || roofKind === 'skillion') roofKind = 'hip';
    }
  }
  if (roofKind === 'perimeter') {
    insetM = Math.min(3.2, Math.max(1.2, Math.sqrt(areaM2) * 0.16));
    inset = insetRing(outer, insetM);
    if (!inset) {
      insetM /= 2;
      inset = insetRing(outer, insetM);
    }
    if (!inset) roofKind = 'flat';
  }
  if (roofKind === 'flat') {
    insetM = PARAPET_THICKNESS_M;
    inset = footprint.holes.length === 0 ? insetRing(outer, insetM) : null;
  }
  return {
    building,
    footprint,
    style,
    roofKind,
    box,
    rects,
    inset,
    insetM,
    x,
    z,
    seed32: buildingSeed(building.id, worldSeed),
    cap: null,
  };
}

class Writer {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly params: number[] = [];
  readonly styles: number[] = [];
  readonly tints: number[] = [];
  readonly accents: number[] = [];
  readonly indices: number[] = [];
  private count = 0;
  eaveY = 0;
  floorH = 3;
  levels = 1;
  facade = 0;
  flags = 0;
  seed = 0;
  age = 0;
  accent: Rgb = [0, 0, 0];

  begin(plan: BuildingPlan): void {
    const style = plan.style;
    this.eaveY = plan.footprint.roofY;
    this.floorH = style.floorHeightM;
    this.levels = style.levels;
    this.facade = style.facade;
    this.flags = style.flags;
    this.seed = style.seed;
    this.age = Math.round(style.age * 255);
    this.accent = style.accent;
  }

  vertex(
    p: Vec3,
    n: Vec3,
    u: number,
    v: number,
    surface: number,
    tint: Rgb,
    edgeLen = 0,
    edgeGround = 0,
  ): number {
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127));
    this.uvs.push(u, v);
    this.params.push(this.eaveY, this.floorH, Math.round(edgeLen * 16) / 16, edgeGround);
    this.styles.push(surface + 16 * this.facade, this.levels, this.flags, this.seed);
    this.tints.push(tint[0], tint[1], tint[2], this.age);
    this.accents.push(this.accent[0], this.accent[1], this.accent[2], 0);
    this.count += 1;
    return this.count - 1;
  }

  /**
   * Flat convex face as a fan. The winding is turned so that the normal points along hint.
   * uv holds two values per point. Degenerate faces are dropped.
   */
  face(
    points: readonly Vec3[],
    uv: readonly number[],
    surface: number,
    tint: Rgb,
    hint: Vec3,
    edgeLen = 0,
    edgeGround = 0,
  ): void {
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-6) return;
    const flip = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0;
    const sign = flip ? -1 : 1;
    const normal: Vec3 = [(nx / length) * sign, (ny / length) * sign, (nz / length) * sign];
    const first = this.count;
    for (let i = 0; i < points.length; i += 1) {
      const k = flip ? points.length - 1 - i : i;
      this.vertex(points[k], normal, uv[k * 2], uv[k * 2 + 1], surface, tint, edgeLen, edgeGround);
    }
    for (let i = 1; i < points.length - 1; i += 1) {
      this.indices.push(first, first + i, first + i + 1);
    }
  }

  finish(): BuildingArrays {
    return {
      positions: new Float32Array(this.positions),
      normals: new Int8Array(this.normals),
      uvs: new Float32Array(this.uvs),
      params: new Float32Array(this.params),
      styles: new Uint16Array(this.styles),
      tints: new Uint8Array(this.tints),
      accents: new Uint8Array(this.accents),
      indices: new Uint32Array(this.indices),
    };
  }
}

const UP: Vec3 = [0, 1, 0];
const DOWN: Vec3 = [0, -1, 0];

function at(rect: RoofRect, a: number, b: number, y: number): Vec3 {
  const [x, z] = rectPoint(rect, a, b);
  return [x, y, z];
}

/** Horizontal direction of a rectangle axis: sa along the long axis, sb across. */
function axis(rect: RoofRect, sa: number, sb: number): Vec3 {
  return [rect.ux * sa - rect.uz * sb, 0, rect.uz * sa + rect.ux * sb];
}

function emitWalls(w: Writer, plan: BuildingPlan, groundAt: GroundSampler, topY: number): void {
  const { outer, holes, baseY } = plan.footprint;
  const tint = plan.style.wall;
  for (const ring of [outer, ...holes]) {
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      if (length < 1e-6) continue;
      const ground = (groundAt(a[0], a[1]) + groundAt(b[0], b[1])) / 2;
      w.face(
        [
          [a[0], baseY, a[1]],
          [b[0], baseY, b[1]],
          [b[0], topY, b[1]],
          [a[0], topY, a[1]],
        ],
        [0, baseY, length, baseY, length, topY, 0, topY],
        Surface.Wall,
        tint,
        [-dz, 0, dx],
        length,
        ground,
      );
    }
  }
}

function capTriangles(plan: BuildingPlan): number[] {
  if (plan.cap) return plan.cap;
  const { outer, holes } = plan.footprint;
  const contour = outer.map(([x, z]) => new Vector2(x, z));
  const holeContours = holes.map((hole) => hole.map(([x, z]) => new Vector2(x, z)));
  plan.cap = ShapeUtils.triangulateShape(contour, holeContours).flat();
  return plan.cap;
}

function emitTriangulated(
  w: Writer,
  points: readonly Vec2[],
  triangles: readonly number[],
  y: number,
  box: RoofRect,
  surface: number,
  tint: Rgb,
): void {
  const first = points.map(([x, z]) => {
    const dx = x - box.cx;
    const dz = z - box.cz;
    const u = dx * box.ux + dz * box.uz;
    const v = -dx * box.uz + dz * box.ux;
    return w.vertex([x, y, z], UP, u, v, surface, tint);
  });
  for (let i = 0; i < triangles.length; i += 3) {
    const p = points[triangles[i]];
    const q = points[triangles[i + 1]];
    const r = points[triangles[i + 2]];
    const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
    const i0 = first[triangles[i]];
    const i1 = first[triangles[i + 1]];
    const i2 = first[triangles[i + 2]];
    if (up >= 0) w.indices.push(i0, i1, i2);
    else w.indices.push(i0, i2, i1);
  }
}

function emitCap(w: Writer, plan: BuildingPlan, y: number, surface: number, tint: Rgb): void {
  const { outer, holes } = plan.footprint;
  emitTriangulated(w, [outer, ...holes].flat(), capTriangles(plan), y, plan.box, surface, tint);
}

function emitStrip(w: Writer, p: Vec3, q: Vec3, tint: Rgb): void {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const dz = q[2] - p[2];
  const length = Math.hypot(dx, dy, dz);
  const flat = Math.hypot(dx, dz);
  if (length < 0.3 || flat < 1e-3) return;
  const lx = (dz / flat) * RIDGE_HALF_WIDTH_M;
  const lz = (-dx / flat) * RIDGE_HALF_WIDTH_M;
  const y0 = p[1] + RIDGE_LIFT_M;
  const y1 = q[1] + RIDGE_LIFT_M;
  w.face(
    [
      [p[0] - lx, y0, p[2] - lz],
      [p[0] + lx, y0, p[2] + lz],
      [q[0] + lx, y1, q[2] + lz],
      [q[0] - lx, y1, q[2] - lz],
    ],
    [-1, 0, 1, 0, 1, length, -1, length],
    Surface.Ridge,
    tint,
    UP,
  );
}

function emitBox(
  w: Writer,
  rect: RoofRect,
  y0: number,
  y1: number,
  surface: number,
  tint: Rgb,
  topSurface: number,
  topTint: Rgb,
): void {
  const { halfL: l, halfW: h } = rect;
  const corners: [number, number][] = [[-l, -h], [l, -h], [l, h], [-l, h]];
  for (let i = 0; i < 4; i += 1) {
    const [a0, b0] = corners[i];
    const [a1, b1] = corners[(i + 1) % 4];
    const length = Math.hypot(a1 - a0, b1 - b0);
    w.face(
      [at(rect, a0, b0, y0), at(rect, a1, b1, y0), at(rect, a1, b1, y1), at(rect, a0, b0, y1)],
      [0, y0, length, y0, length, y1, 0, y1],
      surface,
      tint,
      axis(rect, a0 + a1, b0 + b1),
      length,
      y0,
    );
  }
  w.face(
    corners.map(([a, b]) => at(rect, a, b, y1)),
    [-l, -h, l, -h, l, h, -l, h],
    topSurface,
    topTint,
    UP,
  );
}

/** Hip or gable roof on a rectangle; the eave line sits at y0 on the rectangle edge. */
function emitPitched(
  w: Writer,
  rect: RoofRect,
  gable: boolean,
  y0: number,
  detail: Detail,
  style: BuildingStyle,
): void {
  const { pitchTan, overhangM, roof, wall, trim } = style;
  const f = rect.halfW + overhangM;
  const t = Math.min(pitchTan, MAX_RISE_M / f);
  const e = gable ? rect.halfL : rect.halfL + overhangM;
  const ye = y0 - overhangM * t;
  const yr = ye + f * t;
  const slope = Math.hypot(1, t);
  let r = gable ? e : e - f;
  if (r < 0.25) r = 0;
  const run = e - r;

  for (const s of [1, -1]) {
    const points: Vec3[] = [at(rect, -e * s, f * s, ye), at(rect, e * s, f * s, ye)];
    const uv = [-e, 0, e, 0];
    points.push(at(rect, r * s, 0, yr));
    uv.push(r, f * slope);
    if (r > 0) {
      points.push(at(rect, -r * s, 0, yr));
      uv.push(-r, f * slope);
    }
    w.face(points, uv, Surface.RoofTile, roof, UP);
    if (gable) {
      const hl = rect.halfL * s;
      w.face(
        [at(rect, hl, -rect.halfW, y0), at(rect, hl, rect.halfW, y0), at(rect, hl, 0, yr)],
        [-rect.halfW, y0, rect.halfW, y0, 0, yr],
        Surface.Plain,
        wall,
        axis(rect, s, 0),
      );
    } else if (run > 0) {
      w.face(
        [at(rect, e * s, f * s, ye), at(rect, e * s, -f * s, ye), at(rect, r * s, 0, yr)],
        [-f, 0, f, 0, 0, run * slope],
        Surface.RoofTile,
        roof,
        UP,
      );
    }
  }
  if (detail !== 0) return;

  const yb = ye - FASCIA_M;
  const corners: [number, number][] = [[-e, -f], [e, -f], [e, f], [-e, f]];
  w.face(
    corners.map(([a, b]) => at(rect, a, b, yb)),
    [-e, -f, e, -f, e, f, -e, f],
    Surface.Plain,
    trim,
    DOWN,
  );
  for (let i = 0; i < 4; i += 1) {
    if (gable && i % 2 === 1) continue;
    const [a0, b0] = corners[i];
    const [a1, b1] = corners[(i + 1) % 4];
    const length = Math.hypot(a1 - a0, b1 - b0);
    w.face(
      [at(rect, a0, b0, yb), at(rect, a1, b1, yb), at(rect, a1, b1, ye), at(rect, a0, b0, ye)],
      [0, yb, length, yb, length, ye, 0, ye],
      Surface.Plain,
      trim,
      axis(rect, a0 + a1, b0 + b1),
    );
  }
  if (r > 0) emitStrip(w, at(rect, -r, 0, yr), at(rect, r, 0, yr), roof);
  if (!gable) {
    for (const sa of [1, -1]) {
      for (const sb of [1, -1]) {
        emitStrip(w, at(rect, e * sa, f * sb, ye), at(rect, r * sa, 0, yr), roof);
      }
    }
  }
}

function emitSkillion(w: Writer, rect: RoofRect, y0: number, style: BuildingStyle): void {
  const o = Math.min(style.overhangM, 0.25);
  const { halfL: l, halfW: h } = rect;
  const t = Math.min(0.24, 2.2 / (2 * h));
  const yLow = y0 - o * t;
  const yHigh = y0 + 2 * h * t;
  w.face(
    [
      at(rect, -l, h + o, yLow),
      at(rect, l, h + o, yLow),
      at(rect, l, -h, yHigh),
      at(rect, -l, -h, yHigh),
    ],
    [-l, 0, l, 0, l, (2 * h + o) * Math.hypot(1, t), -l, (2 * h + o) * Math.hypot(1, t)],
    Surface.RoofTile,
    style.roof,
    UP,
  );
  for (const s of [1, -1]) {
    w.face(
      [at(rect, l * s, h, y0), at(rect, l * s, -h, y0), at(rect, l * s, -h, yHigh)],
      [h, y0, -h, y0, -h, yHigh],
      Surface.Plain,
      style.wall,
      axis(rect, s, 0),
    );
  }
  w.face(
    [at(rect, -l, -h, y0), at(rect, l, -h, y0), at(rect, l, -h, yHigh), at(rect, -l, -h, yHigh)],
    [-l, y0, l, y0, l, yHigh, -l, yHigh],
    Surface.Plain,
    style.wall,
    axis(rect, 0, -1),
  );
}

function emitChimney(w: Writer, plan: BuildingPlan): void {
  const rect = plan.rects[0];
  const random = mulberry32(plan.seed32 ^ 0x51ed);
  const a = (random() - 0.5) * rect.halfL;
  const b = (random() < 0.5 ? -1 : 1) * rect.halfW * 0.4;
  const [cx, cz] = rectPoint(rect, a, b);
  const y0 = plan.footprint.roofY;
  const top = y0 + rect.halfW * Math.min(plan.style.pitchTan, MAX_RISE_M / rect.halfW) + 0.55;
  const stack: RoofRect = { cx, cz, ux: rect.ux, uz: rect.uz, halfL: 0.38, halfW: 0.26 };
  emitBox(w, stack, y0, top, Surface.Plain, plan.style.wall, Surface.Plain, [70, 62, 56]);
  const capRect: RoofRect = { ...stack, halfL: 0.46, halfW: 0.34 };
  emitBox(w, capRect, top, top + 0.09, Surface.Plain, plan.style.trim, Surface.Plain, [70, 62, 56]);
}

function emitParapet(w: Writer, plan: BuildingPlan): void {
  const outer = plan.footprint.outer;
  const inner = plan.inset ?? outer;
  const y0 = plan.footprint.roofY;
  const y1 = y0 + plan.style.parapetM;
  const tint = plan.style.wall;
  for (let i = 0; i < outer.length; i += 1) {
    const j = (i + 1) % outer.length;
    const a = outer[i];
    const b = outer[j];
    const p = inner[i];
    const q = inner[j];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1e-6) continue;
    w.face(
      [[q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]]],
      [0, y0, length, y0, length, y1, 0, y1],
      Surface.Plain,
      tint,
      [b[1] - a[1], 0, -(b[0] - a[0])],
    );
    if (!plan.inset) continue;
    w.face(
      [[a[0], y1, a[1]], [b[0], y1, b[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]],
      [0, y1, length, y1, length, y1 + plan.insetM, 0, y1 + plan.insetM],
      Surface.Plain,
      tint,
      UP,
    );
  }
}

function emitRoofClutter(w: Writer, plan: BuildingPlan): void {
  const box = plan.box;
  if (box.halfW < 5 || plan.building.kind === 'roof' || plan.building.kind === 'ruins') return;
  const random = mulberry32(plan.seed32 ^ 0xc1a7);
  const count = 1 + Math.floor(random() * 3);
  const y0 = plan.footprint.roofY;
  const outer = plan.footprint.outer;
  for (let i = 0; i < count; i += 1) {
    const a = (random() - 0.5) * 1.3 * box.halfL;
    const b = (random() - 0.5) * 1.3 * box.halfW;
    const halfL = i === 0 ? 1.6 + random() * 1.2 : 0.5 + random() * 0.6;
    const halfW = i === 0 ? 1.2 + random() * 0.6 : 0.5 + random() * 0.4;
    const height = i === 0 ? 2.3 + random() * 0.5 : 0.7 + random() * 0.8;
    const [cx, cz] = rectPoint(box, a, b);
    const item: RoofRect = { cx, cz, ux: box.ux, uz: box.uz, halfL, halfW };
    const margin = 0.6;
    const inside = [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([sa, sb]) => {
      const [x, z] = rectPoint(item, sa * (halfL + margin), sb * (halfW + margin));
      return pointInRing(outer, x, z);
    });
    if (!inside) continue;
    const tint: Rgb = i === 0 ? plan.style.wall : [150, 152, 150];
    emitBox(w, item, y0, y0 + height, Surface.Plain, tint, Surface.RoofFlat, plan.style.roof);
  }
}

function emitPerimeter(w: Writer, plan: BuildingPlan): void {
  const outer = plan.footprint.outer;
  const inner = plan.inset;
  if (!inner) return;
  const y0 = plan.footprint.roofY;
  const t = Math.min(plan.style.pitchTan, 0.5);
  const y1 = y0 + plan.insetM * t;
  const slope = Math.hypot(1, t);
  const tint = plan.style.roof;
  for (let i = 0; i < outer.length; i += 1) {
    const j = (i + 1) % outer.length;
    const a = outer[i];
    const b = outer[j];
    const p = inner[i];
    const q = inner[j];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) continue;
    const up = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / length;
    const uq = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / length;
    w.face(
      [[a[0], y0, a[1]], [b[0], y0, b[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]],
      [0, 0, length, 0, uq, plan.insetM * slope, up, plan.insetM * slope],
      Surface.RoofTile,
      tint,
      UP,
    );
  }
  const contour = inner.map(([x, z]) => new Vector2(x, z));
  const triangles = ShapeUtils.triangulateShape(contour, []).flat();
  emitTriangulated(w, inner, triangles, y1, plan.box, Surface.RoofTile, tint);
}

function emitTowers(w: Writer, plan: BuildingPlan, groundAt: GroundSampler): void {
  const box = plan.box;
  const style = plan.style;
  const outer = plan.footprint.outer;
  const size = Math.min(3.2, Math.max(1.1, box.halfW * 0.42));
  if (box.halfL < size * 1.5) return;
  const front = rectPoint(box, box.halfL, 0);
  const back = rectPoint(box, -box.halfL, 0);
  const end = groundAt(front[0], front[1]) <= groundAt(back[0], back[1]) ? 1 : -1;
  const a = end * (box.halfL - size);
  const side = plan.seed32 & 1 ? 1 : -1;
  const candidates = style.towers >= 2 ? [side, -side] : [side, -side, 0];
  const y0 = plan.footprint.roofY;
  const body = box.halfW * Math.min(style.pitchTan, MAX_RISE_M / box.halfW);
  const cathedral = plan.building.kind === 'cathedral';
  const top = y0 + Math.max(body + 2.6, Math.min(12, plan.building.height_m * 0.6));
  let built = 0;
  const saved = { eaveY: w.eaveY, floorH: w.floorH, levels: w.levels, flags: w.flags };
  for (const s of candidates) {
    if (built >= Math.max(1, style.towers)) break;
    const [cx, cz] = rectPoint(box, a, s * (box.halfW - size));
    if (!pointInRing(outer, cx, cz)) continue;
    const tower: RoofRect = { cx, cz, ux: box.ux, uz: box.uz, halfL: size, halfW: size };
    w.eaveY = top;
    w.floorH = top - y0;
    w.levels = 1;
    w.flags = style.flags | Flag.Tower | Flag.Quoins;
    emitBox(w, tower, y0, top, Surface.Wall, style.wall, Surface.RoofFlat, style.roof);
    const cap: RoofRect = { ...tower, halfL: size + 0.12, halfW: size + 0.12 };
    const steep = cathedral ? 2.6 : 1.15;
    const eave = top + 0.12 * steep;
    w.face(
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sa, sb]) =>
        at(cap, sa * cap.halfL, sb * cap.halfW, eave),
      ),
      [0, 0, 1, 0, 1, 1, 0, 1],
      Surface.Plain,
      style.trim,
      DOWN,
    );
    const apex = at(cap, 0, 0, eave + cap.halfW * steep);
    const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i += 1) {
      const [a0, b0] = corners[i];
      const [a1, b1] = corners[(i + 1) % 4];
      w.face(
        [
          at(cap, a0 * cap.halfL, b0 * cap.halfW, eave),
          at(cap, a1 * cap.halfL, b1 * cap.halfW, eave),
          apex,
        ],
        [-cap.halfL, 0, cap.halfL, 0, 0, cap.halfW * Math.hypot(1, steep)],
        Surface.RoofTile,
        style.roof,
        axis(cap, a0 + a1, b0 + b1),
      );
    }
    built += 1;
  }
  w.eaveY = saved.eaveY;
  w.floorH = saved.floorH;
  w.levels = saved.levels;
  w.flags = saved.flags;
}

function emitBuilding(
  w: Writer,
  plan: BuildingPlan,
  detail: Detail,
  groundAt: GroundSampler,
): void {
  const style = plan.style;
  const y0 = plan.footprint.roofY;
  const flat = plan.roofKind === 'flat';
  const tiledFlat = flat && style.roofKind !== 'flat';
  w.begin(plan);
  emitWalls(w, plan, groundAt, flat && detail === 0 ? y0 + style.parapetM : y0);

  if (flat) {
    emitCap(w, plan, y0, Surface.RoofFlat, style.roof);
    if (detail === 0) {
      emitParapet(w, plan);
      const clutter = style.facade === Facade.Modern || style.facade === Facade.Hotel;
      if (clutter || (!tiledFlat && ringArea(plan.footprint.outer) > 160)) emitRoofClutter(w, plan);
    }
  } else if (plan.roofKind === 'perimeter') {
    if (detail === 2) emitCap(w, plan, y0, Surface.RoofTile, style.roof);
    else emitPerimeter(w, plan);
  } else {
    const whole = plan.rects.length === 1 && plan.rects[0] === plan.box;
    if (detail === 2 && !whole) emitCap(w, plan, y0, Surface.RoofTile, style.roof);
    else if (!whole) emitCap(w, plan, y0, Surface.RoofFlat, [150, 140, 128]);
    for (const rect of detail === 2 ? plan.rects.slice(0, 1) : plan.rects) {
      if (plan.roofKind === 'skillion') {
        emitSkillion(w, rect, y0, style);
        continue;
      }
      const gable = plan.roofKind === 'gable';
      emitPitched(w, rect, gable, y0, detail, style);
    }
    if (detail === 0 && style.chimney && plan.roofKind !== 'skillion') emitChimney(w, plan);
  }
  if (style.towers > 0) emitTowers(w, plan, groundAt);
}

/** Mesh a list of planned buildings at one detail level. */
export function buildBuildingMesh(
  plans: readonly BuildingPlan[],
  detail: Detail,
  groundAt: GroundSampler,
): BuildingArrays {
  const writer = new Writer();
  for (const plan of plans) emitBuilding(writer, plan, detail, groundAt);
  return writer.finish();
}
