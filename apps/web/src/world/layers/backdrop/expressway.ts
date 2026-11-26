/**
 * Far meshes of the collage road network: the expressway as a deck on viaducts with piers,
 * cut-and-cover galleries, tunnel portals with a dark mouth, retaining walls where an open road
 * stands above the ground (embankment edges, benches on a cross slope), and the main roads of the
 * cores as ribbons on the ground. One vertex-coloured mesh, no collision, nothing inside the bay
 * (the detailed world draws its own roads there). No DOM, no three: testable in Node.
 */
import { type CollageRoads, SECTION } from './collage';
import type { BackdropGrid } from './format';
import { sampleBackdrop, type BackdropSurface, type Bay } from './surface';
import { planTiles, renderedHeight, type TilePlan } from './tiles';

/** Sizes of the far structures, metres. */
export const EXPRESSWAY = {
  /** Deck width of the expressway and its thickness on viaducts. */
  widthM: 12,
  /** Deck width of the mountain roads (switchbacks, small bridges). */
  mountainWidthM: 7,
  /** An open road this far above the ground gets a retaining wall down to it. */
  wallFromM: 1.2,
  /** The wall foot reaches this far into the ground. */
  wallFootM: 0.5,
  deckM: 2.4,
  /** Spacing and edge length of the viaduct piers. */
  pierSpacingM: 55,
  pierM: 3.2,
  /** Piers grow thicker with their height by this share of it. */
  pierGrowth: 0.06,
  /** Roof of a gallery above the road and its thickness. */
  galleryRoofM: 7.5,
  galleryRoofThickM: 1.2,
  /** Portal wall: width, height above the road, thickness; the mouth is a share of it. */
  portalWidthM: 18,
  portalHeightM: 10,
  portalThickM: 3,
  mouthWidthM: 11,
  mouthHeightM: 7,
  /** Lift of ribbons on the ground against z-fighting with the coarse terrain. */
  groundLiftM: 0.8,
  /**
   * Low whitewashed parapet on the downhill side and on decks of the expressway: height above
   * the road, thickness. Low enough to see the sea over it from a scooter.
   */
  parapetM: 0.6,
  parapetThickM: 0.35,
  /**
   * Metal guard rail of the mountain roads instead of a wall, so the view stays open: top of
   * the beam above the road and how far it stands in from the road edge. The material draws
   * beam and posts into one upright strip and leaves the rest open (RAIL in island.ts).
   */
  railM: 0.75,
  railInsetM: 0.3,
  /** The downhill side gets a guard wall where the ground this far out lies this far down. */
  guardProbeM: 4,
  guardDropM: 2,
  /**
   * Rock cut on the uphill side where the slope rises from the road: the ground at the far row
   * lies more than cutRiseM above the road top, or the ground cutProbeM out does by more than
   * cutRiseM / cutProbeShare (slopes of about 17 degrees and steeper). A steep face up to at most
   * cutFaceM over the road at the near row, never above the slope behind it, then a band of rock
   * up the slope to the far row.
   */
  cutRowsM: [0.6, 4],
  cutRiseM: 1,
  cutProbeM: 8,
  cutProbeShare: 0.6,
  cutFaceM: 1.8,
  /** Lift of the cut face over the terrain it covers. */
  cutLiftM: 0.3,
} as const;

/**
 * Third vertex attribute of the far road mesh (aRoad): along (m from the link start), across
 * (m from the centre line, signed) and a kind: the half width of the carriageway on asphalt
 * (> 0), ROAD_KIND.structure on concrete and walls, ROAD_KIND.rock on cut faces. On guard
 * rails (ROAD_KIND.rail) and parapets (ROAD_KIND.parapet) across is the height above the road
 * instead.
 */
export const ROAD_KIND = { structure: 0, rock: -1, rail: -2, parapet: -3 } as const;

/**
 * Bends sharper than this per vertex are rounded with extra vertices on a Catmull-Rom curve,
 * one per this many degrees of turn: the raw 25 m polylines turn up to 110 degrees at a
 * vertex, which a ribbon draws as a hard polygonal kink.
 */
export const BEND_STEP_DEG = 22;
/** Gentler bends stay as they are: at 25 m spacing they read as curves already. */
export const BEND_MIN_DEG = 45;
/** At most this many vertices are inserted into one segment. */
const BEND_MAX_SPLIT = 4;

