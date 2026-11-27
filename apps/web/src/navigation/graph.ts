/**
 * Road graph for navigation: every vertex of roads.json is a node, OSM ways meet in shared
 * vertices. Two travel modes: on the scooter (streets, no stairs or footpaths, one-way streets
 * respected where the data marks them) and on foot (everything but tunnels). Pure, no three.js.
 */

/** How the player travels. */
export type TravelMode = 'ride' | 'foot';

/** The part of a road the graph needs. */
export interface NavRoad {
  /** OSM highway value. */
  kind: string;
  name?: string;
  tunnel?: boolean;
  /** 1: only along the points, -1: only against them; absent or 0: both ways. */
  oneway?: number;
  points: readonly (readonly [number, number])[];
}

/**
 * Cost factor per metre by highway kind and mode; a kind that is missing is closed in that
 * mode. Main roads are a little cheaper on the scooter, so the route reads like a local's.
 */
export const KIND_COST: Readonly<Record<TravelMode, Readonly<Record<string, number>>>> = {
  ride: {
    motorway: 0.8,
    motorway_link: 0.85,
    trunk: 0.85,
    trunk_link: 0.9,
    primary: 0.9,
    primary_link: 0.95,
    secondary: 0.95,
    secondary_link: 1,
    tertiary: 1,
    tertiary_link: 1,
    unclassified: 1.1,
    residential: 1.1,
    emergency_bay: 1.5,
    living_street: 1.5,
    service: 1.5,
    track: 2,
    // The Old Town is mostly pedestrian: allowed, but only where nothing else goes.
    pedestrian: 2.2,
  },
  foot: {
    footway: 1,
    pedestrian: 1,
    living_street: 1,
    path: 1.1,
    cycleway: 1.1,
    track: 1.1,
    steps: 1.25,
    residential: 1.05,
    service: 1.05,
    unclassified: 1.05,
    tertiary: 1.1,
    tertiary_link: 1.3,
    secondary: 1.15,
    secondary_link: 1.3,
    primary: 1.2,
    primary_link: 1.3,
    emergency_bay: 1.3,
    trunk: 3,
    trunk_link: 3,
  },
};

/** Cheapest cost factor of a mode: the A* heuristic must never overestimate. */
export function minCost(mode: TravelMode): number {
  return Math.min(...Object.values(KIND_COST[mode]));
}

/** Adjacency of one mode, compressed rows: neighbours of node n are start[n] .. start[n + 1]. */
export interface Adjacency {
  start: Int32Array;
  to: Int32Array;
  /** Segment index of each directed arc. */
  segment: Int32Array;
  cost: Float64Array;
  /** Number of distinct neighbours per node (a junction has 3 or more). */
  degree: Uint8Array;
}

/** The graph over all road vertices. */
export interface RoadGraph {
  readonly roads: readonly NavRoad[];
  readonly nodeCount: number;
  readonly x: Float64Array;
  readonly z: Float64Array;
  /** Segments: nodes a and b, road index, length in metres. */
  readonly segA: Int32Array;
  readonly segB: Int32Array;
  readonly segRoad: Int32Array;
  readonly segLength: Float64Array;
  /** Arcs of a mode; `free` ignores one-way marks (the fallback when no legal route exists). */
  adjacency(mode: TravelMode, free?: boolean): Adjacency;
  /**
   * True if a segment may be travelled from its node a to b (forward) or b to a in a mode;
   * `free` ignores one-way marks.
   */
  allows(segment: number, mode: TravelMode, forward: boolean, free?: boolean): boolean;
  /**
   * 1 for nodes of the largest connected network of a mode (directions ignored), 0 for the
   * small islands beside it (a car park, a mapped courtyard), so snapping can skip them.
   */
  mainNetwork(mode: TravelMode): Uint8Array;
  /**
   * Extra cost per segment on the scooter, metres (something blocks its centre line); 0 is
   * none. Metres, not a factor: a short blocked stretch must still cost a real detour.
   */
  readonly ridePenalty: Float32Array;
  /** Set the scooter penalty of segments, metres, and update the built arc costs in place. */
  penaliseRide(segments: readonly number[], extraM: number): void;
  /** Segments whose box lies within radiusM of (x, z), for snapping. */
  segmentsNear(x: number, z: number, radiusM: number): number[];
}

/** Grid size of the segment index, metres. */
const CELL_M = 32;
/** Vertices closer than this are one node, metres. */
const MERGE_M = 0.05;

