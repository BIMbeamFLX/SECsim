/**
 * Economy seats of the cabin set, written into the static mesh: a cushioned pan, a reclined back
 * with headrest (cloth and seams are in the atlas), a plastic rear shell with the stowed tray and
 * the seat pocket (safety card and magazine peek out), armrests, the frame, lap belts on empty
 * seats, and the lowered trays. Rows near a camera get the full seat, the others a lighter one.
 */
import { Matrix4, Vector3 } from 'three';
import { CUP_RECESS, cellUv, subUv } from './atlas';
import { ROW_Z, SEAT, SEAT_X } from './layout';
import { type Mesher, rgb, type UvRect } from './mesher';

/** Seat measures, metres, in the seat's frame: origin on the floor, facing -z. */
export const SEAT_DIM = {
  halfWidth: 0.215,
  /** Hinge of the back above the floor and behind the seat centre. */
  hingeY: 0.4,
  hingeZ: 0.2,
  reclineRad: 0.15,
  /** Length of the back along its lean. */
  backLength: 0.745,
  /** Lowered tray: top surface and size. */
  trayTopY: SEAT.trayY + 0.01,
  trayWidth: 0.42,
  trayDepth: 0.27,
} as const;

const PLASTIC = rgb(0x8f9195);
const PLASTIC_DARK = rgb(0x55585e);
const FRAME = rgb(0x70737a);
const WHITE = rgb(0xffffff);

/** Sections of the back from the hinge up: height, half width, front and rear offsets. */
const BACK_LEVELS: readonly { y: number; w: number; f: number; r: number; shade: number }[] = [
  { y: 0.02, w: 0.205, f: -0.045, r: 0.035, shade: 0.62 },
  { y: 0.2, w: 0.215, f: -0.066, r: 0.045, shade: 0.85 },
  { y: 0.46, w: 0.215, f: -0.056, r: 0.045, shade: 1 },
  { y: 0.53, w: 0.207, f: -0.048, r: 0.042, shade: 0.78 },
  { y: 0.55, w: 0.203, f: -0.066, r: 0.041, shade: 0.92 },
  { y: 0.60, w: 0.198, f: -0.072, r: 0.04, shade: 1 },
  { y: 0.7, w: 0.185, f: -0.06, r: 0.034, shade: 1 },
  { y: SEAT_DIM.backLength, w: 0.15, f: -0.044, r: 0.024, shade: 1 },
];

/** How much of a seat is modelled. */
export type SeatDetail = 'hero' | 'far';

/** Frame of the seat back: origin at the hinge, y along the lean, -z the cushion side. */
export function backFrame(): Matrix4 {
  return new Matrix4()
    .makeTranslation(0, SEAT_DIM.hingeY, SEAT_DIM.hingeZ)
    .multiply(new Matrix4().makeRotationX(SEAT_DIM.reclineRad));
}

