import type { BuildingPlan, Detail } from './mesher';
import { rectPoint, type RoofRect } from './roof';
import { signGlyphs } from './signGlyphs';
import { Surface, type Rgb } from './style';
import { at, axis, DOWN, UP, type Vec3, type Writer } from './writer';

/**
 * Corner pavilion facing the bevel where Avenida Arriaga meets Avenida Zarco.
 * Photo reference: Wikimedia Commons, “Edifício do Banco de Portugal no Funchal em 2015”.
 */
export function emitBancoDePortugal(w: Writer, plan: BuildingPlan, detail: Detail): void {
  const tower: RoofRect = {
    cx: 478.8,
    cz: 993.28,
    ux: Math.sqrt(0.2),
    uz: -Math.sqrt(0.8),
    halfL: 4.2,
    halfW: 4.2,
  };
  const stone: Rgb = [97, 89, 85],
    marble: Rgb = [228, 222, 206];
  const iron: Rgb = [42, 54, 53];
  const roof = plan.footprint.roofY,
    eave = roof + 4.4;
  w.box(tower, roof - 0.08, eave, Surface.Plain, marble, Surface.Plain, stone);
  w.box(
    { ...tower, halfL: 4.42, halfW: 4.42 },
    eave,
    eave + 0.32,
    Surface.Plain,
    stone,
    Surface.Plain,
    stone,
    true,
  );
  const corners = [
    [-4.5, -4.5],
    [4.5, -4.5],
    [4.5, 4.5],
    [-4.5, 4.5],
  ];
  w.face(
    corners.map(([a, b]) => at(tower, a, b, eave + 0.32)),
    [0, 0, 9, 0, 9, 9, 0, 9],
    Surface.Plain,
    stone,
    DOWN,
  );
  for (let i = 0; i < 4; i++) {
    const [a, b] = corners[i],
      [c, d] = corners[(i + 1) % 4];
    w.face(
      [at(tower, a, b, eave + 0.32), at(tower, c, d, eave + 0.32), at(tower, 0, 0, eave + 6.4)],
      [0, 0, 9, 0, 4.5, 7.56],
      Surface.RoofTile,
      [179, 91, 54],
      UP,
    );
  }
  if (detail > 1) return;
  // A metal globe caps the tiled pyramid. Its equator stays visible against the sky.
  const globeY = eave + 6.69;
  for (let i = 0; i < 8; i++) {
    const p = (i * Math.PI) / 4,
      q = ((i + 1) * Math.PI) / 4;
    const rim = (angle: number) =>
      at(tower, 0.29 * Math.cos(angle), 0.29 * Math.sin(angle), globeY);
    for (const pole of [-1, 1]) {
      w.face(
        [rim(p), rim(q), at(tower, 0, 0, globeY + pole * 0.31)],
        [0, 0, 1, 0, 0.5, 1],
        Surface.Plain,
        iron,
        axis(tower, Math.cos((p + q) / 2), Math.sin((p + q) / 2)),
      );
    }
  }
  const ground = w.groundAt(...rectPoint(tower, 0, 4.4));
  const block = (
    a: number,
    b: number,
    halfL: number,
    halfW: number,
    lo: number,
    hi: number,
    tint: Rgb,
  ) => {
    const [cx, cz] = rectPoint(tower, a, b);
    w.box({ ...tower, cx, cz, halfL, halfW }, lo, hi, Surface.Plain, tint, Surface.Plain, tint);
  };
  block(0, 4.22, 3.85, 0.23, ground - 0.1, eave, marble);
  block(0, 4.47, 1.32, 0.09, ground, ground + 3.9, stone);
  block(0, 4.57, 1.09, 0.025, ground + 0.06, ground + 3.67, iron);
  block(0, 4.6, 0.025, 0.015, ground + 0.06, ground + 3.67, [143, 122, 77]);
  const front = axis(tower, 0, 1);
  const pediment = (b: number, width: number, base: number, rise: number, tint: Rgb) =>
    w.face(
      [at(tower, -width, b, base), at(tower, width, b, base), at(tower, 0, b, base + rise)],
      [0, 0, width * 2, 0, width, rise],
      Surface.Plain,
      tint,
      front,
    );
  pediment(4.52, 3.55, eave - 0.06, 1.52, stone);
  pediment(4.54, 3.03, eave + 0.02, 1.24, marble);
  // Arched iron fanlight with a dressed stone surround.
  const arch = (b: number, radius: number, rise: number, tint: Rgb) => {
    const points: Vec3[] = [];
    const uv: number[] = [];
    for (let i = 0; i <= 12; i++) {
      const angle = (i * Math.PI) / 12,
        x = radius * Math.cos(angle),
        y = rise * Math.sin(angle);
      points.push(at(tower, x, b, ground + 3.67 + y));
      uv.push(x, y);
    }
    w.face(points, uv, Surface.Plain, tint, front);
  };
  arch(4.57, 1.32, 1.04, stone);
  arch(4.6, 1.09, 0.79, [66, 83, 80]);
  for (const side of [-1, 1]) {
    const a = side * 2.94;
    block(a, 4.4, 0.65, 0.5, ground - 0.12, ground + 0.8, stone);
    block(a, 4.4, 0.62, 0.48, ground + 0.8, ground + 0.98, stone);
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6,
        next = ((i + 1) * Math.PI) / 6;
      w.wall(
        rectPoint(tower, a + 0.48 * Math.cos(angle), 4.4 + 0.48 * Math.sin(angle)),
        rectPoint(tower, a + 0.48 * Math.cos(next), 4.4 + 0.48 * Math.sin(next)),
        ground + 0.98,
        eave - 0.45,
        Surface.Plain,
        stone,
        axis(tower, Math.cos((angle + next) / 2), Math.sin((angle + next) / 2)),
      );
    }
    block(a, 4.4, 0.64, 0.52, eave - 0.45, eave, stone);
  }
  const plaqueY = (ground + 3.9 + eave) / 2;
  block(0, 4.48, 1.78, 0.09, plaqueY - 1.26, plaqueY + 1.26, [200, 191, 173]);
  block(0, 4.58, 1.66, 0.025, plaqueY - 1.16, plaqueY + 1.16, marble);
  block(0, 4.55, 1.92, 0.15, plaqueY + 1.25, plaqueY + 1.39, marble);
  block(0, 4.55, 1.85, 0.13, plaqueY - 1.37, plaqueY - 1.25, marble);
  if (detail !== 0) return;
  for (const [line, word] of ['BANCO', 'DE', 'PORTUGAL'].entries()) {
    const pitch = 0.065,
      top = plaqueY + 0.91 - line * 0.64;
    for (const [col, char] of [...word].entries()) {
      const left = (col * 6 - (word.length * 6 - 1) / 2) * pitch;
      signGlyphs[char].forEach((bits, row) => {
        for (const run of bits.matchAll(/1+/g)) {
          const a = left + run.index * pitch,
            b = a + run[0].length * pitch;
          const y = top - row * pitch;
          w.wall(
            rectPoint(tower, a, 4.612),
            rectPoint(tower, b, 4.612),
            y - pitch,
            y,
            Surface.Plain,
            iron,
            axis(tower, 0, 1),
          );
        }
      });
    }
  }
}
