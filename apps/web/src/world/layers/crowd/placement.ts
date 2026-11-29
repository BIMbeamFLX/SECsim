/**
 * Where passers-by walk, sit and stand: a deterministic plan from the world data. Pure, no three.
 * Walkers pace their own stretch of street back and forth (stateless: the position is a function
 * of time); guests take the cafe chairs; small groups stand at viewpoints and by the market.
 * Walkers and groups keep PLACE_CLEARING_M clear of every place point, so story shots stay free;
 * seats are kept, the Barreirinha terrace is a place of its own.
 */
import { hashInt } from '../../../util/random';
import type { FeaturePoi, Road, WorldLocation } from '../../format';
import { isInside, isSea, normalAt, type HeightGrid } from '../../heightfield';
import { Occ, type Occupancy } from '../vegetation/occupancy';

/** Radius kept free of walkers and groups around every place point, metres (as vegetation). */
export const PLACE_CLEARING_M = 14;

/**
 * Metres of way per walker at density 1 by day; ways of other kinds get none. Roads with
 * pavements count per side: a main road has one walker per 25 m of road, a side road one per
 * 60 m. Footways are often pavements mapped on their own, hence sparser than pedestrian streets.
 */
export const WALK_SPACING_M: Readonly<Record<string, number>> = {
  pedestrian: 12,
  living_street: 12,
  footway: 30,
  primary: 50,
  secondary: 50,
  tertiary: 50,
  residential: 120,
  unclassified: 120,
};

/** Ways with pavements on both sides (walkers keep off the carriageway). */
const PAVED_SIDES = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified']);

/** Density factor in the old town and on the promenade (ways close to the sea). */
export const BUSY_FACTOR = 1.6;
/** A pedestrian way this close to open water counts as promenade, metres. */
const PROMENADE_SEA_M = 60;
/** Distance of a pavement walker from the edge of the carriageway, metres. */
const KERB_OFFSET_M = 0.9;
/** Shorter stretches of way are not walked, metres. */
const MIN_RUN_M = 10;
/** Longer stretches are cut, so a walker's path stays within a few range cells, metres. */
const MAX_RUN_M = 240;
/** Resampling step of the walk paths, metres. */
const STEP_M = 2;
/** Walking speeds, m/s. */
const SPEED_MPS: readonly [number, number] = [1.05, 1.5];
/** Share of chairs that have a guest by day. */
export const SEAT_SHARE = 0.55;
/** Groups at viewpoints: people per group. */
const GROUP_SIZE: readonly [number, number] = [2, 4];

/** A walkable polyline, resampled; positions as x, z pairs. */
export interface WalkPath {
  points: Float32Array;
  /** Distance from the start to each point, metres. */
  along: Float32Array;
  length: number;
  /** Bounding box: minX, minZ, maxX, maxZ. */
  box: [number, number, number, number];
}

/** Someone pacing a path: s(t) = pingpong(s0 + speed * t) along it. */
export interface Walker {
  path: number;
  s0: number;
  speedMps: number;
  /** Sideways offset from the path, metres (keeps opposite walkers apart). */
  lane: number;
  figure: number;
  /** Seed of the tint choice. */
  tint: number;
  /** 0..1; the walker is out while keep < the density share of the hour. */
  keep: number;
}

/** A guest on a seat; y is the seat's ground height, yaw the facing (0 = +z). */
export interface Sitter {
  x: number;
  z: number;
  yaw: number;
  figure: number;
  tint: number;
  keep: number;
}

/** Someone standing still; wave picks the wave clip where the figure has one. */
export interface Stander {
  x: number;
  z: number;
  yaw: number;
  wave: boolean;
  figure: number;
  tint: number;
  keep: number;
}

/** A chair: where its seat is and which way it faces (0 = +z, rotation about y). */
export interface SeatSpot {
  x: number;
  z: number;
  yaw: number;
}

/** What placement needs to know about each figure of the library. */
export interface FigureTraits {
  canSit: boolean;
  canWave: boolean;
}

