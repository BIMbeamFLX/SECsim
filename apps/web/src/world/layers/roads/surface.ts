/**
 * Road surfaces of one terrain tile: ribbons cut along the terrain triangles so that they lie
 * exactly in the ground, plus the tops of bridge decks. Pure functions, no three dependency.
 */
import { CutIndex, emitUncovered, makeCutShape, type CutShape } from './cut';
import { DECK_MARGIN_M, forEachDeckJoint } from './bridges';
import {
  clipToTerrain,
  drapeHeight,
  drapeNormal,
  cellColumn,
  cellRow,
  type CellRange,
  type DrapeGrid,
} from './drape';
import {
  deckHeight,
  MARK_NONE,
  MARK_ZEBRA,
  planRibbon,
  ribbonEdges,
  type GroundAt,
  type RoadPlan,
} from './network';
import type { RibbonShape } from './path';
import { SURFACES, type SurfaceId } from './style';

/** Geometry of one surface in one tile. */
export interface SurfaceArrays {
  positions: Float32Array;
  /** Normals scaled to the int16 range; use them as a normalized attribute. */
  normals: Int16Array;
  /**
   * Four int16 per vertex: offset to the left of the centre line and half carriageway width in
   * 1 / ROAD_UNITS_PER_M metres, distance along the road in 1 / ALONG_UNITS_PER_M metres
   * (wrapped every ALONG_WRAP_M), and feature + 8 * priority + 64 * surface index. On asphalt
   * the feature is the lane count (1..5), FEATURE_ZEBRA or FEATURE_WORN; on pavements 1 draws
   * the kerb, FEATURE_ZEBRA the flush landing; 0 is plain. Features 2 and 3 dress the walking routes with stone inlays.
   */
  road: Int16Array;
  /** Triangles of the base roads first, then the detail that is only drawn close up. */
  indices: Uint32Array;
  /** Number of indices that belong to the base roads. */
  baseIndexCount: number;
}

/** Surfaces of one tile; a surface without geometry is missing. */
export type TileSurfaces = Partial<Record<SurfaceId, SurfaceArrays>>;

/** Fixed-point scale of lateral offsets and widths in the road attribute. */
export const ROAD_UNITS_PER_M = 100;
/** Fixed-point scale of the distance along the road in the road attribute. */
export const ALONG_UNITS_PER_M = 64;
/** The distance along the road restarts at multiples of this; all painted patterns divide it. */
export const ALONG_WRAP_M = 99;

/** Feature value of a zebra crossing. */
export const FEATURE_ZEBRA = 6;
/** Feature value of unpainted asphalt that still shows wear and dusty edges. */
export const FEATURE_WORN = 7;

/** Reuse the stone ribbon and its metre coordinates, including on curves and steep grades. */
export const FEATURE_WAVE = 2;
export const FEATURE_BORDER = 3;

/** Feature of one segment of a road, see SurfaceArrays.road. */
export function segmentFeature(plan: RoadPlan, segment: number): number {
  const { road, style } = plan;
  if (plan.mode === 'surface' && (style.surface === 'cobble' || style.surface === 'calcada')) {
    if (road.kind === 'pedestrian' && road.name === 'Avenida Arriaga') return FEATURE_WAVE;
    if (road.kind === 'footway' && road.name === 'Promenade do Funchal') return FEATURE_BORDER;
    if (road.id === 'cowork-descent' || (road.kind === 'pedestrian' &&
      (road.name === 'Rua da Carreira' || road.name === 'Rua Doutor Fernão de Ornelas'))) {
      return FEATURE_BORDER;
    }
  }
  if (style.surface !== 'asphalt' || !style.vehicle) return 0;
  const mark = plan.marked[segment];
  if (mark === MARK_NONE) return 0;
  if (mark === MARK_ZEBRA) return FEATURE_ZEBRA;
  return plan.style.lanes > 0 ? Math.min(plan.style.lanes, 5) : FEATURE_WORN;
}

/**
 * Lift of the lowest surface above the terrain, metres. Overlapping surfaces are cut apart
 * (cut.ts), so the lifts below only order the hairline overlap that hides the cut.
 */
