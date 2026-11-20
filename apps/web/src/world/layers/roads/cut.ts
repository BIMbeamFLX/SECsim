/**
 * Removes overlaps between road surfaces before they are meshed: every piece of ground is drawn
 * by exactly one surface, so coplanar ribbons cannot fight for depth. Pure functions on convex
 * polygons in the x-z plane (x, z pairs).
 */

/** A convex outline that takes part in the overlap removal. */
export interface CutShape {
  /** Corners as x, z pairs, any winding. */
  points: Float64Array;
  /** Shapes with a higher rank cut shapes with a lower one. */
  rank: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Receives one convex piece; the array is reused, copy what you keep. */
export type ConvexSink = (points: number[], count: number) => void;

/**
 * A cutter is shrunk by this before it cuts, metres. The remaining pieces reach that far under
 * it, which hides the hairline gaps that T-junctions between neighbouring pieces would leave.
 */
export const CUT_OVERLAP_M = 0.01;
/** Overlaps smaller than this are left alone, square metres. */
const MIN_OVERLAP_M2 = 0.004;
/** Pieces smaller than this are dropped, square metres. */
const MIN_PIECE_M2 = 0.0004;
/** Largest corner count handed on; larger pieces are split. */
const MAX_PIECE_POINTS = 12;

/** Bounds of a polygon given as x, z pairs. */
export function makeCutShape(points: Float64Array, rank: number): CutShape {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]);
    maxX = Math.max(maxX, points[i]);
    minZ = Math.min(minZ, points[i + 1]);
    maxZ = Math.max(maxZ, points[i + 1]);
  }
  return { points, rank, minX, maxX, minZ, maxZ };
}

function area2(points: ArrayLike<number>, count: number): number {
  let sum = 0;
  for (let i = 0; i < count; i += 1) {
    const j = i + 1 === count ? 0 : i + 1;
    sum += points[i * 2] * points[j * 2 + 1] - points[j * 2] * points[i * 2 + 1];
  }
  return sum;
}

/** Keep the part of a convex polygon with sign * (a * x + b * z + c) >= 0. */
function clipHalf(
  src: ArrayLike<number>,
  count: number,
  a: number,
  b: number,
  c: number,
  sign: 1 | -1,
): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const j = i + 1 === count ? 0 : i + 1;
    const px = src[i * 2];
    const pz = src[i * 2 + 1];
    const qx = src[j * 2];
    const qz = src[j * 2 + 1];
    const ep = a * px + b * pz + c;
    const eq = a * qx + b * qz + c;
    if (sign * ep >= 0) out.push(px, pz);
    if ((ep > 0 && eq < 0) || (ep < 0 && eq > 0)) {
      const forward = px < qx || (px === qx && pz < qz);
      if (forward) {
        const t = ep / (ep - eq);
        out.push(px + t * (qx - px), pz + t * (qz - pz));
      } else {
        const t = eq / (eq - ep);
        out.push(qx + t * (px - qx), qz + t * (pz - qz));
      }
    }
  }
  return out;
}

/**
 * Subtract a convex cutter from a convex polygon. Returns the convex pieces outside the cutter;
 * the polygon itself (same array) if the two do not overlap.
 */
