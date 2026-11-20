/**
 * Turns the raw road list into build plans: style, rounded centre line, bridge and tunnel
 * profiles, and where markings pause at junctions. Pure functions.
 */
import type { Road, Vec2 } from '../../format';
import { resampleLine } from '../../mesh/roads';
import {
  cleanLine,
  cumulativeLength,
  filletLine,
  locateOnLine,
  offsetLine,
  pointAt,
  ribbonShape,
  splitLineAt,
  type RibbonEdges,
  type RibbonShape,
} from './path';
import { roadStyle, type RoadStyle, type Zone } from './style';

/** Ground height in metres at local (x, z). */
export type GroundAt = (x: number, z: number) => number;

/** How a road is built: on the terrain, as a bridge, hidden in a tunnel, or as stairs. */
export type RoadMode = 'surface' | 'bridge' | 'tunnel' | 'steps';

/** Everything the mesh builders need to know about one road. */
export interface RoadPlan {
  /** Position in the plan list; stable across loads. */
  index: number;
  road: Road;
  style: RoadStyle;
  mode: RoadMode;
  /** Centre line after cleaning, rounding and splitting. */
  line: Vec2[];
  /** Arc length at every point of line. */
  cum: Float64Array;
  length: number;
  /** Per segment: MARK_NONE near junctions, MARK_LANES elsewhere, MARK_ZEBRA on crossings. */
  marked: Uint8Array;
  /** Per segment: 1 where the road runs underground and is not drawn. */
  hidden: Uint8Array;
  /** Tunnel mouths on this road. */
  portals: Portal[];
  /** Draw priority 0..7 among roads of the same surface. */
  prio: number;
  /** Deck or tunnel floor height at both ends, metres (bridges and tunnels only). */
  startY: number;
  endY: number;
  /** Whether an end is a free abutment or portal, i.e. not joined to the same kind of way. */
  startOpen: boolean;
  endOpen: boolean;
  /** Bounding rectangle including the full width. */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** A tunnel mouth: where along the line it stands and which way the tunnel leads. */
export interface Portal {
  /** Arc length along the line, metres. */
  at: number;
  /** 1 if the tunnel continues towards the end of the line, -1 towards its start. */
  into: 1 | -1;
}

/** Options of planRoads. */
export interface PlanOptions {
  /** Zones where unpaved-by-tag footways get calçada. */
  oldTown?: readonly Zone[];
  /** Bridges whose deck never clears the ground by this much are built as plain roads. */
  minBridgeClearM?: number;
  /** Tunnels with less cover than this stay on the surface. */
  minTunnelCoverM?: number;
  /** A portal stands where the ground first rises this far above the tunnel floor. */
  portalCoverM?: number;
}

/** Values of RoadPlan.marked. */
export const MARK_NONE = 0;
export const MARK_LANES = 1;
export const MARK_ZEBRA = 2;

/** Half length of a zebra crossing along the road, metres. */
const ZEBRA_HALF_M = 1.6;
/** Closest two zebra crossings may lie on one road, metres. */
const ZEBRA_MIN_GAP_M = 30;

/** Spacing of deck cross-sections, metres. */
export const DECK_SPACING_M = 6;
/** Away from its ends a deck stays this far above the ground below its centre line, metres. */
export const DECK_MIN_CLEAR_M = 0.12;

const NODE_SCALE = 20;

function nodeKey(point: Vec2): string {
  return `${Math.round(point[0] * NODE_SCALE)},${Math.round(point[1] * NODE_SCALE)}`;
}

interface ChainNode {
  x: number;
  z: number;
  y: number;
  /** Indices into the member list, with the far node and the way length. */
  links: { other: number; length: number }[];
  ways: number;
}

interface ChainResult {
  startY: number;
  endY: number;
  startOpen: boolean;
  endOpen: boolean;
  /** Largest height of the profile above the ground along the way, metres. */
  clearance: number;
  /** Largest height of the ground above the profile along the way, metres. */
  cover: number;
  component: number;
}

/**
 * Heights along chains of connected ways. Free ends take the ground height, shared nodes relax
 * to the length-weighted mean of their neighbours, which is a straight line along a chain.
 */
function solveChains(lines: readonly Vec2[][], groundAt: GroundAt): ChainResult[] {
  const nodes: ChainNode[] = [];
  const byKey = new Map<string, number>();
  const ends: [number, number][] = [];
  const lengths: number[] = [];
  function nodeOf(point: Vec2): number {
    const key = nodeKey(point);
    let id = byKey.get(key);
    if (id === undefined) {
      id = nodes.length;
      byKey.set(key, id);
      nodes.push({ x: point[0], z: point[1], y: groundAt(point[0], point[1]), links: [], ways: 0 });
    }
    return id;
  }
  for (const line of lines) {
    const a = nodeOf(line[0]);
    const b = nodeOf(line[line.length - 1]);
    const cum = cumulativeLength(line);
    const length = Math.max(cum[cum.length - 1], 0.01);
    ends.push([a, b]);
    lengths.push(length);
    nodes[a].ways += 1;
    nodes[b].ways += 1;
    if (a !== b) {
      nodes[a].links.push({ other: b, length });
      nodes[b].links.push({ other: a, length });
    }
  }
  const component = nodes.map((_, i) => i);
  function find(i: number): number {
    let root = i;
    while (component[root] !== root) root = component[root];
    component[i] = root;
    return root;
  }
  for (const [a, b] of ends) component[find(a)] = find(b);
  for (let pass = 0; pass < 200; pass += 1) {
    let change = 0;
    for (const node of nodes) {
      if (node.ways < 2 || node.links.length < 2) continue;
      let sum = 0;
      let weight = 0;
      for (const link of node.links) {
        sum += nodes[link.other].y / link.length;
        weight += 1 / link.length;
      }
      const y = sum / weight;
      change = Math.max(change, Math.abs(y - node.y));
      node.y = y;
    }
    if (change < 0.005) break;
  }
  return lines.map((line, i) => {
    const [a, b] = ends[i];
    const samples = resampleLine(line, 4);
    const cum = cumulativeLength(samples);
    const total = cum[cum.length - 1] || 1;
    let clearance = -Infinity;
    let cover = -Infinity;
    for (let k = 0; k < samples.length; k += 1) {
      const y = nodes[a].y + (nodes[b].y - nodes[a].y) * (cum[k] / total);
      const ground = groundAt(samples[k][0], samples[k][1]);
      clearance = Math.max(clearance, y - ground);
      cover = Math.max(cover, ground - y);
    }
    return {
      startY: nodes[a].y,
      endY: nodes[b].y,
      startOpen: nodes[a].ways < 2,
      endOpen: nodes[b].ways < 2,
      clearance,
      cover,
      component: find(a),
    };
  });
}

function maxByComponent(results: readonly ChainResult[], value: (r: ChainResult) => number) {
  const best = new Map<number, number>();
  for (const result of results) {
    best.set(result.component, Math.max(best.get(result.component) ?? -Infinity, value(result)));
  }
  return best;
}

interface Touch {
  plan: number;
  end: boolean;
}

const MINOR_JOINS = new Set(['service', 'track', 'emergency_bay']);

/** Arc-length intervals of a marked road in which other vehicle roads join or cross. */
function junctionGaps(
  plan: RoadPlan,
  raw: readonly Vec2[],
  touches: Map<string, Touch[]>,
  plans: readonly RoadPlan[],
): [number, number][] {
  const gaps: [number, number][] = [];
  for (let k = 0; k < raw.length; k += 1) {
    const here = touches.get(nodeKey(raw[k]));
    if (!here) continue;
    const others = here.filter((t) => t.plan !== plan.index);
    if (others.length === 0) continue;
    const atEnd = k === 0 || k === raw.length - 1;
    if (others.length === 1 && atEnd && others[0].end) continue;
    let reach = 0;
    for (const other of others) {
      const joined = plans[other.plan];
      if (MINOR_JOINS.has(joined.road.kind)) continue;
      reach = Math.max(reach, joined.style.widthM / 2 + joined.style.sidewalkM + 1);
    }
    if (reach === 0) continue;
    const at = locateOnLine(plan.line, plan.cum, raw[k][0], raw[k][1]);
    gaps.push([at - reach, at + reach]);
  }
  return gaps;
}

/** Arc lengths at which footpaths meet a road away from its junctions. */
function crossings(
  plan: RoadPlan,
  raw: readonly Vec2[],
  footNodes: ReadonlySet<string>,
  gaps: readonly [number, number][],
): number[] {
  const out: number[] = [];
  for (const point of raw) {
    if (!footNodes.has(nodeKey(point))) continue;
    const at = locateOnLine(plan.line, plan.cum, point[0], point[1]);
    if (at < ZEBRA_HALF_M + 1 || at > plan.length - ZEBRA_HALF_M - 1) continue;
    if (gaps.some(([a, b]) => at > a - ZEBRA_HALF_M && at < b + ZEBRA_HALF_M)) continue;
    if (out.some((other) => Math.abs(other - at) < ZEBRA_MIN_GAP_M)) continue;
    out.push(at);
  }
  return out;
}

function setBounds(plan: RoadPlan): void {
  const reach = plan.style.widthM / 2 + plan.style.sidewalkM + 1.5;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of plan.line) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  plan.minX = minX - reach;
  plan.maxX = maxX + reach;
  plan.minZ = minZ - reach;
  plan.maxZ = maxZ + reach;
}

