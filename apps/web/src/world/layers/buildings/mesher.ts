import { passageWall } from '../../waterfront-passages';
/**
 * Building geometry in four detail levels. Pure: plain arrays in, plain arrays out.
 * Walls stand exactly on the outline and reach from footprint.baseY to footprint.roofY, the
 * same solid the physics uses (mesh/buildings.ts buildWallTiles). Everything else (roofs,
 * parapets, towers, balconies, awnings, roof clutter) is decoration without collision.
 */
import { ShapeUtils, Vector2 } from 'three';
import { emitBancoDePortugal } from './bancoDePortugal';
import { emitMercadoFront } from './mercadoFront';
import { mulberry32 } from '../../../util/random';
import { pointInRing } from '../../footprints';
import type { Building, Vec2 } from '../../format';
import { prepareFootprint, type Footprint, type GroundSampler } from '../../mesh/buildings';
import {
  emitAwnings,
  emitBalconies,
  emitBands,
  emitCollector,
  emitCornice,
  emitGuardTowers,
  emitSaoTiago,
  emitPediment,
  emitRoofUse,
  emitSpireTower,
  hasBalconyGeometry,
} from './extras';
import { findSharedWalls, planWall, type WallLayout } from './layout';
import {
  coverByRects,
  fitsBoxRoof,
  insetRing,
  MAX_RISE_M,
  orientedBox,
  pitchProfile,
  rectPoint,
  ringArea,
  ringCentre,
  simplifyRing,
  type RoofRect,
} from './roof';
import {
  BANCO_DE_PORTUGAL,
  buildingSeed,
  Facade,
  Flag,
  styleBuilding,
  Surface,
  type BuildingStyle,
  type Rgb,
  type RoofKind,
  type Zoning,
} from './style';
import {
  at,
  axis,
  DOWN,
  groundExtra,
  UP,
  Writer,
  type BuildingArrays,
  type Vec3,
} from './writer';

export type { BuildingArrays } from './writer';

/**
 * Detail level: 0 full, 1 simplified roofs, 2 massing only, 3 far massing (the outline
 * straightened to about a metre and one roof plane, for buildings a few pixels wide).
 */
export type Detail = 0 | 1 | 2 | 3;

/** A corner of the outline may move this far in the far massing, metres. */
export const FAR_OUTLINE_TOLERANCE_M = 1.2;

/** A building with everything decided, ready to be meshed at any detail level. */
export interface BuildingPlan {
  building: Building;
  footprint: Footprint;
  style: BuildingStyle;
  /** Roof that is actually built; may differ from style.roofKind. */
  roofKind: RoofKind;
  box: RoofRect;
  /** Rectangles that carry pitched roofs. */
  rects: RoofRect[];
  /** Inner ring of a perimeter roof or of a parapet, same vertex order as the outline. */
  inset: Vec2[] | null;
  insetM: number;
  /** Mean of the outline vertices. */
  x: number;
  z: number;
  seed32: number;
  /** Outer ring without the vertices on straight walls: one edge per wall. */
  outline: Vec2[];
  /** Cached triangulation of the roof cap, indices into [outer, ...holes]. */
  cap: number[] | null;
  /** Opening layout per edge of the outline. */
  layouts: WallLayout[];
  /** Height already faced by another building on this directed edge. */
  facedTo?: Map<number, number>;
  /** Edge of the outline with the main front, -1 for none. */
  front: number;
}

const FASCIA_M = 0.1;
const RIDGE_HALF_WIDTH_M = 0.15;
const RIDGE_LIFT_M = 0.04;
const PARAPET_THICKNESS_M = 0.22;
const CHIMNEY_TOP: Rgb = [70, 62, 56];

