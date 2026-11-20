/** Polyline helpers for road centre lines. Pure functions, x east and z south, metres. */
import type { Vec2 } from '../../format';

/** Point on a line with the unit tangent of its segment. */
export interface LinePoint {
  x: number;
  z: number;
  tx: number;
  tz: number;
  /** Index of the segment the point lies on. */
  segment: number;
}

/** Left and right edge of a ribbon, one point per centre line point. */
export interface RibbonEdges {
  left: Vec2[];
  right: Vec2[];
}

/** Drop points closer than minGap to their predecessor; the last point is kept. */
export function cleanLine(points: readonly Vec2[], minGap = 0.05): Vec2[] {
  const out: Vec2[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < minGap) continue;
    out.push([point[0], point[1]]);
  }
  const end = points[points.length - 1];
  if (out.length > 1 && end) out[out.length - 1] = [end[0], end[1]];
  if (out.length === 2 && Math.hypot(out[1][0] - out[0][0], out[1][1] - out[0][1]) < minGap) {
    return [];
  }
  return out.length >= 2 ? out : [];
}

/** Arc length from the first point to every point. */
export function cumulativeLength(points: readonly Vec2[]): Float64Array {
  const out = new Float64Array(points.length);
  for (let i = 1; i < points.length; i += 1) {
    out[i] =
      out[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return out;
}

/** Point and tangent at arc length s, clamped to the line. */
export function pointAt(points: readonly Vec2[], cum: Float64Array, s: number): LinePoint {
  const last = points.length - 2;
  let lo = 0;
  let hi = last;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid + 1] < s) lo = mid + 1;
    else hi = mid;
  }
  const a = points[lo];
  const b = points[lo + 1];
  const length = cum[lo + 1] - cum[lo] || 1;
  const t = Math.min(Math.max((s - cum[lo]) / length, 0), 1);
  return {
    x: a[0] + (b[0] - a[0]) * t,
    z: a[1] + (b[1] - a[1]) * t,
    tx: (b[0] - a[0]) / length,
    tz: (b[1] - a[1]) / length,
    segment: lo,
  };
}

/** Arc length of the point on the line closest to (x, z). */
export function locateOnLine(
  points: readonly Vec2[],
  cum: Float64Array,
  x: number,
  z: number,
): number {
  let best = Infinity;
  let at = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const ax = points[i][0];
    const az = points[i][1];
    const dx = points[i + 1][0] - ax;
    const dz = points[i + 1][1] - az;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / len2, 0), 1);
    const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d < best) {
      best = d;
      at = cum[i] + Math.sqrt(len2) * t;
    }
  }
  return at;
}

/**
 * Round the corners of a polyline with arcs of the given radius. A corner never eats more than
 * 45 % of an adjacent segment, so end points stay and neighbouring arcs cannot overlap.
 */
export function filletLine(points: readonly Vec2[], radius: number, maxStepRad = 0.2): Vec2[] {
  if (points.length < 3 || radius <= 0) return points.map((p) => [p[0], p[1]]);
  const out: Vec2[] = [[points[0][0], points[0][1]]];
  for (let i = 1; i < points.length - 1; i += 1) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const [cx, cz] = points[i + 1];
    const l1 = Math.hypot(bx - ax, bz - az);
    const l2 = Math.hypot(cx - bx, cz - bz);
    const d1x = (bx - ax) / l1;
    const d1z = (bz - az) / l1;
    const d2x = (cx - bx) / l2;
    const d2z = (cz - bz) / l2;
    const cos = Math.min(Math.max(d1x * d2x + d1z * d2z, -1), 1);
    const turn = Math.acos(cos);
    const cut = Math.min(radius * Math.tan(Math.min(turn, 3) / 2), 0.45 * l1, 0.45 * l2);
    if (turn < 0.07 || cut < 0.15) {
      out.push([bx, bz]);
      continue;
    }
    const p1x = bx - d1x * cut;
    const p1z = bz - d1z * cut;
    const p2x = bx + d2x * cut;
    const p2z = bz + d2z * cut;
    const steps = Math.max(2, Math.ceil(turn / maxStepRad));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const u = 1 - t;
      out.push([
        u * u * p1x + 2 * u * t * bx + t * t * p2x,
        u * u * p1z + 2 * u * t * bz + t * t * p2z,
      ]);
    }
  }
  const end = points[points.length - 1];
  out.push([end[0], end[1]]);
  return out;
}

