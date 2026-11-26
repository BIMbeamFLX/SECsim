/**
 * Ray-projected coverage with occlusion: the mesh model, and how optimistic it is allowed to be.
 *
 * The idea is the one already used for light in buildings. A mast at a height sees a direction if
 * nothing between it and the target is high enough to block the line. That is a shadow test, and it
 * runs the same way for terrain and for buildings: build an occluder heightfield, cast rays, keep
 * the maximum apparent elevation angle per direction.
 *
 * Two differences from shadow-mapping a room, and both matter:
 *
 * - **The earth curves.** At the distances this game cares about (100-1000 km) the curvature term
 *   d²/2kR is tens of kilometres, so a target behind the horizon is invisible no matter how tall it
 *   is. `curvatureDropM()` is not an optimisation, it is the dominant effect past ~50 km.
 * - **The air refracts.** Hence k = 4/3 rather than 1. This is why the classic 4.12·√h rule works
 *   and why it appears in both the balloon programme and this game.
 *
 * And the part that makes it a game rather than a physics exercise: **optimism is a declared
 * parameter**, not a hidden fudge. `optimism` loosens the occlusion test by a stated margin, every
 * result carries the setting it was computed under, and a cheat code can set it to zero so the same
 * code becomes a genuine simulation. See `docs/BALLOON-FRAMES.md`.
 *
 * Pure: no three.js, no DOM. Tested in node.
 */

import { radioHorizonM } from './flight';

/** Effective earth radius factor for radio refraction. 4/3 is the standard model. */
export const EARTH_K = 4 / 3;
/** Mean earth radius, metres. */
export const EARTH_R_M = 6371000;

/**
 * How far the earth's surface drops below a straight line at a given range, metres.
 *
 * This is the term that kills long links: at 100 km it is 590 m, at 600 km it is 21 km, which is
 * more than a balloon's float altitude. A target beyond the horizon is invisible even from a
 * perfect mast, so no amount of antenna gain recovers it.
 */
export function curvatureDropM(rangeM: number, k = EARTH_K): number {
  return (rangeM * rangeM) / (2 * k * EARTH_R_M);
}

/**
 * How much a link is allowed to be flattered.
 *
 * The brief is explicit that the game should be fun and still feel realistic. Fun and honest
 * conflict exactly here, so the conflict is made visible instead of resolved silently.
 *
 * **Calibrated against a real viewshed, not guessed.** Measured on a crop of the island's DEM
 * (Pico do Arieiro, 192×192 cells at 62.2 m, 12 km reach), coverage against viewer bonus:
 *
 * | bonus | coverage |
 * |---|---|
 * | 0 m (honest) | 2.91 % |
 * | 4 m | 5.58 % |
 * | 8 m | 9.46 % |
 * | 30 m | 16.45 % |
 *
 * The curve is steep on a ridge, because on a ridge every metre changes which spine you can see
 * over. That is the whole reason this had to be measured: a 30 m bonus — the number that *feels*
 * like a small fudge — nearly sextuples the answer. Adding graze forgiveness on top takes 8 m to
 * 13.76 %.
 *
 * So play mode is **4 m**, and the honest mode is 0. Play mode roughly means "the map's tree line is
 * lower than reality and the mast is a little taller", which is the largest fudge that still leaves
 * the same ridges blocking the same valleys.
 *
 * - `optimistic` (play, 4 m): grazes forgiven, small stated lift.
 * - `honest` (0 m): strict occlusion, no bonus, no grazes. What the cheat codes select, and the mode
 *   to use when you actually want to know where to put a mast.
 *
 * The field is a margin in metres rather than a multiplier, so it is auditable: you can argue with
 * 4 m, but not with 1.35×.
 */
export interface Optimism {
  /** Extra height granted to the viewing end, metres. 0 = strict geometry. */
  viewerBonusM: number;
  /** Whether a ray that grazes an obstacle is treated as clear. */
  fresnelForgiving: boolean;
  /**
   * How far a grazing obstacle may rise above the sight line and still be forgiven, radians.
   *
   * Explicit rather than folded into `fresnelForgiving` so the cheat can assert it is exactly zero:
   * "nothing is forgiven" is a number, not a boolean intention. 0 in honest mode.
   */
  grazeToleranceRad: number;
  /** Name for the HUD and the debug overlay. */
  label: string;
}

/**
 * The default for play: calibrated against a real viewshed rather than picked to feel good. 4 m is
 * the largest bonus that keeps the same ridges blocking the same valleys.
 */
export const OPTIMISM_PLAY: Optimism = {
  viewerBonusM: 4,
  fresnelForgiving: true,
  grazeToleranceRad: 0.004,
  label: 'optimistic',
};

/** Zero optimism: the same code, run as a simulation. */
export const OPTIMISM_HONEST: Optimism = {
  viewerBonusM: 0,
  fresnelForgiving: false,
  grazeToleranceRad: 0,
  label: 'honest',
};

