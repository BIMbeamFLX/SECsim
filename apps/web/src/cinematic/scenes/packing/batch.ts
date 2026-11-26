/**
 * Batches for a procedural set: every part is baked into one geometry per layer, coloured per
 * vertex and mapped into one texture atlas, so a whole room costs a handful of draw calls.
 * Parts without a picture map to the atlas' white texel. Baked shade (ambient occlusion,
 * gradients) multiplies the vertex colour.
 */
import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A rectangle of the atlas in its own pixels (origin top left, at ATLAS_UNITS across). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Edge length the atlas rectangles are measured in. */
export const ATLAS_UNITS = 1024;

/** The white texel block every unpainted part maps to. */
export const WHITE: Rect = { x: 4, y: 4, w: 8, h: 8 };

/** How a part is painted. */
export interface Paint {
  /** sRGB hex colour; default white. */
  color?: number;
  /** Atlas picture the part's own UVs (0..1) are mapped into; default the white texel. */
  tex?: Rect;
  /** Swap the part's u and v, e.g. to run wood grain along the height of a door. */
  turn?: boolean;
  /** Factor on the colour (above 1 glows in the HDR target); default 1. */
  gain?: number;
  /** Baked light at a vertex (position and normal in the set frame), 0..1. */
  shade?: (position: Vector3, normal: Vector3) => number;
}

/** Position, yaw-pitch-roll (radians, order YXZ) and scale as a matrix. */
export function place(
  x: number,
  y: number,
  z: number,
  ry = 0,
  rx = 0,
  rz = 0,
  scale: number | [number, number, number] = 1,
): Matrix4 {
  const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')),
    new Vector3(s[0], s[1], s[2]),
  );
}

/** One layer of a set: collects parts, builds one geometry. */
export class Batch {
  private readonly parts: BufferGeometry[] = [];
  private readonly stack: Matrix4[] = [new Matrix4()];
  private count = 0;

  /** Triangles collected so far. */
  get triangles(): number {
    return this.count;
  }

  /** Run fn with every part placed relative to matrix (nests). */
  within(matrix: Matrix4, fn: () => void): void {
    const top = this.stack[this.stack.length - 1] ?? new Matrix4();
    this.stack.push(new Matrix4().multiplyMatrices(top, matrix));
    fn();
    this.stack.pop();
  }

  /** Add a part; the geometry is consumed (disposed). */
  add(geometry: BufferGeometry, paint: Paint = {}, matrix?: Matrix4): void {
    const top = this.stack[this.stack.length - 1] ?? new Matrix4();
    const world = matrix ? new Matrix4().multiplyMatrices(top, matrix) : top;
    const source = geometry.index ? geometry.toNonIndexed() : geometry;
    if (!source.attributes.normal) source.computeVertexNormals();
    source.applyMatrix4(world);
    const position = source.attributes.position;
    const normal = source.attributes.normal;
    const n = position.count;
    const colors = new Float32Array(n * 3);
    const uvs = new Float32Array(n * 2);
    const base = new Color(paint.color ?? 0xffffff);
    const gain = paint.gain ?? 1;
    const rect = paint.tex ?? WHITE;
    // A hair inside the rectangle, so neighbours in the atlas do not bleed in.
    const inset = paint.tex ? 0.75 : 2;
    const own = paint.tex ? source.attributes.uv : undefined;
    const p = new Vector3();
    const q = new Vector3();
    for (let i = 0; i < n; i += 1) {
      p.fromBufferAttribute(position, i);
      q.fromBufferAttribute(normal, i);
      const k = gain * (paint.shade ? paint.shade(p, q) : 1);
      colors[i * 3] = base.r * k;
      colors[i * 3 + 1] = base.g * k;
      colors[i * 3 + 2] = base.b * k;
      const u = own ? (paint.turn ? own.getY(i) : own.getX(i)) : 0.5;
      const v = own ? (paint.turn ? own.getX(i) : own.getY(i)) : 0.5;
      const px = rect.x + inset + u * (rect.w - 2 * inset);
      const py = rect.y + inset + (1 - v) * (rect.h - 2 * inset);
      uvs[i * 2] = px / ATLAS_UNITS;
      uvs[i * 2 + 1] = 1 - py / ATLAS_UNITS;
    }
    for (const name of Object.keys(source.attributes)) {
      if (name !== 'position' && name !== 'normal') source.deleteAttribute(name);
    }
    source.setAttribute('color', new BufferAttribute(colors, 3));
    source.setAttribute('uv', new BufferAttribute(uvs, 2));
    this.parts.push(source);
    this.count += n / 3;
    if (source !== geometry) geometry.dispose();
  }

  /** The merged geometry of the layer, or null if it is empty. The batch is empty afterwards. */
  build(): BufferGeometry | null {
    if (this.parts.length === 0) return null;
    const merged = mergeGeometries(this.parts, false);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    this.count = 0;
    return merged;
  }
}
