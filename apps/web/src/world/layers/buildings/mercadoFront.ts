/**
 * Market Hall, OSM r1756819. The Oudinot gate projects from the west front, the
 * coffee vendor stands round the corner on the sloping north wall. See the
 * exterior photos by Tony Hisgett and "Funchal Public Market - 28" on Commons.
 * Emitted directly in the building chunk, including the inscription and tiles.
 */
import type { Vec2 } from '../../format';
import type { Detail } from './mesher';
import { rectPoint, type RoofRect } from './roof';
import { signGlyphs } from './signGlyphs';
import { Surface, type Rgb } from './style';
import { at, axis, type Writer } from './writer';

const plaster: Rgb = [252, 227, 158];
const basalt: Rgb = [108, 96, 90];
const clay: Rgb = [176, 73, 41];
const ivory: Rgb = [255, 248, 222];
const blue: Rgb = [41, 86, 146];
const green: Rgb = [28, 95, 76];
const iron: Rgb = [40, 45, 44];
const glass: Rgb = [61, 86, 95];

/** u grows to the viewer's right. Depth is measured out from the surveyed wall. */
function frontage(w: Writer, wall: RoofRect) {
  const normal = axis(wall, 0, 1);
  const ground = (u: number) => w.groundAt(...rectPoint(wall, u, 0.12));
  function panel(
    u: number, width: number, bottom: number, top: number, d: number, tint: Rgb,
    surface: number = Surface.Plain,
  ) {
    // All the strokes and window bars share a known normal and winding.
    const [x0, z0] = rectPoint(wall, u - width / 2, d);
    const [x1, z1] = rectPoint(wall, u + width / 2, d);
    // Register each display to its own sill on the slope. Plaster keeps world-height UVs.
    const datum = surface === Surface.Plain ? 0 : bottom;
    const i = w.vertex([x0, bottom, z0], normal, 0, bottom, surface, tint, width, datum);
    w.vertex([x1, bottom, z1], normal, width, bottom, surface, tint, width, datum);
    w.vertex([x1, top, z1], normal, width, top, surface, tint, width, datum);
    w.vertex([x0, top, z0], normal, 0, top, surface, tint, width, datum);
    w.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  function ledge(u: number, width: number, bottom: number, top: number, d: number, tint: Rgb) {
    const [cx, cz] = rectPoint(wall, u, d / 2);
    w.box({ ...wall, cx, cz, halfL: width / 2, halfW: d / 2 }, bottom, top,
      Surface.Plain, tint, Surface.Plain, tint, true);
  }
  function diamond(u: number, y: number, xRadius: number, yRadius: number, d: number, tint: Rgb) {
    w.face([
      at(wall, u - xRadius, d, y), at(wall, u, d, y - yRadius),
      at(wall, u + xRadius, d, y), at(wall, u, d, y + yRadius),
    ], [0, yRadius, xRadius, 0, 2 * xRadius, yRadius, xRadius, 2 * yRadius],
    Surface.Plain, tint, normal);
  }
  return { panel, ledge, diamond, ground, width: wall.halfL * 2 };
}
type Front = ReturnType<typeof frontage>;

/** The three-part iron gate stays shut. It has the same collision as the original wall. */
function gateway(f: Front, top: number, detail: Detail) {
  const { panel, ledge, diamond, width } = f;
  const ground = f.ground(0);
  const lintel = ground + 4.25;
  const centre = (lintel + top) / 2;
  ledge(0, width, ground - 0.32, top + 0.26, 0.25, basalt);
  panel(0, width - 0.62, ground - 0.28, lintel + 0.3, 0.27, ivory);
  panel(0, width - 0.88, ground - 0.28, lintel, 0.29, iron);
  ledge(0, width + 0.42, top + 0.26, top + 0.55, 0.46, [191, 181, 169]);
  if (detail === 2) return;
  ledge(0, width + 0.28, lintel + 0.25, lintel + 0.45, 0.48, basalt);
  ledge(0, width + 0.16, top - 1.06, top - 0.93, 0.35, [177, 163, 147]);
  panel(0, width - 0.46, centre - 1.52, centre + 1.37, 0.27, [80, 69, 66]);
  panel(0, width - 0.56, centre - 1.47, centre + 1.32, 0.29, [127, 113, 104]);
  // Pale stone cartouche around a miniature shield with a mural crown.
  diamond(0, centre + 0.38, 1.16, 0.9, 0.31, ivory);
  panel(0, 1.24, centre - 0.12, centre + 0.88, 0.32, ivory);
  panel(0, 0.87, centre + 0.18, centre + 0.77, 0.33, blue);
  diamond(0, centre + 0.18, 0.435, 0.37, 0.34, blue);
  diamond(0, centre + 0.36, 0.28, 0.38, 0.35, [243, 177, 50]);
  for (let i = -2; i <= 2; i++) {
    panel(i * 0.22, 0.15, centre + 0.87, centre + 1.08, 0.33, ivory);
  }
  for (const side of [-1, 1]) {
    ledge(side * (width / 2 - 0.16), 0.31, ground - 0.33, top, 0.4, basalt);
    panel(side * 1.25, 2.4, ground - 0.3, lintel - 0.18, 0.31, [44, 55, 52]);
  }
  if (detail !== 0) return;
  for (let i = -16; i <= 16; i++) {
    panel(i * 0.15, 0.033, ground - 0.2, lintel - 0.04, 0.33, [95, 100, 94]);
  }
  for (const h of [0.25, 1.05, 3.3, 3.88]) {
    panel(0, width - 1, ground + h, ground + h + 0.085, 0.35, [92, 88, 80]);
  }
  // Low relief lettering, one quad per continuous stroke.
  const words = 'MERCADO DOS LAVRADORES';
  const pitch = (width - 0.9) / (words.length * 6 - 1);
  for (const [i, letter] of [...words].entries()) {
    if (letter === ' ') continue;
    const left = 6 * i * pitch - (width - 0.9) / 2;
    signGlyphs[letter].forEach((line, row) => {
      for (const run of line.matchAll(/1+/g)) {
        const y = centre - 0.59 - row * 0.076;
        panel(left + (run.index + run[0].length / 2) * pitch, run[0].length * pitch,
          y - 0.076, y, 0.33, ivory);
      }
    });
  }
}

/** A cobalt tile frieze with a stylised spray of leaves on each wing. */
function azulejo(f: Front, u: number, y: number, detail: Detail) {
  const { panel, diamond, ledge } = f;
  ledge(u, 3.42, y - 1.24, y + 1.24, 0.09, basalt);
  panel(u, 3.28, y - 1.17, y + 1.17, 0.11, blue);
  panel(u, 3.04, y - 1.04, y + 1.04, 0.13, ivory);
  if (detail !== 0) return;
  for (let i = -5; i <= 5; i++) {
    for (const s of [-1, 1]) diamond(u + i * 0.27, y + s * 0.88, 0.115, 0.09, 0.14, blue);
  }
  for (let i = -2; i <= 2; i++) {
    const x = u + i * 0.56;
    panel(x, 0.045, y - 0.56, y + 0.36, 0.15, blue);
    diamond(x, y + 0.36, 0.19, 0.32, 0.16, blue);
    for (const s of [-1, 1]) diamond(x + s * 0.13, y - 0.06, 0.105, 0.23, 0.16, blue);
  }
  panel(u, 2.83, y - 0.59, y - 0.46, 0.16, blue);
}

/** Use the original outer ring for every edge, including the curved south-west corner. */
export function emitMercadoFront(
  w: Writer, a: Vec2, b: Vec2, bottom: number, top: number, detail: Detail,
): void {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const width = Math.hypot(dx, dz);
  const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
  const wall = { cx, cz, ux: dx / width, uz: dz / width, halfL: width / 2, halfW: 0 };
  const f = frontage(w, wall);
  const { panel, ledge, ground } = f;
  panel(0, width, bottom, top, 0, plaster);
  // The Oudinot entrance is one 6.06 m face after removing collinear vertices.
  if (Math.hypot(cx - 1020.42, cz - 925.06) < 0.5 && width > 5.5) {
    gateway(f, top, detail);
    return;
  }
  if (detail === 2) return;
  const y = ground(0);
  const sill = top - 4.15;
  panel(0, width, bottom, y + 0.84, 0.018, clay);
  panel(0, width, y + 0.84, y + 0.98, 0.018, basalt);
  panel(0, width, top - 0.54, top - 0.14, 0.021, basalt);
  if (width < 2.5) {
    // Glazing wraps around the many short chords of the rotunda.
    if (cz > 935 && cx < 1020) {
      panel(0, width, sill - 0.15, top - 1.25, 0.025, ivory);
      panel(0, width - 0.11, sill, top - 1.4, 0.045, glass, Surface.MarketGlass);
      panel(0, width - 0.12, y + 1.03, y + 3.68, 0.035, green);
    }
    return;
  }

  // The upper ribbon stays level. Each lower shopfront follows the rising street.
  const bays = Math.max(1, Math.round(width / 4.45));
  const pitch = width / bays;
  const gateWing = cx < 1028 && cz > 910 && cz < 934 && dz > 6;
  const vendorBay = cz < 907 && cx < 1056;
  const close = detail === 0 && cx < 1060 && cz < 936;
  const mural = cz < 925 ? bays - 1 : 0;
  panel(0, width - 0.51, sill - 0.14, top - 1.21, 0.03, basalt);
  panel(0, width - 0.77, sill, top - 1.34, 0.046, glass, Surface.MarketGlass);
  if (close) {
    ledge(0, width - 0.18, sill - 0.29, sill - 0.14, 0.31, ivory);
    for (const h of [sill + 0.78, top - 2]) panel(0, width - 0.74, h, h + 0.095, 0.07, ivory);
  }
  for (let i = 0; i < bays; i++) {
    const u = (i + 0.5) * pitch - width / 2;
    const floor = ground(u);
    if (i > 0) panel(u - pitch / 2, 0.29, sill - 0.15, top - 1.19, 0.089, plaster);
    if (close) {
      for (const offset of [-0.25, 0, 0.25]) {
        panel(u + offset * pitch, 0.088, sill, top - 1.34, 0.08, ivory);
      }
    }
    if (gateWing && i === mural && pitch >= 3.5) {
      azulejo(f, u, floor + 2.37, detail);
      continue;
    }
    const opening = pitch - 0.82;
    const head = Math.min(sill - 0.72, floor + 3.7);
    panel(u, opening + 0.28, floor - 0.4, head + 0.14, 0.048, basalt);
    panel(u, opening, floor - 0.4, head, 0.064, i % 2 === 0 ? green : iron);
    if (!close) continue;
    panel(u, opening - 0.32, floor + 0.73, head - 0.19, 0.082, glass,
      vendorBay || gateWing ? Surface.MarketStall : Surface.MarketGlass);
    panel(u, 0.11, floor + 0.08, head, 0.096, green);
    panel(u, opening - 0.18, head - 0.79, head - 0.71, 0.11, ivory);
    if (vendorBay || gateWing) {
      // Short green shop canopies sit well above the coffee vendor and the story flags.
      const left = u - opening / 2 - 0.17, right = u + opening / 2 + 0.17;
      w.faceBoth([
        at(wall, left, 0, head + 0.39), at(wall, right, 0, head + 0.39),
        at(wall, right, 0.83, head), at(wall, left, 0.83, head),
      ], [0, 0, opening, 0, opening, 1, 0, 1], Surface.Awning, green);
      panel(u, right - left, head - 0.21, head, 0.83, green);
      panel(u, right - left, head - 0.25, head - 0.21, 0.83, ivory);
    }
  }
}
