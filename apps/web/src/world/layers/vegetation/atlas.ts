/**
 * Procedural leaf atlas: 4 x 4 tiles of bark, fronds, leaf clusters and flowers with alpha.
 * Tiles are near white so vertex colours can tint them. Pure pixel code, runs in Node.
 */
import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import { createRng, type Rng } from '../../../util/random';
import type { UvRect } from './builder';

/** Tiles per atlas edge. */
export const ATLAS_GRID = 4;

/** Tile slots of the atlas. */
export const Tile = {
  Bark: 0,
  PalmTrunk: 1,
  Solid: 2,
  PalmFrond: 3,
  BananaLeaf: 4,
  Broadleaf: 5,
  Fine: 6,
  Flowers: 7,
  Needles: 8,
  Eucalypt: 9,
  Rosette: 10,
  Grass: 11,
  Strelitzia: 12,
  Hydrangea: 13,
  Vine: 14,
  Dense: 15,
} as const;

/** Index of an atlas tile. */
export type TileId = (typeof Tile)[keyof typeof Tile];

/** UV rectangle of a tile, inset so mip levels do not bleed into neighbours. */
export function tileRect(tile: TileId, inset = 0.012): UvRect {
  const col = tile % ATLAS_GRID;
  const row = Math.floor(tile / ATLAS_GRID);
  const size = 1 / ATLAS_GRID;
  return [
    (col + inset) * size,
    (row + inset) * size,
    (col + 1 - inset) * size,
    (row + 1 - inset) * size,
  ];
}

type Colour = readonly [number, number, number];

/** Float RGBA canvas for one tile; coordinates are 0..1 with y up. */
class TileCanvas {
  readonly data: Float32Array;

  constructor(readonly size: number) {
    this.data = new Float32Array(size * size * 4);
  }

  fill(colour: Colour, alpha: number): void {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = colour[0];
      this.data[i + 1] = colour[1];
      this.data[i + 2] = colour[2];
      this.data[i + 3] = alpha;
    }
  }

  /** Per pixel painter: fn returns coverage 0..1 and writes the colour into out. */
  paint(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    fn: (x: number, y: number, out: number[]) => number,
  ): void {
    const s = this.size;
    const x0 = Math.max(0, Math.floor(minX * s));
    const x1 = Math.min(s - 1, Math.ceil(maxX * s));
    const y0 = Math.max(0, Math.floor(minY * s));
    const y1 = Math.min(s - 1, Math.ceil(maxY * s));
    const out = [0, 0, 0];
    for (let py = y0; py <= y1; py += 1) {
      for (let px = x0; px <= x1; px += 1) {
        const cover = fn((px + 0.5) / s, (py + 0.5) / s, out);
        if (cover <= 0) continue;
        const i = (py * s + px) * 4;
        const a = Math.min(cover, 1);
        this.data[i] += (out[0] - this.data[i]) * a;
        this.data[i + 1] += (out[1] - this.data[i + 1]) * a;
        this.data[i + 2] += (out[2] - this.data[i + 2]) * a;
        this.data[i + 3] = Math.max(this.data[i + 3], a);
      }
    }
  }

  /**
   * Leaf-like shape from (x, y) along angle. profile gives the half width factor at t in 0..1.
   * rib draws a lighter midrib; the two halves differ slightly in brightness.
   */
  leaf(
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    colour: Colour,
    profile: (t: number) => number = leafProfile,
    rib = 0.25,
  ): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const ex = x + cos * length;
    const ey = y + sin * length;
    const pad = width / 2 + 1 / this.size;
    const s = this.size;
    this.paint(
      Math.min(x, ex) - pad,
      Math.min(y, ey) - pad,
      Math.max(x, ex) + pad,
      Math.max(y, ey) + pad,
      (px, py, out) => {
        const dx = px - x;
        const dy = py - y;
        const along = (dx * cos + dy * sin) / length;
        if (along < 0 || along > 1) return 0;
        const across = -dx * sin + dy * cos;
        const half = (width / 2) * profile(along);
        const cover = (half - Math.abs(across)) * s + 0.5;
        if (cover <= 0) return 0;
        const ribLine = Math.max(0, 1 - Math.abs(across) * s * 0.9) * rib;
        const side = across > 0 ? 1.04 : 0.9;
        const tone = side * (0.86 + 0.14 * along) + ribLine;
        out[0] = colour[0] * tone;
        out[1] = colour[1] * tone;
        out[2] = colour[2] * tone;
        return cover;
      },
    );
  }

  /** Straight stroke of constant width. */
  stroke(x0: number, y0: number, x1: number, y1: number, width: number, colour: Colour): void {
    const length = Math.hypot(x1 - x0, y1 - y0);
    if (length < 1e-6) return;
    this.leaf(x0, y0, Math.atan2(y1 - y0, x1 - x0), length, width, colour, () => 1, 0);
  }

  /** Soft shaded disc. */
  disc(x: number, y: number, radius: number, colour: Colour, lobes = 0): void {
    const s = this.size;
    this.paint(x - radius, y - radius, x + radius, y + radius, (px, py, out) => {
      const dx = px - x;
      const dy = py - y;
      const d = Math.hypot(dx, dy);
      const r = lobes > 0 ? radius * (0.8 + 0.2 * Math.cos(lobes * Math.atan2(dy, dx))) : radius;
      const cover = (r - d) * s + 0.5;
      if (cover <= 0) return 0;
      const tone = 0.82 + 0.3 * (1 - d / radius) + 0.1 * ((dy - dx) / radius);
      out[0] = colour[0] * tone;
      out[1] = colour[1] * tone;
      out[2] = colour[2] * tone;
      return cover;
    });
  }
}