/** Width of the core main roads per rank (0 motorway .. 3 tertiary), metres. */
export const LOCAL_ROAD_WIDTH_M = [12, 9, 7, 6] as const;

/** Vertex colours, linear RGB. */
const COLOURS = {
  asphalt: [0.045, 0.045, 0.05],
  concrete: [0.42, 0.41, 0.38],
  pier: [0.36, 0.35, 0.33],
  portal: [0.4, 0.38, 0.34],
  mouth: [0.004, 0.004, 0.005],
  wall: [0.2, 0.19, 0.17],
  /** Parapets: whitewash, a little lighter on the cap (the material weathers it). */
  parapet: [0.56, 0.55, 0.51],
  parapetCap: [0.62, 0.61, 0.57],
  /** Galvanised steel of the guard rails. */
  rail: [0.33, 0.34, 0.35],
  /** Basalt of the road cuts. */
  cut: [0.06, 0.058, 0.053],
} as const;

type Rgb = readonly [number, number, number];

/** Plain arrays of the far road mesh. */
export interface ExpresswayArrays {
  positions: Float32Array;
  colors: Float32Array;
  /** aRoad per vertex: along, across, kind (see ROAD_KIND). */
  road: Float32Array;
  indices: Uint32Array;
}

/** Options of buildExpressway. */
export interface ExpresswayOptions {
  /** Half extent of the detailed bay; nothing is built inside it. */
  bay: { halfX: number; halfZ: number };
  /** Ground height of the island at (x, z). */
  groundAt(x: number, z: number): number;
  /**
   * Lowest drawn ground at (x, z) where two surfaces meet (the raster and the coarser rendered
   * tiles): wall feet reach down to it, so a wall never ends in the air over a coarse tile.
   * groundAt when omitted.
   */
  floorAt?(x: number, z: number): number;
  /** Draw core main roads up to this rank; -1 draws none. */
  localRank: number;
  /** Round sharp bends (roundBends); off on the low tier, where it costs too many triangles. */
  roundBends?: boolean;
  /** Guard walls and rock cuts (RoadFurniture); full by default. */
  furniture?: RoadFurniture;
}

/**
 * Guards and rock cuts per tier: full (every link: guard rails on the mountain roads, parapets
 * with a cap on the expressway, cuts with a face and a band up the slope), lite (mountain roads
 * only, their guard rail and a single rock band: about a third of the triangles) or none.
 */
export type RoadFurniture = 'full' | 'lite' | 'none';

class Writer {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly road: number[] = [];
  readonly indices: number[] = [];

  vertex(x: number, y: number, z: number, c: Rgb, along = 0, across = 0,
    kind: number = ROAD_KIND.structure): number {
    this.positions.push(x, y, z);
    this.colors.push(c[0], c[1], c[2]);
    this.road.push(along, across, kind);
    return this.positions.length / 3 - 1;
  }

  /** Two triangles between the vertex pairs (a0, a1) and (b0, b1). */
  strip(a0: number, a1: number, b0: number, b1: number): void {
    this.indices.push(a0, b0, a1, a1, b0, b1);
  }

  /** Quad a-b-c-d; the winding is chosen so the face looks towards outward. */
  quad(a: number[], b: number[], c: number[], d: number[], colour: Rgb, out: number[]): void {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ad = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [ab[1] * ad[2] - ab[2] * ad[1], ab[2] * ad[0] - ab[0] * ad[2],
      ab[0] * ad[1] - ab[1] * ad[0]];
    const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
    const i = this.vertex(a[0], a[1], a[2], colour);
    this.vertex(b[0], b[1], b[2], colour);
    this.vertex(c[0], c[1], c[2], colour);
    this.vertex(d[0], d[1], d[2], colour);
    if (flip) this.indices.push(i, i + 2, i + 1, i, i + 3, i + 2);
    else this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** Box from a centre, a unit direction along (x, z) and half sizes. */
  box(cx: number, cy: number, cz: number, ux: number, uz: number, half: [number, number, number],
    colour: Rgb): void {
    const [hl, hh, hw] = half;
    const px = -uz;
    const pz = ux;
    const corner = (sl: number, sh: number, sw: number): number[] => [
      cx + ux * hl * sl + px * hw * sw,
      cy + hh * sh,
      cz + uz * hl * sl + pz * hw * sw,
    ];
    const faces: [number[], number[], number[], number[], number[]][] = [
      [corner(1, -1, -1), corner(1, -1, 1), corner(1, 1, 1), corner(1, 1, -1), [ux, 0, uz]],
      [corner(-1, -1, -1), corner(-1, 1, -1), corner(-1, 1, 1), corner(-1, -1, 1), [-ux, 0, -uz]],
      [corner(-1, -1, 1), corner(-1, 1, 1), corner(1, 1, 1), corner(1, -1, 1), [px, 0, pz]],
      [corner(-1, -1, -1), corner(1, -1, -1), corner(1, 1, -1), corner(-1, 1, -1), [-px, 0, -pz]],
      [corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1), [0, 1, 0]],
    ];
    for (const [a, b, c, d, out] of faces) this.quad(a, b, c, d, colour, out);
  }
}

