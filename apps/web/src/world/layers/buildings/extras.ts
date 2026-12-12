import { passageWall } from '../../waterfront-passages';
/**
 * Decoration on top of the massing: balconies, balcony bands of hotels, awnings, cornices,
 * things on roofs and the special parts of landmarks. Pure; all of it is without collision.
 */
import { hashInt, mulberry32 } from '../../../util/random';
import { pointInRing } from '../../footprints';
import type { Vec2 } from '../../format';
import { Balcony, bayWidth, type WallLayout } from './layout';
import type { BuildingPlan, Detail } from './mesher';
import { pitchProfile, rectPoint, type RoofRect } from './roof';
import { Facade, Flag, Surface, type Rgb } from './style';
import { at, axis, DOWN, NEUTRAL_EXTRA, UP, type Vec3, type Writer } from './writer';

const BASALT: Rgb = [78, 77, 76];
const IRON: Rgb = [26, 26, 28];
const STEEL: Rgb = [172, 174, 178];
const GLASS: Rgb = [118, 150, 150];
const TANKS: readonly Rgb[] = [[38, 38, 40], [58, 92, 150], [176, 178, 182], [226, 224, 216]];
const AWNINGS: readonly Rgb[] = [
  [38, 92, 62], [128, 40, 36], [226, 214, 184], [40, 70, 112], [206, 150, 60], [60, 60, 62],
];
const SPIRE_TILE: Rgb = [226, 222, 210];
const TIMBER: Rgb = [92, 68, 48];

/** Balcony of a traditional house: reach beyond the window and depth, metres. */
const BALCONY = { sideM: 0.42, depthM: 0.5, slabM: 0.12, railM: 0.92, maxPerBuilding: 24 };
/** Balcony band of a hotel or apartment block. */
const BAND = { depthM: 1.15, slabM: 0.18, railM: 1.05, railThickM: 0.08, minWallM: 4 };
const MIN_CLEAR_M = 2.1;
/** Rise of a church pediment relative to a full gable at the roof pitch. */
const PEDIMENT_PITCH = 0.6;
/** Awning: reach from the wall, drop to the front edge, valance, headroom below. */
const AWNING = { reachM: 0.95, dropM: 0.4, valanceM: 0.18, clearM: 2.15 };

/** Local frame of a wall edge: s along the edge from its first point, o outwards. */
interface EdgeFrame {
  length: number;
  out: Vec3;
  along: Vec3;
  ground: number;
  point(s: number, o: number): [number, number];
}

function edgeFrame(w: Writer, ring: readonly Vec2[], i: number): EdgeFrame | null {
  const a = ring[i];
  const b = ring[(i + 1) % ring.length];
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return null;
  const ux = dx / length;
  const uz = dz / length;
  return {
    length,
    out: [-uz, 0, ux],
    along: [ux, 0, uz],
    ground: (w.groundAt(a[0], a[1]) + w.groundAt(b[0], b[1])) / 2,
    point: (s, o) => [a[0] + ux * s - uz * o, a[1] + uz * s + ux * o],
  };
}

/** Box standing proud of a wall: s0..s1 along, 0..depth outwards, y0..y1. No back face. */
function emitLedge(
  w: Writer,
  frame: EdgeFrame,
  s0: number,
  s1: number,
  depth: number,
  y0: number,
  y1: number,
  surface: number,
  tint: Rgb,
  ends = true,
): void {
  const p0 = frame.point(s0, 0);
  const p1 = frame.point(s1, 0);
  const q0 = frame.point(s0, depth);
  const q1 = frame.point(s1, depth);
  const uv = [s0, 0, s1, 0, s1, depth, s0, depth];
  const quad = (y: number): Vec3[] => [
    [p0[0], y, p0[1]],
    [p1[0], y, p1[1]],
    [q1[0], y, q1[1]],
    [q0[0], y, q0[1]],
  ];
  w.face(quad(y0), uv, surface, tint, DOWN);
  w.face(quad(y1), uv, surface, tint, UP);
  w.wall(q0, q1, y0, y1, surface, tint, frame.out);
  if (!ends) return;
  const back: Vec3 = [-frame.along[0], 0, -frame.along[2]];
  w.wall(p0, q0, y0, y1, surface, tint, back);
  w.wall(p1, q1, y0, y1, surface, tint, frame.along);
}

function isTall(plan: BuildingPlan): boolean {
  return plan.style.facade === Facade.Hotel || plan.style.facade === Facade.Modern;
}