function setLine(plan: RoadPlan, line: Vec2[]): void {
  plan.line = line;
  plan.cum = cumulativeLength(line);
  plan.length = plan.cum[plan.cum.length - 1];
  plan.marked = new Uint8Array(Math.max(line.length - 1, 0)).fill(1);
  plan.hidden = new Uint8Array(Math.max(line.length - 1, 0));
}

/**
 * Where a tunnel way disappears: the stretch between the points at which the ground rises
 * coverM above the floor, seen from each free end. Returns the hidden interval and the portals.
 */
function tunnelInterval(
  plan: RoadPlan,
  groundAt: GroundAt,
  coverM: number,
): { from: number; to: number; portals: Portal[] } {
  const total = plan.length;
  const count = Math.max(2, Math.ceil(total / 2));
  let first = -1;
  let last = -1;
  for (let k = 0; k <= count; k += 1) {
    const at = (total * k) / count;
    const p = pointAt(plan.line, plan.cum, at);
    const floor = plan.startY + (plan.endY - plan.startY) * (k / count);
    if (groundAt(p.x, p.z) - floor < coverM) continue;
    if (first < 0) first = at;
    last = at;
  }
  const from = plan.startOpen ? (first < 0 ? total : first) : 0;
  const to = plan.endOpen ? (last < 0 ? 0 : last) : total;
  const portals: Portal[] = [];
  if (from < to) {
    if (plan.startOpen) portals.push({ at: from, into: 1 });
    if (plan.endOpen) portals.push({ at: to, into: -1 });
  } else if (plan.startOpen && !plan.endOpen) {
    portals.push({ at: total, into: 1 });
  } else if (!plan.startOpen && plan.endOpen) {
    portals.push({ at: 0, into: -1 });
  }
  return { from, to, portals };
}

