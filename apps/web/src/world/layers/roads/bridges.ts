/**
 * Bridges and viaducts: a deck slab with parapets between the abutments and piers down to the
 * ground. Footbridge railings use a solid collision envelope. Pure functions.
 */
import type { Road } from '../../format';
import { MeshBuilder, type Rgb, type Vec3 } from './builder';
import { deckHeight, planRoads, ribbonEdges, type GroundAt, type PlanOptions, type RoadPlan } from './network';
import { createOccupancy, type OccupancyTest } from './occupancy';
import { mitreNormals, pointAt } from './path';
/** Distance between the carriageway edge and the bridge parapet, metres. */
export const DECK_MARGIN_M = 0.35;

/** Cross-section of a bridge deck, metres. */
export interface DeckProfile {
  /** Half width between the inner faces of the parapets. */
  half: number;
  /** Thickness of a parapet. */
  wall: number;
  /** Height of the parapets above the deck. */
  parapet: number;
  /** Thickness of the deck slab. */
  depth: number;
  /** Distance between piers along the deck. */
  span: number;
}

/** Triangle mesh of one bridge for the physics world. */
export interface BridgeCollider {
  id: string | number;
  vertices: Float32Array;
  indices: Uint32Array;
}

const UP: Vec3 = [0, 1, 0];
const DOWN: Vec3 = [0, -1, 0];
const CONCRETE: Rgb = [0.9, 0.89, 0.86];
const CONCRETE_SHADE: Rgb = [0.6, 0.6, 0.6];
const SOFFIT: Rgb = [0.4, 0.4, 0.41];
const ROADWAY: Rgb = [0.16, 0.16, 0.17];
const PIER_MIN_HEIGHT_M = 2.5;
const PIER_FOOTING_M = 2;

/** Deck dimensions for a road: wide slabs for cars, light ones for footbridges. */
export function deckProfile(plan: RoadPlan): DeckProfile {
  const half = plan.style.widthM / 2 + DECK_MARGIN_M;
  if (!plan.style.vehicle) return { half, wall: 0.14, parapet: 1.1, depth: 0.4, span: 14 };
  const wide = plan.style.widthM >= 6;
  return { half, wall: 0.28, parapet: 0.95, depth: wide ? 1.5 : 0.9, span: wide ? 32 : 20 };
}

function addPiers(
  plan: RoadPlan,
  profile: DeckProfile,
  groundAt: GroundAt,
  builder: MeshBuilder,
  blocked?: OccupancyTest,
): void {
  const count = Math.floor(plan.length / profile.span);
  if (count < 1 && plan.length < profile.span * 0.75) return;
  const piers = Math.max(count, 1);
  const pitch = plan.length / (piers + 1);
  const wide = plan.style.vehicle;
  for (let k = 1; k <= piers; k += 1) {
    const s = k * pitch;
    const p = pointAt(plan.line, plan.cum, s);
    const top = deckHeight(plan, s, p.x, p.z, groundAt) - profile.depth;
    const ground = groundAt(p.x, p.z);
    if (top - ground < PIER_MIN_HEIGHT_M) continue;
    if (blocked?.(p.x, p.z, wide ? 1.5 : 0.5)) continue;
    const capM = wide ? 0.9 : 0;
    const across = wide ? Math.min(profile.half * 0.42, 2.4) : 0.22;
    const along = wide ? 0.7 : 0.22;
    builder.pillar(p.x, p.z, p.tx, p.tz, along, across, ground - PIER_FOOTING_M, top - capM,
      CONCRETE_SHADE);
    if (capM > 0) {
      builder.pillar(p.x, p.z, p.tx, p.tz, along + 0.25, profile.half * 0.8, top - capM, top,
        CONCRETE_SHADE);
    }
  }
}

/** Whether the parapet on a side (1 left, -1 right) of segment i gives way to another deck. */
function isJoined(plan: RoadPlan, i: number, side: number): boolean {
  return ((plan.joined?.[i] ?? 0) & (side === 1 ? 1 : 2)) !== 0;
}

// The three pedestrian crossings beside Praça da Autonomia, from land to sea.
const MOUTH_FOOTBRIDGES = new Set(['w453765531', 'w448147009', 'w448326456']);
// Carriageway and two adjoining pavements of Ponte do Bettencourt.
const BETTENCOURT_DECKS = new Set(['w110233698', 'w1429088032', 'w1429088034']);
const BETTENCOURT_IRON: Rgb = [0.13, 0.15, 0.15];
const RAIL_METAL: Rgb = [0.27, 0.40, 0.41];
const RAIL_KERB_M = 0.16;

