/**
 * Procedural cloud sprites: an atlas of soft puffs built from overlapping sphere caps eroded
 * by noise. Each texel carries a fake surface normal, so one flat sprite can be lit from any
 * sun direction. No DOM, no three: testable in Node.
 */
import { createRng, fbm2 } from '../../../util/random';

/** Variants per atlas row and column. */
export const ATLAS_GRID = 2;

interface Blob {
  x: number;
  y: number;
  r: number;
}

function blobsFor(seed: string): Blob[] {
  const rng = createRng(seed);
  const blobs: Blob[] = [];
  const count = 6 + rng.int(3);
  for (let i = 0; i < count; i += 1) {
    const x = rng.range(-0.5, 0.5);
    const r = rng.range(0.3, 0.5) * (1 - 0.4 * Math.abs(x));
    blobs.push({ x, y: rng.range(-0.42, 0.1) + r * 0.6, r });
  }
  return blobs;
}

/** Thickness of one puff at (x, y) in -1..1 (y up); 0 outside. */
function thickness(blobs: readonly Blob[], x: number, y: number, seed: number): number {
  let sum = 0;
  for (const blob of blobs) {
    const d2 = ((x - blob.x) ** 2 + ((y - blob.y) * 1.1) ** 2) / (blob.r * blob.r);
    if (d2 < 1) sum += blob.r * (1 - d2) ** 1.5;
  }
  // Outside every blob the puff is empty whatever the erosion: skip the noise there.
  if (sum <= 0) return 0;
  const erosion = fbm2(x * 3.1 + 11, y * 3.1 + 5, { octaves: 4, seed });
  const flatBase = Math.min(Math.max((y + 0.8) / 0.3, 0), 1);
  const edge = Math.min(Math.max((1 - Math.max(Math.abs(x), Math.abs(y))) / 0.12, 0), 1);
  const body = Math.min(sum * 8, 1);
  return Math.max(sum * 1.5 + (erosion - 0.5) * 0.55 * body, 0) * flatBase * edge;
}

/**
 * RGBA8 atlas of ATLAS_GRID x ATLAS_GRID puffs, size x size texels, row 0 = bottom.
 * R and G hold the fake normal's x (right) and y (up) as n * 0.5 + 0.5, B the thickness
 * (dense core = 255), A the opacity.
 */
export function generatePuffAtlas(size: number, seed: string): Uint8Array {
  const tile = size / ATLAS_GRID;
  if (!Number.isInteger(tile)) throw new Error('atlas size must be a multiple of ATLAS_GRID');
  const pixels = new Uint8Array(size * size * 4);
  const field = new Float32Array(tile * tile);
  for (let variant = 0; variant < ATLAS_GRID * ATLAS_GRID; variant += 1) {
    const blobs = blobsFor(`${seed}:${variant}`);
    for (let j = 0; j < tile; j += 1) {
      for (let i = 0; i < tile; i += 1) {
        const x = ((i + 0.5) / tile) * 2 - 1;
        const y = ((j + 0.5) / tile) * 2 - 1;
        field[j * tile + i] = thickness(blobs, x, y, variant * 97 + 3);
      }
    }
    const ox = (variant % ATLAS_GRID) * tile;
    const oy = Math.floor(variant / ATLAS_GRID) * tile;
    const at = (i: number, j: number): number =>
      field[Math.min(Math.max(j, 0), tile - 1) * tile + Math.min(Math.max(i, 0), tile - 1)];
    for (let j = 0; j < tile; j += 1) {
      for (let i = 0; i < tile; i += 1) {
        const t = field[j * tile + i];
        const reach = 2;
        const dx = ((at(i + reach, j) - at(i - reach, j)) * tile) / (4 * reach);
        const dy = ((at(i, j + reach) - at(i, j - reach)) * tile) / (4 * reach);
        const length = Math.hypot(dx, dy, 1);
        const o = ((oy + j) * size + ox + i) * 4;
        const alpha = Math.min(t / 0.5, 1);
        pixels[o] = Math.round((-dx / length) * 127.5 + 127.5);
        pixels[o + 1] = Math.round((-dy / length) * 127.5 + 127.5);
        pixels[o + 2] = Math.round(Math.min(t / 0.9, 1) * 255);
        pixels[o + 3] = Math.round(alpha * alpha * (3 - 2 * alpha) * 255);
      }
    }
  }
  return pixels;
}