/**
 * Plan every drawable road. The result keeps the input order (minus degenerate lines), so
 * meshes built from it are the same on every load.
 */
export function planRoads(
  roads: readonly Road[],
  groundAt: GroundAt,
  options: PlanOptions = {},
): RoadPlan[] {
  const minClear = options.minBridgeClearM ?? 1.2;
  const minCover = options.minTunnelCoverM ?? 3.5;
  const plans: RoadPlan[] = [];
  const raws: Vec2[][] = [];
  for (const road of roads) {
    if (!(road.width_m > 0)) continue;
    const raw = cleanLine(road.points);
    if (raw.length < 2) continue;
    const style = roadStyle(road, options.oldTown);
    const index = plans.length;
    const plan: RoadPlan = {
      index,
      road,
      style,
      mode: road.kind === 'steps' ? 'steps' : 'surface',
      line: raw,
      cum: new Float64Array(0),
      length: 0,
      marked: new Uint8Array(0),
      hidden: new Uint8Array(0),
      portals: [],
      prio: Math.min(7, style.rank * 2 + (index & 1)),
      startY: 0,
      endY: 0,
      startOpen: true,
      endOpen: true,
      minX: 0,
      maxX: 0,
      minZ: 0,
      maxZ: 0,
    };
    setLine(plan, raw);
    plans.push(plan);
    raws.push(raw);
  }

  const chained: [boolean, RoadMode, (r: ChainResult) => number, number][] = [
    [true, 'bridge', (r) => r.clearance, minClear],
    [false, 'tunnel', (r) => r.cover, minCover],
  ];
  for (const [isBridge, mode, measure, threshold] of chained) {
    const members = plans.filter(
      (p) => p.mode === 'surface' && (isBridge ? p.road.bridge : p.road.tunnel && !p.road.bridge),
    );
    const results = solveChains(members.map((p) => raws[p.index]), groundAt);
    const best = maxByComponent(results, measure);
    members.forEach((plan, i) => {
      const result = results[i];
      if ((best.get(result.component) ?? -Infinity) < threshold) return;
      plan.mode = mode;
      plan.startY = result.startY;
      plan.endY = result.endY;
      plan.startOpen = result.startOpen;
      plan.endOpen = result.endOpen;
    });
  }

  const touches = new Map<string, Touch[]>();
  const footNodes = new Set<string>();
  for (const plan of plans) {
    const raw = raws[plan.index];
    if (!plan.style.vehicle || plan.mode === 'steps') {
      for (const point of raw) footNodes.add(nodeKey(point));
      continue;
    }
    raw.forEach((point, k) => {
      const key = nodeKey(point);
      const list = touches.get(key) ?? [];
      list.push({ plan: plan.index, end: k === 0 || k === raw.length - 1 });
      touches.set(key, list);
    });
  }

  const portalCover = options.portalCoverM ?? 3;
  for (const plan of plans) {
    const raw = raws[plan.index];
    if (plan.mode === 'steps') {
      setBounds(plan);
      continue;
    }
    let line = filletLine(raw, plan.style.filletM);
    if (plan.mode === 'bridge') line = resampleLine(line, DECK_SPACING_M);
    setLine(plan, line);
    const cuts: number[] = [];
    const paved = plan.style.vehicle && plan.style.surface === 'asphalt';
    const gaps = paved ? junctionGaps(plan, raw, touches, plans) : [];
    const zebras =
      paved && plan.mode === 'surface' && plan.style.widthM >= 5
        ? crossings(plan, raw, footNodes, gaps)
        : [];
    cuts.push(...gaps.flat());
    for (const at of zebras) cuts.push(at - ZEBRA_HALF_M, at + ZEBRA_HALF_M);
    let from = 0;
    let to = 0;
    if (plan.mode === 'tunnel') {
      const cover = plan.style.vehicle ? portalCover : portalCover * 0.7;
      const interval = tunnelInterval(plan, groundAt, cover);
      from = interval.from;
      to = interval.to;
      plan.portals = interval.portals;
      if (from < to) cuts.push(from, to);
      else if (plan.portals.length === 0) plan.mode = 'surface';
    }
    if (cuts.length > 0) setLine(plan, splitLineAt(plan.line, cuts));
    for (let i = 0; i < plan.marked.length; i += 1) {
      const mid = (plan.cum[i] + plan.cum[i + 1]) / 2;
      if (gaps.some(([a, b]) => mid > a && mid < b)) plan.marked[i] = MARK_NONE;
      else if (zebras.some((at) => Math.abs(mid - at) < ZEBRA_HALF_M)) plan.marked[i] = MARK_ZEBRA;
      if (mid > from && mid < to) plan.hidden[i] = 1;
    }
    setBounds(plan);
  }
  return plans;
}