function leafProfile(t: number): number {
  return Math.sin(Math.PI * t ** 0.75) ** 0.7;
}

function swordProfile(t: number): number {
  return Math.min(1, t * 12) * (1 - t) ** 0.7;
}

/** Slightly varied leaf tint around white: brightness in lo..hi, random warm or cool cast. */
function leafTone(rng: Rng, lo: number, hi: number): Colour {
  const lum = rng.range(lo, hi);
  const warm = rng.range(-0.06, 0.08);
  return [lum * (0.9 + warm), lum, lum * (0.82 - warm * 0.5)];
}

function paintBark(c: TileCanvas, rng: Rng): void {
  const phase = rng.range(0, 6);
  c.paint(0, 0, 1, 1, (x, y, out) => {
    const wobble = 0.6 * Math.sin(2 * Math.PI * (2 * y + 0.3 * Math.sin(2 * Math.PI * x)));
    const grooves = Math.sin(2 * Math.PI * 7 * x + wobble + phase);
    const cracks = Math.abs(Math.sin(2 * Math.PI * 11 * x + 2.2 * Math.sin(2 * Math.PI * 3 * y)));
    const grain = Math.sin(2 * Math.PI * (37 * x + 5 * y)) * Math.sin(2 * Math.PI * 23 * y);
    const tone = 0.74 + 0.13 * grooves - 0.3 * cracks ** 10 + 0.05 * grain;
    out[0] = tone;
    out[1] = tone * 0.98;
    out[2] = tone * 0.95;
    return 1;
  });
}

function paintPalmTrunk(c: TileCanvas): void {
  const rows = 22;
  const perRow = 7;
  c.paint(0, 0, 1, 1, (x, y, out) => {
    const row = Math.floor(y * rows);
    const fy = y * rows - row;
    const fx = (((x * perRow + (row % 2) * 0.5) % 1) + 1) % 1;
    const diamond = Math.abs(fx - 0.5) * 2 + Math.abs(fy - 0.35) * 1.5;
    const scar = Math.min(1, Math.max(0, 1.15 - diamond));
    const tone = 0.48 + 0.42 * scar ** 0.6 - 0.12 * fy;
    out[0] = tone;
    out[1] = tone * 0.97;
    out[2] = tone * 0.92;
    return 1;
  });
}

function paintSolid(c: TileCanvas): void {
  c.paint(0, 0, 1, 1, (x, y, out) => {
    const tone = 0.93 + 0.04 * Math.sin(2 * Math.PI * 9 * x) * Math.sin(2 * Math.PI * 7 * y);
    out[0] = tone;
    out[1] = tone;
    out[2] = tone;
    return 1;
  });
}

function paintPalmFrond(c: TileCanvas, rng: Rng): void {
  const pairs = 44;
  for (let i = 0; i < pairs; i += 1) {
    const t = 0.08 + (0.9 * i) / (pairs - 1);
    const envelope = Math.min(1, (t - 0.04) * 5) * (1 - 0.75 * t ** 3);
    const forward = 1.05 - 0.55 * t;
    for (const sign of [-1, 1]) {
      const length = 0.47 * envelope * rng.range(0.9, 1.05);
      const angle = sign * forward * rng.range(0.92, 1.08);
      c.leaf(t, 0.5, angle, length, 0.042, leafTone(rng, 0.72, 1), swordProfile, 0.12);
    }
  }
  c.stroke(0, 0.5, 0.98, 0.5, 0.022, [0.95, 0.92, 0.7]);
}

