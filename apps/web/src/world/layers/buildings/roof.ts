/**
 * Roof planning on footprints: oriented bounding box, cover by rectangles (stand-in for a
 * straight skeleton) and inward offset. Pure geometry in the local frame (x east, z south).
 */
import { pointInRing } from '../../footprints';
import type { Vec2 } from '../../format';

/** Rectangle on the ground plane; (ux, uz) is the unit vector of its long axis. */
export interface RoofRect {
  cx: number;
  cz: number;
  ux: number;
  uz: number;
  /** Half extent along the long axis, metres. */
  halfL: number;
  /** Half extent across, metres; never larger than halfL. */
  halfW: number;
}

const MAX_GRID_LINES = 14;
const MAX_RECTS = 4;
const MIN_ROOF_SIDE_M = 2.4;
const SNAP_M = 0.45;

function shoelace(ring: readonly Vec2[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return sum / 2;
}

/** Unsigned area of a ring, square metres. */
export function ringArea(ring: readonly Vec2[]): number {
  return Math.abs(shoelace(ring));
}

/** Mean of the ring vertices. */
export function ringCentre(ring: readonly Vec2[]): Vec2 {
  let x = 0;
  let z = 0;
  for (const point of ring) {
    x += point[0];
    z += point[1];
  }
  return [x / ring.length, z / ring.length];
}

/** Smallest rectangle around a ring that is aligned with one of its edges. */
export function orientedBox(ring: readonly Vec2[]): RoofRect {
  let best: RoofRect | null = null;
  let bestArea = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1e-6) continue;
    const ux = (b[0] - a[0]) / length;
    const uz = (b[1] - a[1]) / length;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const [x, z] of ring) {
      const u = x * ux + z * uz;
      const v = -x * uz + z * ux;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const area = (maxU - minU) * (maxV - minV);
    if (area >= bestArea) continue;
    bestArea = area;
    const cu = (minU + maxU) / 2;
    const cv = (minV + maxV) / 2;
    best = orderAxes({
      cx: cu * ux - cv * uz,
      cz: cu * uz + cv * ux,
      ux,
      uz,
      halfL: (maxU - minU) / 2,
      halfW: (maxV - minV) / 2,
    });
  }
  if (best) return best;
  const [cx, cz] = ringCentre(ring);
  return { cx, cz, ux: 1, uz: 0, halfL: 0, halfW: 0 };
}

/** Swap the axes so that halfL is the longer one. */
function orderAxes(rect: RoofRect): RoofRect {
  if (rect.halfL >= rect.halfW) return rect;
  return {
    cx: rect.cx,
    cz: rect.cz,
    ux: -rect.uz,
    uz: rect.ux,
    halfL: rect.halfW,
    halfW: rect.halfL,
  };
}

/** Point of a rectangle from local coordinates: a along the long axis, b across. */
export function rectPoint(rect: RoofRect, a: number, b: number): Vec2 {
  return [rect.cx + rect.ux * a - rect.uz * b, rect.cz + rect.uz * a + rect.ux * b];
}

function snapLines(values: number[]): number[] {
  values.sort((p, q) => p - q);
  const lines: number[] = [];
  let sum = 0;
  let count = 0;
  for (const value of values) {
    if (count > 0 && value - sum / count > SNAP_M) {
      lines.push(sum / count);
      sum = 0;
      count = 0;
    }
    sum += value;
    count += 1;
  }
  if (count > 0) lines.push(sum / count);
  return lines;
}

/** A full box roof needs walls under its corners and along its eaves, including recessed bays. */
export function fitsBoxRoof(ring: readonly Vec2[], box: RoofRect): boolean {
  const toleranceM = 0.6;
  for (const a of [-box.halfL, box.halfL]) {
    for (const b of [-box.halfW, box.halfW]) {
      const [cx, cz] = rectPoint(box, a, b);
      if (!ring.some(([x, z]) => (x - cx) ** 2 + (z - cz) ** 2 <= toleranceM ** 2)) return false;
    }
  }
  return ring.every(([x, z]) => {
    const dx = x - box.cx, dz = z - box.cz;
    const along = Math.abs(dx * box.ux + dz * box.uz);
    const across = Math.abs(dz * box.ux - dx * box.uz);
    return Math.min(box.halfL - along, box.halfW - across) <= toleranceM;
  });
}

