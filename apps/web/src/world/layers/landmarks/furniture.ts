/**
 * Ground covers and street furniture of the landmarks: draped paving, string lights, parasols,
 * tables, chairs, benches, planters and the grill.
 */
import { pointInRing } from '../../footprints';
import type { Vec2 } from '../../format';
import { hash01, type MeshBuilder, type Part, type Tint, type V3 } from './geometry';
import type { Detail } from './facade';

/** Ground height sampler in the local frame. */
export type GroundAt = (x: number, z: number) => number;

/** Paving draped on the ground, a little above it so it hides the terrain and road ribbons. */
export const PAVING_LIFT_M = 0.06;

/**
 * Pave the cells of a grid of cellM metres whose centre lies inside the ring. tint picks the
 * colour per cell (x, z of the cell centre).
 */
export function drape(
  b: MeshBuilder,
  part: Part,
  ring: readonly Vec2[],
  cellM: number,
  groundAt: GroundAt,
  tint: (x: number, z: number) => Tint,
): number {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of ring) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const y = (x: number, z: number): number => groundAt(x, z) + PAVING_LIFT_M;
  let cells = 0;
  for (let x = minX; x < maxX - 1e-6; x += cellM) {
    for (let z = minZ; z < maxZ - 1e-6; z += cellM) {
      const x1 = Math.min(x + cellM, maxX);
      const z1 = Math.min(z + cellM, maxZ);
      if (!pointInRing(ring, (x + x1) / 2, (z + z1) / 2)) continue;
      const colour = tint((x + x1) / 2, (z + z1) / 2);
      b.quad(part, [x, y(x, z), z], [x, y(x, z1), z1], [x1, y(x1, z1), z1], [x1, y(x1, z), z],
        colour);
      cells += 1;
    }
  }
  return cells;
}

/** Ring of an axis-aligned rectangle. */
export function rectangle(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x0, z1],
    [x1, z1],
    [x1, z0],
  ];
}

/**
 * String of light bulbs hanging between two points with a sag, plus the wire. Returns the
 * number of bulbs.
 */
export function stringLights(
  b: MeshBuilder,
  from: V3,
  to: V3,
  sagM: number,
  spacingM: number,
  colours: readonly number[],
  detail: Detail,
): number {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const count = Math.max(2, Math.round(length / spacingM));
  const at = (t: number): V3 => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - sagM * 4 * t * (1 - t),
    from[2] + (to[2] - from[2]) * t,
  ];
  const wire = detail === 'far' ? 0 : 0.012;
  let previous = at(0);
  for (let i = 1; i <= count; i += 1) {
    const point = at(i / count);
    if (wire > 0) {
      b.box('paint', [previous[0], previous[1] - wire, previous[2]],
        [point[0] - previous[0], point[1] - previous[1], point[2] - previous[2]],
        [0, wire * 2, 0], [wire * 2, 0, 0], 0x202020);
    }
    previous = point;
  }
  const r = detail === 'far' ? 0.08 : 0.04;
  for (let i = 1; i < count; i += 1) {
    const p = at(i / count);
    b.blob('glow', p[0], p[1] - 0.06, p[2], r, r * 1.3, r, colours[i % colours.length]);
  }
  return count - 1;
}

/** Parasol over a round table with chairs; a ring of bulbs under the canopy at night. */
export function parasolTable(
  b: MeshBuilder,
  x: number,
  z: number,
  groundAt: GroundAt,
  canopy: readonly number[],
  detail: Detail,
): void {
  const y = groundAt(x, z);
  const sides = detail === 'full' ? 10 : 8;
  b.prism('paint', x, y, z, 0.035, 2.45, 5, 0x9a9a96, false);
  b.cone('paint', x, y + 2.05, z, 1.45, 0.5, sides, canopy, detail !== 'far');
  if (detail === 'far') return;
  b.prism('paint', x, y, z, 0.06, 0.72, 5, 0x2b2b2b, false);
  b.prism('paint', x, y + 0.72, z, 0.42, 0.04, 8, 0xf1ece2);
  const chairs = detail === 'full' ? 4 : 2;
  for (let i = 0; i < chairs; i += 1) {
    const a = (i / chairs) * Math.PI * 2 + 0.4;
    chair(b, x + Math.cos(a) * 0.78, z + Math.sin(a) * 0.78, y, a + Math.PI, 0x453c34);
  }
  if (detail === 'full') {
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      b.blob('glow', x + Math.cos(a) * 1.25, y + 2.0, z + Math.sin(a) * 1.25, 0.05, 0.06, 0.05,
        0xffd28a);
    }
  }
}