function paintBananaLeaf(c: TileCanvas, rng: Rng): void {
  const tears: number[] = [];
  for (let i = 0; i < 9; i += 1) tears.push(rng.range(0.3, 0.95));
  const s = c.size;
  c.paint(0.14, 0, 1, 1, (x, y, out) => {
    const t = (x - 0.15) / 0.84;
    if (t <= 0 || t >= 1) return 0;
    const across = y - 0.5;
    const half = 0.47 * Math.sin(Math.PI * t ** 0.62) ** 0.5;
    let cover = (half - Math.abs(across)) * s + 0.5;
    if (cover <= 0) return 0;
    const lean = x - 0.28 * Math.abs(across);
    for (const tear of tears) {
      const gap = 0.012 * (Math.abs(across) / 0.47) ** 1.5;
      if (Math.abs(lean - tear + 0.07) < gap) cover = 0;
    }
    const veins = Math.sin(2 * Math.PI * 46 * lean);
    const rib = Math.max(0, 1 - Math.abs(across) * s * 0.35);
    const tone = (across > 0 ? 1 : 0.88) * (0.84 + 0.06 * veins) + 0.2 * rib;
    out[0] = tone * 0.9;
    out[1] = tone;
    out[2] = tone * 0.78;
    return cover;
  });
  c.stroke(0, 0.5, 0.2, 0.5, 0.035, [0.9, 0.95, 0.7]);
}

function paintBroadleaf(c: TileCanvas, rng: Rng, count: number, reach: number, size: number): void {
  for (let i = 0; i < 5; i += 1) {
    const a = rng.range(0, Math.PI * 2);
    c.stroke(
      0.5,
      0.5,
      0.5 + Math.cos(a) * reach * 0.9,
      0.5 + Math.sin(a) * reach * 0.9,
      0.012,
      [0.5, 0.42, 0.34],
    );
  }
  for (let i = 0; i < count; i += 1) {
    const depth = i / count;
    const r = reach * Math.sqrt(rng.next());
    const a = rng.range(0, Math.PI * 2);
    const length = size * rng.range(0.8, 1.25);
    const angle = a + rng.range(-1.1, 1.1);
    const x = 0.5 + Math.cos(a) * r - Math.cos(angle) * length * 0.5;
    const y = 0.5 + Math.sin(a) * r - Math.sin(angle) * length * 0.5;
    const tone = leafTone(rng, 0.5 + 0.3 * depth, 0.68 + 0.32 * depth);
    c.leaf(x, y, angle, length, length * 0.46, tone);
  }
}

function paintFine(c: TileCanvas, rng: Rng): void {
  for (let f = 0; f < 11; f += 1) {
    const a = (f / 11) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const length = rng.range(0.3, 0.44);
    const bx = 0.5 + Math.cos(a) * 0.04;
    const by = 0.5 + Math.sin(a) * 0.04;
    c.stroke(bx, by, bx + Math.cos(a) * length, by + Math.sin(a) * length, 0.008, [0.6, 0.6, 0.4]);
    const pairs = 13;
    for (let i = 1; i <= pairs; i += 1) {
      const t = i / (pairs + 1);
      const px = bx + Math.cos(a) * length * t;
      const py = by + Math.sin(a) * length * t;
      const leaflet = 0.075 * Math.sin(Math.PI * t ** 0.7) + 0.02;
      for (const sign of [-1, 1]) {
        c.leaf(px, py, a + sign * 1.05, leaflet, 0.022, leafTone(rng, 0.7, 1), leafProfile, 0);
      }
    }
  }
}

function paintFlowers(c: TileCanvas, rng: Rng): void {
  // Broad clusters survive the small mip levels. At street level the same tile resolves
  // into petals with bright centres and a darker collar under each spray.
  for (let k = 0; k < 9; k += 1) {
    const angle = k * 2.4;
    const radius = 0.34 * Math.sqrt(k / 8);
    const cx = 0.5 + radius * Math.cos(angle) + rng.range(-0.03, 0.03);
    const cy = 0.5 + radius * Math.sin(angle) + rng.range(-0.03, 0.03);
    c.disc(cx, cy, 0.105, [0.57, 0.51, 0.55], 5);
    for (let i = 0; i < 12; i += 1) {
      const a = angle + i * 2.4;
      const out = 0.11 * Math.sqrt(1 - i / 12);
      const x = cx + out * Math.cos(a);
      const y = cy + out * Math.sin(a);
      const lum = rng.range(0.7, 0.88) + i * 0.016;
      c.disc(x, y, rng.range(0.035, 0.055), [lum, 0.95 * lum, lum], 5);
      c.disc(x, y, 0.009, [1, 1, 0.87]);
    }
  }
}

