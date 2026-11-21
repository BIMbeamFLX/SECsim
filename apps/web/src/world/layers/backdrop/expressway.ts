/**
 * Far meshes of the collage road network: the expressway as a deck on viaducts with piers,
 * cut-and-cover galleries, tunnel portals with a dark mouth, and the main roads of the cores
 * as ribbons on the ground. One vertex-coloured mesh, no collision, nothing inside the bay
 * (the detailed world draws its own roads there). No DOM, no three: testable in Node.
 */
import { type CollageRoads, SECTION } from './collage';

/** Sizes of the far structures, metres. */
export const EXPRESSWAY = {
  /** Deck width of the expressway and its thickness on viaducts. */
  widthM: 12,
  deckM: 2.4,
  /** Spacing and edge length of the viaduct piers. */
  pierSpacingM: 55,
  pierM: 3.2,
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
} as const;

/** Width of the core main roads per rank (0 motorway .. 3 tertiary), metres. */
export const LOCAL_ROAD_WIDTH_M = [12, 9, 7, 6] as const;

/** Vertex colours, linear RGB. */
const COLOURS = {
  asphalt: [0.045, 0.045, 0.05],
  concrete: [0.42, 0.41, 0.38],
  pier: [0.36, 0.35, 0.33],
  portal: [0.4, 0.38, 0.34],
  mouth: [0.004, 0.004, 0.005],
} as const;

type Rgb = readonly [number, number, number];

/** Plain arrays of the far road mesh. */
export interface ExpresswayArrays {
  positions: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

/** Options of buildExpressway. */
export interface ExpresswayOptions {
  /** Half extent of the detailed bay; nothing is built inside it. */
  bay: { halfX: number; halfZ: number };
  /** Ground height of the island at (x, z). */
  groundAt(x: number, z: number): number;
  /** Draw core main roads up to this rank; -1 draws none. */
  localRank: number;
}

class Writer {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly indices: number[] = [];

  vertex(x: number, y: number, z: number, c: Rgb): number {
    this.positions.push(x, y, z);
    this.colors.push(c[0], c[1], c[2]);
    return this.positions.length / 3 - 1;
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
  const half = E.widthM / 2;
  for (const link of roads.links) {
    const count = link.section.length;
    const p = link.points;
    let previous: { l: number; r: number; deck: boolean } | null = null;
    let sincePier = E.pierSpacingM / 2;
    for (let i = 0; i < count; i += 1) {
      const x = p[i * 3];
      const z = p[i * 3 + 1];
      const roadY = p[i * 3 + 2];
      const type = link.section[i];
      if (type === SECTION.tunnel || inBay(bay, x, z, 40)) {
        previous = null;
        continue;
      }
      const [ux, uz] = directionAt(p, 3, i, count);
      const nx = -uz;
      const nz = ux;
      const deck = type === SECTION.viaduct || type === SECTION.gallery;
      const ground = Math.max(groundAt(x, z), 0);
      const y = deck ? roadY : Math.max(roadY, ground) + E.groundLiftM;
      const l = w.vertex(x + nx * half, y, z + nz * half, COLOURS.asphalt);
      const r = w.vertex(x - nx * half, y, z - nz * half, COLOURS.asphalt);
      if (deck) {
        w.vertex(x + nx * half, y - E.deckM, z + nz * half, COLOURS.concrete);
        w.vertex(x - nx * half, y - E.deckM, z - nz * half, COLOURS.concrete);
      }
      if (previous) {
        w.indices.push(previous.l, l, previous.r, previous.r, l, r);
        if (deck && previous.deck) {
          // Sides and underside of the deck: its bottom edge follows two slots after the top.
          const pl = previous.l + 2;
          const pr = previous.l + 3;
          const cl = l + 2;
          const cr = l + 3;
          w.indices.push(previous.l, pl, l, l, pl, cl);
          w.indices.push(previous.r, r, pr, r, cr, pr);
          w.indices.push(pl, pr, cl, cl, pr, cr);
        }
      }
      previous = { l, r, deck };
      if (type === SECTION.viaduct) {
        sincePier += 25;
        const height = y - E.deckM - ground;
        if (sincePier >= E.pierSpacingM && height > 3) {
          sincePier = 0;
          const h = height + 1;
          w.box(x, ground - 1 + h / 2, z, ux, uz, [E.pierM / 2, h / 2, E.pierM / 2],
            COLOURS.pier);
        }
      }
      if (type === SECTION.gallery) {
        const roofY = y + E.galleryRoofM;
        w.box(x, roofY, z, ux, uz, [13, E.galleryRoofThickM / 2, half + 1.5], COLOURS.concrete);
      }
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
    const p = road.points;
    const count = p.length / 2;
    let previous: [number, number] | null = null;
    for (let i = 0; i < count; i += 1) {
      const x = p[i * 2];
      const z = p[i * 2 + 1];
      if (inBay(bay, x, z, 40)) {
        previous = null;
        continue;
      }
      const [ux, uz] = directionAt(p, 2, i, count);
      const y = Math.max(groundAt(x, z), 0) + E.groundLiftM;
      const l = w.vertex(x - uz * (width / 2), y, z + ux * (width / 2), COLOURS.asphalt);
      const r = w.vertex(x + uz * (width / 2), y, z - ux * (width / 2), COLOURS.asphalt);
      if (previous) w.indices.push(previous[0], l, previous[1], previous[1], l, r);
      previous = [l, r];
    }
  }
  return {
    positions: new Float32Array(w.positions),
    colors: new Float32Array(w.colors),
    indices: new Uint32Array(w.indices),
  };
}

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
