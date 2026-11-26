/**
 * Peak coverage for the stage 2 overlay ("what does this peak buy me"): a radial max-angle
 * viewshed over the ground of sight.ts. Pure, tested on synthetic grids and, ray by ray,
 * against felix-bot's independent Python reference (tests/mesh-coverage-reference.test.ts).
 *
 * The sweep and the declared optimism are felix-bot's (PR #2 viewshed.py, PR #4 shadow.ts
 * coverage() and rayProfile()). Built on our earth and our rules:
 *
 * - the share counts land only, in the numerator and the denominator (sea never counts);
 * - the observer stands at ground + mast and the target at ground + target height;
 * - water is ground for radio, as in sight.ts, and the earth drop is curvatureDropM of sight.ts.
 *
 * What this answers is "seen": pure geometry, no Fresnel clearance. Whether two nodes hold a
 * string is a different state (SightState of sight.ts, with 60 % of the first zone clear) and is
 * never read off this mask.
 */
import { REALISM, type Realism, RULES } from './rules.data';
import { curvatureDropM, type SightWorld } from './sight';

/** Land is ground this much above the water surface, metres. */
const LAND_ABOVE_M = 0.1;

/** A height grid, row-major, x east and z south; heights may be seabed under the sea. */
export interface CoverageGrid {
  heights: Float32Array;
  cols: number;
  rows: number;
  x0: number;
  z0: number;
  cell: number;
  seaLevelM: number;
}

/** Where the antenna stands and how high it sits above the ground there. */
export interface Observer {
  x: number;
  z: number;
  mastM: number;
}

/** Options of a sweep; the defaults come from the data file. */
export interface CoverageOptions {
  /** Height above ground of what should hear the antenna, metres. */
  targetM?: number;
  maxRangeM?: number;
  azimuths?: number;
  /** Ray step, metres; default half a cell. felix-bot's reference steps one cell. */
  stepM?: number;
  earthK?: number;
  /** Optimism of the overlay: viewer bonus and graze tolerance. Default: the data file preset. */
  realism?: Realism;
}

/** What a sweep found. */
export interface Coverage {
  /** Share of the land within maxRangeM that sees the antenna, 0..1. */
  share: number;
  seenLandM2: number;
  landM2: number;
  /** 1 for a land cell that sees the antenna, row-major like the grid. */
  seen: Uint8Array;
  /** The preset the share was computed under; every number carries it. */
  realism: Realism['id'];
}

/** Sample a world's ground into a grid (for a worker, or for tests). */
export function gridFrom(
  world: SightWorld,
  x0: number,
  z0: number,
  cols: number,
  rows: number,
  cell: number,
): CoverageGrid {
  const heights = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) heights[r * cols + c] = world.groundAt(x0 + c * cell, z0 + r * cell);
  }
  return { heights, cols, rows, x0, z0, cell, seaLevelM: world.seaLevelM ?? 0 };
}

/** Raw height of the grid at (x, z), bilinear; NaN outside. */
export function rawAt(grid: CoverageGrid, x: number, z: number): number {
  const fc = (x - grid.x0) / grid.cell;
  const fr = (z - grid.z0) / grid.cell;
  if (fc < 0 || fr < 0 || fc > grid.cols - 1 || fr > grid.rows - 1) return Number.NaN;
  if (grid.cols < 2 || grid.rows < 2) return grid.heights[Math.round(fr) * grid.cols + Math.round(fc)];
  const c = Math.min(Math.floor(fc), grid.cols - 2);
  const r = Math.min(Math.floor(fr), grid.rows - 2);
  const tc = fc - c;
  const tr = fr - r;
  const h = grid.heights;
  const at = (rr: number, cc: number): number => h[rr * grid.cols + cc];
  const top = at(r, c) * (1 - tc) + at(r, c + 1) * tc;
  const bottom = at(r + 1, c) * (1 - tc) + at(r + 1, c + 1) * tc;
  return top * (1 - tr) + bottom * tr;
}

