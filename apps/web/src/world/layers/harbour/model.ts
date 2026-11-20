/**
 * Small procedural modelling kit for boats and the ship: boxes, tubes, quads and lofted
 * hulls with explicit normals, vertex colours and a paint channel. No DOM, testable in Node.
 */
import { BufferAttribute, BufferGeometry, Color } from 'three';

/** Point or direction, [x, y, z]. */
export type V3 = readonly [number, number, number];
/** Linear RGB, 0..1. */
export type Rgb = readonly [number, number, number];

/** Paint channel: which instance colour tints a vertex. */
export const Paint = { Fixed: 0, Hull: 1, Accent: 2 } as const;

/** Linear RGB of an sRGB hex colour. */
export function rgb(hex: string): Rgb {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
}

function sub(a: V3, b: V3): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: V3, b: V3): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function unit(a: V3): [number, number, number] {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
}

/** Shape of a lofted hull. Local frame: z forward to the bow, x starboard, y up, y 0 = water. */
export interface HullSpec {
  length: number;
  beam: number;
  /** Depth of the keel below the water, metres. */
  draft: number;
  /** Height of the gunwale above the water amidships, metres. */
  freeboard: number;
  /** Extra height of the gunwale at the bow and at the stern, metres. */
  sheerBow: number;
  sheerStern: number;
  /** Stern width as a share of the beam; 0 = pointed stern. */
  transom: number;
  /** Position of the widest section from the stern, 0..1. */
  widest: number;
  /** Fullness of bow and stern: higher keeps the beam longer. */
  bowPower: number;
  sternPower: number;
  /** How far the top of stem and stern lean outwards, metres. */
  bowRake: number;
  sternRake: number;
  /** Number of segments along the hull. */
  stations: number;
  /** Cross-section from keel to gunwale as [breadth share, height share]. */
  profile: readonly (readonly [number, number])[];
  /** Colour and paint of each strip between two profile points. */
  strips: readonly { colour: Rgb; paint: number }[];
}

/** Half breadth of a hull at station t (0 = stern, 1 = bow), metres. */
export function hullHalfBreadth(spec: HullSpec, t: number): number {
  const half = spec.beam / 2;
  if (t >= spec.widest) {
    const u = (t - spec.widest) / (1 - spec.widest);
    return Math.max(half * (1 - u ** spec.bowPower), 0.015);
  }
  const u = (spec.widest - t) / spec.widest;
  return Math.max(half * (1 - (1 - spec.transom) * u ** spec.sternPower), 0.015);
}

/** Height of the gunwale at station t, metres above the water. */
export function hullSheer(spec: HullSpec, t: number): number {
  const mid = 0.38;
  if (t >= mid) return spec.freeboard + spec.sheerBow * ((t - mid) / (1 - mid)) ** 2;
  return spec.freeboard + spec.sheerStern * ((mid - t) / mid) ** 2;
}

/** Height of the keel at station t: rises towards the bow and a little at the stern. */
export function hullKeel(spec: HullSpec, t: number): number {
  const bow = t > 0.72 ? ((t - 0.72) / 0.28) ** 2 : 0;
  const stern = t < 0.2 ? ((0.2 - t) / 0.2) ** 2 * 0.45 : 0;
  return -spec.draft * (1 - Math.min(bow + stern, 1) * 0.92);
}

/** Shape options of ModelBuilder.box. */
export interface BoxOptions {
  topScaleX?: number;
  topScaleZ?: number;
  topShiftZ?: number;
  noBottom?: boolean;
}