/** Open pedestrian guard with a continuous handrail and two lower rails. */
function addGuard(builder: MeshBuilder, start: Vec3, end: Vec3, height: number, last: boolean,
  metal: Rgb): void {
  const dx = end[0] - start[0], dz = end[2] - start[2];
  const length = Math.hypot(dx, dz);
  if (length < 0.01) return;
  const tx = dx / length, tz = dz / length;
  const corner = (p: Vec3, side: number, y: number): Vec3 =>
    [p[0] + tz * side, p[1] + y, p[2] - tx * side];
  for (const top of [0.46, 0.76, height]) {
    const radius = top === height ? 0.032 : 0.021;
    const bottom = top - radius * 2;
    const a = corner(start, radius, top), b = corner(end, radius, top);
    const c = corner(end, -radius, top), d = corner(start, -radius, top);
    const e = corner(start, radius, bottom), f = corner(end, radius, bottom);
    const g = corner(end, -radius, bottom), h = corner(start, -radius, bottom);
    builder.quadFacing(a, b, c, d, UP, metal);
    builder.quadFacing(e, f, g, h, DOWN, metal);
    builder.quadFacing(a, b, f, e, [tz, 0, -tx], metal);
    builder.quadFacing(d, c, g, h, [-tz, 0, tx], metal);
  }
  const bays = Math.ceil(length / 1.8);
  for (let post = 0; post < bays + Number(last); post++) {
    const t = post / bays;
    const y = start[1] + (end[1] - start[1]) * t;
    builder.pillar(start[0] + dx * t, start[2] + dz * t, tx, tz, 0.035, 0.035,
      y + RAIL_KERB_M, y + height, metal);
  }
}

/** Stitch two independently sampled deck edges. Keep every edge vertex so there are no
 * gaps in either the visible slab or the triangle mesh the player walks on. */
export function forEachDeckJoint(plan: RoadPlan, groundAt: GroundAt,
  emit: (a: Vec3, b: Vec3, c: Vec3, pavementSegment: number) => void): void {
  if (!plan.adjoiningDeck) return;
  const { road, side } = plan.adjoiningDeck;
  function edge(deck: RoadPlan, left: boolean, reverse: boolean) {
    const edges = ribbonEdges(deck, DECK_MARGIN_M + deckProfile(deck).wall);
    const samples = (left ? edges.left : edges.right).map(([x, z], i) => {
      const centre = deck.line[i];
      const y = deckHeight(deck, deck.cum[i], centre[0], centre[1], groundAt);
      const t = deck.cum[i] / deck.length;
      return { t: reverse ? 1 - t : t, point: [x, y, z] as Vec3 };
    });
    return reverse ? samples.reverse() : samples;
  }
  const pavement = edge(plan, false, side === -1);
  const lane = edge(road, side === 1, false);
  let p = 0, r = 0;
  while (p + 1 < pavement.length || r + 1 < lane.length) {
    const a = pavement[p].point, b = lane[r].point;
    const segment = Math.min(p, pavement.length - 2);
    const nextP = pavement[p + 1], nextR = lane[r + 1];
    const c = nextP && (!nextR || nextP.t <= nextR.t)
      ? pavement[++p].point : lane[++r].point;
    const facesUp = (b[2] - a[2]) * (c[0] - a[0]) > (b[0] - a[0]) * (c[2] - a[2]);
    const first = facesUp ? a : b, second = facesUp ? b : a;
    emit(first, second, c, side === 1 ? segment : pavement.length - 2 - segment);
  }
}

