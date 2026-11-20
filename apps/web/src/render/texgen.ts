/**
 * Procedural PBR texture generator. Pure number crunching (no DOM, no three), so it runs in tests.
 * Every recipe is periodic on the unit square: all noise lattices and pattern counts are integers.
 * Pixel (x, y) maps to uv (x / size, y / size); v points up, normals use the OpenGL convention.
 */
import { hash2i, mulberry32 } from '../util/random';

/** Names of all built-in texture sets. */
export const TEXTURE_NAMES = [
  'asphalt',
  'cobble_basalt',
  'calcada',
  'concrete',
  'plaster',
  'roof_tile',
  'basalt_rock',
  'soil',
  'grass',
  'forest_floor',
  'sand_dark',
  'pebbles',
  'wood',
  'water_normal',
] as const;

/** Name of a built-in texture set. */
export type TextureName = (typeof TEXTURE_NAMES)[number];

/** Raw pixels of one generated texture set, RGBA8 each. */
export interface TexturePixels {
  size: number;
  /** World size of one tile, metres. */
  repeatMeters: number;
  /** Base colour, sRGB. */
  albedo: Uint8Array<ArrayBuffer>;
  /** Tangent space normal, OpenGL convention. */
  normal: Uint8Array<ArrayBuffer>;
  /** R = ambient occlusion, G = roughness, B = metalness (always 0). */
  orm: Uint8Array<ArrayBuffer>;
}

interface Px {
  h: number;
  r: number;
  g: number;
  b: number;
  rough: number;
}

type Rgb = readonly [number, number, number];
type Noise = (u: number, v: number) => number;
type Shader = (u: number, v: number, px: Px) => void;

interface Hit {
  /** Distance to the border of the nearest cell, in cell units. */
  edge: number;
  /** Distance to the nearest feature point, in cell units. */
  f1: number;
  /** Random number of the nearest cell, 0..1. */
  id: number;
  /** Second independent random number of the nearest cell, 0..1. */
  id2: number;
  /** Feature point of the nearest cell, uv. */
  cu: number;
  cv: number;
}

type Cells = (u: number, v: number, hit: Hit) => void;

interface Recipe {
  repeatMeters: number;
  /** Height range of the surface relief, metres. */
  bumpM: number;
  /** Strength of the cavity darkening, 0..1. */
  ao: number;
  make(size: number): Shader;
}