/**
 * The cheat codes that switch optimism off.
 *
 * Named as the game's own joke about itself rather than as a debug menu, because a cheat code is
 * more likely to be found and used than a settings toggle, and the whole point is that the honest
 * mode gets used. Each maps to an `Optimism`, so the cheat cannot invent behaviour the engine does
 * not already have.
 */
export const CHEATS: Readonly<Record<string, Optimism>> = {
  'straight-lines': OPTIMISM_HONEST,
  'no-fudge': OPTIMISM_HONEST,
  'show-me-the-truth': OPTIMISM_HONEST,
  'cypherpunk-mode': OPTIMISM_HONEST,
  // And the other direction, for testing the optimistic path on purpose.
  'dream-bigger': {
    viewerBonusM: 120,
    fresnelForgiving: true,
    grazeToleranceRad: 0.02,
    label: 'very optimistic',
  },
};

/** Resolve a typed cheat string, or null. Case and spaces are forgiven; hyphens are not required. */
export function resolveCheat(input: string): Optimism | null {
  const key = input.trim().toLowerCase().replace(/\s+/g, '-');
  return CHEATS[key] ?? null;
}

/**
 * An occluder field: heights on a regular grid in metres, node-registered.
 *
 * Terrain and buildings both fit this shape. Buildings are cheaper as a raster of rooftop heights
 * than as geometry, because a shadow ray only needs "is anything here taller than the line", and a
 * city block is one number at the resolution that matters (25 m cells, the bake's own).
 */
export interface Occluder {
  /** Row-major heights in metres above sea level. */
  heights: Float32Array;
  cols: number;
  rows: number;
  /** World position of node (0, 0), metres. x east, z south, as the bake uses. */
  x0: number;
  z0: number;
  /** Node spacing, metres. */
  cell: number;
  /** Lowest height that counts as ground rather than sea. */
  seaLevelM: number;
}

/** A mast, a boat, or a balloon: a viewpoint with a height. */
export interface Viewpoint {
  x: number;
  z: number;
  /** Height above sea level, metres. */
  heightM: number;
}

/** Height at a world position, bilinearly. Outside the grid returns sea level. */
export function heightAt(field: Occluder, x: number, z: number): number {
  const fc = (x - field.x0) / field.cell;
  const fr = (z - field.z0) / field.cell;
  if (fc < 0 || fr < 0 || fc > field.cols - 1 || fr > field.rows - 1) return field.seaLevelM;
  const c0 = Math.min(field.cols - 2, Math.floor(fc));
  const r0 = Math.min(field.rows - 2, Math.floor(fr));
  const tc = fc - c0;
  const tr = fr - r0;
  const i = r0 * field.cols + c0;
  const h00 = field.heights[i]!;
  const h10 = field.heights[i + 1]!;
  const h01 = field.heights[i + field.cols]!;
  const h11 = field.heights[i + field.cols + 1]!;
  return (
    h00 * (1 - tc) * (1 - tr) + h10 * tc * (1 - tr) + h01 * (1 - tc) * tr + h11 * tc * tr
  );
}

/** Whether one point is visible from another, over the field and the curve of the earth. */
export function visible(
  field: Occluder,
  from: Viewpoint,
  to: Viewpoint,
  optimism: Optimism = OPTIMISM_PLAY,
): boolean {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const range = Math.hypot(dx, dz);
  if (range < 1) return true;

  const hFrom = from.heightM + optimism.viewerBonusM;
  const hTo = to.heightM;

  // Past the radio horizon the target is under the bulge of the earth. This check is exact and
  // cheap, and it is what makes long links honest rather than a matter of gain.
  const horizon = radioHorizonM(hFrom) + radioHorizonM(Math.max(0, hTo));
  if (range > horizon) return false;

  // Walk the path. Step at half a cell so a ridge cannot be stepped over.
  const steps = Math.max(2, Math.ceil(range / (field.cell * 0.5)));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const x = from.x + dx * t;
    const z = from.z + dz * t;
    // Straight line in height, less the earth's bulge at this fraction of the range.
    const line = hFrom + (hTo - hFrom) * t;
    // The earth rises into a straight chord by d1*d2 / (2kR) at this point, so the line is lowered.
    const bulge = (range * t * (range * (1 - t))) / (2 * EARTH_K * EARTH_R_M);
    const allowed = line - bulge;
    const ground = heightAt(field, x, z);
    if (ground > allowed) {
      // In forgiving mode a graze is ignored once; a real ridge is not a graze.
      if (optimism.fresnelForgiving && ground - allowed < optimism.viewerBonusM * 0.25) continue;
      return false;
    }
  }
  return true;
}

/**
 * The maximum elevation angle along one azimuth, radians, and where it was reached.
 *
 * This exists so a test can compare a single ray against an independent implementation. `coverage()`
 * returns one aggregate number, and two implementations could in principle agree on that number
 * while disagreeing about *which* cells are visible — the errors cancelling in the mean. Comparing
 * rays one at a time rules that out.
 *
 * Strict geometry only: no viewer bonus, no graze forgiveness. The reference implementation has no
 * notion of optimism, so neither may this.
 */
