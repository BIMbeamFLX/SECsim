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

/** Distance between the carriageway edge and the bridge parapet, metres. */
export const DECK_MARGIN_M = 0.35;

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
  /**
   * Bridges only, per segment: bit 1 drops the left parapet, bit 2 the right one, where
   * another deck joins at about the same level (slip roads merging). Absent if none does.
   */
  joined?: Uint8Array;
  /** One-segment Mercado link landing on the start or end of the curved deck. */
  marketLanding?: { deck: RoadPlan; start: boolean };
  /** Carriageway sharing the slab with this mapped pavement at Ponte do Bettencourt. */
  adjoiningDeck?: { road: RoadPlan; side: 1 | -1 };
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
// Marked crossings from the Bettencourt pavements across the two bank roads.
const BETTENCOURT_CROSSINGS = new Set(['w1429088035', 'w1429088036', 'w1429088037', 'w1429088038']);

/** Spacing of deck cross-sections, metres. */
export const DECK_SPACING_M = 6;
/** Away from its ends a deck stays this far above the ground below its centre line, metres. */
export const DECK_MIN_CLEAR_M = 0.12;

/** A parapet gives way where another deck lies this close outside the carriageway, metres. */
const JOIN_REACH_M = 0.6;
/** Largest height difference of two decks that still join without a parapet, metres. */
const JOIN_STEP_M = 0.6;

/** Longest stretch a deck reaches past the end of its way to land on the ground, metres. */
export const LANDING_MAX_M = 12;
/** Ground beyond a deck end that rises faster than this per metre is a blurred gorge bank. */
export const LANDING_GRADE = 0.3;
/** Smallest rise of such a bank for which the deck is extended, metres. */
export const LANDING_MIN_RISE_M = 1;
const LANDING_STEP_M = 1;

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

/**
 * Where a deck end lands: the top of a bank that rises steeply beyond it along path, which
 * starts at the end. The terrain grid blurs gorge edges, so the end of a bridge way often sits
 * metres below the road that continues it. Returns the points to append, or null if the ground
 * there is level, falls, or keeps climbing for LANDING_MAX_M.
 */
export function landingPoints(path: readonly Vec2[], groundAt: GroundAt): Vec2[] | null {
  if (path.length < 2) return null;
  const cum = cumulativeLength(path);
  const reach = Math.min(cum[cum.length - 1], LANDING_MAX_M);
  const base = groundAt(path[0][0], path[0][1]);
  let previous = base;
  let top = -1;
  for (let s = LANDING_STEP_M; s <= reach + 1e-9; s += LANDING_STEP_M) {
    const p = pointAt(path, cum, s);
    const y = groundAt(p.x, p.z);
    if (y - previous < LANDING_GRADE * LANDING_STEP_M) {
      top = s - LANDING_STEP_M;
      break;
    }
    previous = y;
  }
  if (top <= 0 || previous - base < LANDING_MIN_RISE_M) return null;
  const out: Vec2[] = [];
  for (let i = 1; i < path.length && cum[i] < top - 1e-6; i += 1) {
    out.push([path[i][0], path[i][1]]);
  }
  const p = pointAt(path, cum, top);
  out.push([p.x, p.z]);
  return out;
}

/** Path beyond a way end: the one way that continues it, else the straight extension. */
function outwardPath(end: Vec2, inner: Vec2, onward: readonly Vec2[] | null): Vec2[] {
  const path: Vec2[] = onward && onward.length > 1 ? [...onward] : [end];
  const length = cumulativeLength(path)[path.length - 1];
  if (length >= LANDING_MAX_M) return path;
  const [ax, az] = path.length > 1 ? path[path.length - 2] : inner;
  const [bx, bz] = path[path.length - 1];
  const step = Math.hypot(bx - ax, bz - az);
  if (step < 1e-6) return path;
  const rest = (LANDING_MAX_M - length) / step;
  path.push([bx + (bx - ax) * rest, bz + (bz - az) * rest]);
  return path;
}

/**
 * Bridge lines extended at their free ends to where the ground meets the deck (landingPoints).
 * An end continued by steps keeps its place: the stairs climb the bank themselves.
 */