/** Whether the balconies of an outer wall edge exist as geometry at a detail level. */
export function hasBalconyGeometry(plan: BuildingPlan, edge: number, detail: Detail): boolean {
  const layout = plan.layouts[edge];
  if (!layout || layout.bays < 1 || layout.shared || layout.balcony === Balcony.None) return false;
  if (isTall(plan)) return detail !== 2 && plan.style.bands;
  return detail === 0 && plan.style.facade === Facade.Traditional;
}

function floorLevels(plan: BuildingPlan, frame: EdgeFrame): number[] {
  const { levels, floorHeightM } = plan.style;
  const out: number[] = [];
  for (let fi = 0; fi < levels - 1; fi += 1) {
    const y = plan.footprint.roofY - (fi + 1) * floorHeightM;
    if (y >= frame.ground + MIN_CLEAR_M) out.push(y);
  }
  return out;
}

/** Flower boxes hang from the top rail. The folded foliage and blooms share the house mesh. */
function emitGeraniums(w: Writer, f: EdgeFrame, s: number, y: number, half: number, seed: number): void {
  const point = (x: number, h: number, d: number): Vec3 => {
    const [px, pz] = f.point(s + x, d);
    return [px, y + h, pz];
  };
  const pot: Rgb = [179, 79, 48];
  const rim: Rgb = [226, 126, 79];
  const leaves: Rgb[] = [[43, 91, 44], [72, 123, 37], [96, 139, 52]];
  const flowers: Rgb[] = [[242, 44, 53], [241, 76, 143], [255, 162, 64], [213, 53, 155]];
  const random = mulberry32(seed);
  const colour = flowers[Math.floor(random() * flowers.length)];
  const centre = f.point(s, 0.56);
  const rect = { cx: centre[0], cz: centre[1], ux: f.along[0], uz: f.along[2], halfL: half, halfW: 0.116 };
  w.box(rect, y - 0.19, y - 0.035, Surface.Plain, pot, Surface.Plain, pot, true);
  w.box({ ...rect, halfL: half + 0.02, halfW: 0.14 }, y - 0.035, y + 0.02,
    Surface.Plain, rim, Surface.Plain, leaves[0], true);
  const uv = [0, 0, 1, 0, 0.5, 1];
  // Low-poly clusters have volume from the street below and from the scooter jump above.
  function cluster(x: number, h: number, d: number, r: number, tint: Rgb) {
    const a = point(x - r, h, d), b = point(x, h, d + r), c = point(x + r, h, d);
    const top = point(x, h + r, d - r * 0.35), bottom = point(x, h - r, d);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      w.face([p, q, top], uv, Surface.Plain, tint, UP);
      w.face([p, q, bottom], uv, Surface.Plain, tint, DOWN);
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * half * 0.47, h = 0.045 + random() * 0.08;
    cluster(x, h, 0.58, half * 0.38, leaves[i % 3]);
    cluster(x + 0.025, h + 0.10, 0.66, 0.07 + random() * 0.045, colour);
    if (i % 2 === 0) {
      cluster(x, h - 0.12, 0.71, 0.12, leaves[0]);
      cluster(x - 0.03, h - 0.19, 0.77, 0.073, colour);
    }
  }
}