/** Turn of a polyline at vertex i, radians (0 at the ends). */
function turnAt(p: Float32Array, stride: number, i: number, count: number): number {
  if (i <= 0 || i >= count - 1) return 0;
  const ax = p[i * stride] - p[(i - 1) * stride];
  const az = p[i * stride + 1] - p[(i - 1) * stride + 1];
  const bx = p[(i + 1) * stride] - p[i * stride];
  const bz = p[(i + 1) * stride + 1] - p[i * stride + 1];
  return Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz));
}

/**
 * Round the bends of a polyline (stride 2: x, z; stride 3: x, z, y): segments next to a sharp
 * vertex get extra vertices on a centripetal Catmull-Rom curve through the original ones,
 * which all stay. source maps each output vertex to the input vertex its segment starts at.
 */
export function roundBends(
  p: Float32Array,
  stride: 2 | 3,
): { points: Float32Array; source: Int32Array } {
  const count = p.length / stride;
  const step = (BEND_STEP_DEG * Math.PI) / 180;
  const minTurn = (BEND_MIN_DEG * Math.PI) / 180;
  const out: number[] = [];
  const source: number[] = [];
  const at = (i: number, k: number): number =>
    p[Math.min(Math.max(i, 0), count - 1) * stride + k];
  for (let i = 0; i < count; i += 1) {
    for (let k = 0; k < stride; k += 1) out.push(p[i * stride + k]);
    source.push(i);
    if (i === count - 1) continue;
    const turn = Math.max(turnAt(p, stride, i, count), turnAt(p, stride, i + 1, count));
    const split = turn < minTurn ? 0 : Math.min(Math.floor(turn / step), BEND_MAX_SPLIT);
    if (split <= 0) continue;
    // Centripetal parameters of the four control points (Barry-Goldman form).
    const knot = (a: number, b: number): number =>
      Math.sqrt(Math.hypot(at(b, 0) - at(a, 0), at(b, 1) - at(a, 1))) || 1e-3;
    const t1 = knot(i - 1, i);
    const t2 = t1 + knot(i, i + 1);
    const t3 = t2 + knot(i + 1, i + 2);
    for (let j = 1; j <= split; j += 1) {
      const t = t1 + ((t2 - t1) * j) / (split + 1);
      for (let k = 0; k < stride; k += 1) {
        const p0 = at(i - 1, k);
        const p1 = at(i, k);
        const p2 = at(i + 1, k);
        const p3 = at(i + 2, k);
        const a1 = ((t1 - t) * p0 + t * p1) / t1;
        const a2 = ((t2 - t) * p1 + (t - t1) * p2) / (t2 - t1);
        const a3 = ((t3 - t) * p2 + (t - t2) * p3) / (t3 - t2);
        const b1 = ((t2 - t) * a1 + t * a2) / t2;
        const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
        out.push(((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1));
      }
      source.push(i);
    }
  }
  return { points: new Float32Array(out), source: new Int32Array(source) };
}

/** Whether (x, z) lies inside the bay rectangle widened by margin. */
function inBay(bay: ExpresswayOptions['bay'], x: number, z: number, margin = 0): boolean {
  return Math.abs(x) < bay.halfX + margin && Math.abs(z) < bay.halfZ + margin;
}

/** Unit direction of a polyline at vertex i (central difference), x and z. */
function directionAt(xs: Float32Array, stride: number, i: number, count: number): [number, number] {
  const a = Math.max(i - 1, 0);
  const b = Math.min(i + 1, count - 1);
  const dx = xs[b * stride] - xs[a * stride];
  const dz = xs[b * stride + 1] - xs[a * stride + 1];
  const length = Math.hypot(dx, dz) || 1;
  return [dx / length, dz / length];
}

/**
 * Build the far road mesh. Links: deck on viaducts and galleries, ribbon on road sections,
 * nothing in tunnels; piers every pierSpacingM under viaducts; a roof over galleries; a portal
 * at every tunnel end outside the bay. Core main roads up to localRank lie on the ground.
 */
export function buildExpressway(roads: CollageRoads, options: ExpresswayOptions): ExpresswayArrays {
  const w = new Writer();
  const E = EXPRESSWAY;
  const { bay, groundAt } = options;
  const floorAt = options.floorAt ?? groundAt;
  const round = (points: Float32Array, stride: 2 | 3): ReturnType<typeof roundBends> =>
    options.roundBends === false
      ? { points, source: Int32Array.from({ length: points.length / stride }, (_, i) => i) }
      : roundBends(points, stride);
  for (const link of roads.links) {
    const half = (link.kind === 'mountain' ? E.mountainWidthM : E.widthM) / 2;
    const { points: p, source } = round(link.points, 3);
    const count = source.length;
    // Section per drawn vertex. An inserted vertex takes the section of its segment, unless
    // the segment ends in a tunnel: then the deck stops at the portal as before.
    const section = new Uint8Array(count);
    const inserted = new Uint8Array(count);
    for (let i = 0; i < count; i += 1) {
      const from = source[i];
      inserted[i] = i > 0 && source[i - 1] === from ? 1 : 0;
      section[i] = inserted[i] && link.section[from + 1] === SECTION.tunnel
        ? SECTION.tunnel
        : link.section[from];
    }
    // Per vertex: deck surface; bottom edge left and right (deck underside or wall foot), NaN
    // without a skirt; top NaN where nothing is drawn (tunnel, bay). Piers and gallery roofs go
    // in on the way.
    const top = new Float32Array(count);
    const footL = new Float32Array(count).fill(Number.NaN);
    const footR = new Float32Array(count).fill(Number.NaN);
    const edgeL = new Float32Array(count);
    const edgeR = new Float32Array(count);
    let sincePier = E.pierSpacingM / 2;
    for (let i = 0; i < count; i += 1) {
      const x = p[i * 3];
      const z = p[i * 3 + 1];
      const roadY = p[i * 3 + 2];
      const type = section[i];
      if (type === SECTION.tunnel || inBay(bay, x, z, 40)) {
        top[i] = Number.NaN;
        continue;
      }
      const deck = type === SECTION.viaduct || type === SECTION.gallery;
      const [ux, uz] = directionAt(p, 3, i, count);
      const ground = Math.max(groundAt(x, z), 0);
      // The open road lies on the higher of its line and the ground under both edges: on a
      // cross slope it stands on a retaining wall on the downhill side, never in the hill.
      edgeL[i] = Math.max(groundAt(x - uz * half, z + ux * half), 0);
      edgeR[i] = Math.max(groundAt(x + uz * half, z - ux * half), 0);
      top[i] = deck ? roadY : Math.max(roadY, ground, edgeL[i], edgeR[i]) + E.groundLiftM;
      if (deck) {
        footL[i] = top[i] - E.deckM;
        footR[i] = top[i] - E.deckM;
      }
      if (type === SECTION.viaduct) {
        sincePier += i > 0 ? Math.hypot(x - p[(i - 1) * 3], z - p[(i - 1) * 3 + 1]) : 25;
        const height = top[i] - E.deckM - ground;
        if (sincePier >= E.pierSpacingM && height > 3) {
          sincePier = 0;
          const h = height + 1;
          // Taller piers are stouter: a 50 m pier is about 6 m thick, not a pencil.
          const pier = E.pierM + height * E.pierGrowth;
          w.box(x, ground - 1 + h / 2, z, ux, uz, [pier / 2, h / 2, pier / 2], COLOURS.pier);
        }
      }
      if (type === SECTION.gallery && !inserted[i]) {
        w.box(x, top[i] + E.galleryRoofM, z, ux, uz, [13, E.galleryRoofThickM / 2, half + 1.5],
          COLOURS.concrete);
      }
    }
    // Between two vertices the ribbon is straight while the ground under it bends: lift both
    // ends where the ground at the middle of a segment would rise through the ribbon.
    for (let i = 0; i + 1 < count; i += 1) {
      if (Number.isNaN(top[i]) || Number.isNaN(top[i + 1])) continue;
      if (section[i] !== SECTION.road || section[i + 1] !== SECTION.road) continue;
      const mx = (p[i * 3] + p[i * 3 + 3]) / 2;
      const mz = (p[i * 3 + 1] + p[i * 3 + 4]) / 2;
      const [ux, uz] = directionAt(p, 3, i, count);
      const mid = Math.max(groundAt(mx, mz), groundAt(mx - uz * half, mz + ux * half),
        groundAt(mx + uz * half, mz - ux * half)) + E.groundLiftM;
      const lack = mid - (top[i] + top[i + 1]) / 2;
      if (lack > 0) {
        top[i] += lack;
        top[i + 1] += lack;
      }
    }
    // Retaining wall on each side whose ground lies more than wallFromM under the road.
    for (let i = 0; i < count; i += 1) {
      if (Number.isNaN(top[i]) || section[i] !== SECTION.road) continue;
      const free = top[i] - E.groundLiftM - E.wallFromM;
      if (edgeL[i] < free) footL[i] = edgeL[i] - E.wallFootM;
      if (edgeR[i] < free) footR[i] = edgeR[i] - E.wallFootM;
    }
    // Guard walls on the downhill side of open roads and on both sides of decks; rock cuts on
    // the uphill side where the slope rises steeply from the edge. NaN where there is none.
    const guardL = new Float32Array(count).fill(Number.NaN);
    const guardR = new Float32Array(count).fill(Number.NaN);
    const cutL = new Float32Array(count).fill(Number.NaN);
    const cutR = new Float32Array(count).fill(Number.NaN);
    const cutMidL = new Float32Array(count).fill(Number.NaN);
    const cutMidR = new Float32Array(count).fill(Number.NaN);
    const along = new Float32Array(count);
    for (let i = 1; i < count; i += 1) {
      along[i] = along[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2]);
    }
    const furniture = options.furniture ?? 'full';
    const lite = furniture === 'lite';
    // Mountain roads get a guard rail (one upright strip), the expressway a parapet.
    const rail = lite || link.kind === 'mountain';
    if (furniture === 'full' || (lite && link.kind === 'mountain')) {
      const [nearM, farM] = E.cutRowsM;
      for (let i = 0; i < count; i += 1) {
        if (Number.isNaN(top[i])) continue;
        if (section[i] !== SECTION.road) {
          if (!lite) {
            guardL[i] = 0;
            guardR[i] = 0;
          }
          continue;
        }
        const x = p[i * 3];
        const z = p[i * 3 + 1];
        const [ux, uz] = directionAt(p, 3, i, count);
        for (const side of [1, -1]) {
          // Left of the direction is (-uz, ux).
          const ox = -uz * side;
          const oz = ux * side;
          const at = (d: number): number => groundAt(x + ox * (half + d), z + oz * (half + d));
          // Downhill only: a wall foot on the uphill side (where a ridge lifts the road)
          // gets no guard.
          const foot = side === 1 ? footL[i] : footR[i];
          const drop = top[i] - at(E.guardProbeM);
          if (drop > E.guardDropM || (!Number.isNaN(foot) && drop > E.groundLiftM)) {
            (side === 1 ? guardL : guardR)[i] = 0;
            continue;
          }
          const far = at(farM);
          const rise = Math.max(far - top[i], (at(E.cutProbeM) - top[i]) * E.cutProbeShare);
          if (rise > E.cutRiseM) {
            // The face stops below the slope behind it, so a low cut does not stand as a step.
            const face = Math.max(at(nearM) + E.cutLiftM,
              Math.min(top[i] + E.cutFaceM, far + E.cutLiftM - 0.2));
            (side === 1 ? cutMidL : cutMidR)[i] = face;
            (side === 1 ? cutL : cutR)[i] = Math.max(far + E.cutLiftM, face + 0.2);
          }
        }
      }
    }
    // Cuts and guard walls keep their stations: a run collapses only where they match too.
    const keep = ribbonVertices(p, section, top, footL, footR, cutMidL, cutMidR, cutL, cutR,
      guardL, guardR);
    // Wall feet of the drawn stations go down to the lowest drawn ground (after the runs are
    // chosen, so the low tier keeps its road triangles): no wall ends in the air.
    for (let i = 0; i < count; i += 1) {
      if (!keep[i] || Number.isNaN(top[i]) || section[i] !== SECTION.road) continue;
      const x = p[i * 3];
      const z = p[i * 3 + 1];
      const [ux, uz] = directionAt(p, 3, i, count);
      if (!Number.isNaN(footL[i])) {
        footL[i] = Math.min(footL[i], floorAt(x - uz * half, z + ux * half) - E.wallFootM);
      }
      if (!Number.isNaN(footR[i])) {
        footR[i] = Math.min(footR[i], floorAt(x + uz * half, z - ux * half) - E.wallFootM);
      }
    }
    type Station = {
      l: number;
      r: number;
      deck: boolean;
      left: boolean;
      right: boolean;
      guard: (number | null)[];
      cut: (number | null)[];
    };
    let previous: Station | null = null;
    const P = E.parapetM;
    const T = E.parapetThickM;
    const K = ROAD_KIND;
    const [nearM, farM] = E.cutRowsM;
    for (let i = 0; i < count; i += 1) {
      if (Number.isNaN(top[i])) {
        previous = null;
        continue;
      }
      if (!keep[i]) continue;
      const x = p[i * 3];
      const z = p[i * 3 + 1];
      const y = top[i];
      const s = along[i];
      const [ux, uz] = directionAt(p, 3, i, count);
      const nx = -uz;
      const nz = ux;
      const deck = section[i] === SECTION.viaduct || section[i] === SECTION.gallery;
      const l = w.vertex(x + nx * half, y, z + nz * half, COLOURS.asphalt, s, half, half);
      const r = w.vertex(x - nx * half, y, z - nz * half, COLOURS.asphalt, s, -half, half);
      // Bottom edges two slots after the top: the deck's underside, or the wall feet.
      const left = !Number.isNaN(footL[i]);
      const right = !Number.isNaN(footR[i]);
      if (left || right) {
        const colour = deck ? COLOURS.concrete : COLOURS.wall;
        w.vertex(x + nx * half, left ? footL[i] : y, z + nz * half, colour, s);
        w.vertex(x - nx * half, right ? footR[i] : y, z - nz * half, colour, s);
      }
      // Per side: a guard (rail: one upright strip a little in from the edge; parapet: cap and
      // inner face, four vertices from the outside in; seen from the valley the double-sided
      // inner face reads as its outer face) or a rock cut (edge, near row, far row; lite: edge
      // and far row).
      const guard: (number | null)[] = [];
      const cut: (number | null)[] = [];
      for (const side of [1, -1]) {
        const ex = x + nx * half * side;
        const ez = z + nz * half * side;
        const ix = ex - nx * T * side;
        const iz = ez - nz * T * side;
        if (!Number.isNaN(side === 1 ? guardL[i] : guardR[i])) {
          if (rail) {
            const rx = ex - nx * E.railInsetM * side;
            const rz = ez - nz * E.railInsetM * side;
            guard.push(w.vertex(rx, y + E.railM, rz, COLOURS.rail, s, E.railM, K.rail));
            w.vertex(rx, y - 0.05, rz, COLOURS.rail, s, -0.05, K.rail);
          } else {
            guard.push(w.vertex(ex, y + P, ez, COLOURS.parapetCap, s, P, K.parapet));
            w.vertex(ix, y + P, iz, COLOURS.parapetCap, s, P, K.parapet);
            w.vertex(ix, y + P, iz, COLOURS.parapet, s, P, K.parapet);
            w.vertex(ix, y - 0.05, iz, COLOURS.parapet, s, -0.05, K.parapet);
          }
        } else guard.push(null);
        const far = side === 1 ? cutL[i] : cutR[i];
        if (!Number.isNaN(far)) {
          const mid = side === 1 ? cutMidL[i] : cutMidR[i];
          cut.push(w.vertex(ex, y - 0.3, ez, COLOURS.cut, s, 0, ROAD_KIND.rock));
          if (!lite) {
            w.vertex(ex + nx * nearM * side, mid, ez + nz * nearM * side, COLOURS.cut, s, 0,
              ROAD_KIND.rock);
          }
          w.vertex(ex + nx * farM * side, far, ez + nz * farM * side, COLOURS.cut, s, 0,
            ROAD_KIND.rock);
        } else cut.push(null);
      }
      if (previous) {
        w.indices.push(previous.l, l, previous.r, previous.r, l, r);
        const pl = previous.l + 2;
        const pr = previous.l + 3;
        const cl = l + 2;
        const cr = l + 3;
        if (left && previous.left) w.indices.push(previous.l, pl, l, l, pl, cl);
        if (right && previous.right) w.indices.push(previous.r, r, pr, r, cr, pr);
        if (deck && previous.deck) w.indices.push(pl, pr, cl, cl, pr, cr);
        for (let k = 0; k < 2; k += 1) {
          const a = previous.guard[k];
          const b = guard[k];
          if (a !== null && b !== null) {
            for (let f = 0; f < (rail ? 2 : 4); f += 2) w.strip(a + f, a + f + 1, b + f, b + f + 1);
          }
          const ca = previous.cut[k];
          const cb = cut[k];
          if (ca !== null && cb !== null) {
            w.strip(ca, ca + 1, cb, cb + 1);
            if (!lite) w.strip(ca + 1, ca + 2, cb + 1, cb + 2);
          }
        }
      }
      previous = { l, r, deck, left, right, guard, cut };
    }
  }
  for (const tunnel of roads.tunnels) {
    const link = roads.links.find((l) => l.id === tunnel.link);
    for (const [px, pz] of [tunnel.a, tunnel.b]) {
      if (inBay(bay, px, pz, 40)) continue;
      const portal = portalPose(link?.points ?? null, px, pz);
      if (!portal) continue;
      const { y, ux, uz } = portal;
      w.box(px, y + E.portalHeightM / 2 - 1, pz, ux, uz,
        [E.portalThickM / 2, E.portalHeightM / 2 + 1, E.portalWidthM / 2], COLOURS.portal);
      // Mouth: a dark face slightly in front of both faces of the wall.
      for (const side of [1, -1]) {
        const ox = px + ux * side * (E.portalThickM / 2 + 0.05);
        const oz = pz + uz * side * (E.portalThickM / 2 + 0.05);
        const hw = E.mouthWidthM / 2;
        w.quad(
          [ox - uz * hw, y, oz + ux * hw],
          [ox + uz * hw, y, oz - ux * hw],
          [ox + uz * hw, y + E.mouthHeightM, oz - ux * hw],
          [ox - uz * hw, y + E.mouthHeightM, oz + ux * hw],
          COLOURS.mouth,
          [ux * side, 0, uz * side],
        );
      }
    }
  }
  for (const road of roads.local) {
    if (road.rank > options.localRank || road.tunnel) continue;
    const width = LOCAL_ROAD_WIDTH_M[Math.min(road.rank, LOCAL_ROAD_WIDTH_M.length - 1)];
    const p = round(road.points, 2).points;
    const count = p.length / 2;
    let previous: [number, number] | null = null;
    let s = 0;
    for (let i = 0; i < count; i += 1) {
      if (i > 0) s += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
      const x = p[i * 2];
      const z = p[i * 2 + 1];
      if (inBay(bay, x, z, 40)) {
        previous = null;
        continue;
      }
      const [ux, uz] = directionAt(p, 2, i, count);
      const hw = width / 2;
      const y = Math.max(groundAt(x, z), groundAt(x - uz * hw, z + ux * hw),
        groundAt(x + uz * hw, z - ux * hw), 0) + E.groundLiftM;
      const l = w.vertex(x - uz * hw, y, z + ux * hw, COLOURS.asphalt, s, hw, hw);
      const r = w.vertex(x + uz * hw, y, z - ux * hw, COLOURS.asphalt, s, -hw, hw);
      if (previous) w.indices.push(previous[0], l, previous[1], previous[1], l, r);
      previous = [l, r];
    }
  }
  return {
    positions: new Float32Array(w.positions),
    colors: new Float32Array(w.colors),
    road: new Float32Array(w.road),
    indices: new Uint32Array(w.indices),
  };
}

