/**
 * Vertex writer of the building mesher: collects positions and the per-vertex parameters the
 * building shader reads. Pure, no three objects.
 */
import type { GroundSampler } from '../../mesh/buildings';
import type { WallLayout } from './layout';
import { packLayout } from './layout';
import { rectPoint, type RoofRect } from './roof';
import type { BuildingStyle, Rgb } from './style';

/** Point in the local frame: x east, y up, z south. */
export type Vec3 = [number, number, number];

/** Vertex and index data of one chunk at one detail level. */
export interface BuildingArrays {
  positions: Float32Array;
  /** Unit normals scaled to -127..127. */
  normals: Int8Array;
  /** Metres: (along the wall, world height) on walls, (along the eave, up the slope) on roofs. */
  uvs: Float32Array;
  /** eave height, floor height, wall edge length (in 1/16 m), ground height at the wall. */
  params: Float32Array;
  /** surface + 16 * facade + 128 * corner bits, levels, flags, seed. */
  styles: Uint16Array;
  /** sRGB colour and weathering. */
  tints: Uint8Array;
  /** sRGB colour of shutters and doors; alpha is free per-surface data. */
  accents: Uint8Array;
  /** Opening layout of a wall, see packLayout. */
  bays: Uint8Array;
  indices: Uint32Array;
}

/** What the writer needs to know about the building it is writing. */
export interface WriterSubject {
  style: BuildingStyle;
  footprint: { roofY: number };
}

/**
 * Value of the free byte that means nothing special: on walls it encodes the ground
 * height at the vertex relative to the wall's mean, in 1/16 m around this value.
 */
export const NEUTRAL_EXTRA = 128;

/** Free byte for a wall vertex whose ground lies offsetM above the wall's mean. */
export function groundExtra(offsetM: number): number {
  return Math.min(255, Math.max(0, Math.round(NEUTRAL_EXTRA + offsetM * 16)));
}

export const UP: Vec3 = [0, 1, 0];
export const DOWN: Vec3 = [0, -1, 0];
const NO_BAYS: readonly number[] = [0, 0, 0, 0];

/** Point of a rectangle at height y: a along the long axis, b across. */
export function at(rect: RoofRect, a: number, b: number, y: number): Vec3 {
  const [x, z] = rectPoint(rect, a, b);
  return [x, y, z];
}

/** Horizontal direction of a rectangle axis: sa along the long axis, sb across. */
export function axis(rect: RoofRect, sa: number, sb: number): Vec3 {
  return [rect.ux * sa - rect.uz * sb, 0, rect.uz * sa + rect.ux * sb];
}

/** Collects the vertices of one mesh; set the public fields before emitting faces. */
export class Writer {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly params: number[] = [];
  readonly styles: number[] = [];
  readonly tints: number[] = [];
  readonly accents: number[] = [];
  readonly bays: number[] = [];
  readonly indices: number[] = [];
  private count = 0;
  private bay: readonly number[] = NO_BAYS;
  eaveY = 0;
  floorH = 3;
  levels = 1;
  facade = 0;
  flags = 0;
  seed = 0;
  age = 0;
  accent: Rgb = [0, 0, 0];
  /** Free byte per vertex (alpha of the accent attribute). */
  extra = NEUTRAL_EXTRA;
  /** Corner bits of the wall faces that follow: 1 = corner at the start, 2 = at the end. */
  corners = 0;

  constructor(readonly groundAt: GroundSampler) {}

  /** Take over the per-building values. */
  begin(subject: WriterSubject): void {
    const style = subject.style;
    this.eaveY = subject.footprint.roofY;
    this.floorH = style.floorHeightM;
    this.levels = style.levels;
    this.facade = style.facade;
    this.flags = style.flags;
    this.seed = style.seed;
    this.age = Math.round(style.age * 255);
    this.accent = style.accent;
    this.extra = NEUTRAL_EXTRA;
    this.corners = 0;
    this.bay = NO_BAYS;
  }

