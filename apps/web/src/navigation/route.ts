/**
 * Shortest route over the road graph (A*), the polyline the guide draws, and the manoeuvres
 * along it (turns at junctions, the arrival). Pure, tested in node.
 */
import {
  KIND_COST,
  minCost,
  type RoadGraph,
  type SegmentPoint,
  snapToGraph,
  type TravelMode,
} from './graph';

/** A point on the ground, local metres. */
export interface NavPoint {
  x: number;
  z: number;
}

/** A computed route from the player to the goal. */
export interface Route {
  mode: TravelMode;
  /** Polyline from the start (on the road) to the goal point. */
  points: NavPoint[];
  /** Distance along the route of every point, metres; s[0] = 0. */
  s: number[];
  /** Graph node of every point, -1 for the start, the goal and the snap points. */
  nodes: number[];
  /** Road index of the stretch from point i to i + 1, -1 for the legs off the graph. */
  roads: number[];
  length: number;
  manoeuvres: Manoeuvre[];
}

/** Kind of a manoeuvre. */
export type TurnKind = 'left' | 'right' | 'slight-left' | 'slight-right' | 'sharp-left'
  | 'sharp-right' | 'arrive';

/** One manoeuvre along the route. */
export interface Manoeuvre {
  kind: TurnKind;
  /** Distance along the route, metres. */
  s: number;
  x: number;
  z: number;
  /** Signed turn angle, degrees; positive turns right. 0 for the arrival. */
  angleDeg: number;
  /** Street the route turns into, if it has a name and it is another street. */
  street?: string;
}

/** Tunables of routing and manoeuvre detection. */
export const ROUTE = {
  /** The start or goal may lie this far from a road, metres. */
  snapM: 60,
  /** Extra cost of leaving the snapped road backwards on the scooter, metres (a U-turn). */
  uTurnM: 70,
  /** Window before and after a junction over which its turn angle is measured, metres. */
  turnWindowM: 12,
  /** Turns under this angle are not manoeuvres, degrees. */
  turnMinDeg: 35,
  /** Up to this angle a turn is "slight", degrees. */
  slightMaxDeg: 60,
  /** From this angle a turn is "sharp", degrees. */
  sharpMinDeg: 135,
  /** Two turns closer than this are one manoeuvre, metres. */
  mergeM: 14,
  /** No manoeuvre this close to the start or the end, metres. */
  endClearM: 8,
} as const;

/** Binary min-heap of node ids keyed by a priority array. */
class Heap {
  private items: number[] = [];
  constructor(private readonly key: Float64Array) {}
  get size(): number {
    return this.items.length;
  }
  push(item: number): void {
    const items = this.items;
    items.push(item);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.key[items[parent]] <= this.key[items[i]]) break;
      [items[parent], items[i]] = [items[i], items[parent]];
      i = parent;
    }
  }
  pop(): number {
    const items = this.items;
    const top = items[0];
    const last = items.pop() as number;
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < items.length && this.key[items[l]] < this.key[items[m]]) m = l;
        if (r < items.length && this.key[items[r]] < this.key[items[m]]) m = r;
        if (m === i) break;
        [items[m], items[i]] = [items[i], items[m]];
        i = m;
      }
    }
    return top;
  }
}

/** Cost factor of a segment in a mode. */
function factorOf(graph: RoadGraph, segment: number, mode: TravelMode): number {
  return KIND_COST[mode][graph.roads[graph.segRoad[segment]].kind] ?? 1;
}

/** Options of a route search. */
export interface RouteRequest {
  from: NavPoint;
  to: NavPoint;
  mode: TravelMode;
  /** Heading of the player, radians (0 looks +z); leaving backwards costs a U-turn on the scooter. */
  heading?: number;
}

/**
 * Shortest route in the mode from a point to a point, both snapped to the nearest open road
 * within ROUTE.snapM; the route ends with a straight leg to the goal itself. Null if either end
 * has no road near it or no path connects them.
 */