function extendToLandings(
  members: readonly RoadPlan[],
  plans: readonly RoadPlan[],
  raws: readonly Vec2[][],
  groundAt: GroundAt,
): Vec2[][] {
  const memberSet = new Set(members.map((plan) => plan.index));
  const degree = new Map<string, number>();
  for (const plan of members) {
    const raw = raws[plan.index];
    for (const point of [raw[0], raw[raw.length - 1]]) {
      const key = nodeKey(point);
      degree.set(key, (degree.get(key) ?? 0) + 1);
    }
  }
  const others = new Map<string, { plan: number; k: number }[]>();
  for (const plan of plans) {
    if (memberSet.has(plan.index)) continue;
    raws[plan.index].forEach((point, k) => {
      const key = nodeKey(point);
      const list = others.get(key) ?? [];
      list.push({ plan: plan.index, k });
      others.set(key, list);
    });
  }
  function landing(end: Vec2, inner: Vec2): Vec2[] {
    const key = nodeKey(end);
    if ((degree.get(key) ?? 0) >= 2) return [];
    const touching = others.get(key) ?? [];
    let onward: Vec2[] | null = null;
    if (touching.length === 1) {
      const { plan, k } = touching[0];
      const raw = raws[plan];
      if (plans[plan].mode === 'steps') return [];
      if (k === 0) onward = raw;
      else if (k === raw.length - 1) onward = [...raw].reverse();
    }
    return landingPoints(outwardPath(end, inner, onward), groundAt) ?? [];
  }
  return members.map((plan) => {
    const raw = raws[plan.index];
    const before = landing(raw[0], raw[1]).reverse();
    const after = landing(raw[raw.length - 1], raw[raw.length - 2]);
    return before.length === 0 && after.length === 0 ? raw : [...before, ...raw, ...after];
  });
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
  paintedNodes: ReadonlySet<string>,
  gaps: readonly [number, number][],
): number[] {
  const out: number[] = [];
  for (const point of raw) {
    const key = nodeKey(point);
    if (!footNodes.has(key)) continue;
    const at = locateOnLine(plan.line, plan.cum, point[0], point[1]);
    if (at < ZEBRA_HALF_M + 1 || at > plan.length - ZEBRA_HALF_M - 1) continue;
    if (!paintedNodes.has(key)) {
      if (gaps.some(([a, b]) => at > a - ZEBRA_HALF_M && at < b + ZEBRA_HALF_M)) continue;
      if (out.some((other) => Math.abs(other - at) < ZEBRA_MIN_GAP_M)) continue;
    }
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
  // Via 25 de Abril passes below Rua das Cruzes. Its mapped ends are the mouths;
  // the surface DEM between them also contains the hillside street and its cuttings.
  if (plan.road.id === 'w110400116') {
    const portals: Portal[] = [];
    if (plan.startOpen) portals.push({ at: 0, into: 1 });
    if (plan.endOpen) portals.push({ at: total, into: -1 });
    return { from: 0, to: total, portals };
  }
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
  const decks = new Map<number, Vec2[]>();
  for (const [isBridge, mode, measure, threshold] of chained) {
    const members = plans.filter(
      (p) => p.mode === 'surface' && (isBridge ? p.road.bridge : p.road.tunnel && !p.road.bridge),
    );
    const lines = isBridge
      ? extendToLandings(members, plans, raws, groundAt)
      : members.map((p) => raws[p.index]);
    const results = solveChains(lines, groundAt);
    const best = maxByComponent(results, measure);
    // A mapped crossing can span several connected OSM ways. Preserve the deck at their
    // shared nodes, even when the original terrain raster hides the water beneath one way.
    const channelComponents = new Set(results.filter((_, i) => members[i].road.channelBridge)
      .map(result => result.component));
    members.forEach((plan, i) => {
      const result = results[i];
      if (!channelComponents.has(result.component) && (best.get(result.component) ?? -Infinity) < threshold) return;
      if (isBridge) decks.set(plan.index, lines[i]);
      plan.mode = mode;
      plan.startY = result.startY;
      plan.endY = result.endY;
      plan.startOpen = result.startOpen;
      plan.endOpen = result.endOpen;
    });
  }

  const touches = new Map<string, Touch[]>();
  const footNodes = new Set<string>();
  const paintedNodes = new Set<string>();
  for (const plan of plans) {
    const raw = raws[plan.index];
    if (!plan.style.vehicle || plan.mode === 'steps') {
      for (const point of raw) footNodes.add(nodeKey(point));
      if (BETTENCOURT_CROSSINGS.has(String(plan.road.id))) {
        for (const point of raw.slice(1, -1)) paintedNodes.add(nodeKey(point));
      }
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
    let line = filletLine(decks.get(plan.index) ?? raw, plan.style.filletM);
    if (plan.mode === 'bridge') line = resampleLine(line, DECK_SPACING_M);
    setLine(plan, line);
    const cuts: number[] = [];
    const paved = plan.style.vehicle && plan.style.surface === 'asphalt';
    const gaps = paved ? junctionGaps(plan, raw, touches, plans) : [];
    const zebras =
      paved && plan.mode === 'surface' && plan.style.widthM >= 5
        ? crossings(plan, raw, footNodes, paintedNodes, gaps)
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
      if (zebras.some((at) => Math.abs(mid - at) < ZEBRA_HALF_M)) plan.marked[i] = MARK_ZEBRA;
      else if (gaps.some(([a, b]) => mid > a && mid < b)) plan.marked[i] = MARK_NONE;
      if (mid > from && mid < to) plan.hidden[i] = 1;
    }
    setBounds(plan);
  }
  markJoins(plans, groundAt);
  const market = plans.find(p => p.road.id === 'w564839208' && p.mode === 'bridge');
  if (market) {
    for (const link of plans) {
      if (link.line.length !== 2 || link.mode !== 'surface') continue;
      const start = link.road.id === 'w702827869';
      if (!start && link.road.id !== 'w702827868') continue;
      const endpoint = market.line[start ? 0 : market.line.length - 1];
      const [x, z] = link.line[start ? 1 : 0];
      if (Math.hypot(x - endpoint[0], z - endpoint[1]) < 0.01) link.marketLanding = { deck: market, start };
    }
  }
  const bettencourt = plans.find(p => p.road.id === 'w110233698' && p.mode === 'bridge');
  if (bettencourt) {
    for (const [id, side] of [['w1429088032', 1], ['w1429088034', -1]] as const) {
      const pavement = plans.find(p => p.road.id === id && p.mode === 'bridge');
      if (!pavement) continue;
      pavement.adjoiningDeck = { road: bettencourt, side };
      // Both mapped footways run with the channel-facing edge on their left.
      pavement.joined = new Uint8Array(pavement.line.length - 1).fill(2);
      bettencourt.joined ??= new Uint8Array(bettencourt.line.length - 1);
      for (let i = 0; i < bettencourt.joined.length; i++) {
        bettencourt.joined[i] |= side === 1 ? 1 : 2;
      }
    }
  }
  return plans;
}

/** Whether the carriageway of another deck covers (x, z) within JOIN_STEP_M of height y. */
function otherDeckAt(
  decks: readonly RoadPlan[],
  self: RoadPlan,
  x: number,
  z: number,
  y: number,
  groundAt: GroundAt,
): boolean {
  for (const other of decks) {
    if (other === self || x < other.minX || x > other.maxX || z < other.minZ || z > other.maxZ) {
      continue;
    }
    const at = locateOnLine(other.line, other.cum, x, z);
    const p = pointAt(other.line, other.cum, at);
    if (Math.hypot(p.x - x, p.z - z) > other.style.widthM / 2) continue;
    if (Math.abs(deckHeight(other, at, p.x, p.z, groundAt) - y) <= JOIN_STEP_M) return true;
  }
  return false;
}

/** Fill RoadPlan.joined: parapets that would stand across a neighbouring deck. */
function markJoins(plans: readonly RoadPlan[], groundAt: GroundAt): void {
  const decks = plans.filter((plan) => plan.mode === 'bridge');
  for (const plan of decks) {
    const flags = new Uint8Array(Math.max(plan.line.length - 1, 0));
    const reach = plan.style.widthM / 2 + JOIN_REACH_M;
    for (let i = 0; i < flags.length; i += 1) {
      const [ax, az] = plan.line[i];
      const [bx, bz] = plan.line[i + 1];
      const length = Math.hypot(bx - ax, bz - az);
      if (length < 1e-6) continue;
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const nx = (bz - az) / length;
      const nz = -(bx - ax) / length;
      const y = deckHeight(plan, (plan.cum[i] + plan.cum[i + 1]) / 2, mx, mz, groundAt);
      for (const [side, bit] of [[1, 1], [-1, 2]] as const) {
        const x = mx + nx * side * reach;
        const z = mz + nz * side * reach;
        if (otherDeckAt(decks, plan, x, z, y, groundAt)) flags[i] |= bit;
      }
    }
    if (flags.some((flag) => flag !== 0)) plan.joined = flags;
  }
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
  const ribbon = ribbonShape(plan.line, plan.style.widthM / 2 + extraM);
  // The bank links turn at each abutment. Square ends leave triangles of
  // sidewalk between the lane and the deck. Match the parapet openings.
  if (plan.marketLanding && !extraM) {
    const { deck, start } = plan.marketLanding;
    const edges = ribbonEdges(deck, DECK_MARGIN_M);
    const i = start ? 0 : deck.line.length - 1;
    ribbon.quads.set(edges.left[i], start ? 2 : 0);
    ribbon.quads.set(edges.right[i], start ? 4 : 6);
  }
  return ribbon;
}
