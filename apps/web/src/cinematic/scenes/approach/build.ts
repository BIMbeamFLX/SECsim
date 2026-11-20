/** Small geometry writer for the airport patch: quads, ribbons, polygons and boxes. */
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2, Vector3 } from 'three';
import type { Vec2 } from '../../../world/format';

/** Collects triangles with normals, UVs and optional colours. */
export class GeometryWriter {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  /** Number of vertices written so far. */
  get vertexCount(): number {
    return this.positions.length / 3;
  }

  /** Add one vertex; returns its index. */
  vertex(p: Vector3, n: Vector3, u: number, v: number, color?: readonly number[]): number {
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.uvs.push(u, v);
    if (color) this.colors.push(color[0], color[1], color[2]);
    return this.positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  /** Quad a-b-c-d (counter-clockwise seen from the side the normal points to). */
  quad(
    a: Vector3,
    b: Vector3,
    c: Vector3,
    d: Vector3,
    uv: readonly [number, number, number, number] = [0, 0, 1, 1],
    color?: readonly number[],
  ): void {
    const n = new Vector3()
      .subVectors(b, a)
      .cross(new Vector3().subVectors(d, a))
      .normalize();
    const i = this.vertex(a, n, uv[0], uv[1], color);
    this.vertex(b, n, uv[2], uv[1], color);
    this.vertex(c, n, uv[2], uv[3], color);
    this.vertex(d, n, uv[0], uv[3], color);
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** Axis-free box from a centre, three half axes (unit vectors times half sizes). */
  box(centre: Vector3, ax: Vector3, ay: Vector3, az: Vector3, color?: readonly number[]): void {
    const corner = (sx: number, sy: number, sz: number): Vector3 =>
      centre
        .clone()
        .addScaledVector(ax, sx)
        .addScaledVector(ay, sy)
        .addScaledVector(az, sz);
    const faces: [number, number, number][][] = [
      [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]],
      [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]],
      [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]],
      [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]],
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
    ];
    for (const face of faces) {
      const [a, b, c, d] = face.map(([x, y, z]) => corner(x, y, z));
      const n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(d, a));
      const outward = new Vector3().subVectors(a, centre);
      if (n.dot(outward) < 0) this.quad(a, d, c, b, [0, 0, 1, 1], color);
      else this.quad(a, b, c, d, [0, 0, 1, 1], color);
    }
  }

  /**
   * Flat-shaded polygon (x, z ring, any orientation) facing up (or down), at height(x, z); UVs
   * are metres divided by uvScale.
   */
  polygon(
    ring: readonly Vec2[],
    height: (x: number, z: number) => number,
    uvScale: number,
    color?: readonly number[],
    down = false,
  ): void {
    const contour = ring.map(([x, z]) => new Vector2(x, z));
    const up = new Vector3(0, down ? -1 : 1, 0);
    const base = this.vertexCount;
    for (const [x, z] of ring) {
      this.vertex(new Vector3(x, height(x, z), z), up, x / uvScale, z / uvScale, color);
    }
    for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) {
      const p = ring[a];
      const q = ring[b];
      const r = ring[c];
      // Seen from above (y up) the triangle must wind counter-clockwise in (x, -z).
      const cross = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      if (cross < 0 !== down) this.indices.push(base + a, base + b, base + c);
      else this.indices.push(base + a, base + c, base + b);
    }
  }

  /**
   * Ribbon along a polyline: width metres, surface height(x, z) plus lift, UV u across, v in
   * metres along divided by uvScale. Segments are cut to at most stepM.
   */
  ribbon(
    points: readonly Vec2[],
    width: number,
    height: (x: number, z: number) => number,
    lift: number,
    uvScale: number,
    stepM = 8,
    color?: readonly number[],
  ): void {
    const dense = densify(points, stepM);
    if (dense.length < 2) return;
    const up = new Vector3(0, 1, 0);
    let along = 0;
    let previous = -1;
    for (let i = 0; i < dense.length; i += 1) {
      const a = dense[Math.max(i - 1, 0)];
      const b = dense[Math.min(i + 1, dense.length - 1)];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const length = Math.hypot(dx, dz) || 1;
      const nx = dz / length;
      const nz = -dx / length;
      if (i > 0) along += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
      const [x, z] = dense[i];
      const half = width / 2;
      const lx = x + nx * half;
      const lz = z + nz * half;
      const rx = x - nx * half;
      const rz = z - nz * half;
      const left = this.vertex(
        new Vector3(lx, height(lx, lz) + lift, lz),
        up,
        0,
        along / uvScale,
        color,
      );
      this.vertex(new Vector3(rx, height(rx, rz) + lift, rz), up, 1, along / uvScale, color);
      if (previous >= 0) {
        this.indices.push(previous, previous + 1, left, previous + 1, left + 1, left);
      }
      previous = left;
    }
  }

  /** Build the geometry; null if nothing was written. */
  build(): BufferGeometry | null {
    if (this.indices.length === 0) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2));
    if (this.colors.length === this.positions.length) {
      geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3));
    }
    const count = this.positions.length / 3;
    const indices =
      count > 65535 ? new Uint32Array(this.indices) : new Uint16Array(this.indices);
    geometry.setIndex(new BufferAttribute(indices, 1));
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    return geometry;
  }
}

/** Insert points so that no segment is longer than stepM. */
export function densify(points: readonly Vec2[], stepM: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / stepM));
    for (let k = 0; k < n; k += 1) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  if (points.length > 0) out.push([...points[points.length - 1]] as Vec2);
  return out;
}