function back(m: Mesher, detail: SeatDetail, trayStowed: boolean, pocket: boolean): void {
  const levels = detail === 'hero' ? BACK_LEVELS : [0, 2, 6, 7].map((i) => BACK_LEVELS[i]);
  const front = cellUv('seatFront');
  const rear = cellUv('seatRear');
  const top = BACK_LEVELS[BACK_LEVELS.length - 1].y;
  const bottom = BACK_LEVELS[0].y;
  const span = SEAT_DIM.halfWidth * 2;
  const v = (rect: UvRect, y: number): number =>
    rect[1] + ((rect[3] - rect[1]) * (y - bottom)) / (top - bottom);
  const uFront = (x: number): number => front[0] + (front[2] - front[0]) * (0.5 - x / span);
  const uRear = (x: number): number => rear[0] + (rear[2] - rear[0]) * (0.5 + x / span);
  m.at(backFrame(), () => {
    for (let i = 0; i + 1 < levels.length; i += 1) {
      const a = levels[i];
      const b = levels[i + 1];
      // Roll the cushion side into a wing, flush with both ends of the back.
      const wing = (y: number) => y === top || y === bottom ? -0.008 : y >= 0.55 ? 0.029 : 0.012;
      const ring = (l: (typeof levels)[number]): Vector3[] => [
        new Vector3(l.w, l.y, l.r),
        new Vector3(l.w, l.y, l.f + 0.016),
        new Vector3(l.w * 0.62, l.y, l.f),
        new Vector3(-l.w * 0.62, l.y, l.f),
        new Vector3(-l.w, l.y, l.f + 0.016),
        new Vector3(-l.w, l.y, l.r),
        new Vector3(l.w * 0.81, l.y, l.f - wing(l.y)),
        new Vector3(-l.w * 0.81, l.y, l.f - wing(l.y)),
      ];
      const p = ring(a);
      const q = ring(b);
      const shades: [number, number, number, number] = [a.shade, a.shade, b.shade, b.shade];
      const face = (i0: number, i1: number, u: (x: number) => number, rect: UvRect): void => {
        // Picture faces: u follows x per vertex, so the picture narrows with the back.
        const base = [p[i0], p[i1], q[i1], q[i0]];
        const us = base.map((point) => u(point.x));
        const vs = [v(rect, a.y), v(rect, a.y), v(rect, b.y), v(rect, b.y)];
        const normal = new Vector3()
          .subVectors(base[1], base[0])
          .cross(new Vector3().subVectors(base[3], base[0]))
          .normalize();
        const k = base.map((point, n) => m.vertex(point, normal, WHITE, shades[n], us[n], vs[n]));
        m.triangle(k[0], k[1], k[2]);
        m.triangle(k[0], k[2], k[3]);
      };
      face(2, 3, uFront, front);
      if (detail === 'hero') {
        face(1, 6, uFront, front);
        face(6, 2, uFront, front);
        face(3, 7, uFront, front);
        face(7, 4, uFront, front);
      } else {
        face(1, 2, uFront, front);
        face(3, 4, uFront, front);
      }
      face(5, 0, uRear, rear);
      const side: [number, number, number, number] = [a.shade * 0.8, a.shade * 0.8, b.shade * 0.9,
        b.shade * 0.9];
      m.quad(p[0], p[1], q[1], q[0], PLASTIC, m.white, side);
      m.quad(p[4], p[5], q[5], q[4], PLASTIC, m.white, side);
    }
    const l = levels[levels.length - 1];
    m.quad(
      new Vector3(-l.w, l.y, l.r),
      new Vector3(l.w, l.y, l.r),
      new Vector3(l.w, l.y, l.f + 0.016),
      new Vector3(-l.w, l.y, l.f + 0.016),
      PLASTIC,
    );
    m.quad(
      new Vector3(-l.w, l.y, l.f + 0.016),
      new Vector3(l.w, l.y, l.f + 0.016),
      new Vector3(l.w * 0.62, l.y, l.f),
      new Vector3(-l.w * 0.62, l.y, l.f),
      rgb(0x2a3757),
    );
    // Rear furniture: the stowed tray in its recess and the pocket below it.
    if (trayStowed) {
      if (detail === 'hero') {
        // The twist catch overlaps the top edge of the folded table.
        m.box(-0.019, 0.597, 0.035, 0.019, 0.629, 0.065, PLASTIC_DARK, 0.75, 'z-');
        m.box(-0.011, 0.573, 0.065, 0.011, 0.619, 0.078, rgb(0xd6d9d7), 0.8, 'z-');
      }
      const tray = cellUv('tray');
      m.box(-0.185, 0.345, 0.045, 0.185, 0.595, 0.062, rgb(0xb4b6b9), 0.85, 'z-');
      m.quad(
        new Vector3(-0.185, 0.345, 0.0625),
        new Vector3(0.185, 0.345, 0.0625),
        new Vector3(0.185, 0.595, 0.0625),
        new Vector3(-0.185, 0.595, 0.0625),
        rgb(0xdddddd),
        tray,
      );
    }
    if (!pocket) return;
    const net = cellUv('pocket');
    m.box(-0.18, 0.04, 0.04, 0.18, 0.255, 0.075, rgb(0x2c2f35), 0.7, 'z-y+z+');
    m.quad(
      new Vector3(-0.18, 0.04, 0.0755),
      new Vector3(0.18, 0.04, 0.0755),
      new Vector3(0.18, 0.255, 0.0755),
      new Vector3(-0.18, 0.255, 0.0755),
      WHITE,
      net,
      [0.7, 0.7, 1, 1],
    );
    if (detail !== 'hero') return;
    // What sticks out of the pocket: the safety card and the magazine.
    const peek = (x0: number, x1: number, y1: number, z: number, cell: 'card' | 'magazine'): void => {
      m.quad(
        new Vector3(x0, 0.2, z),
        new Vector3(x1, 0.2, z),
        new Vector3(x1, y1, z + 0.012),
        new Vector3(x0, y1, z + 0.012),
        WHITE,
        subUv(cell, 0, 0.5, 1, 1),
        [0.8, 0.8, 1, 1],
      );
    };
    peek(-0.15, -0.02, 0.33, 0.058, 'card');
    peek(0.01, 0.15, 0.31, 0.064, 'magazine');
  });
}

