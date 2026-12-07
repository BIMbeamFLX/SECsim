import type { MeshBuilder, V3 } from '../landmarks/geometry';

/** Stone courses shared by the visible steps and the circular player colliders. */
export const ZARCO_STEPS = [
  { y: -0.35, radiusM: 2.35, heightM: 0.54 },
  { y: 0.19, radiusM: 2.06, heightM: 0.18 },
  { y: 0.37, radiusM: 1.68, heightM: 0.18 },
] as const;

/** Francisco Franco's Zarco on Avenida Arriaga. Local +z looks down Avenida Zarco to the sea. */
export function buildZarco(b: MeshBuilder): void {
  const granite = 0xaaa69c,
    edge = 0xbdb9ad,
    shadow = 0x87867e;
  const bronze = 0x53766c,
    recess = 0x3c574e,
    patina = 0x688b7e;
  const slab = (width: number, depth: number, y: number, height: number, tint: number) =>
    b.box(
      'paint',
      [-width / 2, y, -depth / 2],
      [width, 0, 0],
      [0, height, 0],
      [0, 0, depth],
      tint,
      true,
    );
  for (const [i, step] of ZARCO_STEPS.entries()) {
    b.prism('paint', 0, step.y, 0, step.radiusM, step.heightM, 40, i === 1 ? edge : granite);
  }
  slab(2.2, 2.2, 0.55, 0.18, edge);
  slab(1.9, 1.9, 0.73, 0.59, granite);
  slab(1.65, 1.65, 1.32, 2.14, granite);
  // Raised margins frame four shallow carved figures on the shaft.
  for (let face = 0; face < 4; face++) {
    const angle = (face * Math.PI) / 2,
      sin = Math.sin(angle),
      cos = Math.cos(angle);
    const relief = (
      u: number,
      h: number,
      out: number,
      w: number,
      ry: number,
      d: number,
      tint: number,
    ) =>
      b.ball(
        'paint',
        u * cos + out * sin,
        h,
        out * cos - u * sin,
        face % 2 ? d : w,
        ry,
        face % 2 ? w : d,
        tint,
      );
    for (const side of [-1, 1]) relief(side * 0.58, 2.45, 0.82, 0.055, 0.83, 0.045, edge);
    relief(-0.04, 2.88, 0.83, 0.14, 0.18, 0.085, edge);
    relief(0, 2.53, 0.83, 0.24, 0.34, 0.12, edge);
    relief(0.08, 2.15, 0.83, 0.3, 0.19, 0.14, shadow);
    relief(0.18, 1.94, 0.83, 0.105, 0.22, 0.11, edge);
    // A bent arm and the trailing robe join the seated silhouette to the carving.
    const point = (u: number, y: number, out: number): V3 => [
      u * cos + out * sin,
      y,
      out * cos - u * sin,
    ];
    const drape = (a: number, y0: number, c: number, y1: number, w: number, tint: number) =>
      b.facingOut(
        'paint',
        [
          point(a - w, y0, 0.88),
          point(a + w, y0, 0.88),
          point(c + w, y1, 0.96),
          point(c - w, y1, 0.96),
        ],
        [0, 2.4, 0],
        tint,
      );
    drape(-0.09, 2.48, -0.24, 1.81, 0.09, granite);
    drape(-0.18, 2.6, -0.29, 2.4, 0.055, edge);
    drape(-0.29, 2.4, 0.07, 2.36, 0.047, edge);
  }
  slab(1.83, 1.83, 3.46, 0.11, shadow);
  slab(2.14, 2.14, 3.57, 0.17, edge);
  slab(1.73, 1.73, 3.74, 0.36, granite);
  slab(1.23, 1.17, 4.1, 0.1, recess);

  // Horizontally offset sections give the sleeves an elbow and the coat its changing silhouette.
  type Section = readonly [x: number, y: number, z: number, rx: number, rz: number];
  const cast = (rings: readonly Section[], tint: number) => {
    const vertex = ([x, y, z, rx, rz]: Section, i: number): V3 => [
      x + rx * Math.cos((i * Math.PI) / 5),
      y,
      z - rz * Math.sin((i * Math.PI) / 5),
    ];
    for (let j = 1; j < rings.length; j++) {
      for (let i = 0; i < 10; i++) {
        b.quad(
          'paint',
          vertex(rings[j - 1], i),
          vertex(rings[j - 1], i + 1),
          vertex(rings[j], i + 1),
          vertex(rings[j], i),
          tint,
        );
      }
    }
    b.polygon(
      'paint',
      Array.from({ length: 10 }, (_, i) => vertex(rings[rings.length - 1], i)),
      tint,
    );
  };
  for (const side of [-1, 1]) {
    const x = side * 0.16,
      z = side * 0.06;
    b.ball('paint', x, 4.29, z + 0.08, 0.12, 0.1, 0.22, recess);
    cast(
      [
        [x, 4.29, z, 0.09, 0.12],
        [x, 4.63, z, 0.13, 0.13],
        [side * 0.13, 5.06, 0, 0.14, 0.14],
      ],
      bronze,
    );
  }
  cast(
    [
      [0, 4.85, 0, 0.38, 0.26],
      [0, 5.18, 0, 0.32, 0.23],
      [0, 5.36, 0, 0.24, 0.2],
      [0, 5.68, 0, 0.38, 0.23],
      [0, 5.85, 0, 0.41, 0.21],
      [0, 5.95, 0, 0.16, 0.15],
    ],
    bronze,
  );
  cast(
    [
      [0, 5.3, 0, 0.266, 0.223],
      [0, 5.37, 0, 0.264, 0.222],
    ],
    recess,
  );
  cast(
    [
      [0.1, 4.34, -0.16, 0.46, 0.2],
      [0.11, 4.93, -0.15, 0.39, 0.2],
      [0.08, 5.63, -0.11, 0.36, 0.21],
      [0.03, 5.86, -0.08, 0.35, 0.15],
      [0.02, 5.93, -0.06, 0.13, 0.11],
    ],
    patina,
  );
  for (const side of [-1, 1]) {
    cast(
      [
        [side * 0.29, 5.33, 0.19, 0.105, 0.1],
        [side * 0.46, 5.42, 0.1, 0.15, 0.14],
        [side * 0.41, 5.67, 0, 0.14, 0.15],
        [side * 0.31, 5.83, -0.01, 0.14, 0.14],
      ],
      bronze,
    );
    b.ball('paint', side * 0.28, 5.34, 0.22, 0.095, 0.095, 0.085, patina);
    b.facingOut(
      'paint',
      [
        [side * 0.24, 5.86, 0.15],
        [side * 0.15, 5.88, 0.18],
        [side * 0.035, 5.63, 0.24],
        [side * 0.11, 5.66, 0.225],
      ],
      [0, 5.7, 0],
      patina,
    );
    b.tri(
      'paint',
      [side * 0.16 - 0.035, 4.85, 0.225],
      [side * 0.16 + 0.035, 4.85, 0.225],
      [side * 0.13, 5.28, 0.205],
      recess,
    );
    b.ball('paint', side * 0.073, 6.15, 0.157, 0.04, 0.018, 0.016, recess);
  }
  b.ball('paint', 0, 5.98, 0.015, 0.13, 0.19, 0.13, bronze);
  b.ball('paint', 0, 6.12, 0.025, 0.18, 0.22, 0.155, patina);
  b.ball('paint', 0, 6.1, 0.16, 0.045, 0.065, 0.055, bronze);
  b.ball('paint', 0, 6.27, -0.018, 0.2, 0.11, 0.17, recess);
  b.ball('paint', 0, 6.21, -0.02, 0.205, 0.055, 0.17, bronze);
  b.prism('paint', 0.32, 4.2, 0.29, 0.031, 2.0, 8, recess);
  b.ball('paint', 0.32, 6.22, 0.29, 0.052, 0.072, 0.052, bronze);
}