/** Build the graph; roads without at least two points are skipped. */
export function buildRoadGraph(roads: readonly NavRoad[]): RoadGraph {
  const ids = new Map<string, number>();
  const xs: number[] = [];
  const zs: number[] = [];
  const segA: number[] = [];
  const segB: number[] = [];
  const segRoad: number[] = [];
  const segLength: number[] = [];

  const node = (x: number, z: number): number => {
    const key = `${Math.round(x / MERGE_M)},${Math.round(z / MERGE_M)}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = xs.length;
      ids.set(key, id);
      xs.push(x);
      zs.push(z);
    }
    return id;
  };

  roads.forEach((road, index) => {
    const points = road.points;
    if (!points || points.length < 2) return;
    let previous = -1;
    for (const [x, z] of points) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      const current = node(x, z);
      if (previous >= 0 && previous !== current) {
        segA.push(previous);
        segB.push(current);
        segRoad.push(index);
        segLength.push(Math.hypot(xs[current] - xs[previous], zs[current] - zs[previous]));
      }
      previous = current;
    }
  });

  const x = Float64Array.from(xs);
  const z = Float64Array.from(zs);
  const a = Int32Array.from(segA);
  const b = Int32Array.from(segB);
  const roadOf = Int32Array.from(segRoad);
  const length = Float64Array.from(segLength);

  const cells = new Map<string, number[]>();
  for (let s = 0; s < a.length; s += 1) {
    const minCol = Math.floor(Math.min(x[a[s]], x[b[s]]) / CELL_M);
    const maxCol = Math.floor(Math.max(x[a[s]], x[b[s]]) / CELL_M);
    const minRow = Math.floor(Math.min(z[a[s]], z[b[s]]) / CELL_M);
    const maxRow = Math.floor(Math.max(z[a[s]], z[b[s]]) / CELL_M);
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let col = minCol; col <= maxCol; col += 1) {
        const key = `${col},${row}`;
        const list = cells.get(key);
        if (list) list.push(s);
        else cells.set(key, [s]);
      }
    }
  }

  function allows(segment: number, mode: TravelMode, forward: boolean, free = false): boolean {
    const road = roads[roadOf[segment]];
    if (road.tunnel || KIND_COST[mode][road.kind] === undefined) return false;
    if (mode === 'ride' && road.oneway && !free) return road.oneway > 0 ? forward : !forward;
    return true;
  }

  const ridePenalty = new Float32Array(a.length);
  const costOf = (s: number, mode: TravelMode, factor: number): number =>
    length[s] * factor + (mode === 'ride' ? ridePenalty[s] : 0);

  const built = new Map<string, Adjacency>();
  function adjacency(mode: TravelMode, free = false): Adjacency {
    const cacheKey = `${mode}${free && mode === 'ride' ? ':free' : ''}`;
    const known = built.get(cacheKey);
    if (known) return known;
    const count = new Int32Array(x.length + 1);
    const arcs: [number, number, number, number][] = [];
    const neighbours: Set<number>[] = [];
    for (let s = 0; s < a.length; s += 1) {
      const factor = KIND_COST[mode][roads[roadOf[s]].kind];
      if (factor === undefined || roads[roadOf[s]].tunnel) continue;
      const cost = costOf(s, mode, factor);
      for (const forward of [true, false]) {
        const from = forward ? a[s] : b[s];
        const to = forward ? b[s] : a[s];
        // Degree counts the streets that meet, whatever their direction.
        (neighbours[from] ??= new Set()).add(to);
        if (!allows(s, mode, forward, free)) continue;
        arcs.push([from, to, s, cost]);
        count[from + 1] += 1;
      }
    }
    for (let n = 0; n < x.length; n += 1) count[n + 1] += count[n];
    const start = count;
    const fill = start.slice(0, x.length);
    const to = new Int32Array(arcs.length);
    const segment = new Int32Array(arcs.length);
    const cost = new Float64Array(arcs.length);
    for (const [from, next, s, c] of arcs) {
      const at = fill[from];
      fill[from] += 1;
      to[at] = next;
      segment[at] = s;
      cost[at] = c;
    }
    const degree = new Uint8Array(x.length);
    neighbours.forEach((set, n) => {
      degree[n] = Math.min(set.size, 255);
    });
    const result = { start, to, segment, cost, degree };
    built.set(cacheKey, result);
    return result;
  }

  const networks = new Map<TravelMode, Uint8Array>();
  function mainNetwork(mode: TravelMode): Uint8Array {
    const known = networks.get(mode);
    if (known) return known;
    // Union-find over the open segments, directions ignored.
    const parent = new Int32Array(x.length);
    for (let n = 0; n < x.length; n += 1) parent[n] = n;
    const find = (n: number): number => {
      let r = n;
      while (parent[r] !== r) r = parent[r];
      while (parent[n] !== r) {
        const up = parent[n];
        parent[n] = r;
        n = up;
      }
      return r;
    };
    for (let s = 0; s < a.length; s += 1) {
      if (!allows(s, mode, true, true) && !allows(s, mode, false, true)) continue;
      const ra = find(a[s]);
      const rb = find(b[s]);
      if (ra !== rb) parent[ra] = rb;
    }
    const size = new Int32Array(x.length);
    let biggest = -1;
    for (let n = 0; n < x.length; n += 1) {
      const r = find(n);
      size[r] += 1;
      if (biggest < 0 || size[r] > size[biggest]) biggest = r;
    }
    const main = new Uint8Array(x.length);
    for (let n = 0; n < x.length; n += 1) main[n] = find(n) === biggest ? 1 : 0;
    networks.set(mode, main);
    return main;
  }

  function penaliseRide(segments: readonly number[], extraM: number): void {
    for (const s of segments) if (s >= 0 && s < a.length) ridePenalty[s] = extraM;
    for (const [cacheKey, built0] of built) {
      if (!cacheKey.startsWith('ride')) continue;
      for (let arc = 0; arc < built0.to.length; arc += 1) {
        const s = built0.segment[arc];
        built0.cost[arc] = costOf(s, 'ride', KIND_COST.ride[roads[roadOf[s]].kind] ?? 1);
      }
    }
  }

  return {
    roads,
    nodeCount: x.length,
    x,
    z,
    segA: a,
    segB: b,
    segRoad: roadOf,
    segLength: length,
    adjacency,
    allows,
    mainNetwork,
    ridePenalty,
    penaliseRide,
    segmentsNear(px: number, pz: number, radiusM: number): number[] {
      const found = new Set<number>();
      const minCol = Math.floor((px - radiusM) / CELL_M);
      const maxCol = Math.floor((px + radiusM) / CELL_M);
      const minRow = Math.floor((pz - radiusM) / CELL_M);
      const maxRow = Math.floor((pz + radiusM) / CELL_M);
      for (let row = minRow; row <= maxRow; row += 1) {
        for (let col = minCol; col <= maxCol; col += 1) {
          for (const s of cells.get(`${col},${row}`) ?? []) found.add(s);
        }
      }
      return [...found];
    },
  };
}

/** A point on a segment: parameter t from node a (0) to node b (1). */
export interface SegmentPoint {
  segment: number;
  t: number;
  x: number;
  z: number;
  distance: number;
}

/** Options of snapping. */
export interface SnapOptions {
  /** Only segments of the main network of the mode (no small islands). */
  mainOnly?: boolean;
  /** Ignore one-way marks when asking whether a segment is open. */
  free?: boolean;
}

/** Closest point on a segment open in this mode (either way), within maxM; null if none. */
export function snapToGraph(
  graph: RoadGraph,
  x: number,
  z: number,
  mode: TravelMode,
  maxM: number,
  options: SnapOptions = {},
): SegmentPoint | null {
  return snapCandidates(graph, x, z, mode, maxM, options)[0] ?? null;
}

/** Closest point on every open segment within maxM, nearest first. */
export function snapCandidates(
  graph: RoadGraph,
  x: number,
  z: number,
  mode: TravelMode,
  maxM: number,
  options: SnapOptions = {},
): SegmentPoint[] {
  const out: SegmentPoint[] = [];
  const main = options.mainOnly ? graph.mainNetwork(mode) : null;
  const free = options.free === true;
  for (const s of graph.segmentsNear(x, z, maxM)) {
    if (!graph.allows(s, mode, true, free) && !graph.allows(s, mode, false, free)) continue;
    if (main && !main[graph.segA[s]]) continue;
    const ax = graph.x[graph.segA[s]];
    const az = graph.z[graph.segA[s]];
    const dx = graph.x[graph.segB[s]] - ax;
    const dz = graph.z[graph.segB[s]] - az;
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq > 0 ? Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / lengthSq, 0), 1) : 0;
    const px = ax + dx * t;
    const pz = az + dz * t;
    const distance = Math.hypot(px - x, pz - z);
    if (distance > maxM) continue;
    out.push({ segment: s, t, x: px, z: pz, distance });
  }
  return out.sort((p, q) => p.distance - q.distance || p.segment - q.segment);
}
