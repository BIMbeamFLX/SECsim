/**
 * Small mesh builder for the hand-placed landmarks: quads and oriented boxes sorted into one
 * bucket per material part, with vertex colours and UVs in texture tiles.
 */
import { Color } from 'three';

/** Material part of a landmark mesh; each part becomes one draw call. */
export type Part =
  | 'wall'
  | 'stone'
  | 'roof'
  | 'paving'
  | 'paint'
  | 'glass'
  | 'lit'
  | 'glow'
  | 'sign';

/** All parts in draw order. */
export const PARTS: readonly Part[] = [
  'wall',
  'stone',
  'roof',
  'paving',
  'paint',
  'glass',
  'lit',
  'glow',
  'sign',
];

/** Point in the local world frame, metres. */
export type V3 = readonly [number, number, number];

/** Geometry arrays of one part. */
export interface PartArrays {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
}

/** Metres per texture tile of each textured part; untextured parts use metres. */
export type TileSizes = Partial<Record<Part, number>>;

const scratch = new Color();

/** Linear RGB of an sRGB hex colour, as vertex colours expect. */
export function rgb(hex: number): readonly [number, number, number] {
  scratch.setHex(hex);
  return [scratch.r, scratch.g, scratch.b];
}

/** Colour accepted by the builder: sRGB hex or linear RGB. */
export type Tint = number | readonly [number, number, number];