function pan(m: Mesher, detail: SeatDetail): void {
  const w = SEAT_DIM.halfWidth;
  const uv = cellUv('seatPan');
  const yf = 0.455;
  const yr = 0.43;
  m.quad(
    new Vector3(-w, yr, 0.19),
    new Vector3(w, yr, 0.19),
    new Vector3(w, yf, -0.22),
    new Vector3(-w, yf, -0.22),
    WHITE,
    [uv[0], uv[3], uv[2], uv[1]],
  );
  m.quad(
    new Vector3(w, 0.42, -0.245),
    new Vector3(-w, 0.42, -0.245),
    new Vector3(-w, yf, -0.22),
    new Vector3(w, yf, -0.22),
    rgb(0x2a3757),
    m.white,
    [0.8, 0.8, 1, 1],
  );
  m.quad(
    new Vector3(w, 0.34, -0.245),
    new Vector3(-w, 0.34, -0.245),
    new Vector3(-w, 0.42, -0.245),
    new Vector3(w, 0.42, -0.245),
    rgb(0x2a3757),
    m.white,
    [0.45, 0.45, 0.8, 0.8],
  );
  for (const side of [-1, 1] as const) {
    const x = side * w;
    const p = [
      new Vector3(x, 0.34, -0.245),
      new Vector3(x, 0.34, 0.19),
      new Vector3(x, yr, 0.19),
      new Vector3(x, 0.44, -0.245),
    ];
    if (side === 1) p.reverse();
    const order = side === 1 ? [p[2], p[3], p[0], p[1]] : p;
    m.quad(order[0], order[1], order[2], order[3], rgb(0x2a3757), m.white,
      side === 1 ? [0.5, 0.5, 0.85, 0.85] : [0.5, 0.5, 0.85, 0.85]);
  }
  if (detail === 'hero') m.box(-0.2, 0.3, -0.2, 0.2, 0.34, 0.2, PLASTIC_DARK, 0.6, 'y+');
}

function belt(m: Mesher): void {
  const y = 0.452;
  const strap = (x0: number, z0: number, x1: number, z1: number): void => {
    const half = 0.022;
    m.quad(
      new Vector3(x0, y - 0.004, z0 + half),
      new Vector3(x1, y + 0.006, z1 + half),
      new Vector3(x1, y + 0.006, z1 - half),
      new Vector3(x0, y - 0.004, z0 - half),
      rgb(0x3a3d43),
    );
  };
  strap(-0.2, 0.1, -0.03, -0.02);
  strap(0.02, -0.02, 0.2, 0.1);
  m.box(-0.045, y + 0.004, -0.05, 0.03, y + 0.02, 0.01, rgb(0xb9bcc1), 0.8, 'y-');
}

