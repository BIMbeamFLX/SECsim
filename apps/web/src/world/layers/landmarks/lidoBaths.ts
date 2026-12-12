/**
 * Complexo Balnear do Lido. The west gate fits between ways 1470235859 and 404317118.
 * The pool outlines, water, ticket office solids and the rental stand are already in
 * the bake or story. These finishes follow them in one vertex-coloured batch.
 */
import type { FeatureArea, Vec2 } from '../../format';
import { tessellateRing } from '../../mesh/piers';
import { signGlyphs } from '../buildings/signGlyphs';
import type { GroundAt } from './furniture';
import {
  frameBox, frameOf, framePoint, frameQuad, hash01, type MeshBuilder, type V3,
} from './geometry';

const enamel = 0x155669, cream = 0xf6f3e8, ochre = 0xf4bc51;
const ink = 0x14424c, foam = 0x75cecb;

/** A thin slab between the existing walls. No posts, the full passage stays open. */
function westGate(b: MeshBuilder, ground: GroundAt) {
  const y = ground(-1661.45, 2349.75);
  const gate = frameOf([-1658.25, 2350.55], [-1663.85, 2349.31], [-1660, 2354]);
  const w = gate.length;
  // Keep the underside above the scooter price plate and expose it on the way back.
  b.box('paint', framePoint(gate, 0, y + 3.16, -0.84),
    [w * gate.ux, 0, w * gate.uz], [0, 0.88, 0], [gate.nx, 0, gate.nz], enamel, true);
  frameBox(b, gate, 'paint', 0, w, y + 4.04, y + 4.14, -0.86, 0.22, cream);
  frameQuad(b, gate, 'paint', 0, w, y + 3.16, y + 3.21, 0.17, ochre);
  // Painted fascia with two waves on either side of the enamel letters.
  for (const [letter, glyph] of [...'LIDO'].entries()) {
    const left = w / 2 + (letter - 1.5) * 0.66 - 0.225;
    signGlyphs[glyph].forEach((row, r) => {
      for (const span of row.matchAll(/1+/g)) {
        const x = left + span.index * 0.09;
        const top = y + 3.91 - r * 0.082;
        frameQuad(b, gate, 'paint', x, x + span[0].length * 0.09, top - 0.082, top, 0.17, cream);
      }
    });
  }
  for (const start of [0.42, w - 1.44]) {
    for (const h of [3.47, 3.65]) {
      const at = (i: number, rise: number) =>
        framePoint(gate, start + i * 0.085, y + h + rise + 0.053 * Math.sin(i * Math.PI / 4), 0.17);
      for (let i = 0; i < 12; i++)
        b.quad('paint', at(i, 0), at(i + 1, 0), at(i + 1, 0.055), at(i, 0.055), foam);
    }
  }

  const office = frameOf([-1663.6, 2348.97], [-1669.32, 2350.65], [-1666, 2351]);
  // A recessed ticket window and striped transom leave the door and courier hatch clear.
  frameBox(b, office, 'paint', 0, office.length, y + 2.75, y + 3.74, -0.1, 0.31, ochre);
  frameBox(b, office, 'paint', 0, office.length, y + 2.71, y + 2.81, -0.1, 0.36, cream);
  frameBox(b, office, 'paint', 2.13, 5.65, y + 0.94, y + 2.72, -0.03, 0.18, cream);
  frameBox(b, office, 'paint', 2.04, 5.76, y + 0.87, y + 0.97, 0, 0.43, enamel);
  for (let i = 0; i < 3; i++) {
    const s = 2.23 + i * 1.13;
    frameQuad(b, office, 'paint', s, s + 1.05, y + 1.02, y + 2.61, 0.19, ink);
    frameQuad(b, office, 'paint', s, s + 1.05, y + 1.95, y + 2.26, 0.20, 0x386871);
    frameQuad(b, office, 'paint', s, s + 1.05, y + 2.30, y + 2.61, 0.20, 0x69a5a4);
  }
  const cheek = frameOf([-1657.12, 2356.32], [-1658.66, 2350.85], [-1654, 2354]);
  frameBox(b, cheek, 'paint', 0, cheek.length, y + 2.85, y + 3.75, -0.12, 0.14, ochre);
  frameBox(b, cheek, 'paint', 0, cheek.length, y + 2.78, y + 2.88, -0.12, 0.16, cream);
}