function sub(a: V3, b: V3): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: V3, b: V3): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalise(v: V3): [number, number, number] {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

/** Collects triangles per part; read the result with arrays(part). */
export class MeshBuilder {
  private readonly buckets = new Map<Part, PartArrays>();

  constructor(private readonly tiles: TileSizes = {}) {}

  /** Arrays of a part (empty if nothing was added). */
  arrays(part: Part): PartArrays {
    let bucket = this.buckets.get(part);
    if (!bucket) {
      bucket = { positions: [], normals: [], uvs: [], colors: [] };
      this.buckets.set(part, bucket);
    }
    return bucket;
  }

  /** Triangles of one part, or of all parts. */
  triangles(part?: Part): number {
    if (part) return (this.buckets.get(part)?.positions.length ?? 0) / 9;
    let sum = 0;
    for (const bucket of this.buckets.values()) sum += bucket.positions.length / 9;
    return sum;
  }

  /** Flat triangle a, b, c, counter-clockwise seen from the front. */
  tri(part: Part, a: V3, b: V3, c: V3, tint: Tint): void {
    this.polygon(part, [a, b, c], tint);
  }

  /** Flat quad a, b, c, d, counter-clockwise seen from the front. */
  quad(part: Part, a: V3, b: V3, c: V3, d: V3, tint: Tint): void {
    this.polygon(part, [a, b, c, d], tint);
  }

  /** Convex flat polygon, counter-clockwise seen from the front, as a triangle fan. */
  polygon(part: Part, points: readonly V3[], tint: Tint): void {
    if (points.length < 3) return;
    let n: [number, number, number] = [0, 0, 0];
    for (let i = 1; i + 1 < points.length; i += 1) {
      const c = cross(sub(points[i], points[0]), sub(points[i + 1], points[0]));
      n = [n[0] + c[0], n[1] + c[1], n[2] + c[2]];
    }
    if (Math.hypot(n[0], n[1], n[2]) < 1e-9) return;
    n = normalise(n);
    const colour = typeof tint === 'number' ? rgb(tint) : tint;
    const tile = this.tiles[part] ?? 1;
    // UV axes: horizontal faces map x/z, others run along the face and up its slope.
    let tu: V3 = [1, 0, 0];
    let tv: V3 = [0, 0, 1];
    if (Math.abs(n[1]) < 0.99) {
      tu = normalise([-n[2], 0, n[0]]);
      tv = cross(tu, n);
    }
    const bucket = this.arrays(part);
    const push = (p: V3): void => {
      bucket.positions.push(p[0], p[1], p[2]);
      bucket.normals.push(n[0], n[1], n[2]);
      bucket.uvs.push(
        (p[0] * tu[0] + p[1] * tu[1] + p[2] * tu[2]) / tile,
        (p[0] * tv[0] + p[1] * tv[1] + p[2] * tv[2]) / tile,
      );
      bucket.colors.push(colour[0], colour[1], colour[2]);
    };
    for (let i = 1; i + 1 < points.length; i += 1) {
      push(points[0]);
      push(points[i]);
      push(points[i + 1]);
    }
  }

  /** Quad with its own UV rectangle: a at (u0, v0), b at (u1, v0), c at (u1, v1), d at (u0, v1). */
  decal(
    part: Part,
    corners: readonly [V3, V3, V3, V3],
    uv: readonly [number, number, number, number],
    tint: Tint,
  ): void {
    const [a, b, c, d] = corners;
    const n = normalise(cross(sub(b, a), sub(c, a)));
    const colour = typeof tint === 'number' ? rgb(tint) : tint;
    const [u0, v0, u1, v1] = uv;
    const bucket = this.arrays(part);
    const order: [V3, number, number][] = [
      [a, u0, v0],
      [b, u1, v0],
      [c, u1, v1],
      [a, u0, v0],
      [c, u1, v1],
      [d, u0, v1],
    ];
    for (const [p, u, v] of order) {
      bucket.positions.push(p[0], p[1], p[2]);
      bucket.normals.push(n[0], n[1], n[2]);
      bucket.uvs.push(u, v);
      bucket.colors.push(colour[0], colour[1], colour[2]);
    }
  }

  /**
   * Box spanned by origin + a * ex + b * ey + c * ez for a, b, c in [0, 1]. Faces point
   * outwards whatever the handedness of the axes; the bottom is left out unless asked for.
   */
  box(part: Part, origin: V3, ex: V3, ey: V3, ez: V3, tint: Tint, bottom = false): void {
    const at = (a: number, b: number, c: number): V3 => [
      origin[0] + ex[0] * a + ey[0] * b + ez[0] * c,
      origin[1] + ex[1] * a + ey[1] * b + ez[1] * c,
      origin[2] + ex[2] * a + ey[2] * b + ez[2] * c,
    ];
    const centre = at(0.5, 0.5, 0.5);
    const faces: [V3, V3, V3, V3][] = [
      [at(0, 1, 0), at(0, 1, 1), at(1, 1, 1), at(1, 1, 0)],
      [at(0, 0, 0), at(1, 0, 0), at(1, 1, 0), at(0, 1, 0)],
      [at(0, 0, 1), at(0, 1, 1), at(1, 1, 1), at(1, 0, 1)],
      [at(0, 0, 0), at(0, 1, 0), at(0, 1, 1), at(0, 0, 1)],
      [at(1, 0, 0), at(1, 0, 1), at(1, 1, 1), at(1, 1, 0)],
    ];
    if (bottom) faces.push([at(0, 0, 0), at(0, 0, 1), at(1, 0, 1), at(1, 0, 0)]);
    for (const face of faces) this.facingOut(part, face, centre, tint);
  }

  /** Axis-aligned box from a corner and its size. */
  aabox(part: Part, x: number, y: number, z: number, sx: number, sy: number, sz: number,
    tint: Tint): void {
    this.box(part, [x, y, z], [sx, 0, 0], [0, sy, 0], [0, 0, sz], tint);
  }

  /** Quad whose winding is flipped if needed so its front faces away from centre. */
  facingOut(part: Part, face: readonly [V3, V3, V3, V3], centre: V3, tint: Tint): void {
    const n = cross(sub(face[1], face[0]), sub(face[2], face[0]));
    const mid: V3 = [
      (face[0][0] + face[2][0]) / 2,
      (face[0][1] + face[2][1]) / 2,
      (face[0][2] + face[2][2]) / 2,
    ];
    const out = sub(mid, centre);
    const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
    if (flip) this.quad(part, face[3], face[2], face[1], face[0], tint);
    else this.quad(part, face[0], face[1], face[2], face[3], tint);
  }

  /** Octahedron of radius r, the cheapest round-looking bulb or bush. */
  blob(part: Part, x: number, y: number, z: number, rx: number, ry: number, rz: number,
    tint: Tint): void {
    const top: V3 = [x, y + ry, z];
    const bottom: V3 = [x, y - ry, z];
    const ring: V3[] = [
      [x + rx, y, z],
      [x, y, z - rz],
      [x - rx, y, z],
      [x, y, z + rz],
    ];
    for (let i = 0; i < 4; i += 1) {
      const a = ring[i];
      const b = ring[(i + 1) % 4];
      this.tri(part, a, b, top, tint);
      this.tri(part, b, a, bottom, tint);
    }
  }

  /** Rounder blob: an octahedron split once and pushed onto the ellipsoid (32 triangles). */
  ball(part: Part, x: number, y: number, z: number, rx: number, ry: number, rz: number,
    tint: Tint): void {
    const corners: V3[] = [
      [1, 0, 0],
      [0, 0, -1],
      [-1, 0, 0],
      [0, 0, 1],
    ];
    const onBall = (v: V3): V3 => {
      const n = normalise(v);
      return [x + n[0] * rx, y + n[1] * ry, z + n[2] * rz];
    };
    const half = (a: V3, c: V3): V3 => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
    for (const pole of [
      [0, 1, 0],
      [0, -1, 0],
    ] as V3[]) {
      for (let i = 0; i < 4; i += 1) {
        const a = corners[i];
        const c = pole[1] > 0 ? corners[(i + 1) % 4] : corners[(i + 3) % 4];
        const ab = half(a, c);
        const ap = half(a, pole);
        const cp = half(c, pole);
        const faces: [V3, V3, V3][] = [
          [a, ab, ap],
          [ab, c, cp],
          [ap, cp, pole],
          [ab, cp, ap],
        ];
        for (const [p0, p1, p2] of faces) {
          const q0 = onBall(p0);
          const q1 = onBall(p1);
          const q2 = onBall(p2);
          const n = cross(sub(q1, q0), sub(q2, q0));
          const mid = [(q0[0] + q1[0] + q2[0]) / 3 - x, (q0[1] + q1[1] + q2[1]) / 3 - y,
            (q0[2] + q1[2] + q2[2]) / 3 - z];
          const out = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] >= 0;
          if (out) this.tri(part, q0, q1, q2, tint);
          else this.tri(part, q0, q2, q1, tint);
        }
      }
    }
  }

  /** Upright prism with a regular polygon base (sides >= 3), centred on (x, z). */
  prism(part: Part, x: number, y0: number, z: number, radius: number, height: number,
    sides: number, tint: Tint, cap = true): void {
    const ring: V3[] = [];
    const top: V3[] = [];
    for (let i = 0; i < sides; i += 1) {
      const a = (i / sides) * Math.PI * 2;
      ring.push([x + Math.cos(a) * radius, y0, z - Math.sin(a) * radius]);
      top.push([x + Math.cos(a) * radius, y0 + height, z - Math.sin(a) * radius]);
    }
    for (let i = 0; i < sides; i += 1) {
      const j = (i + 1) % sides;
      this.quad(part, ring[i], ring[j], top[j], top[i], tint);
    }
    if (cap) this.polygon(part, top, tint);
  }

  /** Cone (umbrella canopy or tower cap) over a regular polygon, apex up. */
  cone(part: Part, x: number, y0: number, z: number, radius: number, height: number,
    sides: number, tints: readonly Tint[], under = true): void {
    const apex: V3 = [x, y0 + height, z];
    for (let i = 0; i < sides; i += 1) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const p0: V3 = [x + Math.cos(a0) * radius, y0, z - Math.sin(a0) * radius];
      const p1: V3 = [x + Math.cos(a1) * radius, y0, z - Math.sin(a1) * radius];
      const tint = tints[i % tints.length];
      this.tri(part, p0, p1, apex, tint);
      if (under) this.tri(part, p1, p0, [x, y0 + height * 0.25, z], tint);
    }
  }
}