/** Radial max-angle sweep from one antenna. */
export function coverage(grid: CoverageGrid, from: Observer, options: CoverageOptions = {}): Coverage {
  const realism = options.realism ?? REALISM[RULES['realism.preset'].value];
  const targetM = options.targetM ?? RULES['mount.handM'].value;
  const earthK = options.earthK ?? RULES['sight.earthK'].value;
  const maxRangeM = options.maxRangeM ?? Math.hypot(grid.cols, grid.rows) * grid.cell;
  const step = options.stepM ?? grid.cell * 0.5;
  // Sub-cell spacing out to the far edge, so the mask is filled, not streaked.
  const azimuths = options.azimuths ?? Math.max(360, Math.ceil((2 * Math.PI * maxRangeM) / step));
  const sea = grid.seaLevelM;
  const graze = realism.grazeToleranceRad;
  const ground = (x: number, z: number): number => Math.max(rawAt(grid, x, z), sea);
  const eye = ground(from.x, from.z) + from.mastM + realism.viewerBonusM;
  const seen = new Uint8Array(grid.cols * grid.rows);
  const own = Math.round((from.z - grid.z0) / grid.cell) * grid.cols + Math.round((from.x - grid.x0) / grid.cell);
  if (own >= 0 && own < seen.length) seen[own] = 1;

  for (let a = 0; a < azimuths; a += 1) {
    const az = (a / azimuths) * Math.PI * 2;
    const dx = Math.sin(az);
    const dz = -Math.cos(az);
    let maxAngle = -Infinity;
    for (let d = step; d <= maxRangeM + 1e-6; d += step) {
      const x = from.x + dx * d;
      const z = from.z + dz * d;
      const raw = rawAt(grid, x, z);
      if (Number.isNaN(raw)) break;
      const g = Math.max(raw, sea);
      const drop = curvatureDropM(d, earthK);
      const toTarget = (g + targetM - drop - eye) / d;
      // In play a ray that grazes within the tolerance still counts; honest forgives nothing.
      if (toTarget >= maxAngle - graze && raw > sea + LAND_ABOVE_M) {
        const c = Math.round((x - grid.x0) / grid.cell);
        const r = Math.round((z - grid.z0) / grid.cell);
        seen[r * grid.cols + c] = 1;
      }
      maxAngle = Math.max(maxAngle, (g - drop - eye) / d);
    }
  }

  let land = 0;
  let hit = 0;
  for (let r = 0; r < grid.rows; r += 1) {
    for (let c = 0; c < grid.cols; c += 1) {
      const i = r * grid.cols + c;
      const x = grid.x0 + c * grid.cell;
      const z = grid.z0 + r * grid.cell;
      if (grid.heights[i] <= sea + LAND_ABOVE_M || Math.hypot(x - from.x, z - from.z) > maxRangeM) {
        seen[i] = 0;
        continue;
      }
      land += 1;
      hit += seen[i];
    }
  }
  const cellM2 = grid.cell * grid.cell;
  return {
    share: land > 0 ? hit / land : 0,
    seenLandM2: hit * cellM2,
    landM2: land * cellM2,
    seen,
    realism: realism.id,
  };
}

/**
 * The maximum ground elevation angle along one azimuth, radians, and the cell where it was
 * reached. Strict geometry with nearest-cell sampling, one cell per step: the form of felix-bot's
 * Python reference, so a test can compare single rays and not only the aggregate share.
 */
export function rayProfile(
  grid: CoverageGrid,
  from: Observer,
  azimuthRad: number,
  maxRangeM: number,
  earthK: number = RULES['sight.earthK'].value,
): { angle: number; distanceM: number; row: number; col: number } {
  const dx = Math.sin(azimuthRad);
  const dz = -Math.cos(azimuthRad);
  const steps = Math.floor(maxRangeM / grid.cell);
  const eye = Math.max(rawAt(grid, from.x, from.z), grid.seaLevelM) + from.mastM;
  let best = { angle: -Infinity, distanceM: 0, row: -1, col: -1 };
  for (let s = 1; s <= steps; s += 1) {
    const d = s * grid.cell;
    const row = Math.round((from.z + dz * d - grid.z0) / grid.cell);
    const col = Math.round((from.x + dx * d - grid.x0) / grid.cell);
    // Past the edge there is no map: the ray ends, it does not see the sea.
    if (row < 0 || col < 0 || row >= grid.rows || col >= grid.cols) break;
    const angle = (grid.heights[row * grid.cols + col] - curvatureDropM(d, earthK) - eye) / d;
    if (angle > best.angle) best = { angle, distanceM: d, row, col };
  }
  return best;
}
