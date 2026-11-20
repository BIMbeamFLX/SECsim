/** Growable buffers for flat-shaded, vertex-coloured structure meshes. No three dependency. */
import type { MeshArrays } from '../../mesh/terrain';

/** Linear RGB colour, 0..1. */
export type Rgb = readonly [number, number, number];

/** Point in space, metres. */
export type Vec3 = readonly [number, number, number];

/** Collects triangles with one flat normal per face. */
export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  /** Number of triangles collected so far. */
  get triangleCount(): number {
    return this.indices.length / 3;
  }

  private vertex(p: Vec3, n: Vec3, colour: Rgb): number {
    const index = this.positions.length / 3;
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.colors.push(colour[0], colour[1], colour[2]);
    return index;
  }

  /** Triangle a-b-c, counter-clockwise seen from its front. Degenerate ones are dropped. */
  triangle(a: Vec3, b: Vec3, c: Vec3, colour: Rgb): void {
    const n = faceNormal(a, b, c);
    if (!n) return;
    const base = this.vertex(a, n, colour);
    this.vertex(b, n, colour);
    this.vertex(c, n, colour);
    this.indices.push(base, base + 1, base + 2);
  }

  /**
   * Quad a-b-c-d, counter-clockwise seen from its front, with one colour per corner pair:
   * colour for a and b, colourFar (default the same) for c and d.
   */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, colour: Rgb, colourFar: Rgb = colour): void {
    const n = faceNormal(a, b, c) ?? faceNormal(a, c, d);
    if (!n) return;
    const base = this.vertex(a, n, colour);
    this.vertex(b, n, colour);
    this.vertex(c, n, colourFar);
    this.vertex(d, n, colourFar);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Like quad, but the winding is chosen so that the face looks towards the given direction. */
  quadFacing(
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d: Vec3,
    towards: Vec3,
    colour: Rgb,
    colourFar: Rgb = colour,
  ): void {
    const n = faceNormal(a, b, c) ?? faceNormal(a, c, d);
    if (!n) return;
    if (n[0] * towards[0] + n[1] * towards[1] + n[2] * towards[2] >= 0) {
      this.quad(a, b, c, d, colour, colourFar);
    } else {
      this.quad(b, a, d, c, colour, colourFar);
    }
  }

  /** Like triangle, but the winding is chosen so that the face looks towards the direction. */
  triangleFacing(a: Vec3, b: Vec3, c: Vec3, towards: Vec3, colour: Rgb): void {
    const n = faceNormal(a, b, c);
    if (!n) return;
    if (n[0] * towards[0] + n[1] * towards[1] + n[2] * towards[2] >= 0) {
      this.triangle(a, b, c, colour);
    } else {
      this.triangle(a, c, b, colour);
    }
  }

  /**
   * Upright box around a centre line point: half extents along the unit direction (dx, dz) and
   * across it, between two heights. The bottom face is left open.
   */
  pillar(
    x: number,
    z: number,
    dx: number,
    dz: number,
    halfAlong: number,
    halfAcross: number,
    bottom: number,
    top: number,
    colour: Rgb,
  ): void {
    const corner = (along: number, across: number, y: number): Vec3 => [
      x + dx * along + dz * across,
      y,
      z + dz * along - dx * across,
    ];
    const ring: [number, number][] = [
      [-halfAlong, -halfAcross],
      [halfAlong, -halfAcross],
      [halfAlong, halfAcross],
      [-halfAlong, halfAcross],
    ];
    for (let i = 0; i < 4; i += 1) {
      const [a0, c0] = ring[i];
      const [a1, c1] = ring[(i + 1) % 4];
      this.quad(
        corner(a0, c0, bottom),
        corner(a1, c1, bottom),
        corner(a1, c1, top),
        corner(a0, c0, top),
        colour,
      );
    }
    this.quad(
      corner(ring[0][0], ring[0][1], top),
      corner(ring[1][0], ring[1][1], top),
      corner(ring[2][0], ring[2][1], top),
      corner(ring[3][0], ring[3][1], top),
      colour,
    );
  }

  /** Typed arrays of everything collected. */
  toArrays(): MeshArrays {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      indices: new Uint32Array(this.indices),
    };
  }
}

function faceNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 | null {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz);
  if (length < 1e-9) return null;
  return [nx / length, ny / length, nz / length];
}