export function findRoute(graph: RoadGraph, request: RouteRequest): Route | null {
  const { mode } = request;
  const start = snapToGraph(graph, request.from.x, request.from.z, mode, ROUTE.snapM);
  const goal = snapToGraph(graph, request.to.x, request.to.z, mode, ROUTE.snapM);
  if (!start || !goal) return null;
  const adjacency = graph.adjacency(mode);
  const n = graph.nodeCount;
  const g = new Float64Array(n).fill(Infinity);
  const f = new Float64Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const heap = new Heap(f);
  const h = minCost(mode);
  const gx = goal.x;
  const gz = goal.z;
  const heuristic = (node: number): number => Math.hypot(graph.x[node] - gx, graph.z[node] - gz) * h;

  // Leaving the start point towards either end of its segment.
  const s0 = start.segment;
  const length0 = graph.segLength[s0];
  const factor0 = factorOf(graph, s0, mode);
  let backwardPenalty = 0;
  let forwardPenalty = 0;
  const turning = mode === 'ride' && request.heading !== undefined &&
    Number.isFinite(request.heading);
  const hx = turning ? Math.sin(request.heading as number) : 0;
  const hz = turning ? Math.cos(request.heading as number) : 0;
  if (turning) {
    const dx = graph.x[graph.segB[s0]] - graph.x[graph.segA[s0]];
    const dz = graph.z[graph.segB[s0]] - graph.z[graph.segA[s0]];
    const along = hx * dx + hz * dz;
    if (along > 0) backwardPenalty = ROUTE.uTurnM;
    else if (along < 0) forwardPenalty = ROUTE.uTurnM;
  }
  // A start right on a node leaves it along any of its streets: the U-turn is charged per arc.
  const onNode = start.t < 1e-6 ? graph.segA[s0] : start.t > 1 - 1e-6 ? graph.segB[s0] : -1;
  const seed = (node: number, cost: number): void => {
    if (cost < g[node]) {
      g[node] = cost;
      f[node] = cost + heuristic(node);
      came[node] = -2;
      heap.push(node);
    }
  };
  if (onNode >= 0) {
    seed(onNode, 0);
  } else {
    if (graph.allows(s0, mode, true)) {
      seed(graph.segB[s0], (1 - start.t) * length0 * factor0 + forwardPenalty);
    }
    if (graph.allows(s0, mode, false)) {
      seed(graph.segA[s0], start.t * length0 * factor0 + backwardPenalty);
    }
  }
  /** U-turn charge of an arc leaving the start node against the heading. */
  const leavePenalty = (node: number, next: number): number => {
    if (!turning || node !== onNode) return 0;
    const along = hx * (graph.x[next] - graph.x[node]) + hz * (graph.z[next] - graph.z[node]);
    return along < 0 ? ROUTE.uTurnM : 0;
  };

  // Reaching the goal point from either end of its segment.
  const s1 = goal.segment;
  const length1 = graph.segLength[s1];
  const factor1 = factorOf(graph, s1, mode);
  const tail = new Map<number, number>();
  if (graph.allows(s1, mode, true)) tail.set(graph.segA[s1], goal.t * length1 * factor1);
  if (graph.allows(s1, mode, false)) {
    const cost = (1 - goal.t) * length1 * factor1;
    const node = graph.segB[s1];
    tail.set(node, Math.min(tail.get(node) ?? Infinity, cost));
  }

  // Start and goal on one segment, in an open direction: no search needed.
  let best = Infinity;
  let bestEnd = -1;
  if (s0 === s1) {
    const forward = goal.t >= start.t;
    if (graph.allows(s0, mode, forward)) {
      best = Math.abs(goal.t - start.t) * length0 * factor0 + (forward ? forwardPenalty
        : backwardPenalty);
      bestEnd = -3;
    }
  }

  while (heap.size > 0) {
    const node = heap.pop();
    if (closed[node]) continue;
    if (f[node] >= best) break;
    closed[node] = 1;
    const end = tail.get(node);
    if (end !== undefined && g[node] + end < best) {
      best = g[node] + end;
      bestEnd = node;
    }
    for (let arc = adjacency.start[node]; arc < adjacency.start[node + 1]; arc += 1) {
      const next = adjacency.to[arc];
      if (closed[next]) continue;
      const cost = g[node] + adjacency.cost[arc] + leavePenalty(node, next);
      if (cost < g[next]) {
        g[next] = cost;
        f[next] = cost + heuristic(next);
        came[next] = node;
        heap.push(next);
      }
    }
  }
  if (bestEnd === -1) return null;

  const nodes: number[] = [];
  if (bestEnd >= 0) {
    for (let node = bestEnd; node >= 0; node = came[node]) nodes.push(node);
    nodes.reverse();
  }
  return assembleRoute(graph, mode, request, start, goal, nodes);
}

/** Road of the segment between two adjacent nodes, or -1. */
function roadBetween(graph: RoadGraph, a: number, b: number, mode: TravelMode): number {
  const adjacency = graph.adjacency(mode);
  for (let arc = adjacency.start[a]; arc < adjacency.start[a + 1]; arc += 1) {
    if (adjacency.to[arc] === b) return graph.segRoad[adjacency.segment[arc]];
  }
  return -1;
}