/**
 * Cover a footprint with up to four rectangles in the frame of its bounding box, largest
 * first. Each rectangle later carries its own hip roof; where they overlap the depth buffer
 * yields the valleys. Returns [] unless all edges run along the box axes (within about 8 degrees).
 */
export function coverByRects(ring: readonly Vec2[], box: RoofRect): RoofRect[] {
  const local = ring.map(([x, z]): Vec2 => {
    const dx = x - box.cx;
    const dz = z - box.cz;
    return [dx * box.ux + dz * box.uz, -dx * box.uz + dz * box.ux];
  });
  for (let i = 0; i < local.length; i += 1) {
    const p = local[i];
    const q = local[(i + 1) % local.length];
    const da = Math.abs(q[0] - p[0]);
    const db = Math.abs(q[1] - p[1]);
    if (Math.max(da, db) > 0.8 && Math.min(da, db) > 0.15 * Math.max(da, db)) return [];
  }
  const as = snapLines(local.map((p) => p[0]));
  const bs = snapLines(local.map((p) => p[1]));
  const na = as.length - 1;
  const nb = bs.length - 1;
  if (na < 1 || nb < 1 || as.length > MAX_GRID_LINES || bs.length > MAX_GRID_LINES) return [];

  const inside = new Uint8Array(na * nb);
  const open = new Uint8Array(na * nb);
  let totalArea = 0;
  for (let j = 0; j < nb; j += 1) {
    for (let i = 0; i < na; i += 1) {
      if (!pointInRing(local, (as[i] + as[i + 1]) / 2, (bs[j] + bs[j + 1]) / 2)) continue;
      inside[j * na + i] = 1;
      open[j * na + i] = 1;
      totalArea += (as[i + 1] - as[i]) * (bs[j + 1] - bs[j]);
    }
  }
  if (totalArea <= 0 || Math.abs(totalArea - ringArea(ring)) > 0.2 * totalArea) return [];

  const rects: RoofRect[] = [];
  let openArea = totalArea;
  while (rects.length < MAX_RECTS && openArea > totalArea * 0.08) {
    let bestGain = 0;
    let bestSize = 0;
    let best: [number, number, number, number] | null = null;
    for (let i0 = 0; i0 < na; i0 += 1) {
      for (let j0 = 0; j0 < nb; j0 += 1) {
        if (!inside[j0 * na + i0]) continue;
        let iLimit = na;
        for (let j1 = j0; j1 < nb; j1 += 1) {
          let gain = 0;
          for (let i1 = i0; i1 < iLimit; i1 += 1) {
            if (!inside[j1 * na + i1]) {
              iLimit = i1;
              break;
            }
          }
          if (iLimit === i0) break;
          for (let i1 = i0; i1 < iLimit; i1 += 1) {
            gain = 0;
            for (let j = j0; j <= j1; j += 1) {
              for (let i = i0; i <= i1; i += 1) {
                if (open[j * na + i]) gain += (as[i + 1] - as[i]) * (bs[j + 1] - bs[j]);
              }
            }
            const size = (as[i1 + 1] - as[i0]) * (bs[j1 + 1] - bs[j0]);
            if (gain > bestGain + 1e-6 || (gain > bestGain - 1e-6 && size > bestSize)) {
              bestGain = gain;
              bestSize = size;
              best = [i0, j0, i1, j1];
            }
          }
        }
      }
    }
    if (!best || bestGain < Math.max(5, totalArea * 0.06)) break;
    const [i0, j0, i1, j1] = best;
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) open[j * na + i] = 0;
    openArea -= bestGain;
    const halfA = (as[i1 + 1] - as[i0]) / 2;
    const halfB = (bs[j1 + 1] - bs[j0]) / 2;
    if (Math.min(halfA, halfB) * 2 < MIN_ROOF_SIDE_M) continue;
    const ca = (as[i1 + 1] + as[i0]) / 2;
    const cb = (bs[j1 + 1] + bs[j0]) / 2;
    rects.push(
      orderAxes({
        cx: box.cx + box.ux * ca - box.uz * cb,
        cz: box.cz + box.uz * ca + box.ux * cb,
        ux: box.ux,
        uz: box.uz,
        halfL: halfA,
        halfW: halfB,
      }),
    );
  }
  let covered = 0;
  for (const rect of rects) covered += rect.halfL * rect.halfW * 4;
  return covered >= totalArea * 0.6 ? rects : [];
}

function segmentsCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d2 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
  const d3 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]);
  const d4 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/**
 * Offset a ring inwards by distanceM with mitred corners. The result has the same vertex count
 * and order. Returns null if the offset collapses or crosses itself.
 */
export function insetRing(ring: readonly Vec2[], distanceM: number): Vec2[] | null {
  const n = ring.length;
  if (n < 3 || n > 64) return null;
  const sign = shoelace(ring) > 0 ? 1 : -1;
  const normals: Vec2[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1e-6) return null;
    normals.push([(-(b[1] - a[1]) / length) * sign, ((b[0] - a[0]) / length) * sign]);
  }
  const out: Vec2[] = [];
  for (let i = 0; i < n; i += 1) {
    const before = normals[(i + n - 1) % n];
    const after = normals[i];
    const denominator = 1 + before[0] * after[0] + before[1] * after[1];
    if (denominator < 0.25) return null;
    out.push([
      ring[i][0] + ((before[0] + after[0]) / denominator) * distanceM,
      ring[i][1] + ((before[1] + after[1]) / denominator) * distanceM,
    ]);
  }
  const area = shoelace(out);
  if (area * sign <= 0 || Math.abs(area) < 4) return null;
  for (let i = 0; i < n; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const p = out[i];
    const q = out[(i + 1) % n];
    if ((b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1]) <= 0) return null;
  }
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsCross(out[i], out[(i + 1) % n], out[j], out[(j + 1) % n])) return null;
    }
  }
  return out;
}

/** Cross-section of a hip or gable roof on a rectangle. */
export interface PitchProfile {
  /** Half width across including the overhang, metres. */
  f: number;
  /** Half length of the eave along the long axis, metres. */
  e: number;
  /** Half length of the ridge, 0 for a pyramid. */
  r: number;
  /** Rise over run. */
  t: number;
  /** Height of the eave edge and of the ridge. */
  ye: number;
  yr: number;
}

/** Largest rise of a pitched roof above its eave, metres. */
export const MAX_RISE_M = 4.5;

/** Profile of the pitched roof the mesher builds on a rectangle whose walls end at y0. */
export function pitchProfile(
  rect: RoofRect,
  pitchTan: number,
  overhangM: number,
  gable: boolean,
  y0: number,
): PitchProfile {
  const f = rect.halfW + overhangM;
  const t = Math.min(pitchTan, MAX_RISE_M / f);
  const e = gable ? rect.halfL : rect.halfL + overhangM;
  const ye = y0 - overhangM * t;
  let r = gable ? e : e - f;
  if (r < 0.25) r = 0;
  return { f, e, r, t, ye, yr: ye + f * t };
}

/**
 * Drop the vertices that lie on a straight wall: a run of edges becomes one edge while every
 * skipped vertex stays within toleranceM of it. The result starts at a real corner.
 */
export function simplifyRing(ring: readonly Vec2[], toleranceM = 0.04): Vec2[] {
  const n = ring.length;
  if (n <= 3) return ring.map((p): Vec2 => [p[0], p[1]]);
  const offLine = (a: Vec2, b: Vec2, p: Vec2): number => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    if (length < 1e-9) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (length * length);
    if (t < 0 || t > 1) return Infinity;
    return Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / length;
  };
  let start = 0;
  for (let i = 0; i < n; i += 1) {
    if (offLine(ring[(i + n - 1) % n], ring[(i + 1) % n], ring[i]) > toleranceM) {
      start = i;
      break;
    }
  }
  const out: Vec2[] = [];
  let from = 0;
  while (from < n) {
    const a = ring[(start + from) % n];
    out.push([a[0], a[1]]);
    let to = from + 1;
    while (to < n) {
      const b = ring[(start + to + 1) % n];
      let straight = true;
      for (let k = from + 1; k <= to && straight; k += 1) {
        straight = offLine(a, b, ring[(start + k) % n]) <= toleranceM;
      }
      if (!straight) break;
      to += 1;
    }
    from = to;
  }
  return out.length >= 3 ? out : ring.map((p): Vec2 => [p[0], p[1]]);
}