export function subtractConvex(
  polygon: number[],
  cutter: CutShape,
  overlapM = CUT_OVERLAP_M,
): number[][] {
  const { points } = cutter;
  const edges = points.length / 2;
  const orientation = area2(points, edges) < 0 ? -1 : 1;
  const planes: number[] = [];
  for (let i = 0; i < edges; i += 1) {
    const j = i + 1 === edges ? 0 : i + 1;
    const dx = points[j * 2] - points[i * 2];
    const dz = points[j * 2 + 1] - points[i * 2 + 1];
    const length = Math.hypot(dx, dz);
    if (length < 1e-9) continue;
    const a = (-dz / length) * orientation;
    const b = (dx / length) * orientation;
    planes.push(a, b, -(a * points[i * 2] + b * points[i * 2 + 1]) - overlapM);
  }
  let inside = polygon;
  for (let k = 0; k < planes.length && inside.length >= 6; k += 3) {
    inside = clipHalf(inside, inside.length / 2, planes[k], planes[k + 1], planes[k + 2], 1);
  }
  if (inside.length < 6 || Math.abs(area2(inside, inside.length / 2)) < 2 * MIN_OVERLAP_M2) {
    return [polygon];
  }
  const pieces: number[][] = [];
  let rest = polygon;
  for (let k = 0; k < planes.length && rest.length >= 6; k += 3) {
    const a = planes[k];
    const b = planes[k + 1];
    const c = planes[k + 2];
    const outside = clipHalf(rest, rest.length / 2, a, b, c, -1);
    if (outside.length >= 6 && Math.abs(area2(outside, outside.length / 2)) > 2 * MIN_PIECE_M2) {
      pieces.push(outside);
    }
    rest = clipHalf(rest, rest.length / 2, a, b, c, 1);
  }
  return pieces;
}

/** Spatial index over cut shapes; query returns the shapes whose bounds overlap a rectangle. */
export class CutIndex {
  private readonly cells = new Map<number, number[]>();
  private readonly stamp: Uint32Array;
  private tick = 0;

  constructor(
    readonly shapes: readonly CutShape[],
    private readonly cellM = 16,
  ) {
    this.stamp = new Uint32Array(shapes.length);
    shapes.forEach((shape, index) => {
      this.visit(shape, (key) => {
        const list = this.cells.get(key);
        if (list) list.push(index);
        else this.cells.set(key, [index]);
      });
    });
  }

  private visit(box: CutShape, each: (key: number) => void): void {
    const c0 = Math.floor(box.minX / this.cellM);
    const c1 = Math.floor(box.maxX / this.cellM);
    const r0 = Math.floor(box.minZ / this.cellM);
    const r1 = Math.floor(box.maxZ / this.cellM);
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) each((r + 32768) * 65536 + (c + 32768));
    }
  }

  /** Shapes with a higher rank than the given one whose bounds overlap it, highest first. */
  above(shape: CutShape): CutShape[] {
    this.tick += 1;
    const found: CutShape[] = [];
    this.visit(shape, (key) => {
      const list = this.cells.get(key);
      if (!list) return;
      for (const index of list) {
        if (this.stamp[index] === this.tick) continue;
        this.stamp[index] = this.tick;
        const other = this.shapes[index];
        if (other.rank <= shape.rank) continue;
        if (
          other.maxX < shape.minX || other.minX > shape.maxX ||
          other.maxZ < shape.minZ || other.minZ > shape.maxZ
        ) {
          continue;
        }
        found.push(other);
      }
    });
    return found.sort((a, b) => b.rank - a.rank);
  }
}

/** Hand the parts of a shape that no higher-ranked shape covers to the sink. */
export function emitUncovered(shape: CutShape, index: CutIndex, sink: ConvexSink): void {
  let pieces: number[][] = [Array.from(shape.points)];
  for (const cutter of index.above(shape)) {
    const next: number[][] = [];
    for (const piece of pieces) {
      if (
        cutter.maxX < Math.min(...evens(piece)) || cutter.minX > Math.max(...evens(piece))
      ) {
        next.push(piece);
        continue;
      }
      for (const part of subtractConvex(piece, cutter)) next.push(part);
    }
    pieces = next;
    if (pieces.length === 0) return;
  }
  for (const piece of pieces) {
    let rest = piece;
    while (rest.length / 2 > MAX_PIECE_POINTS) {
      const head = rest.slice(0, MAX_PIECE_POINTS * 2);
      sink(head, MAX_PIECE_POINTS);
      rest = [rest[0], rest[1], ...rest.slice((MAX_PIECE_POINTS - 1) * 2)];
    }
    sink(rest, rest.length / 2);
  }
}

function evens(values: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < values.length; i += 2) out.push(values[i]);
  return out;
}