/** Wrought iron balconies of traditional houses: basalt slab and a railing per window bay. */
export function emitBalconies(w: Writer, plan: BuildingPlan): void {
  if (plan.style.facade !== Facade.Traditional) return;
  const outer = plan.outline;
  let budget = BALCONY.maxPerBuilding;
  let boxes = 3;
  for (let i = 0; i < outer.length && budget > 0; i += 1) {
    if (!hasBalconyGeometry(plan, i, 0)) continue;
    const layout: WallLayout = plan.layouts[i];
    const frame = edgeFrame(w, outer, i);
    if (!frame) continue;
    const width = bayWidth(layout, frame.length);
    const reach = Math.min(layout.windowM / 2 + BALCONY.sideM, width / 2 - 0.04);
    for (const floorY of floorLevels(plan, frame)) {
      for (let bay = 0; bay < layout.bays && budget > 0; bay += 1) {
        if (layout.balcony === Balcony.Even && bay % 2 === 1) continue;
        const s = layout.marginM + (bay + 0.5) * width;
        const top = floorY + BALCONY.slabM;
        emitLedge(
          w, frame, s - reach, s + reach, BALCONY.depthM, floorY, top, Surface.Stone, BASALT,
        );
        const depth = BALCONY.depthM - 0.03;
        const corners = [
          frame.point(s - reach + 0.02, 0),
          frame.point(s - reach + 0.02, depth),
          frame.point(s + reach - 0.02, depth),
          frame.point(s + reach - 0.02, 0),
        ];
        const railTop = top + BALCONY.railM;
        const back: Vec3 = [-frame.along[0], 0, -frame.along[2]];
        w.wall(corners[1], corners[2], top, railTop, Surface.Rail, IRON, frame.out, top);
        w.wall(corners[0], corners[1], top, railTop, Surface.Rail, IRON, back, top);
        w.wall(corners[3], corners[2], top, railTop, Surface.Rail, IRON, frame.along, top);
        // Dress only the lowest balcony row looking onto the walk. No separate draw or collider.
        const boxSeed = hashInt(plan.seed32 ^ (i * 37 + bay));
        if (layout.street && boxes > 0 && reach > 0.53 &&
          floorY < frame.ground + plan.style.floorHeightM * 1.9 && boxSeed % 4 !== 0) {
          emitGeraniums(w, frame, s, railTop, Math.min(reach - 0.08, 0.58), boxSeed);
          boxes--;
        }
        budget -= 1;
      }
    }
  }
}

/**
 * Balcony slabs with balustrades along every floor of hotels and apartment blocks.
 * Without `full` only the faces seen from outside and below are built.
 */
export function emitBands(w: Writer, plan: BuildingPlan, full: boolean): void {
  if (!plan.style.bands || !isTall(plan)) return;
  const outer = plan.outline;
  const style = plan.style;
  const inward = (v: Vec3): Vec3 => [-v[0], 0, -v[2]];
  for (let i = 0; i < outer.length; i += 1) {
    if (!hasBalconyGeometry(plan, i, 1)) continue;
    const frame = edgeFrame(w, outer, i);
    if (!frame || frame.length < BAND.minWallM) continue;
    const s0 = 0.05;
    const s1 = frame.length - 0.05;
    for (const floorY of floorLevels(plan, frame)) {
      const top = floorY + 0.02;
      const y0 = top - BAND.slabM;
      emitLedge(w, frame, s0, s1, BAND.depthM, y0, top, Surface.Plain, style.trim, full);
      const railTop = top + BAND.railM;
      const inner = BAND.depthM - BAND.railThickM;
      const a0 = frame.point(s0, inner);
      const a1 = frame.point(s1, inner);
      const b0 = frame.point(s0, BAND.depthM);
      const b1 = frame.point(s1, BAND.depthM);
      const e0 = frame.point(s0, 0);
      const e1 = frame.point(s1, 0);
      const surface = style.glassRail ? Surface.GlassRail : Surface.Plain;
      const tint = style.glassRail ? GLASS : style.wall;
      w.wall(b0, b1, top, railTop, surface, tint, frame.out, top);
      if (!full) continue;
      w.wall(a0, a1, top, railTop, surface, tint, inward(frame.out), top);
      w.wall(e0, b0, top, railTop, surface, tint, inward(frame.along), top);
      w.wall(e1, b1, top, railTop, surface, tint, frame.along, top);
      if (style.glassRail) continue;
      w.face(
        [
          [a0[0], railTop, a0[1]],
          [a1[0], railTop, a1[1]],
          [b1[0], railTop, b1[1]],
          [b0[0], railTop, b0[1]],
        ],
        [s0, 0, s1, 0, s1, BAND.railThickM, s0, BAND.railThickM],
        Surface.Plain,
        style.trim,
        UP,
      );
    }
  }
}