function edgeLength(ring: readonly Vec2[], i: number): number {
  const a = ring[i];
  const b = ring[(i + 1) % ring.length];
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/**
 * Front of a church: the long wall across the main axis at the end without an apse, that is
 * where the single straight end wall is longer. Returns the edge index or -1.
 */
export function findFrontEdge(outer: readonly Vec2[], box: RoofRect): number {
  let best = -1;
  let bestLength = Math.max(2.5, box.halfW * 0.7);
  for (let i = 0; i < outer.length; i += 1) {
    const a = outer[i];
    const b = outer[(i + 1) % outer.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length <= bestLength) continue;
    const along = Math.abs(((b[0] - a[0]) * box.ux + (b[1] - a[1]) * box.uz) / length);
    if (along > 0.35) continue;
    const mx = (a[0] + b[0]) / 2 - box.cx;
    const mz = (a[1] + b[1]) / 2 - box.cz;
    if (Math.abs(mx * box.ux + mz * box.uz) < box.halfL * 0.6) continue;
    best = i;
    bestLength = length;
  }
  return best;
}

function planLayouts(plan: BuildingPlan, shared: readonly boolean[] | null): WallLayout[] {
  const outline = plan.outline;
  return outline.map((_, i) => {
    const layout = planWall(
      plan.style,
      plan.seed32,
      i,
      edgeLength(outline, i),
      shared ? shared[i] : false,
    );
    if (i === plan.front && !layout.shared) layout.front = true;
    return layout;
  });
}

/** Decide style, roof type and roof layout of one building; null if the outline is unusable. */
export function planBuilding(
  building: Building,
  groundAt: GroundSampler,
  foundationM: number,
  zoning: Zoning,
  worldSeed: number,
): BuildingPlan | null {
  const footprint = prepareFootprint(building, groundAt, foundationM);
  if (!footprint) return null;
  const outer = footprint.outer;
  const areaM2 = ringArea(outer);
  const box = orientedBox(outer);
  const boxArea = box.halfL * box.halfW * 4;
  const fill = boxArea > 0 ? Math.min(1, areaM2 / boxArea) : 0;
  const [x, z] = ringCentre(outer);
  const style = styleBuilding(
    building,
    { x, z, groundY: footprint.groundMinY, areaM2, fill, hasHoles: footprint.holes.length > 0 },
    zoning,
    worldSeed,
  );

  let roofKind = style.roofKind;
  let rects: RoofRect[] = [];
  let inset: Vec2[] | null = null;
  let insetM = 0;
  if (roofKind === 'hip' || roofKind === 'gable' || roofKind === 'skillion') {
    if (box.halfW * 2 < 2.2) roofKind = 'flat';
    else if (fill >= 0.8 && fitsBoxRoof(outer, box)) rects = [box];
    else {
      rects = coverByRects(outer, box);
      if (rects.length === 0 && style.facade === Facade.Church) {
        rects = [{ ...box, halfL: box.halfL * 0.97, halfW: box.halfW * 0.6 }];
        roofKind = 'gable';
      } else if (rects.length === 0) roofKind = 'perimeter';
      else if (rects.length > 1 || roofKind === 'skillion') roofKind = 'hip';
    }
  }
  if (roofKind === 'perimeter') {
    insetM = Math.min(3.2, Math.max(1.2, Math.sqrt(areaM2) * 0.16));
    inset = insetRing(outer, insetM);
    if (!inset) {
      insetM /= 2;
      inset = insetRing(outer, insetM);
    }
    const ring = inset;
    const clear =
      ring !== null &&
      footprint.holes.every((hole) => hole.every(([hx, hz]) => pointInRing(ring, hx, hz)));
    if (!clear) {
      inset = null;
      roofKind = 'flat';
    }
  }
  if (roofKind === 'flat') {
    insetM = PARAPET_THICKNESS_M;
    inset = footprint.holes.length === 0 ? insetRing(outer, insetM) : null;
  }
  const outline = simplifyRing(outer);
  const plan: BuildingPlan = {
    building,
    footprint,
    style,
    roofKind,
    box,
    rects,
    inset,
    insetM,
    x,
    z,
    seed32: buildingSeed(building.id, worldSeed),
    outline,
    cap: null,
    layouts: [],
    front: style.facade === Facade.Church ? findFrontEdge(outline, box) : -1,
  };
  plan.layouts = planLayouts(plan, null);
  return plan;
}

/**
 * Find the walls that touch a neighbour among all plans and blank them: no windows and no
 * balconies on party walls. Call once after planning the whole world.
 */
export function linkNeighbours(plans: readonly BuildingPlan[]): void {
  // A mapped complex may have distinct roofs over the same outward-facing wall.
  // Work upwards from the lowest foundation so each exposed vertical band has one owner.
  const topped = new Map<string, number>();
  for (const plan of [...plans].sort((a, b) => a.footprint.baseY - b.footprint.baseY)) {
    plan.outline.forEach((start, i, ring) => {
      const end = ring[(i + 1) % ring.length];
      const key = `${start[0]},${start[1]}>${end[0]},${end[1]}`;
      const previous = topped.get(key) ?? -Infinity;
      if (previous > plan.footprint.baseY) (plan.facedTo ??= new Map()).set(i, previous);
      topped.set(key, Math.max(previous, plan.footprint.roofY));
    });
  }
  const shared = findSharedWalls(plans);
  plans.forEach((plan, index) => {
    if (shared[index].some((value) => value)) plan.layouts = planLayouts(plan, shared[index]);
  });
}

/** Whether the outline turns by more than about 25 degrees at vertex i. */
function isCorner(ring: readonly Vec2[], i: number): boolean {
  const n = ring.length;
  const p = ring[(i + n - 1) % n];
  const a = ring[i];
  const b = ring[(i + 1) % n];
  const l0 = Math.hypot(a[0] - p[0], a[1] - p[1]);
  const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l0 < 1e-6 || l1 < 1e-6) return false;
  return ((a[0] - p[0]) * (b[0] - a[0]) + (a[1] - p[1]) * (b[1] - a[1])) / (l0 * l1) < 0.9;
}

