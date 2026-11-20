/**
 * Procedural street furniture: lamps, bench, cafe parasols and bollard, each with a detailed
 * and a simplified mesh. Glowing parts carry a glow weight in the second wind channel.
 */
import type { BufferGeometry } from 'three';
import { MeshBuilder, rgb, shade, type Rgb, type UvRect, type V3 } from '../vegetation/builder';

/** Model slots of the props layer. */
export const Prop = {
  LampModern: 0,
  LampHistoric: 1,
  Bench: 2,
  ParasolCream: 3,
  ParasolTerracotta: 4,
  ParasolGreen: 5,
  Bollard: 6,
} as const;

/** Number of prop models. */
export const PROP_COUNT = 7;

/** One prop, ready for instancing. Origin at the foot, y up, +z is the front. */
export interface PropModel {
  lods: [BufferGeometry, BufferGeometry];
  /** Distances for the detailed mesh and for dropping the prop, metres. */
  nearM: number;
  farM: number;
}

/** Height of the light source above the foot and its reach towards +z, metres. */
export const LAMP_HEAD: Record<'modern' | 'historic', { up: number; out: number }> = {
  modern: { up: 7.95, out: 1.4 },
  historic: { up: 3.6, out: 0 },
};

const RECT: UvRect = [0, 0, 1, 1];

/** Box around centre with half extents, turned about the vertical axis. */
function box(b: MeshBuilder, centre: V3, half: V3, yaw: number, colour: Rgb, glow = 0): void {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const turn = (v: V3): V3 => [v[0] * cos + v[2] * sin, v[1], -v[0] * sin + v[2] * cos];
  const faces: [V3, V3, V3][] = [
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ],
    [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
    ],
  ];
  for (const [n, u, v] of faces) {
    for (const sign of [-1, 1]) {
      const ids: number[] = [];
      for (const [su, sv] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const local: V3 = [
          (n[0] * sign + u[0] * su + v[0] * sv) * half[0],
          (n[1] * sign + u[1] * su + v[1] * sv) * half[1],
          (n[2] * sign + u[2] * su + v[2] * sv) * half[2],
        ];
        const p = turn(local);
        const tone = shade(colour, n[1] * sign < -0.5 ? 0.7 : 1);
        ids.push(
          b.vertex(
            [centre[0] + p[0], centre[1] + p[1], centre[2] + p[2]],
            turn([n[0] * sign, n[1] * sign, n[2] * sign]),
            0,
            0,
            tone,
            glow,
          ),
        );
      }
      b.quad(ids[0], ids[1], ids[2], ids[3]);
    }
  }
}

function lampModern(lod: 0 | 1): BufferGeometry {
  const b = new MeshBuilder();
  const steel = rgb(0x8d9194);
  if (lod === 0) {
    b.tube(
      [
        [0, -0.3, 0],
        [0, 4, 0],
        [0, 7.6, 0],
      ],
      [0.1, 0.075, 0.055],
      6,
      RECT,
      steel,
    );
    b.tube(
      [
        [0, 7.55, 0],
        [0, 8.02, 0.45],
        [0, 8.12, 1.1],
      ],
      [0.045, 0.04, 0.04],
      4,
      RECT,
      steel,
    );
  } else {
    b.tube(
      [
        [0, -0.3, 0],
        [0, 8.05, 0.3],
      ],
      [0.1, 0.06],
      3,
      RECT,
      steel,
    );
  }
  box(b, [0, 8.1, 1.4], [0.15, 0.05, 0.4], 0, rgb(0x55595c));
  box(b, [0, 8.04, 1.4], [0.11, 0.012, 0.32], 0, rgb(0xfff4dc), 1);
  return b.build();
}

function lampHistoric(lod: 0 | 1): BufferGeometry {
  const b = new MeshBuilder();
  const iron = rgb(0x24332c);
  const sides = lod === 0 ? 8 : 4;
  if (lod === 0) {
    b.tube(
      [
        [0, -0.2, 0],
        [0, 0.18, 0],
        [0, 0.62, 0],
        [0, 0.9, 0],
      ],
      [0.2, 0.19, 0.1, 0.065],
      sides,
      RECT,
      iron,
    );
    b.tube(
      [
        [0, 0.9, 0],
        [0, 2.55, 0],
        [0, 2.62, 0],
        [0, 2.72, 0],
        [0, 3.3, 0],
      ],
      [0.06, 0.05, 0.085, 0.05, 0.045],
      6,
      RECT,
      iron,
    );
    b.tube(
      [
        [0, 3.28, 0],
        [0, 3.36, 0],
      ],
      [0.05, 0.15],
      6,
      RECT,
      iron,
    );
  } else {
    b.tube(
      [
        [0, -0.2, 0],
        [0, 3.35, 0],
      ],
      [0.12, 0.05],
      3,
      RECT,
      iron,
    );
  }
  const glass = rgb(0xffefc8);
  const ring: V3[] = [
    [0, 3.36, 0],
    [0, 3.86, 0],
  ];
  const lanternSides = lod === 0 ? 6 : 4;
  b.tube(ring, [0.13, 0.21], lanternSides, RECT, glass, false, 1);
  b.tube(
    [
      [0, 3.86, 0],
      [0, 3.98, 0],
      [0, 4.1, 0],
      [0, 4.22, 0],
    ],
    [0.27, 0.12, 0.04, 0.012],
    lanternSides,
    RECT,
    iron,
    true,
  );
  return b.build();
}