/** Top of a bridge deck at arc length s over the point (x, z) of its centre line. */
export function deckHeight(
  plan: RoadPlan,
  s: number,
  x: number,
  z: number,
  groundAt: GroundAt,
): number {
  const t = plan.length > 0 ? Math.min(Math.max(s / plan.length, 0), 1) : 0;
  const y = plan.startY + (plan.endY - plan.startY) * t;
  const fromEnd = Math.min(s, plan.length - s) / DECK_SPACING_M;
  const clear = DECK_MIN_CLEAR_M * Math.min(Math.max(fromEnd, 0), 1);
  return Math.max(y, groundAt(x, z) + clear);
}

/** The drawn stretches of a plan as separate lines; a road without a tunnel is one stretch. */
export function visibleRuns(plan: RoadPlan): Vec2[][] {
  const runs: Vec2[][] = [];
  let run: Vec2[] = [];
  for (let i = 0; i < plan.line.length - 1; i += 1) {
    if (plan.hidden[i]) {
      if (run.length > 1) runs.push(run);
      run = [];
      continue;
    }
    if (run.length === 0) run.push(plan.line[i]);
    run.push(plan.line[i + 1]);
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

/** Mitred edges of the carriageway widened by extraM; meant for smooth lines like decks. */
export function ribbonEdges(plan: RoadPlan, extraM = 0): RibbonEdges {
  return offsetLine(plan.line, plan.style.widthM / 2 + extraM);
}

/** Outline of the carriageway (extra = 0) or of a wider band around it; never folds. */
export function planRibbon(plan: RoadPlan, extraM = 0): RibbonShape {
  return ribbonShape(plan.line, plan.style.widthM / 2 + extraM);
}