  /** Opening layout for the wall faces that follow; null for none. */
  layout(layout: WallLayout | null, geometry = false): void {
    this.bay = layout ? packLayout(layout, geometry) : NO_BAYS;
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
    const packed = surface + 16 * this.facade + 128 * this.corners;
    this.styles.push(packed, this.levels, this.flags, this.seed);
    this.tints.push(tint[0], tint[1], tint[2], this.age);
    this.accents.push(this.accent[0], this.accent[1], this.accent[2], this.extra);
    this.bays.push(this.bay[0], this.bay[1], this.bay[2], this.bay[3]);
    this.count += 1;
    return this.count - 1;
  }

  /**
   * Flat convex face as a fan. The winding is turned so that the normal points along hint.
   * uv holds two values per point; extras, if given, the free byte per point.
   * Degenerate faces are dropped.
   */
  face(
    points: readonly Vec3[],
    uv: readonly number[],
    surface: number,
    tint: Rgb,
    hint: Vec3,
    edgeLen = 0,
    edgeGround = 0,
    extras: readonly number[] | null = null,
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
    const keep = this.extra;
    for (let i = 0; i < points.length; i += 1) {
      const k = flip ? points.length - 1 - i : i;
      if (extras) this.extra = extras[k];
      this.vertex(points[k], normal, uv[k * 2], uv[k * 2 + 1], surface, tint, edgeLen, edgeGround);
    }
    this.extra = keep;
    for (let i = 1; i < points.length - 1; i += 1) {
      this.indices.push(first, first + i, first + i + 1);
    }
  }

  /** The same face seen from both sides. */
  faceBoth(points: readonly Vec3[], uv: readonly number[], surface: number, tint: Rgb): void {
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
    this.face(points, uv, surface, tint, [nx, ny, nz]);
    this.face(points, uv, surface, tint, [-nx, -ny, -nz]);
  }

  /**
   * Vertical quad from p to q (ground plane points) between y0 and y1, facing to the right of
   * the direction p to q seen from above when that is outward. u runs so that the shader's
   * tangent (N.z, 0, -N.x) points along increasing u.
   */
  wall(
    p: readonly [number, number],
    q: readonly [number, number],
    y0: number,
    y1: number,
    surface: number,
    tint: Rgb,
    outward: Vec3,
    edgeGround = y0,
  ): void {
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length < 1e-6) return;
    const tx = outward[2];
    const tz = -outward[0];
    const forward = (q[0] - p[0]) * tx + (q[1] - p[1]) * tz >= 0;
    const a = forward ? p : q;
    const b = forward ? q : p;
    this.face(
      [
        [a[0], y0, a[1]],
        [b[0], y0, b[1]],
        [b[0], y1, b[1]],
        [a[0], y1, a[1]],
      ],
      [0, y0, length, y0, length, y1, 0, y1],
      surface,
      tint,
      outward,
      length,
      edgeGround,
    );
  }

  /**
   * Box on a rectangle from y0 to y1: four sides and a top (and a bottom if asked for).
   * Side faces carry wall coordinates, the top the rectangle's own.
   */
  box(
    rect: RoofRect,
    y0: number,
    y1: number,
    surface: number,
    tint: Rgb,
    topSurface: number,
    topTint: Rgb,
    bottom = false,
  ): void {
    const { halfL: l, halfW: h } = rect;
    const corners: [number, number][] = [[-l, -h], [l, -h], [l, h], [-l, h]];
    for (let i = 0; i < 4; i += 1) {
      const [a0, b0] = corners[i];
      const [a1, b1] = corners[(i + 1) % 4];
      this.wall(
        rectPoint(rect, a0, b0),
        rectPoint(rect, a1, b1),
        y0,
        y1,
        surface,
        tint,
        axis(rect, a0 + a1, b0 + b1),
      );
    }
    const uv = [-l, -h, l, -h, l, h, -l, h];
    this.face(corners.map(([a, b]) => at(rect, a, b, y1)), uv, topSurface, topTint, UP);
    if (bottom) this.face(corners.map(([a, b]) => at(rect, a, b, y0)), uv, surface, tint, DOWN);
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
      bays: new Uint8Array(this.bays),
      indices: new Uint32Array(this.indices),
    };
  }
}