function paintNeedles(c: TileCanvas, rng: Rng): void {
  for (let k = 0; k < 15; k += 1) {
    const r = 0.36 * Math.sqrt(rng.next());
    const a = rng.range(0, Math.PI * 2);
    const cx = 0.5 + Math.cos(a) * r;
    const cy = 0.5 + Math.sin(a) * r;
    c.stroke(0.5, 0.5, cx, cy, 0.01, [0.5, 0.4, 0.3]);
    for (let i = 0; i < 30; i += 1) {
      const na = rng.range(0, Math.PI * 2);
      const length = rng.range(0.07, 0.125);
      const tone = leafTone(rng, 0.6, 1);
      c.stroke(cx, cy, cx + Math.cos(na) * length, cy + Math.sin(na) * length, 0.0085, tone);
    }
  }
}

function paintEucalypt(c: TileCanvas, rng: Rng): void {
  for (let k = 0; k < 8; k += 1) {
    const x0 = rng.range(0.15, 0.85);
    const y0 = rng.range(0.6, 0.95);
    const x1 = x0 + rng.range(-0.18, 0.18);
    const y1 = y0 - rng.range(0.2, 0.4);
    c.stroke(x0, y0, x1, y1, 0.009, [0.7, 0.6, 0.5]);
    for (let i = 0; i < 9; i += 1) {
      const t = rng.next();
      const angle = -Math.PI / 2 + rng.range(-0.75, 0.75);
      const length = rng.range(0.14, 0.24);
      c.leaf(
        x0 + (x1 - x0) * t,
        y0 + (y1 - y0) * t,
        angle,
        length,
        0.04,
        leafTone(rng, 0.68, 1),
        (u) => Math.sin(Math.PI * u ** 0.6) ** 0.9,
        0.2,
      );
    }
  }
}

function paintRosette(c: TileCanvas, rng: Rng): void {
  const count = 38;
  for (let i = 0; i < count; i += 1) {
    const order = (i * 7) % count;
    const angle = 0.08 + (Math.PI - 0.16) * (order / (count - 1)) + rng.range(-0.05, 0.05);
    const length = rng.range(0.4, 0.5) * (0.75 + 0.25 * Math.sin(angle));
    const depth = i / count;
    const tone = leafTone(rng, 0.52 + 0.3 * depth, 0.7 + 0.3 * depth);
    c.leaf(0.5, 0.04, angle, length, 0.05, tone, swordProfile, 0.1);
  }
}

function paintGrass(c: TileCanvas, rng: Rng): void {
  for (let i = 0; i < 34; i += 1) {
    const x = rng.range(0.12, 0.88);
    const angle = Math.PI / 2 + (x - 0.5) * 0.9 + rng.range(-0.3, 0.3);
    const length = rng.range(0.45, 0.92);
    const dry = rng.chance(0.25);
    const lum = rng.range(0.6, 1);
    const tone: Colour = dry ? [lum, lum * 0.95, lum * 0.6] : [lum * 0.86, lum, lum * 0.66];
    c.leaf(x, 0.01, angle, length, 0.034, tone, swordProfile, 0);
  }
}

function paintStrelitzia(c: TileCanvas): void {
  c.stroke(0.3, 0, 0.32, 0.34, 0.03, [0.45, 0.6, 0.3]);
  c.leaf(0.16, 0.3, 0.14, 0.66, 0.11, [0.5, 0.62, 0.42], (t) => (1 - t) ** 0.6, 0.05);
  const orange: Colour = [1, 0.52, 0.06];
  c.leaf(0.36, 0.36, 1.75, 0.5, 0.1, orange, swordProfile, 0.05);
  c.leaf(0.42, 0.37, 1.3, 0.56, 0.11, [1, 0.6, 0.1], swordProfile, 0.05);
  c.leaf(0.5, 0.38, 0.9, 0.5, 0.1, orange, swordProfile, 0.05);
  c.leaf(0.56, 0.39, 0.45, 0.4, 0.07, [0.2, 0.25, 0.8], swordProfile, 0.1);
}

