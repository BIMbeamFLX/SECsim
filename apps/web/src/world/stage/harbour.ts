/**
 * The bay below the Monday set. The painted xavelhas and the slipway are based on the
 * shore photographs in Visit Madeira's Câmara de Lobos Bay gallery. The stage compresses
 * the real cove, so the outer moorings and mole are composed for the view from the tables.
 * All scenery stays beyond the kerb and shares the solid mesh and its single draw.
 */
import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { STAGE, STAGE_BOATS } from './data';
import type { Parts } from './set';

export const SLIPWAY = { left: -3721, right: -3713 } as const;

const WHITE = 0xfaf2dc;
const YELLOW = 0xffbd2e;
const RED = 0xd44126;
const GREEN = 0x139275;
const BLUE = 0x267ed1;
const PAINT = [BLUE, RED, GREEN, YELLOW, 0x098caa];

/** The clustered moorings behind the four boats tied to the bollards. */
const MOORINGS = [
  [-3730, 899, 0.72], [-3760, 865, -0.53], [-3750, 864, 0.62], [-3743, 866, 0.29],
  [-3732, 867, 1.06], [-3725, 871, 0.55], [-3745, 893, -0.62], [-3755, 875, -0.46],
  [-3747, 878, 0.94], [-3739, 875, 0.81], [-3731, 879, -0.67], [-3738, 897, 1.08],
  [-3754, 888, 0.62], [-3739, 887, 0.83], [-3723, 885, -0.07], [-3750, 898, 0.54],
] as const;

/** Half breadth and sheer at six stations from the transom to the raised bow. */
const SECTIONS = [
  [-1, 0.62, 0.03], [-0.64, 0.9, 0], [-0.22, 1, 0], [0.31, 0.94, 0.04],
  [0.76, 0.54, 0.13], [1, 0, 0.3],
] as const;

function xavelha(parts: Parts, x: number, z: number, length: number, width: number, yaw: number,
  hull: number, rail: number): void {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const point = (u: number, y: number, v: number): number[] => {
    const dx = u * width / 2;
    const dz = v * length / 2;
    return [x + dx * c + dz * s, y, z + dz * c - dx * s];
  };
  const inside = new Vector3(x, 0.32, z);
  const up = new Vector3(0, 1, 0);
  const rim = [...SECTIONS.map(([v, u, h]) => [u, h, v]),
    ...SECTIONS.slice(0, -1).reverse().map(([v, u, h]) => [-u, h, v])];
  // Waterline, paint stripe, cap, inner gunwale, floor. The last ring faces inwards.
  const shell = [
    [0.76, -0.36, hull], [0.97, 0.35, WHITE], [1, 0.45, rail],
    [1, 0.57, rail], [0.9, 0.57, WHITE], [0.74, 0.22, 0x947b58],
  ] as const;
  const rings = shell.map(([scale, y]) => rim.map(([u, h, v]) =>
    point(scale * u, y + (y > 0.22 ? h : 0), v)));
  for (let j = 0; j < rings.length; j += 1) {
    const band: number[] = [];
    const ring = rings[j];
    const next = rings[j + 1];
    for (let i = 0; i < ring.length; i += 1) {
      const k = (i + 1) % ring.length;
      if (next) band.push(...ring[i], ...ring[k], ...next[i], ...ring[k], ...next[k], ...next[i]);
      else band.push(...ring[i], ...ring[k], x, 0.22, z);
    }
    parts.facets(band, shell[j][2], j === 3 || !next ? { normal: up } : { inside, inward: j === 4 });
  }
  for (const along of [-0.54, -0.05, 0.43]) {
    const [px, py, pz] = point(0, 0.45, along);
    parts.place(new BoxGeometry(width * (along === -0.05 ? 0.88 : 0.76), 0.07, 0.25),
      0xcda26d, px, py, pz, 1, 1, 1, yaw);
  }
  const [tx, ty, tz] = point(0, 0.56, -1);
  parts.place(new BoxGeometry(0.37, 0.6, 0.36), 0x303943, tx, ty, tz, 1, 1, 1, yaw);
}