function emitWalls(w: Writer, plan: BuildingPlan, detail: Detail, topY: number): void {
  const { holes } = plan.footprint;
  const tint = plan.style.wall;
  [plan.outline, ...holes].forEach((ring, ringIndex) => {
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      if (length < 1e-6) continue;
      const baseY = (ringIndex === 0 ? plan.facedTo?.get(i) : undefined) ?? plan.footprint.baseY;
      if (baseY >= topY) continue;
      if (ringIndex === 0 && plan.building.id === 'r1756819') {
        emitMercadoFront(w, a, b, baseY, topY, detail);
        continue;
      }
      w.corners = (isCorner(ring, i) ? 1 : 0) + (isCorner(ring, (i + 1) % ring.length) ? 2 : 0);
      if (ringIndex === 0) {
        w.layout(plan.layouts[i] ?? null, hasBalconyGeometry(plan, i, detail));
      } else {
        const layout = planWall(plan.style, plan.seed32, ringIndex * 1000 + i, length, false);
        layout.balcony = 0;
        w.layout(layout);
      }
      const gap = passageWall(plan.building.id,a,b,w.groundAt);
      if (gap) {
        const outward: Vec3 = [-dz,0,dx];
        w.wall(a,gap.left,baseY,topY,Surface.Wall,tint,outward);
        w.wall(gap.right,b,baseY,topY,Surface.Wall,tint,outward);
        if (gap.lintel < topY) w.wall(gap.left,gap.right,gap.lintel,topY,Surface.Wall,tint,outward);
        continue;
      }
      const groundA = w.groundAt(a[0], a[1]);
      const groundB = w.groundAt(b[0], b[1]);
      const ground = (groundA + groundB) / 2;
      const ea = groundExtra(groundA - ground);
      const eb = groundExtra(groundB - ground);
      w.face(
        [
          [a[0], baseY, a[1]],
          [b[0], baseY, b[1]],
          [b[0], topY, b[1]],
          [a[0], topY, a[1]],
        ],
        [0, baseY, length, baseY, length, topY, 0, topY],
        Surface.Wall,
        tint,
        [-dz, 0, dx],
        length,
        ground,
        [ea, eb, eb, ea],
      );
    }
  });
  w.layout(null);
  w.corners = 0;
}

function capTriangles(plan: BuildingPlan): number[] {
  if (plan.cap) return plan.cap;
  const { outer, holes } = plan.footprint;
  const contour = outer.map(([x, z]) => new Vector2(x, z));
  const holeContours = holes.map((hole) => hole.map(([x, z]) => new Vector2(x, z)));
  plan.cap = ShapeUtils.triangulateShape(contour, holeContours).flat();
  return plan.cap;
}

function emitTriangulated(
  w: Writer,
  points: readonly Vec2[],
  triangles: readonly number[],
  y: number,
  box: RoofRect,
  surface: number,
  tint: Rgb,
): void {
  const first = points.map(([x, z]) => {
    const dx = x - box.cx;
    const dz = z - box.cz;
    const u = dx * box.ux + dz * box.uz;
    const v = -dx * box.uz + dz * box.ux;
    return w.vertex([x, y, z], UP, u, v, surface, tint);
  });
  for (let i = 0; i < triangles.length; i += 3) {
    const p = points[triangles[i]];
    const q = points[triangles[i + 1]];
    const r = points[triangles[i + 2]];
    const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
    const i0 = first[triangles[i]];
    const i1 = first[triangles[i + 1]];
    const i2 = first[triangles[i + 2]];
    if (up >= 0) w.indices.push(i0, i1, i2);
    else w.indices.push(i0, i2, i1);
  }
}