/** Add deck, parapets and piers of one bridge plan to the builder. */
export function buildBridge(
  plan: RoadPlan,
  groundAt: GroundAt,
  builder: MeshBuilder,
  blocked?: OccupancyTest,
  purpose: 'render' | 'collision' = 'render',
): void {
  if (plan.mode !== 'bridge' || plan.line.length < 2) return;
  const profile = deckProfile(plan);
  const id = String(plan.road.id);
  const bettencourt = BETTENCOURT_DECKS.has(id);
  const openGuard = purpose === 'render' && (bettencourt || MOUTH_FOOTBRIDGES.has(id));
  const wallHeight = openGuard ? RAIL_KERB_M : profile.parapet;
  const normals = mitreNormals(plan.line);
  const outer = profile.half + profile.wall;
  const count = plan.line.length;
  const top = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    top[i] = deckHeight(plan, plan.cum[i], plan.line[i][0], plan.line[i][1], groundAt);
  }
  const at = (i: number, lateral: number, dy: number): Vec3 => {
    const reach = lateral * normals[i * 3 + 2];
    return [
      plan.line[i][0] + normals[i * 3] * reach,
      top[i] + dy,
      plan.line[i][1] + normals[i * 3 + 1] * reach,
    ];
  };
  for (let i = 0; i < count - 1; i += 1) {
    const j = i + 1;
    const left: Vec3 = [normals[i * 3], 0, normals[i * 3 + 1]];
    const right: Vec3 = [-left[0], 0, -left[2]];
    const h = wallHeight;
    const d = -profile.depth;
    builder.quadFacing(
      at(i, profile.half, 0), at(i, -profile.half, 0), at(j, -profile.half, 0),
      at(j, profile.half, 0), UP, ROADWAY,
    );
    builder.quadFacing(at(i, outer, d), at(i, -outer, d), at(j, -outer, d), at(j, outer, d),
      DOWN, SOFFIT);
    for (const side of [1, -1]) {
      const inward = side === 1 ? right : left;
      const outward = side === 1 ? left : right;
      const a = side * profile.half;
      const b = side * outer;
      if (isJoined(plan, i, side)) {
        builder.quadFacing(at(i, a, 0), at(j, a, 0), at(j, b, 0), at(i, b, 0), UP, ROADWAY);
        builder.quadFacing(at(i, b, d), at(j, b, d), at(j, b, 0), at(i, b, 0), outward,
          CONCRETE_SHADE);
        continue;
      }
      if (openGuard) {
        const axis = (a + b) / 2;
        addGuard(builder, at(i, axis, 0), at(j, axis, 0), profile.parapet,
          j === count - 1 || isJoined(plan, j, side), bettencourt ? BETTENCOURT_IRON : RAIL_METAL);
      }
      builder.quadFacing(at(i, a, 0), at(j, a, 0), at(j, a, h), at(i, a, h), inward,
        CONCRETE_SHADE, CONCRETE);
      builder.quadFacing(at(i, a, h), at(j, a, h), at(j, b, h), at(i, b, h), UP, CONCRETE);
      builder.quadFacing(at(i, b, d), at(j, b, d), at(j, b, h), at(i, b, h), outward,
        CONCRETE_SHADE, CONCRETE);
    }
  }
  const ends: [number, number][] = [[0, -1], [count - 1, 1]];
  for (const [i, direction] of ends) {
    const seg = Math.min(i, count - 2);
    const length = plan.cum[seg + 1] - plan.cum[seg] || 1;
    const facing: Vec3 = [
      (direction * (plan.line[seg + 1][0] - plan.line[seg][0])) / length,
      0,
      (direction * (plan.line[seg + 1][1] - plan.line[seg][1])) / length,
    ];
    // A shallow bearing spans the joint between independently triangulated decks.
    // Give it a small overlap on each side so an exact seam ray also finds the roadway.
    if (plan.road.channelBridge && !(i === 0 ? plan.startOpen : plan.endOpen)) {
      const edge = (side: number, along: number): Vec3 => {
        const p = at(i, side * profile.half, -0.018);
        return [p[0] + facing[0] * along, p[1], p[2] + facing[2] * along];
      };
      builder.quadFacing(edge(-1, -0.14), edge(1, -0.14), edge(1, 0.14), edge(-1, 0.14),
        UP, ROADWAY);
    }
    const d = -profile.depth;
    builder.quadFacing(at(i, outer, d), at(i, -outer, d), at(i, -outer, 0), at(i, outer, 0),
      facing, CONCRETE_SHADE);
    for (const side of [1, -1]) {
      if (isJoined(plan, seg, side)) continue;
      builder.quadFacing(
        at(i, side * profile.half, 0), at(i, side * outer, 0),
        at(i, side * outer, wallHeight), at(i, side * profile.half, wallHeight),
        facing, CONCRETE,
      );
    }
  }
  addPiers(plan, profile, groundAt, builder, blocked);
  forEachDeckJoint(plan, groundAt, (a, b, c) => {
    builder.triangle(a, b, c, ROADWAY);
    const underside = (v: Vec3): Vec3 => [v[0], v[1] - 0.4, v[2]];
    builder.triangle(underside(b), underside(a), underside(c), SOFFIT);
  });
}

/** Test for ground-level carriageways, used to keep piers off the roads below a bridge. */
export function createPierBlocker(plans: readonly RoadPlan[]): OccupancyTest {
  return createOccupancy(plans, (plan) => plan.mode === 'surface' && plan.style.vehicle);
}

/**
 * Collider meshes of all bridges, including a continuous barrier across open railings: deck, parapets
 * and piers. Pass the same roads and ground function the layer uses.
 */
export function buildBridgeColliders(
  roads: readonly Road[],
  groundAt: GroundAt,
  options: PlanOptions = {},
): BridgeCollider[] {
  const plans = planRoads(roads, groundAt, options);
  const blocked = createPierBlocker(plans);
  const out: BridgeCollider[] = [];
  for (const plan of plans) {
    if (plan.mode !== 'bridge') continue;
    const builder = new MeshBuilder();
    buildBridge(plan, groundAt, builder, blocked, 'collision');
    const arrays = builder.toArrays();
    if (arrays.indices.length === 0) continue;
    out.push({ id: plan.road.id, vertices: arrays.positions, indices: arrays.indices });
  }
  return out;
}