/** One seat at (x, z) on the floor. */
export function writeSeat(
  m: Mesher,
  x: number,
  z: number,
  detail: SeatDetail,
  options: { trayStowed: boolean; belt: boolean },
): void {
  m.at(new Matrix4().makeTranslation(x, 0, z), () => {
    pan(m, detail);
    back(m, detail, options.trayStowed, true);
    if (options.belt && detail === 'hero') belt(m);
  });
}

/** Armrests and frame of a block of three seats whose middle seat is at (x, z). */
export function writeTripleFrame(m: Mesher, x: number, z: number, detail: SeatDetail): void {
  const pitch = SEAT_X[1] - SEAT_X[0];
  m.at(new Matrix4().makeTranslation(x, 0, z), () => {
    for (let i = 0; i < 4; i += 1) {
      const xa = (i - 1.5) * pitch;
      m.box(xa - 0.024, 0.592, -0.2, xa + 0.024, 0.636, 0.2, PLASTIC_DARK, 0.75, 'y-');
      m.box(xa - 0.017, 0.33, 0.02, xa + 0.017, 0.592, 0.2, PLASTIC, 0.6, 'y-y+');
      if (detail === 'hero') {
        // A navy pad with a bevel that catches light from the aisle.
        const ring = (width: number, y: number, length: number) =>
          [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) =>
            new Vector3(xa + width * u, y, length * v));
        const edge = ring(0.024, 0.636, 0.19);
        const pad = ring(0.018, 0.644, 0.18);
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4;
          m.quad(edge[j], edge[k], pad[k], pad[j], rgb(0x48566c));
        }
        m.quad(pad[0], pad[1], pad[2], pad[3], rgb(0x283349));
      }
    }
    m.box(-1.5 * pitch, 0.26, -0.06, 1.5 * pitch, 0.31, 0.06, FRAME, 0.6,
      detail === 'hero' ? '' : 'x-x+');
    for (const side of [-1, 1] as const) {
      const xl = side * pitch * 0.95;
      m.box(xl - 0.02, 0, -0.2, xl + 0.02, 0.26, 0.2, FRAME, 0.4, 'y-y+');
    }
  });
}

/** A lowered tray for the passenger of a seat at (x, rowZ): it hangs on the seat in front. */
export function writeTray(m: Mesher, x: number, rowZ: number): void {
  const zc = rowZ - SEAT.trayAheadM;
  const hw = SEAT_DIM.trayWidth / 2;
  const hd = SEAT_DIM.trayDepth / 2;
  const top = SEAT_DIM.trayTopY;
  const uv = cellUv('tray');
  m.box(x - hw, top - 0.016, zc - hd, x + hw, top, zc + hd, rgb(0xa9abae), 0.7, 'y+');
  // Picture with the cup recess towards the seat in front.
  m.quad(
    new Vector3(x - hw, top, zc + hd),
    new Vector3(x + hw, top, zc + hd),
    new Vector3(x + hw, top, zc - hd),
    new Vector3(x - hw, top, zc - hd),
    WHITE,
    [uv[0], uv[1], uv[2], uv[3]],
  );
  for (const side of [-1, 1] as const) {
    const xa = x + side * (hw - 0.012);
    m.box(xa - 0.007, top - 0.2, zc - hd - 0.012, xa + 0.007, top - 0.004, zc - hd + 0.012,
      PLASTIC_DARK, 0.7, 'y-');
  }
}

/** Centre of the cup recess on the lowered tray of the seat at (x, rowZ), where a cup stands. */
export function cupRecess(x: number, rowZ: number): { x: number; z: number } {
  const hw = SEAT_DIM.trayWidth / 2;
  const hd = SEAT_DIM.trayDepth / 2;
  const zc = rowZ - SEAT.trayAheadM;
  return { x: x - hw + CUP_RECESS.u * 2 * hw, z: zc - hd + CUP_RECESS.v * 2 * hd };
}

/** z of a row, for callers that only know the index. */
export function rowZ(row: number): number {
  return ROW_Z[row];
}