/** Bistro chair facing yaw (radians, 0 = +x). */
export function chair(b: MeshBuilder, x: number, z: number, y: number, yaw: number,
  tint: Tint): void {
  const ux = Math.cos(yaw);
  const uz = Math.sin(yaw);
  const s = 0.21;
  const corner: V3 = [x - ux * s + uz * s, y + 0.42, z - uz * s - ux * s];
  b.box('paint', corner, [ux * 0.42, 0, uz * 0.42], [0, 0.05, 0], [-uz * 0.42, 0, ux * 0.42],
    tint);
  const back: V3 = [x - ux * s + uz * s, y + 0.47, z - uz * s - ux * s];
  b.box('paint', back, [ux * 0.04, 0, uz * 0.04], [0, 0.42, 0], [-uz * 0.42, 0, ux * 0.42], tint);
  const leg: V3 = [x - 0.02, y, z - 0.02];
  b.box('paint', leg, [0.04, 0, 0], [0, 0.42, 0], [0, 0, 0.04], 0x2b2b2b);
}

/** Long wooden table with two benches along x. */
export function longTable(
  b: MeshBuilder,
  x0: number,
  x1: number,
  z: number,
  groundAt: GroundAt,
  detail: Detail,
): void {
  const y = Math.max(groundAt(x0, z), groundAt(x1, z));
  const wood = 0x8a5a35;
  b.aabox('paint', x0, y + 0.72, z - 0.45, x1 - x0, 0.06, 0.9, wood);
  if (detail === 'far') return;
  for (const lx of [x0 + 0.3, x1 - 0.4]) {
    b.aabox('paint', lx, y - 0.2, z - 0.4, 0.1, 0.92, 0.8, 0x5b3b24);
  }
  for (const side of [-1, 1]) {
    const bz = z + side * 0.85 - 0.17;
    b.aabox('paint', x0 + 0.2, y + 0.42, bz, x1 - x0 - 0.4, 0.05, 0.34, wood);
    for (const lx of [x0 + 0.4, x1 - 0.5]) b.aabox('paint', lx, y - 0.2, bz + 0.12, 0.08, 0.62, 0.1,
      0x5b3b24);
  }
}

/** Stone bench along x or z. */
export function bench(b: MeshBuilder, x: number, z: number, lengthM: number, alongX: boolean,
  groundAt: GroundAt): void {
  const y = groundAt(x, z);
  const sx = alongX ? lengthM : 0.5;
  const sz = alongX ? 0.5 : lengthM;
  b.aabox('stone', x - sx / 2, y - 0.2, z - sz / 2, sx, 0.65, sz, 0x54514d);
}

/** Pot with a leafy plant; flowers in a second colour if given. */
export function plant(
  b: MeshBuilder,
  x: number,
  z: number,
  groundAt: GroundAt,
  size: number,
  leaf: number,
  flower: number | null,
  detail: Detail,
): void {
  const y = groundAt(x, z);
  b.prism('paint', x, y - 0.1, z, 0.24 * size, 0.5 * size + 0.1, 8, 0xb5643c);
  const top = y + 0.45 * size;
  const round = (px: number, py: number, pz: number, r: number, tint: number): void => {
    if (detail === 'far') b.blob('paint', px, py, pz, r, r * 0.9, r, tint);
    else b.ball('paint', px, py, pz, r, r * 0.9, r, tint);
  };
  round(x, top + 0.35 * size, z, 0.36 * size, leaf);
  if (detail === 'far') return;
  round(x + 0.18 * size, top + 0.62 * size, z - 0.1 * size, 0.26 * size, leaf);
  round(x - 0.16 * size, top + 0.55 * size, z + 0.12 * size, 0.24 * size, leaf);
  if (flower !== null) {
    for (let i = 0; i < 4; i += 1) {
      const a = hash01(x, z, i) * Math.PI * 2;
      b.blob('paint', x + Math.cos(a) * 0.3 * size, top + (0.45 + 0.12 * i) * size,
        z + Math.sin(a) * 0.3 * size, 0.09 * size, 0.09 * size, 0.09 * size, flower);
    }
  }
}
