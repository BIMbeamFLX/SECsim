/**
 * Mesh builder for procedural plants and props: tubes, cards and ribbons with atlas UVs,
 * vertex colours and a wind weight per vertex. No DOM, usable in Node tests.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';

/** Point or vector as [x, y, z]. */
export type V3 = [number, number, number];

/** Linear RGB colour, 0..1. */
export type Rgb = [number, number, number];

/** Atlas rectangle as [u0, v0, u1, v1]. */
export type UvRect = readonly [number, number, number, number];

/** Sum of two vectors. */
export function add(a: V3, b: V3): V3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

/** Difference a - b. */
export function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

/** Vector times scalar. */
export function mul(a: V3, s: number): V3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

/** Cross product. */
export function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** Unit vector; (0, 1, 0) for a zero vector. */
export function unit(a: V3): V3 {
  const length = Math.hypot(a[0], a[1], a[2]);
  return length < 1e-9 ? [0, 1, 0] : [a[0] / length, a[1] / length, a[2] / length];
}

/** Linear blend of two vectors. */
export function mix(a: V3, b: V3, t: number): V3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Linear colour from a 0xrrggbb sRGB hex value. */
export function rgb(hex: number): Rgb {
  const channel = (v: number): number => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel((hex >> 16) & 255), channel((hex >> 8) & 255), channel(hex & 255)];
}

/** Colour times brightness. */
export function shade(colour: Rgb, factor: number): Rgb {
  return [colour[0] * factor, colour[1] * factor, colour[2] * factor];
}

/** Blend of two colours. */
export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return mix(a, b, t);
}

/** Options of MeshBuilder.ribbon. */
export interface RibbonOptions {
  /** Points of the spine from base to tip. */
  spine: V3[];
  /** Unit vector across the ribbon, roughly horizontal. */
  side: V3;
  /** Full width at parameter t in 0..1, metres. */
  width: (t: number) => number;
  /** Height of the edges above the spine relative to half the width (V fold). */
  fold?: number;
  rect: UvRect;
  colour: (t: number) => Rgb;
  /** Flutter weight at parameter t, metres. */
  flutter?: (t: number) => number;
}