/** Cloth awnings over shop windows on the ground floor. */
export function emitAwnings(w: Writer, plan: BuildingPlan): void {
  const style = plan.style;
  if (!style.awnings || style.facade !== Facade.Traditional) return;
  const outer = plan.outline;
  const floorY = plan.footprint.roofY - style.levels * style.floorHeightM;
  const random = mulberry32(plan.seed32 ^ 0xa3171);
  const tint = AWNINGS[Math.floor(random() * AWNINGS.length)];
  const striped = random() < 0.45 ? 1 : 0;
  const share = 0.35 + 0.65 * random();
  const topY = floorY + Math.min(2.95, style.floorHeightM - 0.3);
  for (let i = 0; i < outer.length; i += 1) {
    const layout = plan.layouts[i];
    if (!layout || layout.bays < 1 || layout.shared) continue;
    const frame = edgeFrame(w, outer, i);
    if (!frame || Math.abs(frame.ground - floorY) > 0.9) continue;
    const a = outer[i];
    const b = outer[(i + 1) % outer.length];
    const highest = Math.max(w.groundAt(a[0], a[1]), w.groundAt(b[0], b[1]));
    if (topY - AWNING.dropM - AWNING.valanceM < highest + AWNING.clearM) continue;
    const width = bayWidth(layout, frame.length);
    const half = Math.min(width / 2 - 0.12, 1.3);
    if (half < 0.6) continue;
    for (let bay = 0; bay < layout.bays; bay += 1) {
      if (bay === layout.doorBay) continue;
      const pick = hashInt(plan.seed32 ^ Math.imul(i * 64 + bay + 1, 0x85ebca6b)) & 0xffff;
      if (pick / 65536 > share) continue;
      const s = layout.marginM + (bay + 0.5) * width;
      const reach = AWNING.reachM;
      const drop = AWNING.dropM;
      const p0 = frame.point(s - half, 0.03);
      const p1 = frame.point(s + half, 0.03);
      const q0 = frame.point(s - half, reach);
      const q1 = frame.point(s + half, reach);
      const slope = Math.hypot(reach, drop);
      w.extra = striped;
      w.faceBoth(
        [
          [p0[0], topY, p0[1]],
          [p1[0], topY, p1[1]],
          [q1[0], topY - drop, q1[1]],
          [q0[0], topY - drop, q0[1]],
        ],
        [0, 0, 2 * half, 0, 2 * half, slope, 0, slope],
        Surface.Awning,
        tint,
      );
      w.faceBoth(
        [
          [q0[0], topY - drop, q0[1]],
          [q1[0], topY - drop, q1[1]],
          [q1[0], topY - drop - AWNING.valanceM, q1[1]],
          [q0[0], topY - drop - AWNING.valanceM, q0[1]],
        ],
        [0, slope, 2 * half, slope, 2 * half, slope + 0.2, 0, slope + 0.2],
        Surface.Awning,
        tint,
      );
      w.extra = NEUTRAL_EXTRA;
    }
  }
}

/** Moulded cornice under the parapet of flat and perimeter roofs. */
export function emitCornice(w: Writer, plan: BuildingPlan): void {
  const style = plan.style;
  if (!style.cornice || (plan.roofKind !== 'flat' && plan.roofKind !== 'perimeter')) return;
  const outer = plan.outline;
  const basalt = (style.flags & Flag.BasaltFrames) !== 0;
  const surface = basalt ? Surface.Stone : Surface.Plain;
  const tint = basalt ? BASALT : style.trim;
  const y1 = plan.footprint.roofY + 0.03;
  for (let i = 0; i < outer.length; i += 1) {
    if (plan.layouts[i]?.shared) continue;
    const frame = edgeFrame(w, outer, i);
    if (!frame || frame.length < 1.2) continue;
    const s1 = frame.length + 0.15;
    emitLedge(w, frame, -0.15, s1, 0.15, y1 - 0.24, y1, surface, tint, false);
  }
}

function insideFootprint(plan: BuildingPlan, points: readonly Vec2[]): boolean {
  const { outer, holes } = plan.footprint;
  return points.every(
    ([x, z]) => pointInRing(outer, x, z) && !holes.some((hole) => pointInRing(hole, x, z)),
  );
}

function emitPrism(
  w: Writer,
  cx: number,
  cz: number,
  radius: number,
  y0: number,
  y1: number,
  surface: number,
  tint: Rgb,
  apexY: number | null,
  topTint: Rgb,
): void {
  const sides = 8;
  const ring: [number, number][] = [];
  for (let i = 0; i < sides; i += 1) {
    const angle = (i / sides) * Math.PI * 2;
    ring.push([cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius]);
  }
  for (let i = 0; i < sides; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % sides];
    const mid = ((i + 0.5) / sides) * Math.PI * 2;
    const out: Vec3 = [Math.cos(mid), 0, Math.sin(mid)];
    w.wall(a, b, y0, y1, surface, tint, out);
    if (apexY === null) continue;
    w.face(
      [[a[0], y1, a[1]], [b[0], y1, b[1]], [cx, apexY, cz]],
      [0, 0, 1, 0, 0.5, 1],
      Surface.Plain,
      topTint,
      [out[0], 1, out[2]],
    );
  }
  if (apexY !== null) return;
  w.face(
    ring.map(([x, z]): Vec3 => [x, y1, z]),
    ring.flatMap(([x, z]) => [x - cx, z - cz]),
    Surface.Plain,
    topTint,
    UP,
  );
}

