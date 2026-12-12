import type { GroundAt } from './furniture';
import { frameBox, framePoint, frameQuad, type Frame, type MeshBuilder } from './geometry';

const BASALT = 0x48474b;
const LIP = 0x706b68;
const IRON = 0x292625;
const GREEN = 0x1e5b49;

/** Dressed volcanic stone against lime plaster. The south entrance is downhill
 * from the court, so its jambs and open timber leaves extend to street level. */
export function portal(
  b: MeshBuilder, f: Frame, s0: number, s1: number, top: number, street: boolean, ground: GroundAt,
): void {
  const mid = (s0 + s1) / 2;
  const half = (s1 - s0) / 2;
  const rise = street ? 1.3 : 0.61;
  const spring = top - rise;
  const point = (s: number, y: number, d: number) => framePoint(f, s, y, d);
  const centre = point(mid, spring - 1, 0);
  const segments = street ? 15 : 9;
  for (let i = 0; i < segments; i++) {
    const a = (i * Math.PI) / segments;
    const c = ((i + 1) * Math.PI) / segments;
    const inner = (t: number, d: number) =>
      point(mid - half * Math.cos(t), spring + rise * Math.sin(t), d);
    const outer = (t: number, d: number) =>
      point(mid - (half + 0.42) * Math.cos(t), spring + (rise + 0.38) * Math.sin(t), d);
    const cap = (t: number) => point(mid - (half + 0.42) * Math.cos(t), top + 0.4, 0.04);
    const key = i === (segments - 1) / 2;
    const depth = key ? 0.38 : 0.28;
    b.facingOut('paint', [inner(a, depth), inner(c, depth), outer(c, depth), outer(a, depth)],
      centre, key ? 0x928673 : i % 2 ? BASALT : 0x575457);
    // The soffit is visible above the scooter, the back as it leaves the passage.
    b.quad('paint', inner(a, -0.12), inner(c, -0.12), inner(c, depth), inner(a, depth), 0x353439);
    b.quad('paint', outer(a, depth), outer(c, depth), outer(c, 0.04), outer(a, 0.04), LIP);
    b.quad('wall', outer(a, 0.04), outer(c, 0.04), cap(c), cap(a), 0xf7eada);
    const back = (t: number) => point(mid - half * Math.cos(t), top, -0.12);
    b.quad('paint', inner(c, -0.12), inner(a, -0.12), back(a), back(c), BASALT);
    if (key) {
      for (const t of [a, c]) {
        b.facingOut('paint', [inner(t, depth), outer(t, depth), outer(t, 0.28), inner(t, 0.28)],
          point(mid, top, 0.3), LIP);
      }
    }
  }
  for (const side of [-1, 1]) {
    const edge = mid + side * half;
    const jamb = edge + side * 0.21;
    const [x, , z] = point(jamb, 0, 0);
    const foot = ground(x, z);
    frameBox(b, f, 'paint', jamb - 0.21, jamb + 0.21, foot - 0.5, spring, -0.11, 0.27, BASALT);
    for (const y of [foot + 0.4, spring - 0.16]) {
      frameBox(b, f, 'paint', jamb - 0.28, jamb + 0.28, y, y + 0.16, -0.1, 0.37, LIP);
    }
    const leaf = edge - side * 0.09;
    frameBox(b, f, 'paint', leaf - 0.04, leaf + 0.04, foot - 0.54, spring - 0.13, -1.7, -0.12, GREEN);
    for (const y of [foot + 0.6, spring - 0.5]) {
      frameBox(b, f, 'paint', leaf - 0.055, leaf + 0.055, y, y + 0.085, -1.62, -0.14, IRON);
    }
    if (!street) continue;
    const s = jamb + side * 0.56;
    const [lx, ly, lz] = point(s, foot + 2.83, 0.42);
    frameBox(b, f, 'paint', s - 0.04, s + 0.04, ly + 0.3, ly + 0.38, 0, 0.44, IRON);
    b.prism('paint', lx, ly - 0.25, lz, 0.21, 0.08, 6, IRON);
    b.prism('glow', lx, ly - 0.17, lz, 0.15, 0.4, 6, 0xffd391);
    b.cone('paint', lx, ly + 0.23, lz, 0.25, 0.16, 6, [IRON]);
  }
  frameBox(b, f, 'paint', s0 - 0.62, s1 + 0.62, top + 0.39, top + 0.5, 0, 0.4, LIP);
}