function emitCap(w: Writer, plan: BuildingPlan, y: number, surface: number, tint: Rgb): void {
  const { outer, holes } = plan.footprint;
  emitTriangulated(w, [outer, ...holes].flat(), capTriangles(plan), y, plan.box, surface, tint);
}

function emitStrip(w: Writer, p: Vec3, q: Vec3, tint: Rgb): void {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const dz = q[2] - p[2];
  const length = Math.hypot(dx, dy, dz);
  const flat = Math.hypot(dx, dz);
  if (length < 0.3 || flat < 1e-3) return;
  const lx = (dz / flat) * RIDGE_HALF_WIDTH_M;
  const lz = (-dx / flat) * RIDGE_HALF_WIDTH_M;
  const y0 = p[1] + RIDGE_LIFT_M;
  const y1 = q[1] + RIDGE_LIFT_M;
  w.face(
    [
      [p[0] - lx, y0, p[2] - lz],
      [p[0] + lx, y0, p[2] + lz],
      [q[0] + lx, y1, q[2] + lz],
      [q[0] - lx, y1, q[2] - lz],
    ],
    [-1, 0, 1, 0, 1, length, -1, length],
    Surface.Ridge,
    tint,
    UP,
  );
}

/** Hip or gable roof on a rectangle; the eave line sits at y0 on the rectangle edge. */
function emitPitched(
  w: Writer,
  rect: RoofRect,
  gable: boolean,
  y0: number,
  detail: Detail,
  style: BuildingStyle,
): void {
  const { roof, wall, trim } = style;
  const { f, e, r, t, ye, yr } = pitchProfile(rect, style.pitchTan, style.overhangM, gable, y0);
  const slope = Math.hypot(1, t);
  const run = e - r;

  for (const s of [1, -1]) {
    const points: Vec3[] = [at(rect, -e * s, f * s, ye), at(rect, e * s, f * s, ye)];
    const uv = [-e, 0, e, 0];
    points.push(at(rect, r * s, 0, yr));
    uv.push(r, f * slope);
    if (r > 0) {
      points.push(at(rect, -r * s, 0, yr));
      uv.push(-r, f * slope);
    }
    w.face(points, uv, Surface.RoofTile, roof, UP);
    if (gable) {
      const hl = rect.halfL * s;
      w.face(
        [at(rect, hl, -rect.halfW, y0), at(rect, hl, rect.halfW, y0), at(rect, hl, 0, yr)],
        [-rect.halfW, y0, rect.halfW, y0, 0, yr],
        Surface.Plain,
        wall,
        axis(rect, s, 0),
      );
    } else if (run > 0) {
      w.face(
        [at(rect, e * s, f * s, ye), at(rect, e * s, -f * s, ye), at(rect, r * s, 0, yr)],
        [-f, 0, f, 0, 0, run * slope],
        Surface.RoofTile,
        roof,
        UP,
      );
    }
  }
  if (detail !== 0) return;

  const yb = ye - FASCIA_M;
  const corners: [number, number][] = [[-e, -f], [e, -f], [e, f], [-e, f]];
  w.face(
    corners.map(([a, b]) => at(rect, a, b, yb)),
    [-e, -f, e, -f, e, f, -e, f],
    Surface.Plain,
    trim,
    DOWN,
  );
  for (let i = 0; i < 4; i += 1) {
    if (gable && i % 2 === 1) continue;
    const [a0, b0] = corners[i];
    const [a1, b1] = corners[(i + 1) % 4];
    const length = Math.hypot(a1 - a0, b1 - b0);
    w.face(
      [at(rect, a0, b0, yb), at(rect, a1, b1, yb), at(rect, a1, b1, ye), at(rect, a0, b0, ye)],
      [0, yb, length, yb, length, ye, 0, ye],
      Surface.Plain,
      trim,
      axis(rect, a0 + a1, b0 + b1),
    );
  }
  if (r > 0) emitStrip(w, at(rect, -r, 0, yr), at(rect, r, 0, yr), roof);
  if (!gable) {
    for (const sa of [1, -1]) {
      for (const sb of [1, -1]) {
        emitStrip(w, at(rect, e * sa, f * sb, ye), at(rect, r * sa, 0, yr), roof);
      }
    }
  }
}