/** Headroom on the road triangles of the first pass of planWithRoads. */
const ROAD_BUDGET_MARGIN = 1.04;

/**
 * Far roads and the tile plan of the backdrop together, within budget triangles. A first pass
 * on the raster counts the road triangles; the tiles get the rest; the roads are then built on
 * the terrain as those tiles render it (and never under the raster), so a coarse or skewed
 * terrain triangle does not swallow the road on a steep slope.
 */
export function planWithRoads(
  roads: CollageRoads,
  grid: BackdropGrid,
  surface: BackdropSurface,
  bay: Bay,
  budget: number,
  localRank: number,
  detail: boolean | RoadFurniture = true,
): { roads: ExpresswayArrays; plan: TilePlan } {
  const raster = (x: number, z: number): number => sampleBackdrop(grid, x, z);
  // true: full detail; false or 'none': the low tier, no rounded bends and no furniture.
  const furniture: RoadFurniture = detail === true ? 'full' : detail === false ? 'none' : detail;
  const base = { bay, localRank, roundBends: furniture !== 'none', furniture };
  const first = buildExpressway(roads, { ...base, groundAt: raster });
  const roadTriangles = (first.indices.length / 3) * ROAD_BUDGET_MARGIN;
  // Roads on finer terrain follow it with more stations: the low tier, whose road triangles
  // are its scarce share, keeps the single coarse stride.
  const plan = planTiles(grid, surface, bay, budget - roadTriangles, furniture !== 'none');
  const groundAt = (x: number, z: number): number =>
    Math.max(raster(x, z), renderedHeight(grid, surface, plan, x, z));
  const floorAt = (x: number, z: number): number =>
    Math.min(raster(x, z), renderedHeight(grid, surface, plan, x, z));
  return { roads: buildExpressway(roads, { ...base, groundAt, floorAt }), plan };
}

