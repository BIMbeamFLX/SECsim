/**
 * Landcover of the collage as a smooth weight map for the island material: per node the share
 * of laurel forest (R), other forest (G), rock (B) and grass or heath (A) in a small box around
 * it, so the 25 m class raster blends instead of showing its cells. No DOM, no three.
 */
import { COVER } from './collage';

/** Box radius of the blur, nodes (2 = 5 x 5 nodes, 125 m at 25 m). */
export const COVER_BLUR_NODES = 2;

/** Channel per landcover class; -1 for classes the material draws by its own rules. */
export function coverChannel(cls: number): number {
  if (cls === COVER.laurel) return 0;
  if (cls === COVER.forest) return 1;
  if (cls === COVER.rock) return 2;
  if (cls === COVER.grass) return 3;
  return -1;
}

/**
 * Running box sum along one axis, edges clamped. Each value packs four 8-bit channel counts;
 * the counts stay below 256 (at most (2r + 1)^2 with r <= 7), so the bytes never carry.
 */
function boxPass(
  source: Uint32Array,
  target: Uint32Array,
  cols: number,
  rows: number,
  radius: number,
  alongRows: boolean,
): void {
  const lines = alongRows ? rows : cols;
  const length = alongRows ? cols : rows;
  const step = alongRows ? 1 : cols;
  for (let line = 0; line < lines; line += 1) {
    const start = alongRows ? line * cols : line;
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) {
      sum += source[start + Math.min(Math.max(k, 0), length - 1) * step];
    }
    for (let i = 0; i < length; i += 1) {
      target[start + i * step] = sum;
      const leave = Math.min(Math.max(i - radius, 0), length - 1);
      const enter = Math.min(i + radius + 1, length - 1);
      sum += source[start + enter * step] - source[start + leave * step];
    }
  }
}

/**
 * RGBA8 pixels, one per node, row 0 = north: R laurel, G forest, B rock, A grass, each the
 * share of that class in a (2r + 1)^2 box around the node, 0..255.
 */
export function buildCoverPixels(
  cover: Uint8Array,
  cols: number,
  rows: number,
  radius = COVER_BLUR_NODES,
): Uint8Array {
  const r = Math.min(Math.max(Math.round(radius), 0), 7);
  const n = cols * rows;
  const packed = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) {
    const channel = coverChannel(cover[i]);
    if (channel >= 0) packed[i] = 1 << (channel * 8);
  }
  if (r > 0) {
    const temp = new Uint32Array(n);
    boxPass(packed, temp, cols, rows, r, true);
    boxPass(temp, packed, cols, rows, r, false);
  }
  const scale = 255 / ((2 * r + 1) * (2 * r + 1));
  const pixels = new Uint8Array(n * 4);
  for (let i = 0; i < n; i += 1) {
    const v = packed[i];
    pixels[i * 4] = Math.round((v & 0xff) * scale);
    pixels[i * 4 + 1] = Math.round(((v >>> 8) & 0xff) * scale);
    pixels[i * 4 + 2] = Math.round(((v >>> 16) & 0xff) * scale);
    pixels[i * 4 + 3] = Math.round((v >>> 24) * scale);
  }
  return pixels;
}