/** Insert points at the given arc lengths; distances near an existing point are ignored. */
export function splitLineAt(points: readonly Vec2[], distances: readonly number[]): Vec2[] {
  const cum = cumulativeLength(points);
  const total = cum[cum.length - 1];
  const sorted = distances.filter((d) => d > 0.05 && d < total - 0.05).sort((a, b) => a - b);
  if (sorted.length === 0) return points.map((p) => [p[0], p[1]]);
  const out: Vec2[] = [];
  let next = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    out.push([points[i][0], points[i][1]]);
    let lastAt = cum[i];
    while (next < sorted.length && sorted[next] < cum[i + 1]) {
      const d = sorted[next];
      next += 1;
      if (d - lastAt < 0.05 || cum[i + 1] - d < 0.05) continue;
      const t = (d - cum[i]) / (cum[i + 1] - cum[i]);
      out.push([
        points[i][0] + (points[i + 1][0] - points[i][0]) * t,
        points[i][1] + (points[i + 1][1] - points[i][1]) * t,
      ]);
      lastAt = d;
    }
  }
  const end = points[points.length - 1];
  out.push([end[0], end[1]]);
  return out;
}

/**
 * Unit normals to the left of travel at every point, as mitre direction and length factor.
 * The factor is limited, so sharp corners are cut short instead of spiking outwards.
 */
export function mitreNormals(points: readonly Vec2[], mitreLimit = 1.7): Float64Array {
  const count = points.length;
  const out = new Float64Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const prev = points[Math.max(i - 1, 0)];
    const here = points[i];
    const next = points[Math.min(i + 1, count - 1)];
    let n1x = here[1] - prev[1];
    let n1z = -(here[0] - prev[0]);
    let n2x = next[1] - here[1];
    let n2z = -(next[0] - here[0]);
    const l1 = Math.hypot(n1x, n1z);
    const l2 = Math.hypot(n2x, n2z);
    if (l1 > 1e-9) {
      n1x /= l1;
      n1z /= l1;
    }
    if (l2 > 1e-9) {
      n2x /= l2;
      n2z /= l2;
    }
    if (l1 <= 1e-9) {
      n1x = n2x;
      n1z = n2z;
    }
    if (l2 <= 1e-9) {
      n2x = n1x;
      n2z = n1z;
    }
    let mx = n1x + n2x;
    let mz = n1z + n2z;
    const lm = Math.hypot(mx, mz);
    if (lm < 1e-6) {
      mx = n1x;
      mz = n1z;
    } else {
      mx /= lm;
      mz /= lm;
    }
    const cos = mx * n1x + mz * n1z;
    out[i * 3] = mx;
    out[i * 3 + 1] = mz;
    out[i * 3 + 2] = 1 / Math.max(cos, 1 / mitreLimit);
  }
  return out;
}

function unfold(side: Vec2[], centre: readonly Vec2[]): void {
  for (let i = 0; i < side.length - 1; i += 1) {
    const sx = side[i + 1][0] - side[i][0];
    const sz = side[i + 1][1] - side[i][1];
    const cx = centre[i + 1][0] - centre[i][0];
    const cz = centre[i + 1][1] - centre[i][1];
    if (sx * cx + sz * cz < 0) side[i + 1] = [side[i][0], side[i][1]];
  }
}

/**
 * Offset a centre line to both sides by half. Inner edges that would run backwards in a tight
 * curve are collapsed onto one point, so the ribbon never folds over itself.
 */
export function offsetLine(points: readonly Vec2[], half: number, mitreLimit = 1.7): RibbonEdges {
  const normals = mitreNormals(points, mitreLimit);
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (let i = 0; i < points.length; i += 1) {
    const reach = half * normals[i * 3 + 2];
    const ox = normals[i * 3] * reach;
    const oz = normals[i * 3 + 1] * reach;
    left.push([points[i][0] + ox, points[i][1] + oz]);
    right.push([points[i][0] - ox, points[i][1] - oz]);
  }
  unfold(left, points);
  unfold(right, points);
  return { left, right };
}