/**
 * Vertices the ribbon needs: a run of vertices of one section and skirt state collapses to its
 * ends where every vertex in between lies within RIBBON_TOLERANCE of the straight chord (in
 * plan, deck height and every skirt foot), at most RIBBON_MAX_RUN apart. Long straight decks and
 * graded legs then cost a few quads instead of one per 25 m sample.
 */
export function ribbonVertices(
  p: Float32Array,
  section: Uint8Array,
  top: Float32Array,
  ...bottoms: Float32Array[]
): Uint8Array {
  const count = section.length;
  const keep = new Uint8Array(count);
  const tol = RIBBON_TOLERANCE;
  const same = (a: number, b: number): boolean =>
    section[a] === section[b] && Number.isNaN(top[a]) === Number.isNaN(top[b])
    && bottoms.every((bottom) => Number.isNaN(bottom[a]) === Number.isNaN(bottom[b]));
  const fits = (k: number, j: number): boolean => {
    const dx = p[j * 3] - p[k * 3];
    const dz = p[j * 3 + 1] - p[k * 3 + 1];
    const len = Math.hypot(dx, dz) || 1;
    for (let m = k + 1; m < j; m += 1) {
      if (!same(k, m)) return false;
      const ox = p[m * 3] - p[k * 3];
      const oz = p[m * 3 + 1] - p[k * 3 + 1];
      const t = (ox * dx + oz * dz) / (len * len);
      if (Math.abs(ox * dz - oz * dx) / len > tol.planM) return false;
      // The chord may pass over a dropped vertex by more than under it: a ribbon a little
      // high is hidden by its wall, one a little low sinks into the ground.
      const above = top[k] + t * (top[j] - top[k]) - top[m];
      if (above > tol.overM || above < -tol.underM) return false;
      for (const bottom of bottoms) {
        const b = bottom[m] - (bottom[k] + t * (bottom[j] - bottom[k]));
        if (!Number.isNaN(b) && Math.abs(b) > tol.footM) return false;
      }
    }
    return same(k, j);
  };
  let k = 0;
  keep[0] = 1;
  while (k < count - 1) {
    let j = k + 1;
    while (j + 1 < count && j + 1 - k <= RIBBON_MAX_RUN && fits(k, j + 1)) j += 1;
    keep[j] = 1;
    k = j;
  }
  return keep;
}

/** How far a dropped ribbon vertex may lie off the chord of its run, metres. */
const RIBBON_TOLERANCE = { planM: 1.5, overM: 1.2, underM: 0.2, footM: 1.5 } as const;
/** Longest run of vertices one ribbon quad may span. */
const RIBBON_MAX_RUN = 8;

/** Road height and direction at the link vertex nearest a portal; null without a link. */
export function portalPose(
  points: Float32Array | null,
  x: number,
  z: number,
): { y: number; ux: number; uz: number } | null {
  if (!points || points.length < 6) return null;
  const count = points.length / 3;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < count; i += 1) {
    const d = (points[i * 3] - x) ** 2 + (points[i * 3 + 1] - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (bestD > 60 * 60) return null;
  const [ux, uz] = directionAt(points, 3, best, count);
  return { y: points[best * 3 + 2], ux, uz };
}