/** Input of planCrowd. */
export interface CrowdInput {
  grid: HeightGrid;
  roads: readonly Road[];
  pois: readonly FeaturePoi[];
  locations: readonly WorldLocation[];
  occupancy: Occupancy;
  seats: readonly SeatSpot[];
  figures: readonly FigureTraits[];
  /** Factor on all walker densities (tier). */
  density: number;
  seed: number;
  /** True in the old town (denser). */
  busy?: (x: number, z: number) => boolean;
}

/** The plan of a world. */
export interface CrowdPlan {
  paths: WalkPath[];
  walkers: Walker[];
  sitters: Sitter[];
  standers: Stander[];
}

/** Deterministic 0..1 from a seed and a key. */
export function unit(seed: number, key: number): number {
  return hashInt((key * 2654435761) ^ seed) / 4294967296;
}

/** Distance along a path of length length at time t: back and forth, never outside [0, length]. */
export function pingpong(distance: number, length: number): number {
  if (length <= 0) return 0;
  const period = length * 2;
  const d = ((distance % period) + period) % period;
  return d <= length ? d : period - d;
}

/** Heading sign of pingpong at distance: +1 while walking towards the end, -1 on the way back. */
export function pingpongDirection(distance: number, length: number): number {
  if (length <= 0) return 1;
  const period = length * 2;
  const d = ((distance % period) + period) % period;
  return d <= length ? 1 : -1;
}

/** Walk a path back and forth, slowing to a pivot over the last half step. */
export function sampleWalkerTurn(
  travelled: number, length: number, speedMps: number, out: { s: number; yaw: number },
): void {
  const s = pingpong(travelled, length);
  const dir = pingpongDirection(travelled, length);
  out.s = s;
  out.yaw = dir > 0 ? 0 : Math.PI;
  const span = Math.min(0.42 * speedMps, length / 2);
  const remaining = Math.min(s, length - s);
  if (remaining >= span) return;
  const atStart = s < length / 2;
  const u = remaining / span;
  // Integral of a linear deceleration: speed reaches zero when the feet pivot.
  const inset = 0.5 * span * (1 - u) ** 2;
  out.s += atStart ? inset : -inset;
  const phase = (1 + (atStart ? dir : -dir) * u) / 2;
  out.yaw = (atStart ? Math.PI : 0) + Math.PI * phase * phase * (3 - 2 * phase);
}

/** Share of walkers out at a daylight level (0 night .. 1 day): 0.3 at night, 1 by day. */
export function densityShare(daylight: number): number {
  const t = Math.min(Math.max((daylight - 0.1) / 0.5, 0), 1);
  return 0.3 + 0.7 * t * t * (3 - 2 * t);
}

/** Write x/z, optionally the unit tangent (4 entries) and containing segment index (5). */
export function pointOnPath(path: WalkPath, s: number, out: Float64Array): Float64Array {
  const { points, along } = path;
  const n = along.length;
  let lo = 0;
  let hi = n - 1;
  const d = Math.min(Math.max(s, 0), path.length);
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (along[mid] <= d) lo = mid;
    else hi = mid;
  }
  const span = along[hi] - along[lo];
  const t = span > 1e-9 ? (d - along[lo]) / span : 0;
  const x0 = points[lo * 2];
  const z0 = points[lo * 2 + 1];
  const x1 = points[hi * 2];
  const z1 = points[hi * 2 + 1];
  out[0] = x0 + (x1 - x0) * t;
  out[1] = z0 + (z1 - z0) * t;
  if (out.length >= 5) out[4] = lo;
  if (out.length >= 4) {
    const len = Math.hypot(x1 - x0, z1 - z0) || 1;
    out[2] = (x1 - x0) / len;
    out[3] = (z1 - z0) / len;
  }
  return out;
}

/** Resample a polyline every STEP_M (keeping its corners), optionally shifted sideways. */
function resample(points: readonly (readonly [number, number])[], offset: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [x0, z0] = points[i];
    const [x1, z1] = points[i + 1];
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (length < 1e-6) continue;
    const tx = (x1 - x0) / length;
    const tz = (z1 - z0) / length;
    const steps = Math.max(1, Math.ceil(length / STEP_M));
    for (let k = i === 0 ? 0 : 1; k <= steps; k += 1) {
      const f = k / steps;
      out.push([x0 + (x1 - x0) * f - tz * offset, z0 + (z1 - z0) * f + tx * offset]);
    }
  }
  return out;
}