function bench(lod: 0 | 1): BufferGeometry {
  const b = new MeshBuilder();
  const wood = rgb(0x8a5a32);
  const iron = rgb(0x2c2e30);
  if (lod === 1) {
    box(b, [0, 0.43, 0], [0.9, 0.03, 0.23], 0, wood);
    box(b, [0, 0.68, -0.28], [0.9, 0.15, 0.02], 0, wood);
    box(b, [0, 0.21, 0], [0.82, 0.21, 0.03], 0, iron);
    return b.build();
  }
  for (const x of [-0.78, 0.78]) {
    box(b, [x, 0.21, -0.22], [0.03, 0.21, 0.03], 0, iron);
    box(b, [x, 0.21, 0.2], [0.03, 0.21, 0.03], 0, iron);
    box(b, [x, 0.4, -0.01], [0.03, 0.025, 0.24], 0, iron);
    box(b, [x, 0.64, -0.28], [0.03, 0.24, 0.025], 0, iron);
  }
  for (const z of [-0.15, 0, 0.15]) box(b, [0, 0.44, z], [0.9, 0.018, 0.06], 0, wood);
  for (const y of [0.6, 0.78]) box(b, [0, y, -0.3], [0.9, 0.06, 0.015], 0, wood);
  return b.build();
}

function parasol(canopy: Rgb, lod: 0 | 1): BufferGeometry {
  const b = new MeshBuilder();
  const pole = rgb(0xc9c2b4);
  b.tube(
    [
      [0, 0, 0],
      [0, 2.5, 0],
    ],
    [0.028, 0.024],
    lod === 0 ? 5 : 3,
    RECT,
    pole,
  );
  const sides = 8;
  const apex: V3 = [0, 2.56, 0];
  const rimY = 2.14;
  const radius = 1.55;
  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const mid = (a0 + a1) / 2;
    const normal: V3 = [Math.cos(mid) * 0.26, 0.96, Math.sin(mid) * 0.26];
    const tone = shade(canopy, i % 2 === 0 ? 1 : 0.9);
    const p0: V3 = [Math.cos(a0) * radius, rimY, Math.sin(a0) * radius];
    const p1: V3 = [Math.cos(a1) * radius, rimY, Math.sin(a1) * radius];
    const top = b.vertex(apex, normal, 0, 0, tone);
    const v0 = b.vertex(p0, normal, 0, 0, tone);
    const v1 = b.vertex(p1, normal, 0, 0, tone);
    b.tri(top, v0, v1);
    if (lod === 0) {
      const out: V3 = [Math.cos(mid), 0.1, Math.sin(mid)];
      const drop: V3 = [0, -0.14, 0];
      const w0 = b.vertex(p0, out, 0, 0, shade(tone, 0.85));
      const w1 = b.vertex(p1, out, 0, 0, shade(tone, 0.85));
      const w2 = b.vertex([p1[0], p1[1] + drop[1], p1[2]], out, 0, 0, shade(tone, 0.8));
      const w3 = b.vertex([p0[0], p0[1] + drop[1], p0[2]], out, 0, 0, shade(tone, 0.8));
      b.quad(w0, w1, w2, w3);
    }
  }
  const tableTop = rgb(0xd8d2c6);
  b.tube(
    [
      [0, 0.7, 0],
      [0, 0.74, 0],
    ],
    [0.4, 0.4],
    lod === 0 ? 10 : 6,
    RECT,
    tableTop,
    true,
  );
  if (lod === 0) {
    box(b, [0, 0.03, 0], [0.26, 0.03, 0.26], 0.4, rgb(0x3c3c3c));
    const chair = rgb(0x4a3a2c);
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const cx = Math.cos(a) * 0.82;
      const cz = Math.sin(a) * 0.82;
      const yaw = Math.atan2(cx, cz);
      box(b, [cx, 0.44, cz], [0.21, 0.02, 0.21], yaw, chair);
      box(b, [cx, 0.22, cz], [0.18, 0.2, 0.02], yaw, shade(chair, 0.8));
      const bx = Math.cos(a) * 1.02;
      const bz = Math.sin(a) * 1.02;
      box(b, [bx, 0.68, bz], [0.21, 0.22, 0.02], yaw, chair);
    }
  }
  return b.build();
}

function bollard(lod: 0 | 1): BufferGeometry {
  const b = new MeshBuilder();
  const stone = rgb(0x45484c);
  if (lod === 0) {
    b.tube(
      [
        [0, -0.15, 0],
        [0, 0.7, 0],
        [0, 0.76, 0],
        [0, 0.84, 0],
        [0, 0.9, 0],
      ],
      [0.12, 0.1, 0.135, 0.12, 0.05],
      7,
      RECT,
      (t) => shade(stone, 0.8 + 0.5 * t),
      true,
    );
  } else {
    b.tube(
      [
        [0, -0.15, 0],
        [0, 0.88, 0],
      ],
      [0.12, 0.1],
      4,
      RECT,
      stone,
      true,
    );
  }
  return b.build();
}

/** All prop models in Prop order. */
export function buildPropModels(): PropModel[] {
  const pair = (make: (lod: 0 | 1) => BufferGeometry): [BufferGeometry, BufferGeometry] => [
    make(0),
    make(1),
  ];
  const cream = rgb(0xf0e8d6);
  const terracotta = rgb(0xb8553c);
  const green = rgb(0x2f6048);
  return [
    { lods: pair(lampModern), nearM: 60, farM: 480 },
    { lods: pair(lampHistoric), nearM: 55, farM: 380 },
    { lods: pair(bench), nearM: 40, farM: 170 },
    { lods: pair((lod) => parasol(cream, lod)), nearM: 45, farM: 420 },
    { lods: pair((lod) => parasol(terracotta, lod)), nearM: 45, farM: 420 },
    { lods: pair((lod) => parasol(green, lod)), nearM: 45, farM: 420 },
    { lods: pair(bollard), nearM: 30, farM: 150 },
  ];
}