export const SURFACE_LIFT_M = 0.015;
/** Extra lift per surface in draw order, metres. */
export const SURFACE_STEP_M = 0.012;
/** Extra lift per priority step within a surface, metres. */
export const PRIORITY_STEP_M = 0.0015;

class Accumulator {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly road: number[] = [];
  readonly base: number[] = [];
  readonly detail: number[] = [];
}

interface Frame {
  ax: number;
  az: number;
  tx: number;
  tz: number;
  along: number;
  half: number;
  feature: number;
  lift: number;
  detail: boolean;
}

const quad = new Float64Array(8);
const normal = [0, 1, 0];

function isConvex(points: Float64Array, count: number): boolean {
  let sign = 0;
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    const k = (i + 2) % count;
    const cross =
      (points[j * 2] - points[i * 2]) * (points[k * 2 + 1] - points[j * 2 + 1]) -
      (points[j * 2 + 1] - points[i * 2 + 1]) * (points[k * 2] - points[j * 2]);
    if (Math.abs(cross) < 1e-9) continue;
    if (sign !== 0 && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return true;
}

/** Build the surfaces of the tile that owns the given cell range from the plans in members. */
export function buildTileSurfaces(
  plans: readonly RoadPlan[],
  members: readonly number[],
  drape: DrapeGrid,
  range: CellRange,
  groundAt: GroundAt,
): TileSurfaces {
  const accs = new Map<SurfaceId, Accumulator>();
  const minX = drape.xs[range.c0];
  const maxX = drape.xs[Math.min(range.c1, drape.nx - 1)];
  const minZ = drape.zs[range.r0];
  const maxZ = drape.zs[Math.min(range.r1, drape.nz - 1)];
  const seaY = drape.seaLevel + 0.05;
  let acc = new Accumulator();
  const frame: Frame = {
    ax: 0, az: 0, tx: 1, tz: 0, along: 0, half: 0, feature: 0, lift: 0, detail: false,
  };

  function target(surface: SurfaceId): Accumulator {
    let found = accs.get(surface);
    if (!found) {
      found = new Accumulator();
      accs.set(surface, found);
    }
    return found;
  }

  function pushVertex(x: number, y: number, z: number, nx: number, ny: number, nz: number): void {
    const dx = x - frame.ax;
    const dz = z - frame.az;
    acc.positions.push(x, y, z);
    acc.normals.push(Math.round(nx * 32767), Math.round(ny * 32767), Math.round(nz * 32767));
    const along = frame.along + dx * frame.tx + dz * frame.tz;
    acc.road.push(
      Math.round((dx * frame.tz - dz * frame.tx) * ROAD_UNITS_PER_M),
      Math.min(Math.round(along * ALONG_UNITS_PER_M), 32767),
      Math.round(frame.half * ROAD_UNITS_PER_M),
      frame.feature,
    );
  }

  function pushFan(first: number, count: number): void {
    const list = frame.detail ? acc.detail : acc.base;
    for (let k = 1; k < count - 1; k += 1) list.push(first, first + k, first + k + 1);
  }

  const sink = (points: Float64Array, count: number): void => {
    let above = false;
    const first = acc.positions.length / 3;
    for (let k = 0; k < count; k += 1) {
      const x = points[k * 2];
      const z = points[k * 2 + 1];
      const ground = drapeHeight(drape, x, z);
      if (ground > seaY) above = true;
      drapeNormal(drape, x, z, normal);
      pushVertex(x, ground + frame.lift, z, normal[0], normal[1], normal[2]);
    }
    if (!above) {
      acc.positions.length = first * 3;
      acc.normals.length = first * 3;
      acc.road.length = first * 4;
      return;
    }
    pushFan(first, count);
  };

  function setFrame(plan: RoadPlan, i: number): void {
    const a = plan.line[i];
    const b = plan.line[i + 1];
    const length = plan.cum[i + 1] - plan.cum[i] || 1;
    frame.ax = a[0];
    frame.az = a[1];
    frame.tx = (b[0] - a[0]) / length;
    frame.tz = (b[1] - a[1]) / length;
    frame.along = plan.cum[i] % ALONG_WRAP_M;
  }

  function loadQuad(shape: RibbonShape, i: number): boolean {
    let loX = Infinity;
    let hiX = -Infinity;
    let loZ = Infinity;
    let hiZ = -Infinity;
    for (let k = 0; k < 4; k += 1) {
      const x = shape.quads[i * 8 + k * 2];
      const z = shape.quads[i * 8 + k * 2 + 1];
      quad[k * 2] = x;
      quad[k * 2 + 1] = z;
      loX = Math.min(loX, x);
      hiX = Math.max(hiX, x);
      loZ = Math.min(loZ, z);
      hiZ = Math.max(hiZ, z);
    }
    return !(hiX < minX || loX > maxX || hiZ < minZ || loZ > maxZ);
  }

  interface Item {
    plan: RoadPlan;
    surface: SurfaceId;
    segment: number;
    feature: number;
    detail: boolean;
    shape: CutShape;
  }
  const items: Item[] = [];
  const deckCuts: CutShape[] = [];

  /**
   * Rank of a piece of ribbon: base roads over detail paths, then by surface, class priority
   * and plan; within a plan the carriageway beats the pavement and earlier segments win.
   */
  function rankOf(plan: RoadPlan, surface: SurfaceId, detail: boolean, top: number, at: number) {
    const group = ((detail ? 0 : 1) * SURFACES.length + SURFACES.indexOf(surface)) * 8 + plan.prio;
    return ((group * 16384 + (plan.index % 16384)) * 2 + top) * 4096 + (4095 - (at % 4096));
  }

  function collectRibbon(
    plan: RoadPlan,
    shape: RibbonShape,
    surface: SurfaceId,
    feature: (segment: number) => number,
    detail: boolean,
    top: number,
  ): void {
    const packed = 8 * plan.prio + 64 * SURFACES.indexOf(surface);
    const add = (points: Float64Array, segment: number, value: number, at: number): void => {
      const rank = rankOf(plan, surface, detail, top, at);
      const item = { plan, surface, segment, feature: value, detail };
      items.push({ ...item, shape: makeCutShape(points, rank) });
    };
    for (let i = 0; i < plan.line.length - 1; i += 1) {
      if (plan.hidden[i] || !loadQuad(shape, i)) continue;
      const value = feature(i) + packed;
      if (isConvex(quad, 4)) {
        add(quad.slice(), i, value, i);
      } else {
        add(quad.slice(0, 6), i, value, i);
        const second = quad.slice(0, 6);
        second.set(quad.subarray(4, 8), 2);
        add(second, i, value, i);
      }
    }
    for (let f = 0; f < shape.fans.length; f += 1) {
      const fan = shape.fans[f];
      const segment = shape.fanSegments[f];
      if (plan.hidden[segment] && plan.hidden[segment - 1]) continue;
      if (fan[0] < minX - 20 || fan[0] > maxX + 20 || fan[1] < minZ - 20 || fan[1] > maxZ + 20) {
        continue;
      }
      add(fan, segment, packed, 4095);
    }
  }

  function drapeItems(): void {
    const index = new CutIndex(items.map((item) => item.shape).concat(deckCuts));
    const piece = new Float64Array(32);
    for (const item of items) {
      const { plan, surface } = item;
      acc = target(surface);
      frame.half = plan.style.widthM / 2;
      frame.detail = item.detail;
      frame.lift =
        SURFACE_LIFT_M + SURFACES.indexOf(surface) * SURFACE_STEP_M + plan.prio * PRIORITY_STEP_M;
      frame.feature = item.feature;
      setFrame(plan, item.segment);
      emitUncovered(item.shape, index, (points, count) => {
        for (let k = 0; k < count * 2; k += 1) piece[k] = points[k];
        clipToTerrain(drape, piece, count, range, sink);
      });
    }
  }

  function deckTop(plan: RoadPlan): void {
    const edges = ribbonEdges(plan, DECK_MARGIN_M);
    acc = target(plan.style.surface);
    frame.half = plan.style.widthM / 2;
    frame.detail = false;
    frame.lift =
      SURFACE_LIFT_M +
      SURFACES.indexOf(plan.style.surface) * SURFACE_STEP_M +
      plan.prio * PRIORITY_STEP_M;
    const packed = 8 * plan.prio + 64 * SURFACES.indexOf(plan.style.surface);
    for (let i = 0; i < plan.line.length - 1; i += 1) {
      const a = plan.line[i];
      const b = plan.line[i + 1];
      // Bank paving otherwise clips through the sloping corners of the
      // Mercado deck. Cut the footprint even if the next tile owns its mesh.
      if (plan.road.id === 'w564839208') {
        deckCuts.push(makeCutShape(Float64Array.of(...edges.left[i], ...edges.right[i],
          ...edges.right[i + 1], ...edges.left[i + 1]), Infinity));
      }
      const col = cellColumn(drape, (a[0] + b[0]) / 2);
      const row = cellRow(drape, (a[1] + b[1]) / 2);
      if (col < range.c0 || col >= range.c1 || row < range.r0 || row >= range.r1) continue;
      setFrame(plan, i);
      frame.feature = segmentFeature(plan, i) + packed;
      const y0 = deckHeight(plan, plan.cum[i], a[0], a[1], groundAt) + frame.lift;
      const y1 = deckHeight(plan, plan.cum[i + 1], b[0], b[1], groundAt) + frame.lift;
      const slope = (y1 - y0) / (plan.cum[i + 1] - plan.cum[i] || 1);
      const scale = 1 / Math.hypot(slope, 1);
      const nx = -slope * frame.tx * scale;
      const nz = -slope * frame.tz * scale;
      const first = acc.positions.length / 3;
      pushVertex(edges.left[i][0], y0, edges.left[i][1], nx, scale, nz);
      pushVertex(edges.right[i][0], y0, edges.right[i][1], nx, scale, nz);
      pushVertex(edges.right[i + 1][0], y1, edges.right[i + 1][1], nx, scale, nz);
      pushVertex(edges.left[i + 1][0], y1, edges.left[i + 1][1], nx, scale, nz);
      pushFan(first, 4);
    }
    forEachDeckJoint(plan, groundAt, (a, b, c, segment) => {
      const p = plan.line[segment], q = plan.line[segment + 1];
      const col = cellColumn(drape, (p[0] + q[0]) / 2);
      const row = cellRow(drape, (p[1] + q[1]) / 2);
      if (col < range.c0 || col >= range.c1 || row < range.r0 || row >= range.r1) return;
      setFrame(plan, segment);
      frame.feature = packed;
      const first = acc.positions.length / 3;
      for (const [x, y, z] of [a, b, c]) pushVertex(x, y + frame.lift, z, 0, 1, 0);
      pushFan(first, 3);
    });
  }

  for (const index of members) {
    const plan = plans[index];
    if (plan.maxX < minX || plan.minX > maxX || plan.maxZ < minZ || plan.minZ > maxZ) continue;
    if (plan.mode === 'bridge') {
      deckTop(plan);
      continue;
    }
    // Stairs are solid flights (steps.ts); a paved ribbon below them would read as a ramp.
    if (plan.mode === 'steps') continue;
    if (plan.style.sidewalkM > 0) {
      collectRibbon(plan, planRibbon(plan, plan.style.sidewalkM), 'calcada',
        (segment) => plan.marked[segment] === MARK_ZEBRA ? FEATURE_ZEBRA : 1, false, 0);
    }
    collectRibbon(
      plan,
      planRibbon(plan),
      plan.style.surface,
      (segment) => segmentFeature(plan, segment),
      plan.style.detail,
      1,
    );
  }
  drapeItems();

  const out: TileSurfaces = {};
  for (const surface of SURFACES) {
    const found = accs.get(surface);
    if (!found || found.base.length + found.detail.length === 0) continue;
    const indices = new Uint32Array(found.base.length + found.detail.length);
    indices.set(found.base, 0);
    indices.set(found.detail, found.base.length);
    out[surface] = {
      positions: new Float32Array(found.positions),
      normals: new Int16Array(found.normals),
      road: new Int16Array(found.road),
      indices,
      baseIndexCount: found.base.length,
    };
  }
  return out;
}