/** Cut a resampled line into runs of points that pass the test; drop runs below MIN_RUN_M. */
function runs(line: number[][], ok: (x: number, z: number) => boolean): WalkPath[] {
  const out: WalkPath[] = [];
  let current: number[][] = [];
  const flush = (): void => {
    if (current.length >= 2) {
      const along = new Float32Array(current.length);
      let total = 0;
      for (let i = 1; i < current.length; i += 1) {
        total += Math.hypot(current[i][0] - current[i - 1][0], current[i][1] - current[i - 1][1]);
        along[i] = total;
      }
      if (total >= MIN_RUN_M) {
        const points = new Float32Array(current.length * 2);
        let minX = Infinity;
        let minZ = Infinity;
        let maxX = -Infinity;
        let maxZ = -Infinity;
        current.forEach(([x, z], i) => {
          points[i * 2] = x;
          points[i * 2 + 1] = z;
          minX = Math.min(minX, x);
          minZ = Math.min(minZ, z);
          maxX = Math.max(maxX, x);
          maxZ = Math.max(maxZ, z);
        });
        out.push({ points, along, length: total, box: [minX, minZ, maxX, maxZ] });
      }
    }
    current = [];
  };
  let run = 0;
  for (const point of line) {
    if (!ok(point[0], point[1])) {
      flush();
      run = 0;
      continue;
    }
    const last = current[current.length - 1];
    if (last) run += Math.hypot(point[0] - last[0], point[1] - last[1]);
    // Test every pavement sample, then keep only bends and endpoints for runtime motion.
    if (last && current.length >= 2) {
      const prev = current[current.length - 2];
      const ax = last[0] - prev[0], az = last[1] - prev[1];
      const bx = point[0] - last[0], bz = point[1] - last[1];
      if (Math.abs(ax * bz - az * bx) < 1e-9 && ax * bx + az * bz > 0) current.pop();
    }
    current.push(point);
    if (run >= MAX_RUN_M) {
      flush();
      current.push(point);
      run = 0;
    }
  }
  flush();
  return out;
}

/** True if open water lies within range of (x, z). */
function seaWithin(grid: HeightGrid, x: number, z: number, range: number): boolean {
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    for (const d of [range * 0.5, range]) {
      if (isSea(grid, x + Math.cos(a) * d, z + Math.sin(a) * d)) return true;
    }
  }
  return false;
}

/** Pick a figure index for a role; never one that cannot do the job. */
function pickFigure(
  figures: readonly FigureTraits[],
  value: number,
  need: (f: FigureTraits) => boolean,
): number {
  const allowed: number[] = [];
  figures.forEach((figure, i) => {
    if (need(figure)) allowed.push(i);
  });
  if (allowed.length === 0) return -1;
  return allowed[Math.min(allowed.length - 1, Math.floor(value * allowed.length))];
}