function emitSkillion(w: Writer, rect: RoofRect, y0: number, style: BuildingStyle): void {
  const o = Math.min(style.overhangM, 0.25);
  const { halfL: l, halfW: h } = rect;
  const t = Math.min(0.24, 2.2 / (2 * h));
  const yLow = y0 - o * t;
  const yHigh = y0 + 2 * h * t;
  w.face(
    [
      at(rect, -l, h + o, yLow),
      at(rect, l, h + o, yLow),
      at(rect, l, -h, yHigh),
      at(rect, -l, -h, yHigh),
    ],
    [-l, 0, l, 0, l, (2 * h + o) * Math.hypot(1, t), -l, (2 * h + o) * Math.hypot(1, t)],
    Surface.RoofTile,
    style.roof,
    UP,
  );
  for (const s of [1, -1]) {
    w.face(
      [at(rect, l * s, h, y0), at(rect, l * s, -h, y0), at(rect, l * s, -h, yHigh)],
      [h, y0, -h, y0, -h, yHigh],
      Surface.Plain,
      style.wall,
      axis(rect, s, 0),
    );
  }
  w.face(
    [at(rect, -l, -h, y0), at(rect, l, -h, y0), at(rect, l, -h, yHigh), at(rect, -l, -h, yHigh)],
    [-l, y0, l, y0, l, yHigh, -l, yHigh],
    Surface.Plain,
    style.wall,
    axis(rect, 0, -1),
  );
}

function emitChimney(w: Writer, plan: BuildingPlan): void {
  const rect = plan.rects[0];
  const random = mulberry32(plan.seed32 ^ 0x51ed);
  const a = (random() - 0.5) * rect.halfL;
  const b = (random() < 0.5 ? -1 : 1) * rect.halfW * 0.4;
  const [cx, cz] = rectPoint(rect, a, b);
  const y0 = plan.footprint.roofY;
  const top = y0 + rect.halfW * Math.min(plan.style.pitchTan, MAX_RISE_M / rect.halfW) + 0.55;
  const stack: RoofRect = { cx, cz, ux: rect.ux, uz: rect.uz, halfL: 0.38, halfW: 0.26 };
  w.box(stack, y0, top, Surface.Plain, plan.style.wall, Surface.Plain, CHIMNEY_TOP);
  const capRect: RoofRect = { ...stack, halfL: 0.46, halfW: 0.34 };
  w.box(capRect, top, top + 0.09, Surface.Plain, plan.style.trim, Surface.Plain, CHIMNEY_TOP);
}

function emitParapet(w: Writer, plan: BuildingPlan): void {
  const outer = plan.footprint.outer;
  const inner = plan.inset ?? outer;
  const y0 = plan.footprint.roofY;
  const y1 = y0 + plan.style.parapetM;
  const tint = plan.style.wall;
  for (let i = 0; i < outer.length; i += 1) {
    const j = (i + 1) % outer.length;
    const a = outer[i];
    const b = outer[j];
    const p = inner[i];
    const q = inner[j];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1e-6) continue;
    w.face(
      [[q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]]],
      [0, y0, length, y0, length, y1, 0, y1],
      Surface.Plain,
      tint,
      [b[1] - a[1], 0, -(b[0] - a[0])],
    );
    if (!plan.inset) continue;
    w.face(
      [[a[0], y1, a[1]], [b[0], y1, b[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]],
      [0, y1, length, y1, length, y1 + plan.insetM, 0, y1 + plan.insetM],
      Surface.Plain,
      tint,
      UP,
    );
  }
}