function emitSolarRows(w: Writer, plan: BuildingPlan, random: () => number): void {
  const y0 = plan.footprint.roofY;
  const box = plan.box;
  const rows = 1 + Math.floor(random() * 3);
  const panels = 2 + Math.floor(random() * 5);
  const [cx, cz] = rectPoint(
    box,
    (random() - 0.5) * box.halfL * 0.8,
    (random() - 0.5) * box.halfW * 0.8,
  );
  const halfX = Math.min(panels * 0.52, 4);
  const rise = 0.75;
  const run = 1.4;
  for (let row = 0; row < rows; row += 1) {
    const z = cz + (row - (rows - 1) / 2) * 2.3;
    const corners: [number, number][] = [
      [cx - halfX, z + run / 2],
      [cx + halfX, z + run / 2],
      [cx + halfX, z - run / 2],
      [cx - halfX, z - run / 2],
    ];
    const margin: [number, number][] = corners.map(([x, pz], k) => [
      x + (k === 0 || k === 3 ? -0.5 : 0.5),
      pz + (k < 2 ? 0.5 : -0.5),
    ]);
    if (!insideFootprint(plan, margin)) continue;
    const yb = y0 + 0.22;
    const points: Vec3[] = [
      [corners[0][0], yb, corners[0][1]],
      [corners[1][0], yb, corners[1][1]],
      [corners[2][0], yb + rise, corners[2][1]],
      [corners[3][0], yb + rise, corners[3][1]],
    ];
    const slope = Math.hypot(run, rise);
    const uv = [0, 0, 2 * halfX, 0, 2 * halfX, slope, 0, slope];
    w.face(points, uv, Surface.Solar, [20, 30, 62], [0, 1, 0.5]);
    w.face(points, uv, Surface.Plain, STEEL, [0, -1, -0.5]);
  }
}

function emitTanks(w: Writer, plan: BuildingPlan, random: () => number): void {
  const y0 = plan.footprint.roofY;
  const box = plan.box;
  const count = 1 + Math.floor(random() * 3);
  const tint = TANKS[Math.floor(random() * TANKS.length)];
  const a = (random() - 0.5) * box.halfL * 1.2;
  const b = (random() - 0.5) * box.halfW * 1.2;
  const radius = 0.5 + random() * 0.15;
  const height = 1.1 + random() * 0.5;
  for (let i = 0; i < count; i += 1) {
    const [x, z] = rectPoint(box, a + i * (radius * 2 + 0.25), b);
    const reach = radius + 0.4;
    const probe: [number, number][] = [
      [x - reach, z - reach],
      [x + reach, z - reach],
      [x + reach, z + reach],
      [x - reach, z + reach],
    ];
    if (!insideFootprint(plan, probe)) continue;
    const top: Rgb = [tint[0] * 0.8, tint[1] * 0.8, tint[2] * 0.8];
    emitPrism(w, x, z, radius, y0, y0 + height, Surface.Plain, tint, null, top);
  }
}

function emitPergola(w: Writer, plan: BuildingPlan, random: () => number): void {
  const y0 = plan.footprint.roofY;
  const box = plan.box;
  const halfL = 1.4 + random() * 0.9;
  const halfW = 1.1 + random() * 0.5;
  const [cx, cz] = rectPoint(
    box,
    (random() - 0.5) * box.halfL * 1.1,
    (random() - 0.5) * box.halfW * 1.1,
  );
  const rect: RoofRect = { cx, cz, ux: box.ux, uz: box.uz, halfL, halfW };
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const probe = corners.map(([sa, sb]) => rectPoint(rect, sa * (halfL + 0.5), sb * (halfW + 0.5)));
  if (!insideFootprint(plan, probe)) return;
  const top = y0 + 2.35;
  for (const [sa, sb] of corners) {
    const [px, pz] = rectPoint(rect, sa * halfL, sb * halfW);
    const post: RoofRect = { cx: px, cz: pz, ux: box.ux, uz: box.uz, halfL: 0.05, halfW: 0.05 };
    w.box(post, y0, top, Surface.Plain, TIMBER, Surface.Plain, TIMBER);
  }
  w.extra = 1;
  w.faceBoth(
    corners.map(([sa, sb]) => at(rect, sa * (halfL + 0.2), sb * (halfW + 0.2), top)),
    corners.flatMap(([sa, sb]) => [sa * (halfL + 0.2), sb * (halfW + 0.2)]),
    Surface.Rail,
    TIMBER,
  );
  w.extra = NEUTRAL_EXTRA;
}