/** Plan all passers-by of a world. Same input, same output. */
export function planCrowd(input: CrowdInput): CrowdPlan {
  const { grid, occupancy, seed, figures } = input;
  const places = input.locations.map((l) => [l.x, l.z] as const);
  const clear = (x: number, z: number): boolean => {
    for (const [px, pz] of places) {
      if ((x - px) ** 2 + (z - pz) ** 2 < PLACE_CLEARING_M ** 2) return false;
    }
    return true;
  };
  const paths: WalkPath[] = [];
  const walkers: Walker[] = [];
  let key = 1;

  input.roads.forEach((road, index) => {
    const spacing = WALK_SPACING_M[road.kind];
    if (!spacing || road.tunnel || road.bridge || road.points.length < 2) return;
    const paved = PAVED_SIDES.has(road.kind);
    const offsets = paved ? [-1, 1].map((s) => s * (road.width_m / 2 + KERB_OFFSET_M)) : [0];
    for (const offset of offsets) {
      const line = resample(road.points, offset);
      const ok = (x: number, z: number): boolean =>
        isInside(grid, x, z, 4) &&
        !isSea(grid, x, z) &&
        clear(x, z) &&
        !occupancy.blocked(x, z, Occ.Building, paved ? 0.4 : 0.2);
      for (const path of runs(line, ok)) {
        const [mx, mz] = [path.points[0], path.points[1]];
        const promenade =
          road.kind === 'pedestrian' || road.kind === 'footway'
            ? seaWithin(grid, mx, mz, PROMENADE_SEA_M)
            : false;
        const busy = promenade || (input.busy?.(mx, mz) ?? false);
        const perWalker = spacing / (input.density * (busy ? BUSY_FACTOR : 1));
        const expected = path.length / perWalker;
        const count = Math.floor(expected + unit(seed, index * 97 + key));
        if (count <= 0) continue;
        const pathIndex = paths.length;
        paths.push(path);
        const halfWidth = paved ? 0.5 : Math.max(road.width_m / 2 - 0.6, 0);
        for (let k = 0; k < count; k += 1) {
          key += 1;
          walkers.push({
            path: pathIndex,
            s0: unit(seed, key * 7 + 1) * path.length * 2,
            speedMps: SPEED_MPS[0] + unit(seed, key * 7 + 2) * (SPEED_MPS[1] - SPEED_MPS[0]),
            lane: (unit(seed, key * 7 + 3) * 2 - 1) * halfWidth,
            figure: pickFigure(figures, unit(seed, key * 7 + 4), () => true),
            tint: hashInt(seed ^ (key * 7 + 5)),
            keep: unit(seed, key * 7 + 6),
          });
        }
      }
    }
  });

  const sitters: Sitter[] = [];
  input.seats.forEach((seat, index) => {
    if (unit(seed, 500000 + index) >= SEAT_SHARE) return;
    const figure = pickFigure(figures, unit(seed, 600000 + index), (f) => f.canSit);
    if (figure < 0) return;
    sitters.push({
      x: seat.x,
      z: seat.z,
      yaw: seat.yaw,
      figure,
      tint: hashInt(seed ^ (700000 + index)),
      keep: unit(seed, 800000 + index),
    });
  });

  const standers: Stander[] = [];
  const addGroup = (x: number, z: number, facing: number, groupKey: number): void => {
    const size =
      GROUP_SIZE[0] + Math.floor(unit(seed, groupKey) * (GROUP_SIZE[1] - GROUP_SIZE[0] + 1));
    for (let i = 0; i < size; i += 1) {
      const a = facing + Math.PI / 2 + (i - (size - 1) / 2) * 0.55;
      const r = 0.6 + unit(seed, groupKey + i * 13 + 1) * 0.5;
      const sx = x + Math.sin(a) * r;
      const sz = z + Math.cos(a) * r;
      if (!isInside(grid, sx, sz, 4) || isSea(grid, sx, sz) || !clear(sx, sz)) continue;
      if (occupancy.blocked(sx, sz, Occ.Building | Occ.Road, 0.3)) continue;
      const wave = unit(seed, groupKey + i * 13 + 2) < 0.15;
      const figure = pickFigure(figures, unit(seed, groupKey + i * 13 + 3), (f) =>
        wave ? f.canWave : true,
      );
      if (figure < 0) continue;
      standers.push({
        x: sx,
        z: sz,
        yaw: facing + (unit(seed, groupKey + i * 13 + 4) - 0.5) * 0.8,
        wave,
        figure,
        tint: hashInt(seed ^ (groupKey + i * 13 + 5)),
        keep: unit(seed, groupKey + i * 13 + 6),
      });
    }
  };
  input.pois.forEach((poi, index) => {
    if (poi.kind !== 'viewpoint') return;
    const normal = normalAt(grid, poi.x, poi.z);
    const flat = Math.hypot(normal.x, normal.z);
    // Look downhill (towards the view), like the viewpoint benches of the props layer.
    const facing = flat > 0.03 ? Math.atan2(normal.x, normal.z) : 0;
    const side = unit(seed, 900000 + index) < 0.5 ? -1 : 1;
    const gx = poi.x + Math.cos(facing) * side * 3.2;
    const gz = poi.z - Math.sin(facing) * side * 3.2;
    addGroup(gx, gz, facing, 1000000 + index * 101);
  });
  const market = input.locations.find((l) => /market|mercado/i.test(l.name));
  if (market) {
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + unit(seed, 1200000 + i) * 0.8;
      const r = PLACE_CLEARING_M + 3 + unit(seed, 1200100 + i) * 10;
      addGroup(
        market.x + Math.sin(a) * r,
        market.z + Math.cos(a) * r,
        a + Math.PI,
        1300000 + i * 101,
      );
    }
  }
  return { paths, walkers, sitters, standers };
}