/** Midrib with folded leaflets. The crowns silhouette against the headland on arrival. */
function palm(parts: Parts, x: number, base: number, z: number, height: number): void {
  parts.place(new CylinderGeometry(0.17, 0.29, height, 7), 0x825439, x, base + height / 2, z);
  const y = base + height;
  for (let i = 0; i < 14; i += 1) {
    const angle = i * 2.4;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const tip = (r: number, h: number, w: number) => [x + c * r - s * w, y + h, z + s * r + c * w];
    const rise = (i % 4) * 0.58;
    const stem = [x, y, z];
    const spine = tip(1.36, 0.35 + rise * 0.55, 0);
    const end = tip(2.85 - rise * 0.45, -1.35 + rise * 1.5, 0);
    for (const side of [-1, 1]) {
      const edge = tip(1.5, -0.04 + rise * 0.55, 0.42 * side);
      const leaf = [...stem, ...spine, ...edge, ...edge, ...spine, ...end];
      parts.facets(leaf, i % 2 ? 0x527633 : 0x739443, { normal: new Vector3(0, 1, 0) });
      parts.facets(leaf, 0x385c31, { normal: new Vector3(0, -1, 0) });
    }
  }
}

export function fishingBay(parts: Parts): void {
  for (const [i, boat] of STAGE_BOATS.entries()) {
    xavelha(parts, boat.x, boat.z, boat.lengthM, boat.widthM, 0, boat.paint, PAINT[(i + 3) % PAINT.length]);
  }
  for (const [i, [x, z, yaw]] of MOORINGS.entries()) {
    xavelha(parts, x, z, 5.1 + (i % 4) * 0.53, 2, yaw,
      PAINT[(i * 3 + 1) % PAINT.length], PAINT[(i * 3 + 3) % PAINT.length]);
  }

  // Haul-out between the last bollard and the mole. The ramp sinks below the sea at its toe.
  const start = STAGE.rect[3] + STAGE.kerbM;
  const slope = Math.atan(0.25);
  const { left, right } = SLIPWAY;
  const ramp = new BoxGeometry(right - left, 1, 20).rotateX(slope);
  parts.place(ramp, 0xa39984, (left + right) / 2, STAGE.deckY - 2.95, start + 9.6);
  // Close the sides down to the water so the slab has a supporting quay even at low angles.
  for (const x of [left, right]) {
    const bottom = -1.4;
    parts.facets([x, bottom, start, x, STAGE.deckY, start, x, -1, start + 20,
      x, bottom, start, x, -1, start + 20, x, bottom, start + 20],
      0x726d64, { normal: new Vector3(x === left ? -1 : 1, 0, 0) });
  }
  for (const x of [left + 0.1, right - 0.1]) {
    parts.beam(new Vector3(x, STAGE.deckY, start), new Vector3(x, -1, start + 20), 0.3, 0x665f58);
  }

  // Basalt rubble protects the concrete spine. Keep its top exposed above the sea.
  parts.span(-3709, -2, start, -3702, 2.1, 902, 0x726d64);
  parts.span(-3709.2, 2.1, start, -3701.9, 2.36, 902, 0xbdb59f);
  for (let i = 0; i < 32; i += 1) {
    parts.place(new IcosahedronGeometry(1, 0), [0x484541, 0x565452, 0x665f56][i % 3],
      -3709.6 + 0.46 * Math.cos(i * 2.83), 0.62, start + i * 1.65,
      1.55 + (i % 3) * 0.34, 1.65, 1.96, i * 2.8);
  }
  const beacon = (r: number, y: number, h: number, paint: number) =>
    parts.place(new CylinderGeometry(r, r, h, 10), paint, -3706, y + h / 2, 899.5);
  beacon(1.55, 2.36, 0.45, 0x494747);
  beacon(1.09, 2.81, 3.1, WHITE);
  beacon(1.34, 5.91, 0.3, RED);
  beacon(0.63, 6.21, 0.95, 0xffe5a8);
  beacon(0.88, 7.16, 0.3, RED);
  palm(parts, -3704.6, 9.3, 843, 6.8);
  palm(parts, -3705, 2.36, 855, 10.5);
  palm(parts, -3706, 2.36, 862, 8.8);
}