/** What stands on a flat roof: collectors, water tanks or a pergola. */
export function emitRoofUse(w: Writer, plan: BuildingPlan): void {
  const use = plan.style.roofUse;
  if (use === 'plain' || plan.box.halfW < 2.4) return;
  const random = mulberry32(plan.seed32 ^ 0x70f5);
  if (use === 'solar') emitSolarRows(w, plan, random);
  else if (use === 'tanks') emitTanks(w, plan, random);
  else emitPergola(w, plan, random);
}

/** Solar water heater on the sunny slope of a pitched roof: collector and tank. */
export function emitCollector(w: Writer, plan: BuildingPlan): void {
  const rect = plan.rects[0];
  if (!rect || rect.halfW < 2.2) return;
  const style = plan.style;
  const gable = plan.roofKind === 'gable';
  const profile = pitchProfile(rect, style.pitchTan, style.overhangM, gable, plan.footprint.roofY);
  const south = axis(rect, 0, 1)[2];
  if (Math.abs(south) < 0.3) return;
  const s = south > 0 ? 1 : -1;
  const half = 1;
  if (profile.r < half + 0.3) return;
  const random = mulberry32(plan.seed32 ^ 0x501a);
  const a0 = (random() - 0.5) * 2 * (profile.r - half - 0.2);
  const yAt = (b: number): number => profile.ye + (profile.f - b) * profile.t + 0.09;
  const b0 = profile.f * 0.72;
  const b1 = profile.f * 0.34;
  const slope = (b0 - b1) * Math.hypot(1, profile.t);
  w.face(
    [
      at(rect, a0 - half, s * b0, yAt(b0)),
      at(rect, a0 + half, s * b0, yAt(b0)),
      at(rect, a0 + half, s * b1, yAt(b1)),
      at(rect, a0 - half, s * b1, yAt(b1)),
    ],
    [0, 0, 2 * half, 0, 2 * half, slope, 0, slope],
    Surface.Solar,
    [20, 30, 62],
    UP,
  );
  const [cx, cz] = rectPoint(rect, a0, s * profile.f * 0.24);
  const tank: RoofRect = { cx, cz, ux: rect.ux, uz: rect.uz, halfL: 0.85, halfW: 0.24 };
  const y = yAt(profile.f * 0.24) - 0.3;
  w.box(tank, y, y + 0.62, Surface.Plain, STEEL, Surface.Plain, STEEL);
}

/**
 * Gable over the front of a church: a triangle on the front wall with a basalt coping, seen
 * from both sides. Its height follows the pitch of the nave roof.
 */
export function emitPediment(w: Writer, plan: BuildingPlan): void {
  if (plan.front < 0) return;
  const frame = edgeFrame(w, plan.outline, plan.front);
  if (!frame || frame.length < 4) return;
  const y0 = plan.footprint.roofY;
  const half = frame.length / 2;
  const rise = half * plan.style.pitchTan * PEDIMENT_PITCH;
  const coping = 0.34;
  const inset = Math.min(half * 0.5, (coping / rise) * half);
  const at3 = (s: number, o: number, y: number): Vec3 => {
    const [x, z] = frame.point(s, o);
    return [x, y, z];
  };
  const back: Vec3 = [-frame.out[0], 0, -frame.out[2]];
  const gable = [at3(0, 0, y0), at3(frame.length, 0, y0), at3(half, 0, y0 + rise)];
  const uv = [0, y0, frame.length, y0, half, y0 + rise];
  w.face(gable, uv, Surface.Plain, plan.style.wall, frame.out);
  w.face(gable, uv, Surface.Plain, plan.style.wall, back);
  for (const [s0, s1] of [[0, inset], [frame.length, frame.length - inset]]) {
    w.face(
      [
        at3(s0, 0.04, y0),
        at3(half, 0.04, y0 + rise),
        at3(half, 0.04, y0 + rise - coping),
        at3(s1, 0.04, y0),
      ],
      [0, 0, half, 0, half, coping, 0, coping],
      Surface.Stone,
      BASALT,
      frame.out,
    );
  }
}

/**
 * Bell tower of the cathedral: a square tower beside the body, battlements and a steep spire
 * of glazed tiles. It stands at the outline vertex farthest from the main axis.
 */