/** Outline of a ribbon as one quad per segment plus fans that close the outside of sharp bends. */
export interface RibbonShape {
  /**
   * Eight numbers per segment: left start, left end, right end, right start, each as x, z.
   * Neighbouring quads share their corners at gentle bends and end square at sharp ones.
   */
  quads: Float64Array;
  /** Convex fans (x, z pairs, first point is the bend) filling the outer side of sharp bends. */
  fans: Float64Array[];
  /** For every fan the index of the segment that starts at its bend. */
  fanSegments: number[];
}

/**
 * Outline a centre line as a ribbon of the given half width. Gentle bends are mitred; where a
 * mitre would reach past the middle of a neighbouring segment the segments end square and a fan
 * rounds the outer side, so the ribbon can never fold over itself.
 */
export function ribbonShape(points: readonly Vec2[], half: number, mitreLimit = 1.7): RibbonShape {
  const segments = Math.max(points.length - 1, 0);
  const quads = new Float64Array(segments * 8);
  const fans: Float64Array[] = [];
  const fanSegments: number[] = [];
  const tx = new Float64Array(segments);
  const tz = new Float64Array(segments);
  const lengths = new Float64Array(segments);
  for (let i = 0; i < segments; i += 1) {
    const dx = points[i + 1][0] - points[i][0];
    const dz = points[i + 1][1] - points[i][1];
    lengths[i] = Math.hypot(dx, dz) || 1e-9;
    tx[i] = dx / lengths[i];
    tz[i] = dz / lengths[i];
  }
  for (let i = 0; i < segments; i += 1) {
    const o = i * 8;
    const nx = tz[i] * half;
    const nz = -tx[i] * half;
    quads[o] = points[i][0] + nx;
    quads[o + 1] = points[i][1] + nz;
    quads[o + 2] = points[i + 1][0] + nx;
    quads[o + 3] = points[i + 1][1] + nz;
    quads[o + 4] = points[i + 1][0] - nx;
    quads[o + 5] = points[i + 1][1] - nz;
    quads[o + 6] = points[i][0] - nx;
    quads[o + 7] = points[i][1] - nz;
  }
  for (let i = 1; i < segments; i += 1) {
    const cos = Math.min(Math.max(tx[i - 1] * tx[i] + tz[i - 1] * tz[i], -1), 1);
    const cross = tx[i - 1] * tz[i] - tz[i - 1] * tx[i];
    const turn = Math.acos(cos);
    if (turn < 1e-4) continue;
    const [px, pz] = points[i];
    const reach = half * Math.tan(Math.min(turn, 3) / 2);
    const factor = 1 / Math.cos(turn / 2);
    const a = (i - 1) * 8;
    const b = i * 8;
    if (factor <= mitreLimit && reach <= 0.5 * Math.min(lengths[i - 1], lengths[i])) {
      let mx = tz[i - 1] + tz[i];
      let mz = -tx[i - 1] - tx[i];
      const lm = Math.hypot(mx, mz);
      mx = (mx / lm) * half * factor;
      mz = (mz / lm) * half * factor;
      quads[a + 2] = px + mx;
      quads[a + 3] = pz + mz;
      quads[a + 4] = px - mx;
      quads[a + 5] = pz - mz;
      quads[b] = px + mx;
      quads[b + 1] = pz + mz;
      quads[b + 6] = px - mx;
      quads[b + 7] = pz - mz;
      continue;
    }
    const side = cross > 0 ? 1 : -1;
    const from = Math.atan2(-tx[i - 1] * side, tz[i - 1] * side);
    const steps = Math.max(1, Math.ceil(turn / 0.35));
    const fan = new Float64Array((steps + 2) * 2);
    fan[0] = px;
    fan[1] = pz;
    for (let k = 0; k <= steps; k += 1) {
      const angle = from + (side * turn * k) / steps;
      fan[(k + 1) * 2] = px + Math.cos(angle) * half;
      fan[(k + 1) * 2 + 1] = pz + Math.sin(angle) * half;
    }
    fans.push(fan);
    fanSegments.push(i);
  }
  return { quads, fans, fanSegments };
}
