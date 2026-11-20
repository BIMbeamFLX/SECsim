/**
 * Deterministic randomness and noise. Nothing here uses Math.random, so a world built from the
 * same data and seed names is identical on every load.
 */

/** Seeded random number generator. */
export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform float in [min, max). */
  range(min: number, max: number): number;
  /** Uniform integer in [0, n). */
  int(n: number): number;
  /** True with the given probability. */
  chance(probability: number): boolean;
  /** Random element of a non-empty list. */
  pick<T>(items: readonly T[]): T;
  /** Normally distributed float (Box-Muller). */
  gauss(mean?: number, deviation?: number): number;
  /** Independent generator derived from this one and a label. */
  fork(label: string | number): Rng;
}

/** Options of fbm2. */
export interface FbmOptions {
  /** Number of summed layers, default 4. */
  octaves?: number;
  /** Frequency factor between layers, default 2. */
  lacunarity?: number;
  /** Amplitude factor between layers, default 0.5. */
  gain?: number;
  seed?: number;
}

/** 32 bit integer mixer (lowbias32 by Chris Wellons). */
export function hashInt(value: number): number {
  let h = value >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** 32 bit FNV-1a hash of a string, for turning seed names into seeds. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  return hashInt(h);
}

/** Numeric seed from a number or a seed name. */
export function toSeed(seed: number | string): number {
  return typeof seed === 'number' ? hashInt(Math.floor(seed)) : hashString(seed);
}

/** Plain mulberry32 stream of floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Create a seeded generator from a number or a seed name. */
export function createRng(seed: number | string): Rng {
  const base = toSeed(seed);
  const next = mulberry32(base);
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (n) => Math.min(Math.floor(next() * n), Math.max(n - 1, 0)),
    chance: (probability) => next() < probability,
    pick: (items) => items[Math.min(Math.floor(next() * items.length), items.length - 1)],
    gauss: (mean = 0, deviation = 1) => {
      const u = Math.max(next(), 1e-12);
      const v = next();
      return mean + deviation * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    fork: (label) => createRng(hashInt(base ^ toSeed(label))),
  };
}

/** Hash of an integer lattice point to an unsigned 32 bit integer. */
export function hash2i(x: number, z: number, seed = 0): number {
  const a = Math.imul(x | 0, 0x27d4eb2d);
  const b = Math.imul(z | 0, 0x165667b1);
  return hashInt(a ^ hashInt(b ^ seed));
}

/** Hash of a lattice point (floored) to a float in [0, 1). Stable per world position. */
export function hash2(x: number, z: number, seed = 0): number {
  return hash2i(Math.floor(x), Math.floor(z), seed) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Value noise in [0, 1], C2 continuous, feature size 1. */
export function valueNoise2(x: number, z: number, seed = 0): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = fade(x - x0);
  const fz = fade(z - z0);
  const a = hash2i(x0, z0, seed);
  const b = hash2i(x0 + 1, z0, seed);
  const c = hash2i(x0, z0 + 1, seed);
  const d = hash2i(x0 + 1, z0 + 1, seed);
  const north = a + (b - a) * fx;
  const south = c + (d - c) * fx;
  return (north + (south - north) * fz) / 4294967296;
}

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const GRADIENTS = [1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 0, 1, 0, -1];

function corner(ix: number, iz: number, dx: number, dz: number, seed: number): number {
  const t = 0.5 - dx * dx - dz * dz;
  if (t <= 0) return 0;
  const g = (hash2i(ix, iz, seed) & 7) * 2;
  return t * t * t * t * (GRADIENTS[g] * dx + GRADIENTS[g + 1] * dz);
}

/** Simplex noise in [-1, 1], feature size about 1. */
export function simplex2(x: number, z: number, seed = 0): number {
  const s = (x + z) * F2;
  const i = Math.floor(x + s);
  const j = Math.floor(z + s);
  const t = (i + j) * G2;
  const x0 = x - (i - t);
  const z0 = z - (j - t);
  const i1 = x0 > z0 ? 1 : 0;
  const j1 = 1 - i1;
  const n =
    corner(i, j, x0, z0, seed) +
    corner(i + i1, j + j1, x0 - i1 + G2, z0 - j1 + G2, seed) +
    corner(i + 1, j + 1, x0 - 1 + 2 * G2, z0 - 1 + 2 * G2, seed);
  return Math.max(-1, Math.min(1, 70 * n));
}

/** Fractal value noise in [0, 1]: octaves of valueNoise2, normalised by total amplitude. */
export function fbm2(x: number, z: number, options: FbmOptions = {}): number {
  const { octaves = 4, lacunarity = 2, gain = 0.5, seed = 0 } = options;
  let amplitude = 1;
  let frequency = 1;
  let sum = 0;
  let total = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += amplitude * valueNoise2(x * frequency, z * frequency, seed + octave * 1013);
    total += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }
  return total > 0 ? sum / total : 0;
}

/** Ridged fractal noise in [0, 1] from simplex2: sharp crests, good for rock and waves. */
export function ridged2(x: number, z: number, options: FbmOptions = {}): number {
  const { octaves = 4, lacunarity = 2, gain = 0.5, seed = 0 } = options;
  let amplitude = 1;
  let frequency = 1;
  let sum = 0;
  let total = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    const n = 1 - Math.abs(simplex2(x * frequency, z * frequency, seed + octave * 1013));
    sum += amplitude * n * n;
    total += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }
  return total > 0 ? sum / total : 0;
}