/** Growable triangle mesh. */
export class ModelBuilder {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];
  readonly paints: number[] = [];
  readonly indices: number[] = [];

  /** Number of triangles so far. */
  get triangleCount(): number {
    return this.indices.length / 3;
  }

  vertex(p: V3, n: V3, colour: Rgb, paint = 0): number {
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.colors.push(colour[0], colour[1], colour[2]);
    this.paints.push(paint);
    return this.positions.length / 3 - 1;
  }

  /** Flat quad p0..p3 (around its outline), facing the side that `toward` points to. */
  quad(p0: V3, p1: V3, p2: V3, p3: V3, toward: V3, colour: Rgb, paint = 0): void {
    let n = unit(cross(sub(p1, p0), sub(p3, p0)));
    let order: V3[] = [p0, p1, p2, p3];
    if (n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] < 0) {
      n = [-n[0], -n[1], -n[2]];
      order = [p0, p3, p2, p1];
    }
    const base = this.positions.length / 3;
    for (const p of order) this.vertex(p, n, colour, paint);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Flat triangle facing the side that `toward` points to. */
  triangle(p0: V3, p1: V3, p2: V3, toward: V3, colour: Rgb, paint = 0): void {
    let n = unit(cross(sub(p1, p0), sub(p2, p0)));
    let order: V3[] = [p0, p1, p2];
    if (n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] < 0) {
      n = [-n[0], -n[1], -n[2]];
      order = [p0, p2, p1];
    }
    const base = this.positions.length / 3;
    for (const p of order) this.vertex(p, n, colour, paint);
    this.indices.push(base, base + 1, base + 2);
  }

  /**
   * Box centred on (cx, cz) standing on y0. topScale shrinks the top face in x and z,
   * topShift moves it along z (slanted fronts).
   */
  box(
    cx: number,
    y0: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    colour: Rgb,
    paint = 0,
    options: BoxOptions = {},
  ): void {
    const hx = sx / 2;
    const hz = sz / 2;
    const tx = hx * (options.topScaleX ?? 1);
    const tz = hz * (options.topScaleZ ?? 1);
    const shift = options.topShiftZ ?? 0;
    const y1 = y0 + sy;
    const b = (x: number, z: number): V3 => [cx + x * hx, y0, cz + z * hz];
    const t = (x: number, z: number): V3 => [cx + x * tx, y1, cz + shift + z * tz];
    this.quad(t(-1, 1), t(1, 1), t(1, -1), t(-1, -1), [0, 1, 0], colour, paint);
    if (!options.noBottom) {
      this.quad(b(-1, -1), b(1, -1), b(1, 1), b(-1, 1), [0, -1, 0], colour, paint);
    }
    this.quad(b(1, 1), b(1, -1), t(1, -1), t(1, 1), [1, 0, 0], colour, paint);
    this.quad(b(-1, -1), b(-1, 1), t(-1, 1), t(-1, -1), [-1, 0, 0], colour, paint);
    this.quad(b(-1, 1), b(1, 1), t(1, 1), t(-1, 1), [0, 0, 1], colour, paint);
    this.quad(b(1, -1), b(-1, -1), t(-1, -1), t(1, -1), [0, 0, -1], colour, paint);
  }

  /** Round bar from a to b with radius r0 at a and r1 at b. */
  tube(
    a: V3,
    b: V3,
    r0: number,
    r1: number,
    segments: number,
    colour: Rgb,
    paint = 0,
    caps = true,
  ): void {
    const axis = unit(sub(b, a));
    const helper: V3 = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = unit(cross(axis, helper));
    const v = cross(axis, u);
    const base = this.positions.length / 3;
    for (let i = 0; i < segments; i += 1) {
      const angle = (i / segments) * Math.PI * 2;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const n: V3 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
      this.vertex([a[0] + n[0] * r0, a[1] + n[1] * r0, a[2] + n[2] * r0], n, colour, paint);
      this.vertex([b[0] + n[0] * r1, b[1] + n[1] * r1, b[2] + n[2] * r1], n, colour, paint);
    }
    for (let i = 0; i < segments; i += 1) {
      const i0 = base + i * 2;
      const i1 = base + ((i + 1) % segments) * 2;
      this.indices.push(i0, i1, i0 + 1, i0 + 1, i1, i1 + 1);
    }
    if (!caps) return;
    for (const [centre, radius, normal] of [
      [b, r1, axis],
      [a, r0, [-axis[0], -axis[1], -axis[2]] as V3],
    ] as const) {
      if (radius < 0.03) continue;
      for (let i = 0; i < segments; i += 1) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const p = (angle: number): V3 => [
          centre[0] + (u[0] * Math.cos(angle) + v[0] * Math.sin(angle)) * radius,
          centre[1] + (u[1] * Math.cos(angle) + v[1] * Math.sin(angle)) * radius,
          centre[2] + (u[2] * Math.cos(angle) + v[2] * Math.sin(angle)) * radius,
        ];
        this.triangle(centre, p(a0), p(a1), normal, colour, paint);
      }
    }
  }

  /** Point of a hull surface: station s of spec.stations, profile index k, side -1 or 1. */
  static hullPoint(spec: HullSpec, t: number, k: number, side: number): V3 {
    const [breadth, height] = spec.profile[k];
    const keel = hullKeel(spec, t);
    const sheer = hullSheer(spec, t);
    const lean =
      spec.bowRake * Math.max((t - 0.75) / 0.25, 0) ** 2 -
      spec.sternRake * Math.max((0.2 - t) / 0.2, 0) ** 2;
    return [
      side * hullHalfBreadth(spec, t) * breadth,
      keel + (sheer - keel) * height,
      (t - 0.5) * spec.length + lean * height,
    ];
  }

  /** Lofted hull shell with smooth normals and one colour per profile strip. */
  hull(spec: HullSpec): void {
    const n = spec.profile.length - 1;
    const columns = n * 2 + 1;
    const point = (s: number, j: number): V3 => {
      const sClamped = Math.min(Math.max(s, 0), spec.stations);
      const jClamped = Math.min(Math.max(j, 0), columns - 1);
      return ModelBuilder.hullPoint(
        spec,
        sClamped / spec.stations,
        Math.abs(jClamped - n),
        jClamped < n ? -1 : 1,
      );
    };
    const normal = (s: number, j: number): V3 => {
      const along = sub(point(s + 1, j), point(s - 1, j));
      const around = sub(point(s, j + 1), point(s, j - 1));
      return unit(cross(around, along));
    };
    for (let s = 0; s < spec.stations; s += 1) {
      for (let j = 0; j < columns - 1; j += 1) {
        const strip = spec.strips[Math.min(j < n ? n - 1 - j : j - n, spec.strips.length - 1)];
        const i0 = this.vertex(point(s, j), normal(s, j), strip.colour, strip.paint);
        const i1 = this.vertex(point(s, j + 1), normal(s, j + 1), strip.colour, strip.paint);
        const far = point(s + 1, j + 1);
        const i2 = this.vertex(far, normal(s + 1, j + 1), strip.colour, strip.paint);
        const i3 = this.vertex(point(s + 1, j), normal(s + 1, j), strip.colour, strip.paint);
        this.indices.push(i0, i1, i2, i0, i2, i3);
      }
    }
    if (spec.transom <= 0) return;
    const top: V3 = [0, hullSheer(spec, 0), point(0, 0)[2]];
    for (let j = 0; j < columns - 1; j += 1) {
      const strip = spec.strips[Math.min(j < n ? n - 1 - j : j - n, spec.strips.length - 1)];
      this.triangle(top, point(0, j), point(0, j + 1), [0, 0, -1], strip.colour, strip.paint);
    }
  }

  /**
   * Deck between the hull sides from station t0 to t1, `below` metres under the gunwale and
   * `inset` (share of the half breadth) away from the hull.
   */
  deck(
    spec: HullSpec,
    t0: number,
    t1: number,
    below: number,
    colour: Rgb,
    paint = 0,
    inset = 0.97,
  ): void {
    const steps = Math.max(2, Math.round((t1 - t0) * spec.stations));
    const at = (t: number, side: number): V3 => [
      side * hullHalfBreadth(spec, t) * inset,
      hullSheer(spec, t) - below,
      (t - 0.5) * spec.length + spec.bowRake * Math.max((t - 0.75) / 0.25, 0) ** 2,
    ];
    for (let i = 0; i < steps; i += 1) {
      const a = t0 + ((t1 - t0) * i) / steps;
      const b = t0 + ((t1 - t0) * (i + 1)) / steps;
      this.quad(at(a, -1), at(a, 1), at(b, 1), at(b, -1), [0, 1, 0], colour, paint);
    }
  }

  /** Indexed geometry with position, normal, color and paint attributes. */
  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(this.normals), 3));
    geometry.setAttribute('color', new BufferAttribute(Float32Array.from(this.colors), 3));
    geometry.setAttribute('paint', new BufferAttribute(Float32Array.from(this.paints), 1));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    return geometry;
  }
}