export function emitSpireTower(w: Writer, plan: BuildingPlan): void {
  const { box, style } = plan;
  const outer = plan.footprint.outer;
  const size = Math.min(4.2, Math.max(2.2, box.halfW * 0.3));
  let centre: [number, number] | null = null;
  let bestScore = -Infinity;
  for (const [x, z] of outer) {
    const dx = x - box.cx;
    const dz = z - box.cz;
    const a = dx * box.ux + dz * box.uz;
    const b = -dx * box.uz + dz * box.ux;
    const toCentre = Math.hypot(dx, dz) || 1;
    const px = x - (dx / toCentre) * size * 1.5;
    const pz = z - (dz / toCentre) * size * 1.5;
    const probe: RoofRect = { cx: px, cz: pz, ux: box.ux, uz: box.uz, halfL: size, halfW: size };
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sa, sb]) =>
      rectPoint(probe, sa * size * 0.9, sb * size * 0.9),
    );
    if (!corners.every(([cx, cz]) => pointInRing(outer, cx, cz))) continue;
    const score = Math.abs(b) - 0.25 * Math.abs(a) - 0.02 * z;
    if (score > bestScore) {
      bestScore = score;
      centre = [px, pz];
    }
  }
  if (!centre) return;
  const y0 = plan.footprint.roofY;
  const top = y0 + Math.max(10, plan.building.height_m * 0.7);
  const tower: RoofRect = {
    cx: centre[0],
    cz: centre[1],
    ux: box.ux,
    uz: box.uz,
    halfL: size,
    halfW: size,
  };
  const saved = { eaveY: w.eaveY, floorH: w.floorH, levels: w.levels, flags: w.flags };
  w.eaveY = top;
  w.floorH = top - y0;
  w.levels = 1;
  w.flags = style.flags | Flag.Tower | Flag.Quoins;
  w.corners = 3;
  w.box(tower, y0, top, Surface.Wall, style.wall, Surface.RoofFlat, style.roof);
  w.corners = 0;
  w.eaveY = saved.eaveY;
  w.floorH = saved.floorH;
  w.levels = saved.levels;
  w.flags = saved.flags;

  const merlon = 0.38;
  for (const [sa, sb] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (const k of [-1, -0.33, 0.33, 1]) {
      const along = k * (size - merlon);
      const a = sa !== 0 ? sa * (size - 0.2) : along;
      const b = sb !== 0 ? sb * (size - 0.2) : along;
      const [mx, mz] = rectPoint(tower, a, b);
      const block: RoofRect = {
        cx: mx,
        cz: mz,
        ux: box.ux,
        uz: box.uz,
        halfL: sa !== 0 ? 0.2 : merlon,
        halfW: sb !== 0 ? 0.2 : merlon,
      };
      w.box(block, top, top + 1.1, Surface.Stone, BASALT, Surface.Stone, BASALT);
    }
  }
  const base = size - 0.75;
  const spire: RoofRect = { ...tower, halfL: base, halfW: base };
  const apex = at(spire, 0, 0, top + base * 3.1);
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const slant = Math.hypot(base, base * 3.1);
  for (let i = 0; i < 4; i += 1) {
    const [a0, b0] = corners[i];
    const [a1, b1] = corners[(i + 1) % 4];
    w.face(
      [at(spire, a0 * base, b0 * base, top), at(spire, a1 * base, b1 * base, top), apex],
      [-base, 0, base, 0, 0, slant],
      Surface.Spire,
      SPIRE_TILE,
      axis(spire, a0 + a1, b0 + b1),
    );
  }
}

/** Centres of the small round outline bulges of a fortress: its sentry boxes. */
export function findSentryBoxes(outer: readonly Vec2[]): { x: number; z: number; r: number }[] {
  const n = outer.length;
  const short = outer.map((a, i) => {
    const b = outer[(i + 1) % n];
    return Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.75;
  });
  const start = short.findIndex((value) => !value);
  if (start < 0) return [];
  const found: { x: number; z: number; r: number }[] = [];
  let run: Vec2[] = [];
  for (let k = 1; k <= n; k += 1) {
    const i = (start + k) % n;
    if (short[i]) {
      if (run.length === 0) run.push(outer[i]);
      run.push(outer[(i + 1) % n]);
      continue;
    }
    if (run.length >= 6) {
      const x = run.reduce((sum, p) => sum + p[0], 0) / run.length;
      const z = run.reduce((sum, p) => sum + p[1], 0) / run.length;
      const r = run.reduce((sum, p) => sum + Math.hypot(p[0] - x, p[1] - z), 0) / run.length;
      found.push({ x, z, r });
    }
    run = [];
  }
  return found;
}