function assembleRoute(
  graph: RoadGraph,
  mode: TravelMode,
  request: RouteRequest,
  start: SegmentPoint,
  goal: SegmentPoint,
  path: number[],
): Route {
  const points: NavPoint[] = [];
  const nodes: number[] = [];
  const roads: number[] = [];
  const push = (x: number, z: number, node: number, road: number): void => {
    const last = points[points.length - 1];
    if (last && Math.hypot(last.x - x, last.z - z) < 0.01) {
      if (node >= 0) nodes[nodes.length - 1] = node;
      return;
    }
    if (points.length > 0) roads.push(road);
    points.push({ x, z });
    nodes.push(node);
  };
  const startRoad = graph.segRoad[start.segment];
  const goalRoad = graph.segRoad[goal.segment];
  push(request.from.x, request.from.z, -1, -1);
  push(start.x, start.z, -1, -1);
  path.forEach((node, i) => {
    const road = i === 0 ? startRoad : roadBetween(graph, path[i - 1], node, mode);
    push(graph.x[node], graph.z[node], node, road);
  });
  push(goal.x, goal.z, -1, path.length === 0 ? startRoad : goalRoad);
  push(request.to.x, request.to.z, -1, -1);
  const s = [0];
  for (let i = 1; i < points.length; i += 1) {
    s.push(s[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  const route: Route = {
    mode,
    points,
    s,
    nodes,
    roads,
    length: s[s.length - 1],
    manoeuvres: [],
  };
  route.manoeuvres = findManoeuvres(graph, route);
  return route;
}

/** Point at distance s along the route (clamped to its ends). */
export function pointAt(route: Pick<Route, 'points' | 's'>, s: number): NavPoint {
  const { points } = route;
  const d = route.s;
  if (s <= 0) return { ...points[0] };
  if (s >= d[d.length - 1]) return { ...points[points.length - 1] };
  let lo = 0;
  let hi = d.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (d[mid] <= s) lo = mid;
    else hi = mid;
  }
  const span = d[hi] - d[lo];
  const t = span > 0 ? (s - d[lo]) / span : 0;
  return {
    x: points[lo].x + (points[hi].x - points[lo].x) * t,
    z: points[lo].z + (points[hi].z - points[lo].z) * t,
  };
}

/** Signed angle from direction a to direction b, degrees; positive turns right (x east, z south). */
export function turnAngleDeg(a: NavPoint, b: NavPoint): number {
  const cross = a.x * b.z - a.z * b.x;
  const dot = a.x * b.x + a.z * b.z;
  return (Math.atan2(cross, dot) * 180) / Math.PI;
}

/** Kind of a turn by its signed angle; null below the manoeuvre threshold. */
export function turnKind(angleDeg: number): TurnKind | null {
  const size = Math.abs(angleDeg);
  if (size < ROUTE.turnMinDeg) return null;
  const side = angleDeg > 0 ? 'right' : 'left';
  if (size < ROUTE.slightMaxDeg) return `slight-${side}`;
  if (size >= ROUTE.sharpMinDeg) return `sharp-${side}`;
  return side;
}

/** Turns at junctions along the route, then the arrival. */
export function findManoeuvres(graph: RoadGraph, route: Route): Manoeuvre[] {
  const out: Manoeuvre[] = [];
  const degree = graph.adjacency(route.mode).degree;
  const w = ROUTE.turnWindowM;
  let lastS = -Infinity;
  for (let i = 1; i + 1 < route.points.length; i += 1) {
    const node = route.nodes[i];
    if (node < 0 || degree[node] < 3) continue;
    const s = route.s[i];
    if (s < ROUTE.endClearM || route.length - s < ROUTE.endClearM) continue;
    if (s - lastS < ROUTE.mergeM) continue;
    const before = pointAt(route, s - w);
    const here = route.points[i];
    const after = pointAt(route, s + w);
    const angle = turnAngleDeg(
      { x: here.x - before.x, z: here.z - before.z },
      { x: after.x - here.x, z: after.z - here.z },
    );
    const kind = turnKind(angle);
    if (!kind) continue;
    lastS = s;
    const inRoad = route.roads[i - 1];
    const outRoad = route.roads[i];
    const inName = inRoad >= 0 ? graph.roads[inRoad].name : undefined;
    const outName = outRoad >= 0 ? graph.roads[outRoad].name : undefined;
    out.push({
      kind,
      s,
      x: here.x,
      z: here.z,
      angleDeg: angle,
      ...(outName && outName !== inName ? { street: outName } : {}),
    });
  }
  const end = route.points[route.points.length - 1];
  out.push({ kind: 'arrive', s: route.length, x: end.x, z: end.z, angleDeg: 0 });
  return out;
}