function emitRoofClutter(w: Writer, plan: BuildingPlan): void {
  const box = plan.box;
  if (box.halfW < 5 || plan.building.kind === 'roof' || plan.building.kind === 'ruins') return;
  const random = mulberry32(plan.seed32 ^ 0xc1a7);
  const count = 1 + Math.floor(random() * 3);
  const y0 = plan.footprint.roofY;
  const outer = plan.footprint.outer;
  for (let i = 0; i < count; i += 1) {
    const a = (random() - 0.5) * 1.3 * box.halfL;
    const b = (random() - 0.5) * 1.3 * box.halfW;
    const halfL = i === 0 ? 1.6 + random() * 1.2 : 0.5 + random() * 0.6;
    const halfW = i === 0 ? 1.2 + random() * 0.6 : 0.5 + random() * 0.4;
    const height = i === 0 ? 2.3 + random() * 0.5 : 0.7 + random() * 0.8;
    const [cx, cz] = rectPoint(box, a, b);
    const item: RoofRect = { cx, cz, ux: box.ux, uz: box.uz, halfL, halfW };
    const margin = 0.6;
    const inside = [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([sa, sb]) => {
      const [x, z] = rectPoint(item, sa * (halfL + margin), sb * (halfW + margin));
      return pointInRing(outer, x, z);
    });
    if (!inside) continue;
    const tint: Rgb = i === 0 ? plan.style.wall : [150, 152, 150];
    w.box(item, y0, y0 + height, Surface.Plain, tint, Surface.RoofFlat, plan.style.roof);
  }
}

function emitPerimeter(w: Writer, plan: BuildingPlan): void {
  const { outer, holes } = plan.footprint;
  const inner = plan.inset;
  if (!inner) return;
  const y0 = plan.footprint.roofY;
  const t = Math.min(plan.style.pitchTan, 0.5);
  const y1 = y0 + plan.insetM * t;
  const slope = Math.hypot(1, t);
  const tint = plan.style.roof;
  for (let i = 0; i < outer.length; i += 1) {
    const j = (i + 1) % outer.length;
    const a = outer[i];
    const b = outer[j];
    const p = inner[i];
    const q = inner[j];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) continue;
    const up = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / length;
    const uq = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / length;
    w.face(
      [[a[0], y0, a[1]], [b[0], y0, b[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]],
      [0, 0, length, 0, uq, plan.insetM * slope, up, plan.insetM * slope],
      Surface.RoofTile,
      tint,
      UP,
    );
  }
  const contour = inner.map(([x, z]) => new Vector2(x, z));
  const holeContours = holes.map((hole) => hole.map(([x, z]) => new Vector2(x, z)));
  const triangles = ShapeUtils.triangulateShape(contour, holeContours).flat();
  emitTriangulated(w, [inner, ...holes].flat(), triangles, y1, plan.box, Surface.RoofTile, tint);
  for (const hole of holes) {
    for (let i = 0; i < hole.length; i += 1) {
      const a = hole[i];
      const b = hole[(i + 1) % hole.length];
      w.wall(a, b, y0, y1, Surface.Plain, plan.style.wall, [-(b[1] - a[1]), 0, b[0] - a[0]]);
    }
  }
}