/** Use the clipped footprint, including the narrow grass tips beside the raised ramp. */
function finish(b: MeshBuilder, ground: GroundAt, ring: readonly Vec2[], spacing: number,
  colours: readonly number[], garden = false) {
  const { points, triangles, boundary } = tessellateRing(ring, spacing);
  const top = points.map(([x, z]): V3 => [x, ground(x, z) + (garden ? 0.10 : 0.055), z]);
  for (let i = 0; i < triangles.length; i += 3) {
    const a = top[triangles[i]], c = top[triangles[i + 1]], d = top[triangles[i + 2]];
    const u = Math.floor((a[0] + c[0] + d[0]) / (3 * spacing));
    const v = Math.floor((a[2] + c[2] + d[2]) / (3 * spacing));
    b.tri('paint', a, c, d, colours[Math.floor(hash01(u, v) * colours.length)]);
  }
  if (!garden) return;
  // Basalt kerbs trace the flowerbeds where the trees used to grow out of paving.
  for (let i = 0; i < boundary.length; i += 2) {
    const [x, y, z] = top[boundary[i]];
    const [u, h, v] = top[boundary[i + 1]];
    const s = 0.15 / Math.hypot(u - x, v - z);
    const edge: V3 = [x, y + 0.06, z], end: V3 = [u, h + 0.06, v];
    b.quad('paint', edge, end, [u, h - 0.15, v], [x, y - 0.15, z], 0x444344);
    b.quad('paint', edge, [x - (v - z) * s, y + 0.06, z + (u - x) * s],
      [u - (v - z) * s, h + 0.06, v + (u - x) * s], end, 0x817970);
  }
}

/** Canvas sunshades and paired loungers, facing out to sea across the long pool. */
function sunDeck(b: MeshBuilder, ground: GroundAt) {
  const stone = [0xded6c8, 0xe3dccc, 0xe9e1d5];
  finish(b, ground, [[-1665, 2349.2], [-1657, 2348.5], [-1656, 2355.5], [-1653, 2358],
    [-1621, 2347.6], [-1616, 2361], [-1669, 2378], [-1675, 2376], [-1676, 2362],
    [-1663, 2362], [-1662, 2357], [-1668, 2349]], 1.8, stone);
  finish(b, ground, [[-1706, 2357], [-1684, 2353], [-1680, 2364], [-1676, 2362],
    [-1675, 2376], [-1702, 2382]], 2.1, stone);
  const rim = frameOf([-1665.26, 2376.7], [-1623.66, 2362.82], [-1642, 2378]);
  for (let i = 0; i < 8; i++) {
    const s = 2.2 + i * 5.63;
    const [x, , z] = framePoint(rim, s, 0, 6.55);
    const y = ground(x, z);
    b.prism('paint', x, y, z, 0.042, 2.24, 5, cream, false);
    b.cone('paint', x, y + 2.06, z, 1.45, 0.40, 10, [cream, 0xf0e8d9]);
    for (const side of [-1, 1]) {
      const seat = s + side * 0.9;
      const [u, , v] = framePoint(rim, seat, 0, 5.35);
      const h = ground(u, v) + 0.39;
      for (const leg of [4.81, 5.88]) {
        const [a, , c] = framePoint(rim, seat, 0, leg);
        frameBox(b, rim, 'paint', seat - 0.26, seat + 0.26, ground(a, c) - 0.06, h, leg, leg + 0.055, cream);
      }
      frameBox(b, rim, 'paint', seat - 0.31, seat + 0.31, h, h + 0.066, 4.62, 6.12, 0xb4dbd1);
      b.box('paint', framePoint(rim, seat - 0.31, h, 6.12), [rim.ux * 0.62, 0, rim.uz * 0.62],
        [0, 0.066, 0], [rim.nx * 0.51, 0.38, rim.nz * 0.51], 0x67a6ac);
    }
  }
  // The play island sits in the dry gap between the two curved paddling pools.
  const y = ground(-1687, 2368);
  b.prism('paint', -1687, y - 0.14, 2368, 0.97, 0.81, 10, 0x4aa2bd, true);
  b.prism('paint', -1687, y + 0.67, 2368, 0.17, 1.78, 8, ochre, false);
  b.cone('paint', -1687, y + 2.19, 2368, 1.58, 0.52, 12, [0xe74c32, 0xff7751]);
  for (const side of [-1, 1]) {
    const rise = side < 0 ? 0.45 : 0.25;
    const start = -1687 + side * 0.55 - 0.48;
    b.box('paint', [start, y + 0.60, 2368], [0.96, 0, 0], [0, 0.09, 0],
      [side * 1.85, -rise, 2.7], side < 0 ? 0x3385c8 : ochre);
    for (const edge of [0, 0.875])
      b.box('paint', [start + edge, y + 0.60, 2368], [0.085, 0, 0], [0, 0.22, 0],
        [side * 1.85, -rise, 2.7], 0xf06335);
  }
}

export function lidoBaths(b: MeshBuilder, ground: GroundAt, areas: readonly FeatureArea[]) {
  westGate(b, ground);
  sunDeck(b, ground);
  for (const a of areas) {
    if (a.kind !== 'flowerbed' || !a.ring.some(([x, z]) =>
      x > -1770 && x < -1665 && z > 2308 && z < 2342)) continue;
    finish(b, ground, a.ring, 2, [0x526834, 0x51632f, 0x4a6135], true);
  }
}
