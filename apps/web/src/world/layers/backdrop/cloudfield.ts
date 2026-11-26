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
  /** Spacing of the puff lattice, metres; default LATTICE_M. */
  latticeM?: number;
  /** Scale of the puff width, default 1; the compact island takes smaller puffs. */
  sizeScale?: number;
}

/** Floats per puff in the array returned by placePuffs. */
export const PUFF_STRIDE = 8;
/** Offsets inside one puff record. */
export const PUFF = { x: 0, y: 1, z: 2, width: 3, height: 4, variant: 5, phase: 6, alpha: 7 };
/** Number of sprite variants; a puff's variant is 0..PUFF_VARIANTS - 1, plus 0.5 if mirrored. */
export const PUFF_VARIANTS = 4;

const FIELD_SCALE_M = 7000;
/**
 * A second noise of this scale tears the bank into separate banks of a kilometre or two, so
 * neither the deck on the north side nor the spill belt lies as one even blanket.
 */
const TEAR = { scaleM: 1700, amount: 1.4, centre: 0.58, leeCalm: 0.8 } as const;
const UPLIFT_REACH_M = 1500;
const LATTICE_M = 520;
/**
 * Room between the ground and the top of the bank (as puff height, metres) under which no
 * puff is placed, and from which one has its full opacity. A puff squeezed into less shows
 * only a sliver above the slope it fades against: a small smooth lens, a saucer from above.
 */
export const PUFF_ROOM_M = { none: 300, full: 560 } as const;
/**
 * No puffs closer to the bay than this, metres. The near fade of the sprites (clouds.ts)
 * already hides them at close range, so the belt may come down to the slopes above the town.
 */
export const BAY_CLEARANCE_M = 250;
/**
 * Orographic shape of the bank (Madeira's cloud belt): the ground is compared with the mean
 * of a ring around it. Crests and passes stand above that mean and the cloud tears open over
 * them, so a pass road reads; hollows and valleys lie below it and hold the cloud. Slopes
 * that face north catch the trade wind and stay denser than the lee side.
 */
export const OROGRAPHY = {
  /** Radius of the comparison ring, metres. */
  ringM: 700,
  /** Height above the ring mean over which a crest thins out, metres. */
  crestM: { start: 25, end: 200 },
  /** Cover taken away on a full crest. */
  crestThin: 0.42,
  /** Depth below the ring mean over which a hollow fills up, metres. */
  hollowM: { start: 20, end: 220 },
  /** Cover added in a full hollow. */
  hollowFill: 0.24,
  /** Half span of the slope estimate, metres. */
  slopeM: 250,
  /** Gradient (rise per metre towards the south) of a fully north-facing slope. */
  northGrade: 0.35,
  /** Cover added on a fully north-facing slope. */
  northFill: 0.12,
  /**
   * Cover added on a fully south-facing slope inside the spill band: in the afternoon the
   * trade-wind cloud spills over the crest and hangs on the lee slopes above Funchal, so the
   * belt also stands in front of the massif seen from the bay.
   */
  leeFill: 0.25,
  /** Heights above the cloud base over which the spill belt builds up and thins out, metres. */
  spillM: { rise: [0, 250], fall: [600, 800] },
} as const;
const RING = Array.from({ length: 8 }, (_, i) => [
  Math.cos((i * Math.PI) / 4),
  Math.sin((i * Math.PI) / 4),
]);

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

/**
 * Terrain term of the cover at (x, z): negative over crests and passes, positive in hollows
 * and on slopes that face north. Added to the noise before the cover threshold.
 */
export function orographicCover(grid: BackdropGrid, x: number, z: number): number {
  const o = OROGRAPHY;
  let ring = 0;
  for (const [dx, dz] of RING) ring += rawHeight(grid, x + dx * o.ringM, z + dz * o.ringM);
  const relief = rawHeight(grid, x, z) - ring / RING.length;
  const crest = smoothstep(o.crestM.start, o.crestM.end, relief);
  const hollow = smoothstep(o.hollowM.start, o.hollowM.end, -relief);
  const grade =
    (rawHeight(grid, x, z + o.slopeM) - rawHeight(grid, x, z - o.slopeM)) / (2 * o.slopeM);
  const north = Math.min(Math.max(grade / o.northGrade, 0), 1);
  return hollow * o.hollowFill + north * o.northFill - crest * o.crestThin;
}

/**
 * Spill belt at (x, z): positive on slopes that face south (the lee of the trade wind) at
 * heights between the base and the top of the bank, 0 elsewhere.
 */
export function leeCover(grid: BackdropGrid, x: number, z: number, baseM: number): number {
  const o = OROGRAPHY;
  const ground = rawHeight(grid, x, z);
  const share =
    smoothstep(baseM + o.spillM.rise[0], baseM + o.spillM.rise[1], ground) *
    (1 - smoothstep(baseM + o.spillM.fall[0], baseM + o.spillM.fall[1], ground));
  if (share <= 0) return 0;
  const grade =
    (rawHeight(grid, x, z + o.slopeM) - rawHeight(grid, x, z - o.slopeM)) / (2 * o.slopeM);
  return Math.min(Math.max(-grade / o.northGrade, 0), 1) * share * o.leeFill;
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
  const lee = leeCover(grid, x, z, params.baseM);
  const terrain = orographicCover(grid, x, z) + lee;
  // The spill belt on the lee slopes hangs steadier than the torn deck on the windward side.
  const tear =
    (fbm2(x / TEAR.scaleM, z / TEAR.scaleM, { octaves: 3, seed: params.seed + 7 }) - TEAR.centre) *
    TEAR.amount * (1 - TEAR.leeCalm * (lee / OROGRAPHY.leeFill));
  return smoothstep(threshold - 0.1, threshold + 0.12, noise + uplift * 0.9 + terrain + tear);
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
  const lattice = params.latticeM ?? LATTICE_M;
  const maxX = grid.x0 + (grid.cols - 1) * grid.cellM;
  const maxZ = grid.z0 + (grid.rows - 1) * grid.cellM;
  for (let lz = grid.z0; lz < maxZ; lz += lattice) {
    for (let lx = grid.x0; lx < maxX; lx += lattice) {
      const x = lx + rng.range(0, lattice);
      const z = lz + rng.range(0, lattice);
      const keep = rng.next();
      const width = rng.range(1100, 2400) * (params.sizeScale ?? 1);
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
      // High on a slope the puff shrinks to fit between the ground and the top of the bank,
      // so it is neither sunk into the slope nor sticking out above the belt.
      const room = (params.topM - ground) / 0.55;
      if (room < PUFF_ROOM_M.none) continue;
      const h = Math.min(width * (0.75 + 0.5 * cover) * aspect, room);
      const w = h / aspect;
      // The rounded top of a puff reaches about 0.35 h above its centre: keep it near the top.
      // The base of the bank is ragged: each puff sits a little higher or lower (drawn from
      // its phase, so the random sequence and with it the placement stay as before).
      const lift = ((phase * 7.13) % 1) * 0.4 - 0.18;
      const low = Math.max(ground + h * 0.2, params.baseM + h * (0.3 + lift));
      const y = Math.max(Math.min(low, params.topM - h * 0.3), ground + h * 0.25);
      const fit = smoothstep(PUFF_ROOM_M.none, PUFF_ROOM_M.full, room);
      puffs.push(x, y, z, w, h, variant, phase, alpha * (0.6 + 0.4 * band) * fit);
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