/** Accumulates indexed triangles with normal, uv, colour and wind attributes. */
export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colours: number[] = [];
  private readonly winds: number[] = [];
  private readonly indices: number[] = [];
  private swayHeight = 1;
  private swayTop = 0;
  private puffCentre: V3 | null = null;
  private puffAmount = 0;

  /** Trunk sway: metres of bend at the given height, growing with height^1.6. */
  setSway(height: number, top: number): void {
    this.swayHeight = Math.max(height, 0.01);
    this.swayTop = top;
  }

  /** Blend card normals towards the direction away from centre (soft foliage shading). */
  setPuff(centre: V3 | null, amount = 0.85): void {
    this.puffCentre = centre;
    this.puffAmount = centre ? amount : 0;
  }

  /** Number of triangles so far. */
  get triangles(): number {
    return this.indices.length / 3;
  }

  /** Add one vertex and return its index. */
  vertex(p: V3, n: V3, u: number, v: number, colour: Rgb, flutter = 0): number {
    const index = this.positions.length / 3;
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.uvs.push(u, v);
    this.colours.push(colour[0], colour[1], colour[2]);
    const rel = Math.min(Math.max(p[1] / this.swayHeight, 0), 1.3);
    this.winds.push(this.swayTop * rel ** 1.6, flutter);
    return index;
  }

  /** Add a triangle by vertex indices. */
  tri(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  /** Add a quad a-b-c-d (two triangles). */
  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  private puffed(p: V3, faceNormal: V3): V3 {
    if (!this.puffCentre) return faceNormal;
    const out = unit(sub(p, this.puffCentre));
    return unit(mix(faceNormal, out, this.puffAmount));
  }

  /**
   * Tube along a polyline with one radius per point. u wraps once around the rectangle,
   * v runs from the first to the last point, or with mirrorV back and forth once per segment
   * so that a bark tile is not stretched over a whole trunk. The ends stay open unless cap is
   * set; flutter is the wind (or glow) weight of all its vertices.
   */
  tube(
    points: V3[],
    radii: number[],
    sides: number,
    rect: UvRect,
    colour: Rgb | ((t: number) => Rgb),
    cap = false,
    flutter = 0,
    mirrorV = false,
  ): void {
    const rings: number[][] = [];
    const axis = unit(sub(points[points.length - 1], points[0]));
    const reference: V3 = Math.abs(axis[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0];
    for (let i = 0; i < points.length; i += 1) {
      const prev = points[Math.max(i - 1, 0)];
      const next = points[Math.min(i + 1, points.length - 1)];
      const tangent = unit(sub(next, prev));
      const axisA = unit(cross(tangent, reference));
      const axisB = cross(axisA, tangent);
      const t = points.length > 1 ? i / (points.length - 1) : 0;
      const tint = typeof colour === 'function' ? colour(t) : colour;
      const ring: number[] = [];
      for (let s = 0; s <= sides; s += 1) {
        const angle = (s / sides) * Math.PI * 2;
        const normal = add(mul(axisA, Math.cos(angle)), mul(axisB, Math.sin(angle)));
        ring.push(
          this.vertex(
            add(points[i], mul(normal, radii[i])),
            normal,
            rect[0] + (rect[2] - rect[0]) * (s / sides),
            rect[1] + (rect[3] - rect[1]) * (mirrorV ? i % 2 : t),
            tint,
            flutter,
          ),
        );
      }
      rings.push(ring);
    }
    for (let i = 0; i + 1 < rings.length; i += 1) {
      for (let s = 0; s < sides; s += 1) {
        this.quad(rings[i][s], rings[i][s + 1], rings[i + 1][s + 1], rings[i + 1][s]);
      }
    }
    if (cap && points.length > 1) {
      const last = points.length - 1;
      const tangent = unit(sub(points[last], points[last - 1]));
      const tint = typeof colour === 'function' ? colour(1) : colour;
      const centre = this.vertex(
        points[last],
        tangent,
        (rect[0] + rect[2]) / 2,
        (rect[1] + rect[3]) / 2,
        tint,
      );
      for (let s = 0; s < sides; s += 1) this.tri(rings[last][s], rings[last][s + 1], centre);
    }
  }

  /**
   * Flat card around centre spanned by two half-extent vectors. right maps to u, up to v.
   * flutter applies to the two vertices on the +up side.
   */
  card(centre: V3, right: V3, up: V3, rect: UvRect, colour: Rgb, flutter = 0, flip = false): void {
    const face = unit(cross(right, up));
    const [u0, v0, u1, v1] = flip ? [rect[2], rect[1], rect[0], rect[3]] : rect;
    const p0 = sub(sub(centre, right), up);
    const p1 = sub(add(centre, right), up);
    const p2 = add(add(centre, right), up);
    const p3 = add(sub(centre, right), up);
    const a = this.vertex(p0, this.puffed(p0, face), u0, v0, colour, 0);
    const b = this.vertex(p1, this.puffed(p1, face), u1, v0, colour, 0);
    const c = this.vertex(p2, this.puffed(p2, face), u1, v1, colour, flutter);
    const d = this.vertex(p3, this.puffed(p3, face), u0, v1, colour, flutter);
    this.quad(a, b, c, d);
  }

  /** Ribbon along a spine: leaf blades and fronds. u runs along the spine, v across. */
  ribbon(options: RibbonOptions): void {
    const { spine, side, width, rect, colour } = options;
    const fold = options.fold ?? 0;
    const rows: number[][] = [];
    for (let i = 0; i < spine.length; i += 1) {
      const t = i / (spine.length - 1);
      const prev = spine[Math.max(i - 1, 0)];
      const next = spine[Math.min(i + 1, spine.length - 1)];
      const tangent = unit(sub(next, prev));
      let normal = unit(cross(side, tangent));
      if (normal[1] < 0) normal = mul(normal, -1);
      const half = width(t) / 2;
      const lift = mul(normal, half * fold);
      const u = rect[0] + (rect[2] - rect[0]) * t;
      const vMid = (rect[1] + rect[3]) / 2;
      const tint = colour(t);
      const flutter = options.flutter ? options.flutter(t) : 0;
      const left = add(add(spine[i], mul(side, half)), lift);
      const right = add(sub(spine[i], mul(side, half)), lift);
      const nLeft = this.puffed(left, unit(add(normal, mul(side, -fold * 0.7))));
      const nRight = this.puffed(right, unit(add(normal, mul(side, fold * 0.7))));
      if (fold !== 0) {
        rows.push([
          this.vertex(left, nLeft, u, rect[1], tint, flutter),
          this.vertex(spine[i], this.puffed(spine[i], normal), u, vMid, tint, flutter * 0.6),
          this.vertex(right, nRight, u, rect[3], tint, flutter),
        ]);
      } else {
        rows.push([
          this.vertex(left, nLeft, u, rect[1], tint, flutter),
          this.vertex(right, nRight, u, rect[3], tint, flutter),
        ]);
      }
    }
    for (let i = 0; i + 1 < rows.length; i += 1) {
      for (let k = 0; k + 1 < rows[i].length; k += 1) {
        this.quad(rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]);
      }
    }
  }

  /** Closed ellipsoid-like blob, displaced by a function of the unit direction. */
  blob(
    centre: V3,
    radius: V3,
    segments: number,
    rings: number,
    rect: UvRect,
    colour: (direction: V3) => Rgb,
    bump: (direction: V3) => number = () => 1,
  ): void {
    const grid: number[][] = [];
    for (let r = 0; r <= rings; r += 1) {
      const phi = (r / rings) * Math.PI;
      const row: number[] = [];
      for (let s = 0; s <= segments; s += 1) {
        const theta = (s / segments) * Math.PI * 2;
        const wrap = s === segments ? 0 : theta;
        const ringRadius = Math.sin(phi);
        const d: V3 = [ringRadius * Math.cos(wrap), Math.cos(phi), ringRadius * Math.sin(wrap)];
        const k = bump(d);
        const p: V3 = [
          centre[0] + d[0] * radius[0] * k,
          centre[1] + d[1] * radius[1] * k,
          centre[2] + d[2] * radius[2] * k,
        ];
        const n = unit([d[0] / radius[0], d[1] / radius[1], d[2] / radius[2]]);
        row.push(
          this.vertex(
            p,
            n,
            rect[0] + (rect[2] - rect[0]) * (s / segments),
            rect[1] + (rect[3] - rect[1]) * (1 - r / rings),
            colour(d),
          ),
        );
      }
      grid.push(row);
    }
    for (let r = 0; r < rings; r += 1) {
      for (let s = 0; s < segments; s += 1) {
        if (r > 0) this.tri(grid[r][s], grid[r][s + 1], grid[r + 1][s + 1]);
        if (r < rings - 1) this.tri(grid[r][s], grid[r + 1][s + 1], grid[r + 1][s]);
      }
    }
  }

  /** Axis-aligned box from min to max corner, one colour, flat normals. */
  box(min: V3, max: V3, rect: UvRect, colour: Rgb): void {
    const corners = (axis: number, value: number): V3[] => {
      const a = (axis + 1) % 3;
      const b = (axis + 2) % 3;
      const make = (va: number, vb: number): V3 => {
        const p: V3 = [0, 0, 0];
        p[axis] = value;
        p[a] = va;
        p[b] = vb;
        return p;
      };
      return [
        make(min[a], min[b]),
        make(max[a], min[b]),
        make(max[a], max[b]),
        make(min[a], max[b]),
      ];
    };
    for (let axis = 0; axis < 3; axis += 1) {
      for (const sign of [-1, 1]) {
        const normal: V3 = [0, 0, 0];
        normal[axis] = sign;
        const ps = corners(axis, sign < 0 ? min[axis] : max[axis]);
        const ids = ps.map((p, i) =>
          this.vertex(
            p,
            normal,
            i === 0 || i === 3 ? rect[0] : rect[2],
            i < 2 ? rect[1] : rect[3],
            colour,
          ),
        );
        if (sign > 0) this.quad(ids[0], ids[1], ids[2], ids[3]);
        else this.quad(ids[0], ids[3], ids[2], ids[1]);
      }
    }
  }

  /** Finish as a BufferGeometry with position, normal, uv, color and aWind attributes. */
  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    geometry.setAttribute('aWind', new Float32BufferAttribute(this.winds, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}