/** Sentry boxes on the corners of a fortress: a round turret with a cone. */
export function emitGuardTowers(w: Writer, plan: BuildingPlan): void {
  const y0 = plan.footprint.roofY;
  const trim: Rgb = [236, 232, 220];
  for (const box of findSentryBoxes(plan.footprint.outer)) {
    const radius = Math.max(1.05, box.r + 0.3);
    const top = y0 + 2.3;
    emitPrism(w, box.x, box.z, radius, y0 - 2.6, top, Surface.Plain, plan.style.wall, null, trim);
    const capR = radius + 0.12;
    emitPrism(w, box.x, box.z, capR, top, top + 0.16, Surface.Plain, trim, top + 1.25, trim);
  }
}

/** São Tiago's stepped upper work and the battered plinth of the sea battery. */
export function emitSaoTiago(w: Writer, plan: BuildingPlan, detail: Detail): void {
  const y = plan.footprint.roofY;
  const ochre = plan.style.wall;
  const coping: Rgb = [221, 181, 91];
  const court: Rgb = [173, 151, 120];
  const upper: Vec2[] = [[1500,1125],[1528,1137],[1542,1128],[1545,1141],
    [1555,1146],[1541,1150],[1523,1147],[1500,1135]];
  const triangles = [[0,1,7],[1,6,7],[1,5,6],[1,3,5],[1,2,3],[3,4,5]];
  for (const tri of triangles) {
    w.face(tri.map(i => [upper[i][0],y+4.5,upper[i][1]]), [0,0,1,0,1,1],
      Surface.Plain, court, UP);
  }
  for (let i = 0; i < upper.length; i++) {
    const a = upper[i], b = upper[(i+1)%upper.length];
    const dx = b[0]-a[0], dz = b[1]-a[1], length = Math.hypot(dx,dz);
    w.wall(a,b,y-0.05,y+4.5,Surface.Plain,ochre,[dz/length,0,-dx/length]);
    const sections = Math.max(1,Math.round(length/4.8));
    for (let j = 0; j < sections; j++) {
      const t = (j+0.5)/sections;
      w.box({cx:a[0]+dx*t,cz:a[1]+dz*t,ux:dx/length,uz:dz/length,
        halfL:length/sections/2-0.32,halfW:0.4}, y+4.5,y+5.36,Surface.Plain,ochre,Surface.Plain,coping);
    }
  }
  if (detail === 3) return;
  const ring = plan.outline;
  for (let i=0; i<ring.length; i++) {
    const a = ring[i], b = ring[(i+1)%ring.length];
    const dx=b[0]-a[0], dz=b[1]-a[1], len=Math.hypot(dx,dz);
    if (len<4) continue;
    let nx=-dz/len, nz=dx/len;
    if (pointInRing(ring,(a[0]+b[0])/2+nx*0.12,(a[1]+b[1])/2+nz*0.12)) { nx=-nx; nz=-nz; }
    const face = (p: Vec2, spread: number, h: number): Vec3 =>
      [p[0]+nx*spread,h,p[1]+nz*spread];
    if (passageWall(plan.building.id,a,b,w.groundAt)) continue;
    const ga=w.groundAt(...a), gb=w.groundAt(...b);
    w.face([face(a,0.86,ga-0.6),face(b,0.86,gb-0.6),face(b,0.05,gb+1.32),face(a,0.05,ga+1.32)],
      [0,0,len,0,len,2,0,2],Surface.Plain,[95,85,75],[nx,0,nz]);
    const band = {cx:(a[0]+b[0])/2,cz:(a[1]+b[1])/2,ux:dx/len,uz:dz/len,halfL:len/2,halfW:0.2};
    w.box(band,y-1.18,y-0.97,Surface.Plain,coping,Surface.Plain,coping);
    if (detail === 2) continue;
    const bays = Math.floor(len/4.8);
    for (let j=0;j<bays;j++) {
      const t=(j+0.5)/bays;
      w.box({...band,cx:a[0]+dx*t,cz:a[1]+dz*t,halfL:len/bays*0.36,halfW:0.38},
        y+0.26,y+1.04,Surface.Plain,ochre,Surface.Plain,coping);
    }
  }
}