function rgb(hex: number): Rgb {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smooth(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function frac(x: number): number {
  return x - Math.floor(x);
}

function setRgb(px: Px, c: Rgb, gain = 1): void {
  px.r = c[0] * gain;
  px.g = c[1] * gain;
  px.b = c[2] * gain;
}

function mixTo(px: Px, c: Rgb, t: number): void {
  px.r += (c[0] - px.r) * t;
  px.g += (c[1] - px.g) * t;
  px.b += (c[2] - px.b) * t;
}

function gain(px: Px, k: number): void {
  px.r *= k;
  px.g *= k;
  px.b *= k;
}

/** Piecewise linear colour ramp over t in 0..1. */
function ramp(px: Px, stops: readonly Rgb[], t: number): void {
  const x = clamp01(t) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  const f = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  px.r = a[0] + (b[0] - a[0]) * f;
  px.g = a[1] + (b[1] - a[1]) * f;
  px.b = a[2] + (b[2] - a[2]) * f;
}

/** Periodic value noise with fx by fy lattice cells on the unit square, values 0..1. */
function lattice(fx: number, fy: number, seed: number): Noise {
  const random = mulberry32(seed);
  const data = new Float32Array(fx * fy);
  for (let i = 0; i < data.length; i += 1) data[i] = random();
  return (u, v) => {
    const x = frac(u) * fx;
    const y = frac(v) * fy;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const x0 = xi % fx;
    const y0 = yi % fy;
    const x1 = (x0 + 1) % fx;
    const y1 = (y0 + 1) % fy;
    let tx = x - xi;
    let ty = y - yi;
    tx = tx * tx * (3 - 2 * tx);
    ty = ty * ty * (3 - 2 * ty);
    const a = data[y0 * fx + x0];
    const b = data[y0 * fx + x1];
    const c = data[y1 * fx + x0];
    const d = data[y1 * fx + x1];
    const low = a + (b - a) * tx;
    return low + (c + (d - c) * tx - low) * ty;
  };
}

/** Periodic fractal noise, values 0..1. fx, fy are the lattice counts of the first octave. */
function fbm(fx: number, fy: number, octaves: number, seed: number, falloff = 0.5): Noise {
  const layers: Noise[] = [];
  const weights: number[] = [];
  let total = 0;
  let weight = 1;
  for (let o = 0; o < octaves; o += 1) {
    layers.push(lattice(fx << o, fy << o, seed + o * 7919));
    weights.push(weight);
    total += weight;
    weight *= falloff;
  }
  return (u, v) => {
    let sum = 0;
    for (let o = 0; o < layers.length; o += 1) sum += weights[o] * layers[o](u, v);
    return sum / total;
  };
}

function newHit(): Hit {
  return { edge: 0, f1: 0, id: 0, id2: 0, cu: 0, cv: 0 };
}

/** Periodic Voronoi cells: cx by cy cells on the unit square, jitter 0 (grid) .. 1 (random). */
function voronoi(cx: number, cy: number, seed: number, jitter = 1): Cells {
  const random = mulberry32(seed);
  const px = new Float32Array(cx * cy);
  const py = new Float32Array(cx * cy);
  for (let i = 0; i < px.length; i += 1) {
    px[i] = 0.5 + (random() - 0.5) * jitter;
    py[i] = 0.5 + (random() - 0.5) * jitter;
  }
  return (u, v, hit) => {
    const x = frac(u) * cx;
    const y = frac(v) * cy;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let d1 = Infinity;
    let d2 = Infinity;
    let ax = 0;
    let ay = 0;
    let bx = 0;
    let by = 0;
    let cell = 0;
    for (let oy = -1; oy <= 1; oy += 1) {
      const wy = (((yi + oy) % cy) + cy) % cy;
      for (let ox = -1; ox <= 1; ox += 1) {
        const wx = (((xi + ox) % cx) + cx) % cx;
        const index = wy * cx + wx;
        const dx = xi + ox + px[index] - x;
        const dy = yi + oy + py[index] - y;
        const d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1;
          bx = ax;
          by = ay;
          d1 = d;
          ax = dx;
          ay = dy;
          cell = index;
        } else if (d < d2) {
          d2 = d;
          bx = dx;
          by = dy;
        }
      }
    }
    const between = Math.hypot(bx - ax, by - ay);
    hit.edge = between > 1e-6 ? (d2 - d1) / (2 * between) : 0;
    hit.f1 = Math.sqrt(d1);
    hit.id = hash2i(cell, seed, 11) / 4294967296;
    hit.id2 = hash2i(cell, seed, 23) / 4294967296;
    hit.cu = (x + ax) / cx;
    hit.cv = (y + ay) / cy;
  };
}

function cellRandom(col: number, row: number, seed: number): number {
  return hash2i(col, row, seed) / 4294967296;
}

const ASPHALT: Recipe = {
  repeatMeters: 4,
  bumpM: 0.004,
  ao: 0.5,
  make(size) {
    const count = Math.min(size / 4, 144);
    const stones = voronoi(count, count, 101);
    const blot = fbm(3, 3, 4, 102);
    const fine = fbm(40, 40, 3, 103);
    const cracks = voronoi(5, 5, 104);
    const crackMask = fbm(2, 2, 3, 105);
    const warp = fbm(9, 9, 3, 106);
    const hit = newHit();
    const tar = rgb(0x55565a);
    const pale = rgb(0x9a9890);
    return (u, v, px) => {
      stones(u, v, hit);
      const stone = smooth(0.03, 0.28, hit.edge);
      const grit = fine(u, v);
      const patch = blot(u, v);
      setRgb(px, tar, 0.8 + 0.35 * patch + 0.12 * grit);
      mixTo(px, pale, stone * hit.id * hit.id * 0.55);
      px.h = 0.4 + 0.4 * stone * (0.4 + 0.6 * hit.id2) + 0.2 * grit;
      px.rough = 0.93 - 0.14 * stone * hit.id;
      const wu = u + 0.05 * (warp(u, v) - 0.5);
      const wv = v + 0.05 * (warp(v + 0.37, u + 0.11) - 0.5);
      cracks(wu, wv, hit);
      const crack = (1 - smooth(0.002, 0.013, hit.edge)) * smooth(0.6, 0.68, crackMask(u, v));
      px.h -= 0.45 * crack;
      gain(px, 1 - 0.4 * crack);
    };
  },
};

const COBBLE_BASALT: Recipe = {
  repeatMeters: 2,
  bumpM: 0.022,
  ao: 0.9,
  make() {
    const rows = 14;
    const cols = 14;
    const warp = fbm(5, 5, 3, 201);
    const surface = fbm(36, 36, 3, 202);
    const dirt = fbm(4, 4, 3, 203);
    const stoneA = rgb(0x4c4e53);
    const stoneB = rgb(0x6c6c6e);
    const stoneC = rgb(0x5d544c);
    const joint = rgb(0x2b2723);
    const jointDry = rgb(0x5c5347);
    return (u, v, px) => {
      const wv = v + (0.35 / rows) * (warp(u, v) - 0.5);
      const row = Math.floor(frac(wv) * rows);
      const fv = frac(wv) * rows - row;
      const shift = cellRandom(row, 7, 204);
      const wu = u + (0.25 / cols) * (warp(v + 0.5, u) - 0.5);
      const x = frac(wu + shift) * cols;
      const col = Math.floor(x);
      const fu = x - col;
      const r1 = cellRandom(col, row, 205);
      const r2 = cellRandom(col, row, 206);
      const r3 = cellRandom(col, row, 207);
      const gapU = 0.035 + 0.03 * r1;
      const gapV = 0.035 + 0.03 * r2;
      const eu = Math.min(fu, 1 - fu) - gapU;
      const ev = Math.min(fv, 1 - fv) - gapV;
      const corner = 0.16;
      const qu = Math.min(eu, corner) - corner;
      const qv = Math.min(ev, corner) - corner;
      const edge = eu < corner && ev < corner ? corner - Math.hypot(qu, qv) : Math.min(eu, ev);
      const body = smooth(0, 0.14, edge);
      const grit = surface(u, v);
      const tilt = (fu - 0.5) * (r1 - 0.5) + (fv - 0.5) * (r2 - 0.5);
      const top = 0.8 + 0.1 * r3 + 0.12 * tilt + 0.12 * (grit - 0.5);
      px.h = 0.12 * grit + body * top;
      setRgb(px, stoneA);
      mixTo(px, stoneB, r3 * 0.55);
      mixTo(px, stoneC, r1 > 0.8 ? 0.5 : 0);
      gain(px, 0.82 + 0.3 * grit + 0.12 * body);
      const filth = dirt(u, v);
      const jointColour = 1 - body;
      mixTo(px, joint, jointColour);
      mixTo(px, jointDry, jointColour * smooth(0.45, 0.75, filth) * 0.7);
      px.rough = 0.95 - 0.38 * body * (0.6 + 0.4 * r2);
    };
  },
};

const CALCADA: Recipe = {
  repeatMeters: 2,
  bumpM: 0.007,
  ao: 0.8,
  make() {
    const count = 30;
    const stones = voronoi(count, count, 301, 0.62);
    const grit = fbm(48, 48, 3, 302);
    const stain = fbm(3, 3, 4, 303);
    const hit = newHit();
    const white = rgb(0xdcd6c6);
    const cream = rgb(0xc9bfa6);
    const black = rgb(0x34363a);
    const blackWarm = rgb(0x474340);
    const joint = rgb(0x6a6456);
    return (u, v, px) => {
      stones(u, v, hit);
      const wave = hit.cv * 2 + 0.16 * Math.sin(hit.cu * Math.PI * 4);
      const dark = frac(wave) < 0.36;
      const body = smooth(0.03, 0.13, hit.edge);
      const g = grit(u, v);
      if (dark) {
        setRgb(px, black);
        mixTo(px, blackWarm, hit.id);
      } else {
        setRgb(px, white);
        mixTo(px, cream, hit.id * hit.id);
      }
      gain(px, 0.86 + 0.2 * g + 0.08 * hit.id2);
      gain(px, 0.9 + 0.2 * stain(u, v));
      mixTo(px, joint, 1 - body);
      px.h = body * (0.7 + 0.25 * hit.id2 + 0.08 * (g - 0.5)) + 0.1 * g;
      px.rough = 0.9 - 0.38 * body * (dark ? 1 : 0.8);
    };
  },
};

const CONCRETE: Recipe = {
  repeatMeters: 3,
  bumpM: 0.003,
  ao: 0.4,
  make() {
    const blot = fbm(3, 3, 5, 401);
    const fine = fbm(64, 64, 3, 402);
    const streak = fbm(28, 2, 3, 403);
    const pores = voronoi(56, 56, 404);
    const hit = newHit();
    const base = rgb(0xa9a69e);
    const dark = rgb(0x7d7b74);
    const warm = rgb(0xb5ab98);
    return (u, v, px) => {
      const b = blot(u, v);
      const f = fine(u, v);
      setRgb(px, base);
      mixTo(px, dark, smooth(0.35, 0.8, b) * 0.6);
      mixTo(px, warm, smooth(0.5, 0.2, b) * 0.4);
      gain(px, 0.92 + 0.16 * f);
      gain(px, 1 - 0.07 * smooth(0.55, 0.85, streak(u, v)));
      pores(u, v, hit);
      const radius = hit.id < 0.12 ? 0.06 + 0.16 * hit.id2 : 0;
      const pore = 1 - smooth(radius * 0.6, radius, hit.f1);
      px.h = 0.6 + 0.25 * (f - 0.5) + 0.2 * (b - 0.5) - 0.5 * pore;
      gain(px, 1 - 0.4 * pore);
      px.rough = 0.86 + 0.08 * f;
    };
  },
};

const PLASTER: Recipe = {
  repeatMeters: 3,
  bumpM: 0.004,
  ao: 0.3,
  make() {
    const stucco = fbm(40, 40, 4, 501, 0.6);
    const trowel = fbm(5, 7, 3, 502);
    const stain = fbm(3, 3, 4, 503);
    const streak = fbm(36, 2, 3, 504);
    const white = rgb(0xf1eee7);
    const grey = rgb(0xd8d3c8);
    return (u, v, px) => {
      const s = stucco(u, v);
      const t = trowel(u, v);
      setRgb(px, white);
      mixTo(px, grey, smooth(0.45, 0.85, stain(u, v)) * 0.45);
      gain(px, 0.95 + 0.07 * s);
      gain(px, 1 - 0.035 * smooth(0.55, 0.9, streak(u, v)));
      px.h = 0.5 + 0.55 * (s - 0.5) + 0.45 * (t - 0.5);
      px.rough = 0.88 + 0.08 * s;
    };
  },
};

const ROOF_TILE: Recipe = {
  repeatMeters: 2,
  bumpM: 0.09,
  ao: 1,
  make() {
    const cols = 8;
    const rows = 5;
    const grit = fbm(48, 48, 3, 601);
    const weather = fbm(4, 3, 4, 602);
    const streak = fbm(40, 3, 3, 603);
    const clay: readonly Rgb[] = [
      rgb(0x8f4a30),
      rgb(0xa9583a),
      rgb(0xb86a45),
      rgb(0xc47a52),
      rgb(0xcf9068),
    ];
    const soot = rgb(0x4c352b);
    const lichen = rgb(0xb7a585);
    return (u, v, px) => {
      const x = frac(u) * cols;
      const col = Math.floor(x);
      const fu = x - col;
      const y = frac(v) * rows;
      const row = Math.floor(y);
      const fv = y - row;
      const half = 0.35 + 0.05 * (1 - fv);
      const t = (fu - 0.5) / half;
      const cover = Math.abs(t) < 1;
      const r1 = cellRandom(col * 2 + (cover ? 1 : 0), row, 604);
      const r2 = cellRandom(col * 2 + (cover ? 1 : 0), row, 605);
      const g = grit(u, v);
      const lap = 1 - fv;
      let shade = 1;
      if (cover) {
        const arch = Math.sqrt(1 - t * t);
        px.h = 0.26 + 0.46 * arch + 0.24 * lap + 0.04 * (r1 - 0.5);
        shade = 0.84 + 0.16 * arch;
      } else {
        const side = fu < 0.5 ? fu / (0.5 - half) : (1 - fu) / (0.5 - half);
        const pan = 1 - Math.sqrt(clamp01(1 - side * side));
        px.h = 0.05 + 0.2 * pan + 0.12 * lap;
        shade = 0.6 + 0.22 * pan;
      }
      ramp(px, clay, 0.08 + 0.84 * r1 + 0.25 * (g - 0.5));
      const w = weather(u, v);
      mixTo(px, soot, smooth(0.5, 0.9, w) * 0.45);
      mixTo(px, lichen, r2 > 0.84 ? 0.4 * smooth(0.3, 0.7, g) : 0);
      gain(px, 1 - 0.1 * smooth(0.5, 0.9, streak(u, v)));
      gain(px, shade * (0.62 + 0.38 * smooth(1, 0.86, fv)));
      gain(px, 0.9 + 0.2 * g);
      px.rough = 0.8 + 0.14 * g;
    };
  },
};

const BASALT_ROCK: Recipe = {
  repeatMeters: 4,
  bumpM: 0.32,
  ao: 1,
  make() {
    const large = fbm(2, 2, 6, 701, 0.55);
    const crease = fbm(4, 4, 5, 702, 0.55);
    const strata = fbm(2, 11, 4, 710);
    const blocks = voronoi(4, 5, 703);
    const warp = fbm(5, 5, 4, 705);
    const crackMask = fbm(3, 3, 3, 704);
    const oxide = fbm(3, 3, 4, 706);
    const lichenCells = voronoi(26, 26, 707);
    const lichenMask = fbm(4, 4, 3, 708);
    const fine = fbm(64, 64, 3, 709, 0.6);
    const hit = newHit();
    const stops: readonly Rgb[] = [rgb(0x302e2d), rgb(0x4a4643), rgb(0x625d57), rgb(0x7f7971)];
    const rust = rgb(0x70503d);
    const moss = rgb(0x8a907c);
    const yellow = rgb(0xa99a55);
    return (u, v, px) => {
      const wu = u + 0.12 * (warp(u, v) - 0.5);
      const wv = v + 0.12 * (warp(v + 0.41, u + 0.23) - 0.5);
      blocks(wu, wv, hit);
      const fissure =
        (1 - smooth(0.0, 0.035, hit.edge)) * smooth(0.42, 0.6, crackMask(u, v));
      const facet = hit.id * 0.6 + (0.6 - hit.f1) * 0.5;
      const f = fine(u, v);
      const l = large(u, v);
      const ridge = 1 - Math.abs(2 * crease(wu, wv) - 1);
      const s = strata(wu, wv);
      px.h =
        0.34 * l + 0.2 * ridge * ridge + 0.2 * facet + 0.12 * s + 0.1 * f - 0.25 * fissure;
      ramp(px, stops, 0.1 + 0.45 * l + 0.2 * hit.id + 0.2 * ridge + 0.3 * (f - 0.5));
      mixTo(px, rust, smooth(0.5, 0.8, oxide(u, v)) * 0.5);
      gain(px, (1 - 0.6 * fissure) * (0.8 + 0.25 * ridge));
      lichenCells(u, v, hit);
      const spot = (1 - smooth(0.15, 0.4, hit.f1)) * smooth(0.55, 0.72, lichenMask(u, v));
      mixTo(px, hit.id > 0.88 ? yellow : moss, spot * (hit.id2 > 0.55 ? 0.5 : 0));
      px.rough = 0.92 - 0.1 * l + 0.06 * f;
    };
  },
};

const SOIL: Recipe = {
  repeatMeters: 2,
  bumpM: 0.03,
  ao: 0.8,
  make() {
    const clumps = voronoi(16, 16, 801);
    const crumbs = voronoi(41, 41, 806);
    const stones = voronoi(34, 34, 802);
    const moist = fbm(3, 3, 4, 803);
    const fine = fbm(56, 56, 3, 804, 0.6);
    const mid = fbm(9, 9, 4, 805);
    const warp = fbm(12, 12, 3, 807);
    const hit = newHit();
    const stops: readonly Rgb[] = [rgb(0x4d3324), rgb(0x694633), rgb(0x7e563c), rgb(0x94694a)];
    const pebble = rgb(0x8d8780);
    return (u, v, px) => {
      const wu = u + 0.03 * (warp(u, v) - 0.5);
      const wv = v + 0.03 * (warp(v + 0.2, u + 0.6) - 0.5);
      clumps(wu, wv, hit);
      const clump = (1 - smooth(0.1, 0.75, hit.f1)) * (0.4 + 0.6 * hit.id);
      crumbs(wu, wv, hit);
      const crumb = (1 - smooth(0.1, 0.6, hit.f1)) * hit.id;
      const f = fine(u, v);
      const m = mid(u, v);
      px.h = 0.3 * clump + 0.2 * crumb + 0.3 * m + 0.2 * f;
      ramp(px, stops, 0.15 + 0.3 * clump + 0.25 * crumb + 0.3 * f + 0.3 * (m - 0.5));
      gain(px, 0.9 + 0.14 * (1 - smooth(0.35, 0.75, moist(u, v))));
      stones(u, v, hit);
      const radius = hit.id < 0.07 ? 0.2 + 0.25 * hit.id2 : 0;
      const stone = 1 - smooth(radius * 0.7, radius, hit.f1);
      mixTo(px, pebble, stone * (0.5 + 0.4 * hit.id2));
      px.h += 0.3 * stone * Math.sqrt(clamp01(1 - hit.f1 / Math.max(radius, 1e-3)));
      px.rough = 0.95 - 0.2 * stone;
    };
  },
};

const GRASS: Recipe = {
  repeatMeters: 2,
  bumpM: 0.05,
  ao: 0.8,
  make() {
    const bladesA = lattice(96, 24, 901);
    const bladesB = lattice(24, 90, 902);
    const bladesC = lattice(84, 28, 903);
    const bladesD = lattice(26, 80, 908);
    const warp = fbm(9, 9, 4, 904);
    const tuft = fbm(7, 7, 4, 905);
    const dry = fbm(4, 4, 3, 906);
    const fine = fbm(128, 128, 2, 907);
    const stops: readonly Rgb[] = [
      rgb(0x33491c),
      rgb(0x476324),
      rgb(0x5c7a2d),
      rgb(0x748d38),
      rgb(0x90a24b),
    ];
    const straw = rgb(0x9c9450);
    const clover = rgb(0x2f5c26);
    return (u, v, px) => {
      const w = warp(u, v) - 0.5;
      const w2 = warp(v + 0.3, u + 0.7) - 0.5;
      const a = bladesA(u + v + 0.09 * w, v + 0.2 * w2);
      const b = bladesB(u + 0.2 * w2, v - u + 0.09 * w);
      const c = bladesC(u + 0.1 * w2, v + 0.22 * w);
      const d = bladesD(u + 0.22 * w, v + 0.1 * w2);
      const blade = 0.5 * Math.max(Math.max(a, b), Math.max(c, d)) + 0.125 * (a + b + c + d);
      const t = tuft(u, v);
      const f = fine(u, v);
      const lit = smooth(0.45, 0.9, blade);
      px.h = 0.5 * lit + 0.35 * t + 0.15 * f;
      ramp(px, stops, 0.12 + 0.5 * lit + 0.35 * (t - 0.5) + 0.2 * (f - 0.5) + 0.12);
      mixTo(px, straw, smooth(0.62, 0.85, dry(u, v)) * lit * 0.45);
      mixTo(px, clover, smooth(0.6, 0.8, t) * 0.25);
      px.rough = 0.92 - 0.08 * lit;
    };
  },
};

const FOREST_FLOOR: Recipe = {
  repeatMeters: 3,
  bumpM: 0.04,
  ao: 1,
  make() {
    const leavesA = voronoi(34, 26, 1001);
    const leavesB = voronoi(25, 36, 1002);
    const moss = fbm(3, 3, 5, 1003);
    const mossBump = fbm(48, 48, 3, 1004, 0.6);
    const fine = fbm(64, 64, 3, 1005);
    const twigs = lattice(4, 80, 1006);
    const twigMask = fbm(6, 6, 2, 1007);
    const warp = fbm(14, 14, 3, 1008);
    const a = newHit();
    const b = newHit();
    const litter: readonly Rgb[] = [
      rgb(0x45301f),
      rgb(0x5a3f28),
      rgb(0x6b4c2e),
      rgb(0x7c5c38),
      rgb(0x8d6e45),
    ];
    const humus = rgb(0x2a2018);
    const mossDark = rgb(0x2f4222);
    const mossLight = rgb(0x5d7733);
    const twig = rgb(0x4a3a2a);
    return (u, v, px) => {
      const w = warp(u, v) - 0.5;
      const w2 = warp(v + 0.37, u + 0.59) - 0.5;
      leavesA(u + 0.035 * w, v + 0.035 * w2, a);
      leavesB(u + 0.013 - 0.035 * w2, v + 0.031 + 0.035 * w, b);
      const ha = (1 - smooth(0.25, 0.62, a.f1)) * smooth(0, 0.1, a.edge) * (0.5 + 0.5 * a.id);
      const hb = (1 - smooth(0.25, 0.62, b.f1)) * smooth(0, 0.1, b.edge) * (0.5 + 0.5 * b.id);
      const top = ha >= hb ? a : b;
      const leaf = Math.max(ha, hb);
      const f = fine(u, v);
      px.h = 0.15 + 0.6 * leaf + 0.12 * f;
      ramp(px, litter, 0.1 + 0.8 * top.id2 + 0.25 * (f - 0.5));
      gain(px, 0.8 + 0.25 * leaf);
      mixTo(px, humus, (1 - smooth(0, 0.25, leaf)) * 0.9);
      const t = twigs(u + v + 0.1 * w, v + 0.08 * w2);
      const stick = smooth(0.9, 0.97, t) * smooth(0.55, 0.7, twigMask(u, v));
      mixTo(px, twig, stick);
      px.h += 0.25 * stick;
      const mb = mossBump(u, v);
      const m = smooth(0.52, 0.66, moss(u, v) + 0.16 * (mb - 0.5) - 0.1 * leaf);
      mixTo(px, mossDark, m * 0.9);
      mixTo(px, mossLight, m * smooth(0.4, 0.9, mb) * 0.7);
      px.h += m * (0.25 + 0.25 * mb - 0.5 * leaf);
      px.rough = 0.9 + 0.06 * f;
    };
  },
};

const SAND_DARK: Recipe = {
  repeatMeters: 2,
  bumpM: 0.01,
  ao: 0.4,
  make(size) {
    const grains = lattice(size / 2, size / 2, 1101);
    const sparkle = lattice(size / 2, size / 2, 1102);
    const drift = fbm(4, 4, 5, 1103);
    const warp = fbm(4, 4, 4, 1104);
    const wet = fbm(2, 3, 3, 1105);
    const base = rgb(0x6b645b);
    const dark = rgb(0x45413c);
    const light = rgb(0xa39a8c);
    return (u, v, px) => {
      const g = grains(u, v);
      const d = drift(u, v);
      const phase = v * 7 + 2.2 * (warp(u, v) - 0.5) + 0.6 * (d - 0.5);
      const ripple = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
      setRgb(px, base);
      mixTo(px, dark, smooth(0.4, 0.8, d) * 0.4);
      mixTo(px, dark, smooth(0.62, 0.8, g) * 0.45);
      mixTo(px, light, smooth(0.86, 0.95, sparkle(u + 0.13, v + 0.29)) * 0.7);
      gain(px, 0.96 + 0.06 * ripple);
      gain(px, 1 - 0.1 * smooth(0.5, 0.8, wet(u, v)));
      px.h = 0.3 * ripple + 0.4 * d + 0.3 * g;
      px.rough = 0.95 - 0.1 * smooth(0.5, 0.8, wet(u, v));
    };
  },
};

const PEBBLES: Recipe = {
  repeatMeters: 1.5,
  bumpM: 0.04,
  ao: 1,
  make() {
    const big = voronoi(10, 10, 1201, 0.75);
    const small = voronoi(24, 24, 1202, 0.8);
    const speckle = fbm(72, 72, 2, 1203);
    const warp = fbm(10, 10, 2, 1204);
    const a = newHit();
    const b = newHit();
    const greys: readonly Rgb[] = [
      rgb(0x3d3e41),
      rgb(0x55565a),
      rgb(0x6d6e70),
      rgb(0x87878a),
      rgb(0xa3a19c),
    ];
    const red = rgb(0x755545);
    const gap = rgb(0x262422);
    const dome = (hit: Hit, scale: number): number => {
      const round = 1 - smooth(0.3, 0.52, hit.f1);
      const mask = Math.min(round, smooth(0.01, 0.1, hit.edge));
      const cap = Math.sqrt(clamp01(1 - (hit.f1 * hit.f1) / 0.3));
      return mask * (0.45 + 0.55 * cap) * scale;
    };
    return (u, v, px) => {
      const wu = u + 0.012 * (warp(u, v) - 0.5);
      const wv = v + 0.012 * (warp(v + 0.3, u + 0.1) - 0.5);
      big(wu, wv, a);
      small(wu, wv, b);
      const domeA = a.id > 0.15 ? dome(a, 0.75 + 0.25 * a.id2) : 0;
      const domeB = dome(b, 0.34 + 0.16 * b.id2);
      const top = domeA >= domeB ? a : b;
      const height = Math.max(domeA, domeB);
      const s = speckle(u, v);
      ramp(px, greys, 0.05 + 0.9 * top.id + 0.2 * (s - 0.5));
      mixTo(px, red, top.id2 > 0.9 ? 0.6 : 0);
      gain(px, 0.78 + 0.3 * height);
      mixTo(px, gap, 1 - smooth(0.0, 0.14, height));
      px.h = height + 0.03 * s;
      px.rough = 0.92 - 0.4 * smooth(0.1, 0.5, height);
    };
  },
};

const WOOD: Recipe = {
  repeatMeters: 2,
  bumpM: 0.012,
  ao: 0.9,
  make() {
    const planks = 10;
    const grain = fbm(3, 90, 3, 1301, 0.6);
    const rings = fbm(2, 14, 3, 1302);
    const fine = fbm(8, 128, 2, 1303);
    const wear = fbm(4, 4, 3, 1304);
    const stops: readonly Rgb[] = [rgb(0x4a3523), rgb(0x6b4d32), rgb(0x86643f), rgb(0xa5835a)];
    const silver = rgb(0x8f8a80);
    const gapColour = rgb(0x1c1611);
    return (u, v, px) => {
      const y = frac(v) * planks;
      const plank = Math.floor(y);
      const fv = y - plank;
      const r1 = cellRandom(plank, 3, 1305);
      const r2 = cellRandom(plank, 5, 1306);
      const pu = u + r1;
      const ring = rings(pu, v);
      const g = grain(pu + 0.02 * ring, v + 0.012 * (ring - 0.5));
      const lines = 0.5 + 0.5 * Math.sin((fv * 7 + ring * 5 + r2 * 9) * Math.PI * 2);
      const f = fine(pu, v);
      const tone = 0.25 + 0.3 * r2 + 0.3 * (g - 0.5) + 0.22 * (lines - 0.5) + 0.2 * (f - 0.5);
      ramp(px, stops, tone + 0.25);
      mixTo(px, silver, smooth(0.45, 0.8, wear(u, v)) * 0.45);
      const gapV = smooth(0.0, 0.035, Math.min(fv, 1 - fv));
      const joint = Math.abs(frac(pu) - 0.5);
      const gapU = smooth(0.0, 0.004, joint);
      const solid = gapV * gapU;
      mixTo(px, gapColour, 1 - solid);
      px.h = solid * (0.7 + 0.1 * (r1 - 0.5) + 0.12 * (g - 0.5) + 0.1 * (lines - 0.5));
      px.rough = 0.72 + 0.16 * f;
    };
  },
};

const WATER_NORMAL: Recipe = {
  repeatMeters: 24,
  bumpM: 0.7,
  ao: 0,
  make() {
    const waves: readonly [number, number, number, number][] = [
      [2, 3, 0.3, 0.0],
      [-3, 4, 0.22, 1.3],
      [5, -2, 0.16, 2.1],
      [7, 6, 0.09, 0.7],
      [-9, 5, 0.07, 4.2],
      [11, -8, 0.05, 3.3],
      [-6, -13, 0.04, 5.1],
      [16, 9, 0.03, 1.9],
    ];
    const chop = fbm(10, 10, 5, 1401, 0.55);
    const warp = fbm(3, 3, 4, 1402);
    const deep = rgb(0x14506e);
    return (u, v, px) => {
      const wu = u + 0.09 * (warp(u, v) - 0.5);
      const wv = v + 0.09 * (warp(v + 0.43, u + 0.17) - 0.5);
      let h = 0;
      for (const [fx, fy, amplitude, phase] of waves) {
        const wave = 0.5 + 0.5 * Math.sin((fx * wu + fy * wv) * Math.PI * 2 + phase);
        h += amplitude * wave ** 1.6;
      }
      px.h = 0.6 * h + 0.4 * chop(wu, wv);
      setRgb(px, deep);
      px.rough = 0.08;
    };
  },
};

const RECIPES: Record<TextureName, Recipe> = {
  asphalt: ASPHALT,
  cobble_basalt: COBBLE_BASALT,
  calcada: CALCADA,
  concrete: CONCRETE,
  plaster: PLASTER,
  roof_tile: ROOF_TILE,
  basalt_rock: BASALT_ROCK,
  soil: SOIL,
  grass: GRASS,
  forest_floor: FOREST_FLOOR,
  sand_dark: SAND_DARK,
  pebbles: PEBBLES,
  wood: WOOD,
  water_normal: WATER_NORMAL,
};

/** Type guard for built-in texture names. */
export function isTextureName(value: unknown): value is TextureName {
  return typeof value === 'string' && value in RECIPES;
}

/** World size of one tile of a built-in texture, metres. */
export function textureRepeatMeters(name: TextureName): number {
  return RECIPES[name].repeatMeters;
}

/** Wrapping box blur of a square field, separable. */
function blurWrapped(source: Float32Array, size: number, radius: number): Float32Array {
  const temp = new Float32Array(source.length);
  const out = new Float32Array(source.length);
  const window = radius * 2 + 1;
  for (let y = 0; y < size; y += 1) {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += source[y * size + ((k + size) % size)];
    for (let x = 0; x < size; x += 1) {
      temp[y * size + x] = sum / window;
      sum += source[y * size + ((x + radius + 1) % size)];
      sum -= source[y * size + ((x - radius + size) % size)];
    }
  }
  for (let x = 0; x < size; x += 1) {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += temp[((k + size) % size) * size + x];
    for (let y = 0; y < size; y += 1) {
      out[y * size + x] = sum / window;
      sum += temp[((y + radius + 1) % size) * size + x];
      sum -= temp[((y - radius + size) % size) * size + x];
    }
  }
  return out;
}

/** Tangent space normal map (RGBA8) from a wrapping height field in metres. */
export function normalsFromHeight(
  height: Float32Array,
  size: number,
  texelM: number,
): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const up = ((y + 1) % size) * size;
    const down = ((y - 1 + size) % size) * size;
    const row = y * size;
    for (let x = 0; x < size; x += 1) {
      const right = (x + 1) % size;
      const left = (x - 1 + size) % size;
      const dx =
        height[up + right] +
        2 * height[row + right] +
        height[down + right] -
        height[up + left] -
        2 * height[row + left] -
        height[down + left];
      const dy =
        height[up + left] +
        2 * height[up + x] +
        height[up + right] -
        height[down + left] -
        2 * height[down + x] -
        height[down + right];
      const nx = -dx / (8 * texelM);
      const ny = -dy / (8 * texelM);
      const length = Math.hypot(nx, ny, 1);
      const o = (row + x) * 4;
      out[o] = Math.round((nx / length) * 127.5 + 127.5);
      out[o + 1] = Math.round((ny / length) * 127.5 + 127.5);
      out[o + 2] = Math.round((1 / length) * 127.5 + 127.5);
      out[o + 3] = 255;
    }
  }
  return out;
}

