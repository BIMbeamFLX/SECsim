/**
 * Geometry writer of the cabin set: quads, boxes, lofts and sweeps with a vertex colour and a
 * rectangle of the cabin atlas each, all into one indexed geometry, so the whole static cabin is
 * one draw call. Vertex colours carry the painted ambient occlusion (darker towards the floor,
 * under seats and in corners). No DOM, no GPU.
 */
import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from 'three';

/** uv rectangle in the atlas: u0, v0, u1, v1 (v up). */
export type UvRect = readonly [number, number, number, number];

/** Linear RGB. */
export type Rgb = readonly [number, number, number];

/** A point of a cross-section: position and the shade (0 dark to 1 full) painted there. */
export interface ProfilePoint {
  x: number;
  y: number;
  shade?: number;
}

/** Linear RGB of an sRGB hex colour, times a factor. */
export function rgb(hex: number, factor = 1): Rgb {
  const c = new Color(hex);
  return [c.r * factor, c.g * factor, c.b * factor];
}

const WHITE_UV: UvRect = [0, 0, 0, 0];
const a = new Vector3();
const b = new Vector3();
const n = new Vector3();

/** Collects triangles; `xf` places everything written until it changes. */
export class Mesher {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];
  /** Transform applied to every vertex written. */
  readonly xf = new Matrix4();
  /** uv of the atlas texel that is plain white, for faces without a picture. */
  white: UvRect = WHITE_UV;
  /** True while `xf` mirrors: triangles are written the other way round to keep their front. */
  private mirrored = false;

  get triangleCount(): number {
    return this.indices.length / 3;
  }

  /** Run `write` with a transform (composed with the current one). */
  at(matrix: Matrix4, write: () => void): void {
    const before = this.xf.clone();
    const was = this.mirrored;
    this.xf.multiply(matrix);
    this.mirrored = this.xf.determinant() < 0;
    write();
    this.xf.copy(before);
    this.mirrored = was;
  }

  /** One vertex with an explicit normal; returns its index. */
  vertex(p: Vector3, normal: Vector3, color: Rgb, shade: number, u: number, v: number): number {
    a.copy(p).applyMatrix4(this.xf);
    n.copy(normal).transformDirection(this.xf);
    this.positions.push(a.x, a.y, a.z);
    this.normals.push(n.x, n.y, n.z);
    this.colors.push(color[0] * shade, color[1] * shade, color[2] * shade);
    this.uvs.push(u, v);
    return this.positions.length / 3 - 1;
  }

  /** Triangle by vertex indices, counter-clockwise seen from its front. */
  triangle(i: number, j: number, k: number): void {
    if (this.mirrored) this.indices.push(i, k, j);
    else this.indices.push(i, j, k);
  }

  /**
   * Quad p0-p1-p2-p3, counter-clockwise seen from its front. `shades` darkens the corners (painted
   * occlusion); `uv` maps p0 to (u0, v0), p1 to (u1, v0), p2 to (u1, v1), p3 to (u0, v1).
   */
  quad(
    p0: Vector3,
    p1: Vector3,
    p2: Vector3,
    p3: Vector3,
    color: Rgb,
    uv: UvRect = this.white,
    shades: readonly [number, number, number, number] = [1, 1, 1, 1],
  ): void {
    a.subVectors(p1, p0);
    b.subVectors(p3, p0);
    const normal = new Vector3().crossVectors(a, b).normalize();
    const i = this.vertex(p0, normal, color, shades[0], uv[0], uv[1]);
    this.vertex(p1, normal, color, shades[1], uv[2], uv[1]);
    this.vertex(p2, normal, color, shades[2], uv[2], uv[3]);
    this.vertex(p3, normal, color, shades[3], uv[0], uv[3]);
    this.triangle(i, i + 1, i + 2);
    this.triangle(i, i + 2, i + 3);
  }

  /**
   * Axis-aligned box from min to max corner. `low` is the shade of the bottom corners (the top
   * keeps 1), so a box standing on something darkens towards the contact. `skip` leaves out
   * faces: any of 'x-', 'x+', 'y-', 'y+', 'z-', 'z+'.
   */
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    color: Rgb,
    low = 1,
    skip = '',
    top: UvRect = this.white,
  ): void {
    const p = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
    const side: [number, number, number, number] = [low, low, 1, 1];
    if (!skip.includes('z-')) {
      this.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), color, this.white, side);
    }
    if (!skip.includes('z+')) {
      this.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), color, this.white, side);
    }
    if (!skip.includes('x-')) {
      this.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), color, this.white, side);
    }
    if (!skip.includes('x+')) {
      this.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), color, this.white, side);
    }
    if (!skip.includes('y+')) {
      this.quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), color, top);
    }
    if (!skip.includes('y-')) {
      this.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), color, this.white, [
        low,
        low,
        low,
        low,
      ]);
    }
  }

  /**
   * Sweep an open cross-section (points in the x-y plane, in order) along z from z0 to z1. The
   * front of the surface is on the left of the walking direction seen from +z looking to -z,
   * i.e. walk the section so the inside of the room is on that side. Normals are smoothed along
   * the section unless `flat`. u runs along z, v along the section.
   */
  sweep(
    section: readonly ProfilePoint[],
    z0: number,
    z1: number,
    color: Rgb,
    options: { uv?: UvRect; flat?: boolean; flip?: boolean } = {},
  ): void {
    const uv = options.uv ?? this.white;
    const count = section.length;
    const lengths = [0];
    for (let i = 1; i < count; i += 1) {
      lengths.push(
        lengths[i - 1] + Math.hypot(section[i].x - section[i - 1].x, section[i].y - section[i - 1].y),
      );
    }
    const total = lengths[count - 1] || 1;
    const sign = options.flip ? -1 : 1;
    const edgeNormal = (i: number): Vector3 => {
      const p = section[Math.max(i, 0)];
      const q = section[Math.min(i + 1, count - 1)];
      return new Vector3(-(q.y - p.y), q.x - p.x, 0).multiplyScalar(sign).normalize();
    };
    const zs = options.flip ? [z1, z0] : [z0, z1];
    if (options.flat) {
      for (let i = 0; i + 1 < count; i += 1) {
        const p = section[i];
        const q = section[i + 1];
        const normal = edgeNormal(i);
        const v0 = uv[1] + ((uv[3] - uv[1]) * lengths[i]) / total;
        const v1 = uv[1] + ((uv[3] - uv[1]) * lengths[i + 1]) / total;
        const s0 = p.shade ?? 1;
        const s1 = q.shade ?? 1;
        const base = this.vertex(new Vector3(p.x, p.y, zs[0]), normal, color, s0, uv[0], v0);
        this.vertex(new Vector3(p.x, p.y, zs[1]), normal, color, s0, uv[2], v0);
        this.vertex(new Vector3(q.x, q.y, zs[1]), normal, color, s1, uv[2], v1);
        this.vertex(new Vector3(q.x, q.y, zs[0]), normal, color, s1, uv[0], v1);
        this.triangle(base, base + 1, base + 2);
        this.triangle(base, base + 2, base + 3);
      }
      return;
    }
    const first = this.positions.length / 3;
    for (let i = 0; i < count; i += 1) {
      const p = section[i];
      const normal = edgeNormal(i - 1).add(edgeNormal(i)).normalize();
      if (i === 0) normal.copy(edgeNormal(0));
      if (i === count - 1) normal.copy(edgeNormal(count - 2));
      const v = uv[1] + ((uv[3] - uv[1]) * lengths[i]) / total;
      this.vertex(new Vector3(p.x, p.y, zs[0]), normal, color, p.shade ?? 1, uv[0], v);
      this.vertex(new Vector3(p.x, p.y, zs[1]), normal, color, p.shade ?? 1, uv[2], v);
    }
    for (let i = 0; i + 1 < count; i += 1) {
      const k = first + i * 2;
      this.triangle(k, k + 1, k + 3);
      this.triangle(k, k + 3, k + 2);
    }
  }

  /**
   * Loft through rings of equal point count (each a closed loop, counter-clockwise seen from
   * outside along the loft direction's right-hand rule). Normals are smoothed. `uvOf` gives the
   * atlas uv of a ring point, `colorOf` its colour and shade.
   */
  loft(
    rings: readonly (readonly Vector3[])[],
    paint: (ring: number, point: number) => { color: Rgb; shade?: number; u?: number; v?: number },
    caps: { start?: boolean; end?: boolean } = {},
  ): void {
    const count = rings[0].length;
    const centre = rings.map((ring) =>
      ring.reduce((sum, p) => sum.add(p), new Vector3()).multiplyScalar(1 / count),
    );
    const first = this.positions.length / 3;
    rings.forEach((ring, r) => {
      ring.forEach((p, i) => {
        // Outward from the ring's own centre, bent along the loft at the ends.
        const normal = new Vector3().subVectors(p, centre[r]);
        const along = new Vector3().subVectors(
          centre[Math.min(r + 1, rings.length - 1)],
          centre[Math.max(r - 1, 0)],
        );
        if (along.lengthSq() > 0) {
          along.normalize();
          normal.addScaledVector(along, -normal.dot(along));
        }
        if (normal.lengthSq() < 1e-12) normal.set(0, 1, 0);
        normal.normalize();
        const look = paint(r, i);
        this.vertex(p, normal, look.color, look.shade ?? 1, look.u ?? this.white[0],
          look.v ?? this.white[1]);
      });
    });
    for (let r = 0; r + 1 < rings.length; r += 1) {
      for (let i = 0; i < count; i += 1) {
        const j = (i + 1) % count;
        const k0 = first + r * count;
        const k1 = k0 + count;
        this.triangle(k0 + i, k0 + j, k1 + j);
        this.triangle(k0 + i, k1 + j, k1 + i);
      }
    }
    const cap = (r: number, flip: boolean): void => {
      const ring = rings[r];
      const normal = new Vector3().subVectors(centre[r], centre[r === 0 ? 1 : r - 1]).normalize();
      const start = this.positions.length / 3;
      ring.forEach((p, i) => {
        const look = paint(r, i);
        this.vertex(p, normal, look.color, look.shade ?? 1, this.white[0], this.white[1]);
      });
      for (let i = 1; i + 1 < count; i += 1) {
        if (flip) this.triangle(start, start + i + 1, start + i);
        else this.triangle(start, start + i, start + i + 1);
      }
    };
    if (caps.start) cap(0, true);
    if (caps.end) cap(rings.length - 1, false);
  }

  /** Append the triangles of a geometry (position, normal; optional color, uv), tinted. */
  append(geometry: BufferGeometry, color: Rgb = [1, 1, 1]): void {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const tint = geometry.getAttribute('color');
    const first = this.positions.length / 3;
    const p = new Vector3();
    const q = new Vector3();
    for (let i = 0; i < position.count; i += 1) {
      p.fromBufferAttribute(position, i);
      if (normal) q.fromBufferAttribute(normal, i);
      else q.set(0, 1, 0);
      const c: Rgb = tint
        ? [tint.getX(i) * color[0], tint.getY(i) * color[1], tint.getZ(i) * color[2]]
        : color;
      this.vertex(p, q, c, 1, this.white[0], this.white[1]);
    }
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const at = (k: number): number => first + (index ? index.getX(i + k) : i + k);
      this.triangle(at(0), at(1), at(2));
    }
  }

  /** The collected geometry: position, normal, color, uv, indexed. */
  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2));
    const big = this.positions.length / 3 > 65535;
    geometry.setIndex(
      new BufferAttribute(big ? new Uint32Array(this.indices) : new Uint16Array(this.indices), 1),
    );
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    return geometry;
  }
}