/** Horizontal frame along a wall: start point, unit direction and unit outward normal. */
export interface Frame {
  ox: number;
  oz: number;
  ux: number;
  uz: number;
  nx: number;
  nz: number;
  length: number;
}

/** Frame of the wall from p0 to p1 whose outside faces away from the point inside. */
export function frameOf(
  p0: readonly [number, number],
  p1: readonly [number, number],
  inside: readonly [number, number],
): Frame {
  const dx = p1[0] - p0[0];
  const dz = p1[1] - p0[1];
  const length = Math.hypot(dx, dz) || 1;
  const ux = dx / length;
  const uz = dz / length;
  let nx = uz;
  let nz = -ux;
  if ((inside[0] - p0[0]) * nx + (inside[1] - p0[1]) * nz > 0) {
    nx = -nx;
    nz = -nz;
  }
  return { ox: p0[0], oz: p0[1], ux, uz, nx, nz, length };
}

/** World point of frame coordinates: s along the wall, y up, d out of the wall. */
export function framePoint(f: Frame, s: number, y: number, d: number): V3 {
  return [f.ox + f.ux * s + f.nx * d, y, f.oz + f.uz * s + f.nz * d];
}

/** Box in frame coordinates: s0..s1 along, y0..y1 up, d0..d1 out of the wall. */
export function frameBox(
  b: MeshBuilder,
  f: Frame,
  part: Part,
  s0: number,
  s1: number,
  y0: number,
  y1: number,
  d0: number,
  d1: number,
  tint: Tint,
): void {
  b.box(
    part,
    framePoint(f, s0, y0, d0),
    [f.ux * (s1 - s0), 0, f.uz * (s1 - s0)],
    [0, y1 - y0, 0],
    [f.nx * (d1 - d0), 0, f.nz * (d1 - d0)],
    tint,
  );
}

/** Upright rectangle facing out of the wall at depth d. */
export function frameQuad(
  b: MeshBuilder,
  f: Frame,
  part: Part,
  s0: number,
  s1: number,
  y0: number,
  y1: number,
  d: number,
  tint: Tint,
): void {
  const a = framePoint(f, s0, y0, d);
  const c = framePoint(f, s1, y1, d);
  const p1 = framePoint(f, s1, y0, d);
  const p3 = framePoint(f, s0, y1, d);
  b.facingOut(part, [a, p1, c, p3], framePoint(f, (s0 + s1) / 2, (y0 + y1) / 2, d - 1), tint);
}

/** Small deterministic hash in [0, 1) for picking variants. */
export function hash01(...values: number[]): number {
  let h = 2166136261;
  for (const v of values) h = Math.imul(h ^ Math.round(v * 1000), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