/** Generate the pixels of a built-in texture set; size must be a power of two >= 64. */
export function generateTexturePixels(name: TextureName, size: number): TexturePixels {
  if (!Number.isInteger(Math.log2(size)) || size < 64) {
    throw new Error(`Texture size must be a power of two >= 64, got ${size}`);
  }
  const recipe = RECIPES[name];
  const shade = recipe.make(size);
  const count = size * size;
  const height = new Float32Array(count);
  const albedo = new Uint8Array(count * 4);
  const orm = new Uint8Array(count * 4);
  const colour = new Float32Array(count * 3);
  const px: Px = { h: 0, r: 0, g: 0, b: 0, rough: 1 };
  for (let y = 0; y < size; y += 1) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      shade((x + 0.5) / size, v, px);
      height[i] = clamp01(px.h);
      colour[i * 3] = px.r;
      colour[i * 3 + 1] = px.g;
      colour[i * 3 + 2] = px.b;
      orm[i * 4 + 1] = Math.round(clamp01(px.rough) * 255);
      orm[i * 4 + 3] = 255;
    }
  }
  const blurred = blurWrapped(height, size, Math.max(2, size >> 6));
  for (let i = 0; i < count; i += 1) {
    const cavity = Math.max(0, blurred[i] - height[i]);
    const ao = clamp01(1 - recipe.ao * cavity * 3);
    const bake = 1 - (1 - ao) * 0.6;
    albedo[i * 4] = Math.round(clamp01(colour[i * 3] * bake) * 255);
    albedo[i * 4 + 1] = Math.round(clamp01(colour[i * 3 + 1] * bake) * 255);
    albedo[i * 4 + 2] = Math.round(clamp01(colour[i * 3 + 2] * bake) * 255);
    albedo[i * 4 + 3] = 255;
    orm[i * 4] = Math.round(ao * 255);
    height[i] *= recipe.bumpM;
  }
  const normal = normalsFromHeight(height, size, recipe.repeatMeters / size);
  return { size, repeatMeters: recipe.repeatMeters, albedo, normal, orm };
}