function paintHydrangea(c: TileCanvas, rng: Rng): void {
  const heads: [number, number, number][] = [
    [0.27, 0.3, 0.2],
    [0.7, 0.27, 0.19],
    [0.5, 0.62, 0.22],
    [0.2, 0.74, 0.15],
    [0.8, 0.72, 0.16],
  ];
  for (const [hx, hy, hr] of heads) {
    c.disc(hx, hy, hr * 0.85, [0.62, 0.62, 0.62]);
    for (let i = 0; i < 46; i += 1) {
      const r = hr * Math.sqrt(rng.next());
      const a = rng.range(0, Math.PI * 2);
      const lum = rng.range(0.72, 1) * (1 - 0.25 * (r / hr));
      c.disc(hx + Math.cos(a) * r, hy + Math.sin(a) * r, 0.03, [lum, lum, lum], 4);
    }
  }
}

function paintVine(c: TileCanvas, rng: Rng): void {
  for (let i = 0; i < 34; i += 1) {
    const depth = i / 34;
    const r = 0.38 * Math.sqrt(rng.next());
    const a = rng.range(0, Math.PI * 2);
    const tone = leafTone(rng, 0.5 + 0.3 * depth, 0.7 + 0.3 * depth);
    c.disc(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, rng.range(0.07, 0.105), tone, 5);
  }
}

const OPAQUE: readonly TileId[] = [Tile.Bark, Tile.PalmTrunk, Tile.Solid];

function paintTile(tile: TileId, c: TileCanvas, rng: Rng): void {
  switch (tile) {
    case Tile.Bark:
      return paintBark(c, rng);
    case Tile.PalmTrunk:
      return paintPalmTrunk(c);
    case Tile.Solid:
      return paintSolid(c);
    case Tile.PalmFrond:
      return paintPalmFrond(c, rng);
    case Tile.BananaLeaf:
      return paintBananaLeaf(c, rng);
    case Tile.Broadleaf:
      return paintBroadleaf(c, rng, 80, 0.38, 0.17);
    case Tile.Fine:
      return paintFine(c, rng);
    case Tile.Flowers:
      return paintFlowers(c, rng);
    case Tile.Needles:
      return paintNeedles(c, rng);
    case Tile.Eucalypt:
      return paintEucalypt(c, rng);
    case Tile.Rosette:
      return paintRosette(c, rng);
    case Tile.Grass:
      return paintGrass(c, rng);
    case Tile.Strelitzia:
      return paintStrelitzia(c);
    case Tile.Hydrangea:
      return paintHydrangea(c, rng);
    case Tile.Vine:
      return paintVine(c, rng);
    default:
      return paintBroadleaf(c, rng, 190, 0.42, 0.115);
  }
}

function encode(linear: number): number {
  return Math.round(Math.min(Math.max(linear, 0), 1) * 255);
}

/** RGBA8 pixels (sRGB) of the whole atlas; tilePx is the edge of one tile, a power of two. */
export function generateAtlasPixels(tilePx: number): Uint8Array<ArrayBuffer> {
  const size = tilePx * ATLAS_GRID;
  const pixels = new Uint8Array(size * size * 4);
  for (let tile = 0; tile < ATLAS_GRID * ATLAS_GRID; tile += 1) {
    const canvas = new TileCanvas(tilePx);
    canvas.fill([0, 0, 0], 0);
    paintTile(tile as TileId, canvas, createRng(`vegetation:atlas:${tile}`));
    const data = canvas.data;
    const mean = [0, 0, 0];
    let weight = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] <= 0.5) continue;
      mean[0] += data[i];
      mean[1] += data[i + 1];
      mean[2] += data[i + 2];
      weight += 1;
    }
    const opaque = OPAQUE.includes(tile as TileId);
    const col = tile % ATLAS_GRID;
    const row = Math.floor(tile / ATLAS_GRID);
    for (let y = 0; y < tilePx; y += 1) {
      for (let x = 0; x < tilePx; x += 1) {
        const i = (y * tilePx + x) * 4;
        const o = ((row * tilePx + y) * size + col * tilePx + x) * 4;
        const alpha = opaque ? 1 : data[i + 3];
        const empty = alpha <= 0.02 && weight > 0;
        pixels[o] = encode(empty ? mean[0] / weight : data[i]);
        pixels[o + 1] = encode(empty ? mean[1] / weight : data[i + 1]);
        pixels[o + 2] = encode(empty ? mean[2] / weight : data[i + 2]);
        pixels[o + 3] = encode(alpha);
      }
    }
  }
  return pixels;
}

/** Atlas as a mip-mapped sRGB texture. The caller owns and disposes it. */
export function createAtlasTexture(tilePx: number, anisotropy = 4): DataTexture {
  const size = tilePx * ATLAS_GRID;
  const texture = new DataTexture(
    generateAtlasPixels(tilePx),
    size,
    size,
    RGBAFormat,
    UnsignedByteType,
  );
  texture.name = 'vegetation-atlas';
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}