function emitTowers(w: Writer, plan: BuildingPlan): void {
  if (plan.style.landmark === 'cathedral') {
    emitSpireTower(w, plan);
    return;
  }
  const box = plan.box;
  const style = plan.style;
  const outer = plan.footprint.outer;
  const size = Math.min(3.2, Math.max(1.1, box.halfW * 0.42));
  if (box.halfL < size * 1.5) return;
  let end = 0;
  if (plan.front >= 0) {
    const a = plan.outline[plan.front];
    end = (a[0] - box.cx) * box.ux + (a[1] - box.cz) * box.uz >= 0 ? 1 : -1;
  } else {
    const front = rectPoint(box, box.halfL, 0);
    const back = rectPoint(box, -box.halfL, 0);
    end = w.groundAt(front[0], front[1]) <= w.groundAt(back[0], back[1]) ? 1 : -1;
  }
  const a = end * (box.halfL - size);
  const side = plan.seed32 & 1 ? 1 : -1;
  const candidates = style.towers >= 2 ? [side, -side] : [side, -side, 0];
  const y0 = plan.footprint.roofY;
  const body = box.halfW * Math.min(style.pitchTan, MAX_RISE_M / box.halfW);
  const top = y0 + Math.max(body + 2.6, Math.min(12, plan.building.height_m * 0.6));
  let built = 0;
  const saved = { eaveY: w.eaveY, floorH: w.floorH, levels: w.levels, flags: w.flags };
  for (const s of candidates) {
    if (built >= Math.max(1, style.towers)) break;
    const [cx, cz] = rectPoint(box, a, s * (box.halfW - size));
    if (!pointInRing(outer, cx, cz)) continue;
    const tower: RoofRect = { cx, cz, ux: box.ux, uz: box.uz, halfL: size, halfW: size };
    w.eaveY = top;
    w.floorH = top - y0;
    w.levels = 1;
    w.flags = style.flags | Flag.Tower | Flag.Quoins;
    w.corners = 3;
    w.box(tower, y0, top, Surface.Wall, style.wall, Surface.RoofFlat, style.roof);
    w.corners = 0;
    const cap: RoofRect = { ...tower, halfL: size + 0.12, halfW: size + 0.12 };
    const steep = 1.15;
    const eave = top + 0.12 * steep;
    w.face(
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sa, sb]) =>
        at(cap, sa * cap.halfL, sb * cap.halfW, eave),
      ),
      [0, 0, 1, 0, 1, 1, 0, 1],
      Surface.Plain,
      style.trim,
      DOWN,
    );
    const apex = at(cap, 0, 0, eave + cap.halfW * steep);
    const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i += 1) {
      const [a0, b0] = corners[i];
      const [a1, b1] = corners[(i + 1) % 4];
      w.face(
        [
          at(cap, a0 * cap.halfL, b0 * cap.halfW, eave),
          at(cap, a1 * cap.halfL, b1 * cap.halfW, eave),
          apex,
        ],
        [-cap.halfL, 0, cap.halfL, 0, 0, cap.halfW * Math.hypot(1, steep)],
        Surface.RoofTile,
        style.roof,
        axis(cap, a0 + a1, b0 + b1),
      );
    }
    built += 1;
  }
  w.eaveY = saved.eaveY;
  w.floorH = saved.floorH;
  w.levels = saved.levels;
  w.flags = saved.flags;
}

/** Largest extent of a building for its size on screen: footprint edge or height, metres. */
export function buildingSizeM(plan: BuildingPlan): number {
  const { roofY, groundMinY } = plan.footprint;
  return Math.max(Math.sqrt(ringArea(plan.footprint.outer)), roofY - groundMinY);
}

/**
 * Far massing: walls on the straightened outline and one roof plane. A pitched roof becomes a
 * plane at half its rise that keeps the tile colour and is lit like one of its slopes (the
 * normal leans to one side of the ridge, by the building's seed), so a far roofscape keeps its
 * mix of lit and shaded roofs. Courtyards are closed. Rectangle: 10 triangles instead of 14.
 */
function emitFar(w: Writer, plan: BuildingPlan): void {
  const style = plan.style;
  const { baseY, roofY, outer } = plan.footprint;
  const flat = plan.roofKind === 'flat';
  const t = Math.min(style.pitchTan, MAX_RISE_M / Math.max(plan.box.halfW, 0.5));
  const topY = flat ? roofY : roofY + 0.5 * plan.box.halfW * t;
  let ring = simplifyRing(outer, FAR_OUTLINE_TOLERANCE_M);
  if (ring.length < 3) ring = plan.outline;
  const same = ring.length === plan.outline.length;
  w.begin(plan);
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) continue;
    w.corners = 3;
    w.layout(same ? (plan.layouts[i] ?? null) : planWall(style, plan.seed32, i, length, false));
    const groundA = w.groundAt(a[0], a[1]);
    const groundB = w.groundAt(b[0], b[1]);
    const ground = (groundA + groundB) / 2;
    const ea = groundExtra(groundA - ground);
    const eb = groundExtra(groundB - ground);
    w.face(
      [
        [a[0], baseY, a[1]],
        [b[0], baseY, b[1]],
        [b[0], topY, b[1]],
        [a[0], topY, a[1]],
      ],
      [0, baseY, length, baseY, length, topY, 0, topY],
      Surface.Wall,
      style.wall,
      [-dz, 0, dx],
      length,
      ground,
      [ea, eb, eb, ea],
    );
  }
  w.layout(null);
  w.corners = 0;

  const side = plan.seed32 & 2 ? 1 : -1;
  const lean = flat ? 0 : side * t;
  const norm = Math.hypot(lean, 1);
  const normal: Vec3 = [(-plan.box.uz * lean) / norm, 1 / norm, (plan.box.ux * lean) / norm];
  const surface = flat ? Surface.RoofFlat : Surface.RoofTile;
  const first = ring.map(([x, z]) => {
    const px = x - plan.box.cx;
    const pz = z - plan.box.cz;
    const u = px * plan.box.ux + pz * plan.box.uz;
    const v = -px * plan.box.uz + pz * plan.box.ux;
    return w.vertex([x, topY, z], normal, u, v, surface, style.roof);
  });
  const triangles =
    ring.length === 4
      ? [0, 1, 2, 0, 2, 3]
      : ShapeUtils.triangulateShape(
          ring.map(([x, z]) => new Vector2(x, z)),
          [],
        ).flat();
  for (let i = 0; i + 2 < triangles.length; i += 3) {
    const p = ring[triangles[i]];
    const q = ring[triangles[i + 1]];
    const r = ring[triangles[i + 2]];
    const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
    const i0 = first[triangles[i]];
    const i1 = first[triangles[i + 1]];
    const i2 = first[triangles[i + 2]];
    if (up >= 0) w.indices.push(i0, i1, i2);
    else w.indices.push(i0, i2, i1);
  }
  if (style.towers > 0) emitTowers(w, plan);
}

