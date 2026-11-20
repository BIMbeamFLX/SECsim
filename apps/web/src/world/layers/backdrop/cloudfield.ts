/**
 * Where the cloud bank sits: a deterministic cover field over the island and the soft puffs
 * placed in it. Typical for Madeira: cloud hangs on the slopes between roughly 900 and 1400 m,
 * thicker where the trade wind is pushed uphill, and the summits stand clear above it.
 */
import { fbm2, type Rng } from '../../../util/random';
import type { BackdropGrid } from './format';
import { distanceToBay, smoothstep, type Bay } from './surface';

/** Shape of the cloud bank. */
export interface CloudParams {
  /** Height of the cloud base above sea level, metres. */
  baseM: number;
  /** Height of the cloud top, metres. */
  topM: number;
  /** Sky fraction covered by clouds, 0..1 (weather.cloudCover). */
  cover: number;
  /** Unit vector the wind blows towards (x east, z south). */
  wind: { x: number; z: number };
  /** Seed of the cover noise. */
  seed: number;
}

/** Floats per puff in the array returned by placePuffs. */
export const PUFF_STRIDE = 8;
/** Offsets inside one puff record. */
export const PUFF = { x: 0, y: 1, z: 2, width: 3, height: 4, variant: 5, phase: 6, alpha: 7 };
/** Number of sprite variants; a puff's variant is 0..PUFF_VARIANTS - 1, plus 0.5 if mirrored. */
export const PUFF_VARIANTS = 4;

const FIELD_SCALE_M = 7000;
const UPLIFT_REACH_M = 1500;
const LATTICE_M = 520;
/** No puffs closer to the bay than this, metres: sprites do not hold up at close range. */
const BAY_CLEARANCE_M = 900;

/** Raw backdrop height at (x, z), bilinear, clamped to the raster. */
export function rawHeight(grid: BackdropGrid, x: number, z: number): number {
  const u = Math.min(Math.max((x - grid.x0) / grid.cellM, 0), grid.cols - 1);
  const v = Math.min(Math.max((z - grid.z0) / grid.cellM, 0), grid.rows - 1);
  const col = Math.min(Math.floor(u), grid.cols - 2);
  const row = Math.min(Math.floor(v), grid.rows - 2);
  const fx = u - col;
  const fz = v - row;
  const h = grid.heights;
  const base = row * grid.cols + col;
  const north = h[base] * (1 - fx) + h[base + 1] * fx;
  const south = h[base + grid.cols] * (1 - fx) + h[base + grid.cols + 1] * fx;
  return north * (1 - fz) + south * fz;
}

/** Cloud cover in 0..1 at (x, z), before the height band is applied. */
export function cloudCover(grid: BackdropGrid, x: number, z: number, params: CloudParams): number {
  if (params.cover <= 0) return 0;
  const noise = fbm2(x / FIELD_SCALE_M, z / FIELD_SCALE_M, { octaves: 4, seed: params.seed });
  const reachX = params.wind.x * UPLIFT_REACH_M;
  const reachZ = params.wind.z * UPLIFT_REACH_M;
  const ahead = rawHeight(grid, x + reachX, z + reachZ);
  const behind = rawHeight(grid, x - reachX, z - reachZ);
  const uplift = Math.min(Math.max((ahead - behind) / (2 * UPLIFT_REACH_M), -0.15), 0.25);
  const threshold = 0.62 - 0.45 * params.cover;
  return smoothstep(threshold - 0.1, threshold + 0.12, noise + uplift * 0.9);
}

/** Share of the cloud bank at a ground height: 0 below the base and above the top. */
export function cloudBand(heightM: number, params: CloudParams): number {
  const rise = smoothstep(params.baseM - 200, params.baseM + 80, heightM);
  const fall = 1 - smoothstep(params.topM, params.topM + 160, heightM);
  return rise * fall;
}

/**
 * Place the puffs of the cloud bank. Returns PUFF_STRIDE floats per puff (see PUFF), at most
 * maxPuffs of them, in a fixed order for a given seed.
 */
export function placePuffs(
  grid: BackdropGrid,
  bay: Bay | null,
  params: CloudParams,
  rng: Rng,
  maxPuffs: number,
): Float32Array {
  const puffs: number[] = [];
  const maxX = grid.x0 + (grid.cols - 1) * grid.cellM;
  const maxZ = grid.z0 + (grid.rows - 1) * grid.cellM;
  for (let lz = grid.z0; lz < maxZ; lz += LATTICE_M) {
    for (let lx = grid.x0; lx < maxX; lx += LATTICE_M) {
      const x = lx + rng.range(0, LATTICE_M);
      const z = lz + rng.range(0, LATTICE_M);
      const keep = rng.next();
      const width = rng.range(1100, 2400);
      const aspect = rng.range(0.38, 0.56);
      const variant = rng.int(PUFF_VARIANTS) + (rng.chance(0.5) ? 0.5 : 0);
      const phase = rng.range(0, Math.PI * 2);
      const alpha = rng.range(0.5, 0.85);
      const ground = rawHeight(grid, x, z);
      if (ground <= grid.seaLevel) continue;
      const band = cloudBand(ground, params);
      if (band <= 0.02) continue;
      if (bay && distanceToBay(bay, x, z) < BAY_CLEARANCE_M) continue;
      const cover = cloudCover(grid, x, z, params);
      if (keep > cover * band) continue;
      const w = width * (0.75 + 0.5 * cover);
      const h = w * aspect;
      const y = Math.min(Math.max(ground + h * 0.2, params.baseM + h * 0.35), params.topM + 120);
      puffs.push(x, y, z, w, h, variant, phase, alpha * (0.6 + 0.4 * band));
    }
  }
  const count = puffs.length / PUFF_STRIDE;
  if (count <= maxPuffs) return new Float32Array(puffs);
  const thinned = new Float32Array(maxPuffs * PUFF_STRIDE);
  for (let i = 0; i < maxPuffs; i += 1) {
    const source = Math.floor((i * count) / maxPuffs) * PUFF_STRIDE;
    thinned.set(puffs.slice(source, source + PUFF_STRIDE), i * PUFF_STRIDE);
  }
  return thinned;
}