export function rayProfile(
  field: Occluder,
  from: Viewpoint,
  azimuthRad: number,
  maxRangeM = 60_000,
): { angle: number; distanceM: number; row: number; col: number } {
  const dx = Math.sin(azimuthRad);
  const dz = -Math.cos(azimuthRad);
  const steps = Math.floor(maxRangeM / field.cell);
  let bestAngle = -Infinity;
  let bestD = 0;
  let bestRow = -1;
  let bestCol = -1;
  for (let s = 1; s <= steps; s += 1) {
    const d = s * field.cell;
    // Nearest-cell sampling, matching the Python reference rather than the bilinear heightAt():
    // this function exists to be compared against it, so it must sample the same way.
    const row = Math.round((from.z + dz * d - field.z0) / field.cell);
    const col = Math.round((from.x + dx * d - field.x0) / field.cell);
    if (row < 0 || col < 0 || row >= field.rows || col >= field.cols) break;
    const ground = field.heights[row * field.cols + col]!;
    const angle = (ground - curvatureDropM(d) - from.heightM) / d;
    if (angle > bestAngle) {
      bestAngle = angle;
      bestD = d;
      bestRow = row;
      bestCol = col;
    }
  }
  return { angle: bestAngle, distanceM: bestD, row: bestRow, col: bestCol };
}

/**
 * Coverage fraction of the land cells in a field, from one viewpoint.
 *
 * The cheap version of a viewshed: one ray per land cell would be O(n²), so this walks a fixed
 * azimuth count and marks what it hits, exactly as `tools/balloon-maps/viewshed.py` does. Kept in
 * TypeScript too because the HUD wants to answer "what does this mast buy me" while the player is
 * standing on it, not after a Python round trip.
 */
export function coverage(
  field: Occluder,
  from: Viewpoint,
  optimism: Optimism = OPTIMISM_PLAY,
  azimuths = 720,
  maxRangeM = 60_000,
): number {
  // Only land cells inside the search radius can possibly be covered, so that is the denominator.
  // Counting every land cell in the field inflated the result past 100 % on a grid larger than the
  // ray reach.
  const steps = Math.floor(maxRangeM / field.cell);
  const reach = steps * field.cell;
  const land = new Set<number>();
  for (let r = 0; r < field.rows; r += 1) {
    for (let c = 0; c < field.cols; c += 1) {
      if (field.heights[r * field.cols + c]! <= field.seaLevelM + 0.1) continue;
      const x = field.x0 + c * field.cell;
      const z = field.z0 + r * field.cell;
      if (Math.hypot(x - from.x, z - from.z) <= reach) land.add(r * field.cols + c);
    }
  }
  const total = land.size;
  if (total === 0) return 0;

  const seen = new Set<number>();
  const hFrom = from.heightM + optimism.viewerBonusM;
  for (let a = 0; a < azimuths; a += 1) {
    const az = (a / azimuths) * Math.PI * 2;
    const dx = Math.sin(az);
    const dz = -Math.cos(az);
    let maxAngle = -Infinity;
    for (let s = 1; s <= steps; s += 1) {
      const d = s * field.cell;
      const x = from.x + dx * d;
      const z = from.z + dz * d;
      const ground = heightAt(field, x, z);
      const c = Math.round((x - field.x0) / field.cell);
      const r = Math.round((z - field.z0) / field.cell);
      if (r < 0 || c < 0 || r >= field.rows || c >= field.cols) break;
      const drop = curvatureDropM(d);
      const angle = (Math.max(0, ground) - drop - hFrom) / d;
      if (angle > maxAngle) {
        maxAngle = angle;
        if (ground > field.seaLevelM + 0.1) seen.add(r * field.cols + c);
      } else if (
        optimism.fresnelForgiving &&
        ground > field.seaLevelM + 0.1 &&
        maxAngle - angle < optimism.grazeToleranceRad
      ) {
        // Forgiving mode also counts a cell the ray grazes rather than clears. This is where the
        // optimism actually buys coverage: a ridge line one cell wide can hide a whole valley
        // behind it, and in play the game is allowed to pretend the ridge has a gap.
        seen.add(r * field.cols + c);
      }
    }
  }

  let hit = 0;
  for (const cell of seen) if (land.has(cell)) hit += 1;
  return hit / total;
}

/** Build an occluder field from a flat height array, for tests and for the bake's output. */
export function occluder(
  heights: number[] | Float32Array,
  cols: number,
  rows: number,
  x0: number,
  z0: number,
  cell: number,
  seaLevelM = 0,
): Occluder {
  const arr = heights instanceof Float32Array ? heights : Float32Array.from(heights);
  if (arr.length !== cols * rows) {
    throw new Error(`expected ${cols * rows} heights, got ${arr.length}`);
  }
  return { heights: arr, cols, rows, x0, z0, cell, seaLevelM };
}

/** A field of pure sea, useful as a baseline and in tests. */
export function flatSea(cols: number, rows: number, cell = 25, seaLevelM = 0): Occluder {
  return occluder(new Float32Array(cols * rows).fill(seaLevelM), cols, rows, 0, 0, cell, seaLevelM);
}