function emitBuilding(w: Writer, plan: BuildingPlan, detail: Detail): void {
  if (detail === 3) {
    emitFar(w, plan);
    if (plan.building.id === BANCO_DE_PORTUGAL) emitBancoDePortugal(w, plan, detail);
    if (plan.building.id === 'w1571749618') emitSaoTiago(w, plan, detail);
    return;
  }
  const style = plan.style;
  const y0 = plan.footprint.roofY;
  const flat = plan.roofKind === 'flat';
  const tiledFlat = flat && style.roofKind !== 'flat';
  w.begin(plan);
  emitWalls(w, plan, detail, flat && detail === 0 ? y0 + style.parapetM : y0);

  if (flat) {
    emitCap(w, plan, y0, Surface.RoofFlat, style.roof);
    if (detail === 0) {
      emitParapet(w, plan);
      const clutter = style.facade === Facade.Modern || style.facade === Facade.Hotel;
      if (plan.building.id !== 'w1571749618' && (clutter || (!tiledFlat && ringArea(plan.footprint.outer) > 160))) emitRoofClutter(w, plan);
      emitRoofUse(w, plan);
    }
  } else if (plan.roofKind === 'perimeter') {
    if (detail === 2) emitCap(w, plan, y0, Surface.RoofTile, style.roof);
    else emitPerimeter(w, plan);
  } else {
    const whole = plan.rects.length === 1 && plan.rects[0] === plan.box;
    if (detail === 2 && !whole) emitCap(w, plan, y0, Surface.RoofTile, style.roof);
    else if (!whole) emitCap(w, plan, y0, Surface.RoofFlat, [150, 140, 128]);
    for (const rect of detail === 2 ? plan.rects.slice(0, 1) : plan.rects) {
      if (plan.roofKind === 'skillion') {
        emitSkillion(w, rect, y0, style);
        continue;
      }
      const gable = plan.roofKind === 'gable';
      emitPitched(w, rect, gable, y0, detail, style);
    }
    if (detail === 0 && plan.roofKind !== 'skillion') {
      if (style.chimney) emitChimney(w, plan);
      if (style.collector) emitCollector(w, plan);
    }
  }
  if (style.towers > 0) emitTowers(w, plan);
  if (plan.building.id === BANCO_DE_PORTUGAL) emitBancoDePortugal(w, plan, detail);
  const gabled = plan.rects.length === 1 && plan.rects[0] === plan.box;
  if (style.facade === Facade.Church && detail !== 2 && !gabled) emitPediment(w, plan);
  if (plan.building.id === 'w1571749618') emitSaoTiago(w, plan, detail);
  if (style.landmark === 'fort' && detail !== 2) emitGuardTowers(w, plan);
  if (detail !== 2) emitBands(w, plan, detail === 0);
  if (detail === 0) {
    emitBalconies(w, plan);
    emitAwnings(w, plan);
    emitCornice(w, plan);
  }
}

/** Mesh a list of planned buildings at one detail level. */
export function buildBuildingMesh(
  plans: readonly BuildingPlan[],
  detail: Detail,
  groundAt: GroundSampler,
): BuildingArrays {
  const writer = new Writer(groundAt);
  for (const plan of plans) emitBuilding(writer, plan, detail);
  return writer.finish();
}