/** Square cells holding the walkers, sitters and standers within reach of them. */
export interface CrowdCells {
  cellM: number;
  /** Cell key -> walker indices whose path box touches the cell. */
  walkers: Map<number, number[]>;
  sitters: Map<number, number[]>;
  standers: Map<number, number[]>;
}

/** Key of the cell (cx, cz). */
export function cellKey(cx: number, cz: number): number {
  return (cx + 32768) * 65536 + (cz + 32768);
}

/** Bucket a plan into cells of cellM for range queries. */
export function indexPlan(plan: CrowdPlan, cellM: number): CrowdCells {
  const walkers = new Map<number, number[]>();
  const sitters = new Map<number, number[]>();
  const standers = new Map<number, number[]>();
  const add = (map: Map<number, number[]>, key: number, value: number): void => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };
  const byPath = new Map<number, number[]>();
  plan.walkers.forEach((walker, i) => add(byPath, walker.path, i));
  byPath.forEach((list, pathIndex) => {
    const [minX, minZ, maxX, maxZ] = plan.paths[pathIndex].box;
    for (let cx = Math.floor(minX / cellM); cx <= Math.floor(maxX / cellM); cx += 1) {
      for (let cz = Math.floor(minZ / cellM); cz <= Math.floor(maxZ / cellM); cz += 1) {
        for (const i of list) add(walkers, cellKey(cx, cz), i);
      }
    }
  });
  plan.sitters.forEach((s, i) =>
    add(sitters, cellKey(Math.floor(s.x / cellM), Math.floor(s.z / cellM)), i),
  );
  plan.standers.forEach((s, i) =>
    add(standers, cellKey(Math.floor(s.x / cellM), Math.floor(s.z / cellM)), i),
  );
  return { cellM, walkers, sitters, standers };
}

/** Cache the ordered candidates until an edge of the camera's search square crosses a cell. */
export function createCrowdQuery(cells: CrowdCells) {
  type Candidates = { walkers: number[]; sitters: number[]; standers: number[] };
  let result: Candidates[] = [];
  let left = NaN, right = NaN, top = NaN, bottom = NaN;
  return (x: number, z: number, radius: number): readonly Candidates[] => {
    const minX = Math.floor((x - radius) / cells.cellM), maxX = Math.floor((x + radius) / cells.cellM);
    const minZ = Math.floor((z - radius) / cells.cellM), maxZ = Math.floor((z + radius) / cells.cellM);
    if (minX === left && maxX === right && minZ === top && maxZ === bottom) return result;
    left = minX;
    right = maxX;
    top = minZ;
    bottom = maxZ;
    result = [];
    const seen = new Set<number>();
    for (let cx = left; cx <= right; cx++) {
      for (let cz = top; cz <= bottom; cz++) {
        const key = cellKey(cx, cz);
        const walkers: number[] = [];
        for (const id of cells.walkers.get(key) ?? []) {
          if (seen.has(id)) continue;
          seen.add(id);
          walkers.push(id);
        }
        const sitters = cells.sitters.get(key), standers = cells.standers.get(key);
        if (walkers.length || sitters || standers) {
          result.push({ walkers, sitters: sitters ?? [], standers: standers ?? [] });
        }
      }
    }
    return result;
  };
}