// The ground-floor opening clears a full bay on all four storeys. Restore
// that bay above the sign, with an iron balcony across the piano nobile.
export function gallery(b: MeshBuilder, f: Frame, mid: number, levels: number[]): void {
  for (let storey = 1; storey < levels.length - 1; storey++) {
    const base = levels[storey];
    const door = storey === 2;
    const bottom = base + (door ? 0.04 : 1.04);
    const top = base + 2.68;
    frameQuad(b, f, 'paint', mid - 1.18, mid + 1.18, bottom - 0.1, top + 0.19, 0.06, BASALT);
    for (const side of [-1, 1]) {
      const x = mid + 0.5 * side;
      const shutter = mid + 1.58 * side;
      frameQuad(b, f, 'lit', x - 0.46, x + 0.46, bottom, top, 0.07, 0xffd6a0);
      frameQuad(b, f, 'paint', x - 0.46, x + 0.46, top - 0.55, top - 0.49, 0.08, 0xf5e7cb);
      frameBox(b, f, 'paint', shutter - 0.36, shutter + 0.36, bottom, top, 0, 0.1, GREEN);
    }
    frameBox(b, f, 'paint', mid - 1.35, mid + 1.35, top + 0.13, top + 0.24, 0, 0.26, LIP);
    if (!door) continue;
    const width = 2.28;
    b.box('paint', framePoint(f, mid - width, base - 0.13, 0), [f.ux * width * 2, 0, f.uz * width * 2],
      [0, 0.17, 0], [f.nx * 0.91, 0, f.nz * 0.91], LIP, true);
    for (const h of [0.18, 0.96]) {
      frameBox(b, f, 'paint', mid - width, mid + width, base + h, base + h + 0.06, 0.8, 0.88, IRON);
    }
    for (let i = -11; i <= 11; i++) {
      const x = mid + (width - 0.02) * i / 11;
      frameBox(b, f, 'paint', x - 0.02, x + 0.02, base + 0.04, base + 1, 0.82, 0.86, IRON);
    }
    for (const x of [mid - width, mid + width - 0.05]) {
      frameBox(b, f, 'paint', x, x + 0.05, base + 0.96, base + 1.02, 0, 0.83, IRON);
    }
  }
}

/** White and cobalt tiles on each reveal. Keep the ping-pong poster above the dado. */
export function passageTiles(b: MeshBuilder, wall: Frame, ground: GroundAt): void {
  const [x0, , z0] = framePoint(wall, 0, 0, 0);
  const [x1, , z1] = framePoint(wall, wall.length, 0, 0);
  const high = ground(x0, z0);
  const low = ground(x1, z1);
  const tile = 0.32;
  const blue = 0x1b4c85;
  const steps = Math.floor((wall.length - 3.6) / tile);
  for (let i = 0; i < steps; i++) {
    const s = wall.length / 2 + (i - steps / 2) * tile;
    const top = high + ((low - high) * (s + tile / 2)) / wall.length + 1.29;
    frameQuad(b, wall, 'paint', s, s + tile, top - 1.54, top, 0.074, 0xe5e7dc);
    frameQuad(b, wall, 'paint', s, s + tile, top - 0.085, top, 0.078, blue);
    const p = (u: number, v: number) => framePoint(wall, s + u, top - v, 0.081);
    for (const y of [0.29, 0.61, 0.93]) {
      b.facingOut('paint', [p(0.16, y - 0.14), p(0.3, y), p(0.16, y + 0.14), p(0.02, y)],
        framePoint(wall, s + 0.16, top - y, 0), (i + (y === 0.61 ? 1 : 0)) % 2 ? blue : 0x438396);
    }
  }
}
