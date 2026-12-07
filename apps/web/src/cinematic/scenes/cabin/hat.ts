/**
 * The neighbour's paper pirate hat, folded from an old zine: a bicorne, points left and right.
 * It is fitted to the head it sits on, not tuned by eye (Felix, 2026-11-29: "the hat floats").
 * The head is scanned once per loaded figure in the head joint's frame: its skinned head
 * vertices, the hair told apart from the skin, the cut-out strand tips dropped. The brim sits at
 * the measured hairline over the forehead; its opening is the head's own outline at that height,
 * a hair's breadth inside, so the paper touches all round. Above the brim each flap leans to the
 * crest but never through the hair. The hat is a child of the head joint: it follows every turn.
 */
import {
  type Bone,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  type Matrix4,
  Mesh,
  MeshStandardMaterial,
  type SkinnedMesh,
  type Texture,
  Vector3,
} from 'three';
import type { Art2dKey } from '../../../art2d';
import { paintedTexture } from '../../../world/painted';
import { type AlphaAt, alphaSampler, opaqueTriangles } from '../../extras';
import type { Figure } from '../office/figure';

/** Sizes of the hat and its fit, metres unless named otherwise. */
export const PAPER_HAT = {
  /** Tip to tip. */
  spanM: 0.34,
  /** Crest over the brim: the flaps stand up like a bicorne above the top of the hair. */
  crestM: 0.15,
  /** Height of the folded-up brim band outside the flaps. */
  brimM: 0.03,
  /** The band stands this far outside the flap: the thickness of the fold. */
  foldM: 0.003,
  /** How far the brim sinks into the hair: a paper hat presses the hair down a little. */
  sinkM: 0.002,
  /** Least room between a flap and the hair above the brim, so no hair pokes through. */
  clearM: 0.002,
  /**
   * Shape of a flap from brim to crest: its distance from the middle falls as 1 - v^p over the
   * height share v. Above 1 the flap starts upright at the brim, as paper stands on a head.
   */
  leanPower: 1.6,
  /** Columns across the head, more out to each point, rows up a flap: 300 triangles a flap. */
  columns: 14,
  tipColumns: 3,
  rows: 8,
} as const;

/** How the head is read, metres. */
export const HEAD_SCAN = {
  /** Least skin weight on the head joint for a vertex to count as the head. */
  headWeight: 0.5,
  /** A hair part reaches within this of the top of the head (strands, the cap). */
  hairTopM: 0.01,
  /** The hairline is read over the forehead: this far either side of the middle... */
  frontHalfWidthM: 0.03,
  /** ...and this deep behind the front-most hair. */
  frontDepthM: 0.015,
  /** Height of the slice that gives the outline of the head at the brim. */
  slabM: 0.006,
  /** Height of one layer of the head's outline above the brim (the flaps clear it). */
  layerM: 0.005,
  /** Spacing of the points read over the head's triangles between their corners. */
  sampleM: 0.004,
  /** Vertices closer than this are one point: the files split them at atlas seams. */
  weldM: 0.0005,
} as const;

/** The head as scanned: points in the head joint's frame (x left, y up, z forward). */
export interface HeadScan {
  readonly points: readonly (readonly [number, number, number])[];
  /** Per point: part of the hair, not the skin, eyes, brows or glasses. */
  readonly hair: readonly boolean[];
  /** Metres per unit of the joint's frame (the figure's scale). */
  readonly unitM: number;
}

/** Front and back of the head per column, at one height; null where the head is not. */
export interface Outline {
  readonly front: (number | null)[];
  readonly back: (number | null)[];
}

/** The fit of the hat to one head, in the head joint's frame. */
export interface HatFit {
  readonly unitM: number;
  /** Top of the hair. */
  readonly top: number;
  /** Lowest hair over the middle of the forehead. */
  readonly hairline: number;
  /** Height of the brim: the hairline. */
  readonly brimY: number;
  /** Middle of the head at the brim, left-right and front-back. */
  readonly centreX: number;
  readonly centreZ: number;
  /** Columns over the head at the brim: x, and where the paper touches in front and behind. */
  readonly ring: readonly { x: number; front: number; back: number }[];
  /** The head's outline above the brim, one per layer (layerM), per ring column. */
  readonly layers: readonly Outline[];
  readonly layerStep: number;
}

/** Scan a posed figure's head in its head joint's frame; null without a head joint. */
export function scanHead(figure: Figure): HeadScan | null {
  const head = figure.model.joints.head;
  if (!head) return null;
  figure.object.updateMatrixWorld(true);
  const toHead = head.matrixWorld.clone().invert();
  const unitM = head.getWorldScale(new Vector3()).x;
  const points: [number, number, number][] = [];
  const parts: number[] = [];
  let partBase = 0;
  figure.object.traverse((child) => {
    const mesh = child as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const found = scanMesh(mesh, head, toHead, unitM, partBase);
    for (let i = 0; i < found.points.length; i += 1) {
      points.push(found.points[i]);
      parts.push(found.parts[i]);
    }
    partBase += mesh.geometry.getAttribute('position').count;
  });
  return { points, hair: hairOf(points, parts, unitM), unitM };
}

/** Head points of one skinned mesh with their connected part (offset by `partBase`). */
function scanMesh(
  mesh: SkinnedMesh,
  head: Bone,
  toHead: Matrix4,
  unitM: number,
  partBase: number,
): { points: [number, number, number][]; parts: number[] } {
  const geometry = mesh.geometry;
  const position = geometry.getAttribute('position');
  const skinIndex = geometry.getAttribute('skinIndex');
  const skinWeight = geometry.getAttribute('skinWeight');
  const bone = mesh.skeleton.bones.indexOf(head);
  const out = { points: [] as [number, number, number][], parts: [] as number[] };
  if (bone < 0 || !skinIndex || !skinWeight) return out;
  const count = position.count;
  const local: Vector3[] = [];
  const onHead = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    let weight = 0;
    for (let k = 0; k < 4; k += 1) {
      if (skinIndex.getComponent(i, k) === bone) weight += skinWeight.getComponent(i, k);
    }
    onHead[i] = weight >= HEAD_SCAN.headWeight ? 1 : 0;
    local.push(onHead[i]
      ? mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld)
        .applyMatrix4(toHead)
      : new Vector3());
  }
  // Connected parts: triangles join their corners, equal positions join across atlas seams.
  const parent = Int32Array.from({ length: count }, (_, i) => i);
  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r] = parent[parent[r]];
    return r;
  };
  const join = (a: number, b: number): void => {
    parent[find(b)] = find(a);
  };
  const index = geometry.getIndex();
  const corners = index ? index.count : count;
  const at = (k: number): number => (index ? index.getX(k) : k);
  for (let t = 0; t + 2 < corners; t += 3) {
    join(at(t), at(t + 1));
    join(at(t), at(t + 2));
  }
  const weld = HEAD_SCAN.weldM / unitM;
  const seen = new Map<string, number>();
  for (let i = 0; i < count; i += 1) {
    if (!onHead[i]) continue;
    const v = local[i];
    const key = `${Math.round(v.x / weld)},${Math.round(v.y / weld)},${Math.round(v.z / weld)}`;
    const first = seen.get(key);
    if (first === undefined) seen.set(key, i);
    else join(first, i);
  }
  // Cut-out cards (strand tips, lashes) are not seen: only corners of opaque triangles count.
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const alphaAt: AlphaAt | null = (material as MeshStandardMaterial | undefined)?.alphaTest
    ? alphaSampler((material as MeshStandardMaterial).map)
    : null;
  const seenVertex = visibleVertices(geometry, alphaAt);
  for (let i = 0; i < count; i += 1) {
    if (!onHead[i] || (seenVertex && !seenVertex[i])) continue;
    out.points.push([local[i].x, local[i].y, local[i].z]);
    out.parts.push(partBase + find(i));
  }
  // The surface between the vertices (a centimetre apart, several on the far build): points
  // over every head triangle at most sampleM apart, so the brim meets the hair, not its corners.
  const shown = (i: number): boolean => onHead[i] === 1 && (!seenVertex || seenVertex[i] === 1);
  const step = HEAD_SCAN.sampleM / unitM;
  for (let t = 0; t + 2 < corners; t += 3) {
    const [a, b, c] = [at(t), at(t + 1), at(t + 2)];
    if (!shown(a) || !shown(b) || !shown(c)) continue;
    const [pa, pb, pc] = [local[a], local[b], local[c]];
    const edge = Math.max(pa.distanceTo(pb), pb.distanceTo(pc), pc.distanceTo(pa));
    const n = Math.max(1, Math.ceil(edge / step));
    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; i + j <= n; j += 1) {
        const corner = (i === 0 || j === 0) && (i + j === 0 || i + j === n);
        if (corner) continue;
        const p = pa.clone().multiplyScalar(i / n).addScaledVector(pb, j / n)
          .addScaledVector(pc, (n - i - j) / n);
        out.points.push([p.x, p.y, p.z]);
        out.parts.push(partBase + find(a));
      }
    }
  }
  return out;
}


/** Vertices of the opaque triangles under an atlas; null keeps every vertex. */
function visibleVertices(geometry: BufferGeometry, alphaAt: AlphaAt | null): Uint8Array | null {
  const uvAttribute = geometry.getAttribute('uv');
  if (!alphaAt || !uvAttribute) return null;
  const count = geometry.getAttribute('position').count;
  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 1) {
    uv[i * 2] = uvAttribute.getX(i);
    uv[i * 2 + 1] = uvAttribute.getY(i);
  }
  const index = geometry.getIndex();
  const kept = opaqueTriangles(index ? index.array : null, count, uv, alphaAt);
  const seen = new Uint8Array(count);
  for (const i of kept) seen[i] = 1;
  return seen;
}

/**
 * Which points are hair: parts other than the skin that reach the top of the head. The skin is
 * the part that runs lowest (down the neck); eyes, brows and glasses stay far below the top.
 */
export function hairOf(
  points: readonly (readonly [number, number, number])[],
  parts: readonly number[],
  unitM: number,
): boolean[] {
  const low = new Map<number, number>();
  const high = new Map<number, number>();
  let top = -Infinity;
  let skin = -1;
  let lowest = Infinity;
  points.forEach(([, y], i) => {
    const part = parts[i];
    low.set(part, Math.min(low.get(part) ?? Infinity, y));
    high.set(part, Math.max(high.get(part) ?? -Infinity, y));
    top = Math.max(top, y);
    if (y < lowest) {
      lowest = y;
      skin = part;
    }
  });
  const reach = top - HEAD_SCAN.hairTopM / unitM;
  return parts.map((part) => part !== skin && (high.get(part) ?? -Infinity) >= reach);
}

/**
 * Front and back of the convex hull of points (x, z) at each column x; null where a column lies
 * outside the hull.
 */
export function hullOutline(
  points: readonly (readonly [number, number])[],
  columns: readonly number[],
): Outline {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: readonly number[], a: readonly number[], b: readonly number[]): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const chain = (list: readonly (readonly [number, number])[], keep: number) => {
    const out: (readonly [number, number])[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) * keep <= 0) {
        out.pop();
      }
      out.push(p);
    }
    return out;
  };
  // Left to right: the upper chain turns clockwise (front, +z), the lower one counter-clockwise.
  const upper = chain(sorted, -1);
  const lower = chain(sorted, 1);
  const at = (chainPoints: readonly (readonly [number, number])[], x: number): number | null => {
    for (let i = 0; i + 1 < chainPoints.length; i += 1) {
      const [ax, az] = chainPoints[i];
      const [bx, bz] = chainPoints[i + 1];
      if (x >= ax && x <= bx) return bx > ax ? az + ((bz - az) * (x - ax)) / (bx - ax) : bz;
    }
    return null;
  };
  return { front: columns.map((x) => at(upper, x)), back: columns.map((x) => at(lower, x)) };
}

/** Fit the hat to a scanned head. */
export function fitPaperHat(scan: HeadScan): HatFit {
  const { points, hair, unitM } = scan;
  const m = 1 / unitM;
  let top = -Infinity;
  for (const [, y] of points) top = Math.max(top, y);
  // The hairline: the lowest hair at the front of the forehead.
  const hairX = points.filter((_, i) => hair[i]).map(([x]) => x);
  const midX = hairX.length > 0 ? (Math.min(...hairX) + Math.max(...hairX)) / 2 : 0;
  const forehead = points.filter(([x], i) =>
    hair[i] && Math.abs(x - midX) <= HEAD_SCAN.frontHalfWidthM * m);
  const frontZ = Math.max(...forehead.map(([, , z]) => z));
  const fringe = forehead.filter(([, , z]) => z >= frontZ - HEAD_SCAN.frontDepthM * m);
  const hairline = fringe.length > 0 ? Math.min(...fringe.map(([, y]) => y)) : top - 0.05 * m;
  const brimY = hairline;
  // The outline at the brim: the convex hull of the slice, as paper stretches over the hair.
  const slab = points.filter(([, y]) => Math.abs(y - brimY) <= (HEAD_SCAN.slabM * m) / 2);
  const xs = slab.map(([x]) => x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const n = PAPER_HAT.columns;
  const columnX = Array.from({ length: n }, (_, c) => x0 + ((c + 0.5) * (x1 - x0)) / n);
  const outline = (list: readonly (readonly [number, number, number])[]): Outline =>
    hullOutline(list.map(([x, , z]) => [x, z] as const), columnX);
  const base = outline(slab);
  const sink = PAPER_HAT.sinkM * m;
  const ring = columnX.map((x, c) => {
    const front = base.front[c] ?? 0;
    const back = base.back[c] ?? 0;
    const middle = (front + back) / 2;
    return { x, front: Math.max(front - sink, middle), back: Math.min(back + sink, middle) };
  });
  const centreZ = (Math.max(...ring.map((r) => r.front)) + Math.min(...ring.map((r) => r.back)))
    / 2;
  // The head above the brim, layer by layer, for the flaps to clear.
  const layerStep = HEAD_SCAN.layerM * m;
  const layers: Outline[] = [];
  for (let y = brimY; y <= top + layerStep; y += layerStep) {
    layers.push(outline(points.filter(([, py]) => py >= y && py < y + layerStep)));
  }
  return {
    unitM, top, hairline, brimY, centreX: (x0 + x1) / 2, centreZ, ring, layers, layerStep,
  };
}

/** Half the span of the hat in the joint's frame. */
function halfSpan(fit: HatFit): number {
  return PAPER_HAT.spanM / 2 / fit.unitM;
}

/** Where the brim touches at x, front and back: the ring, closing to the middle at the tips. */
function brimAt(fit: HatFit, x: number): { front: number; back: number } {
  const { ring, centreZ } = fit;
  const first = ring[0];
  const last = ring[ring.length - 1];
  const half = halfSpan(fit);
  if (x <= first.x || x >= last.x) {
    const edge = x <= first.x ? first : last;
    const tip = fit.centreX + Math.sign(x - fit.centreX) * half;
    const share = Math.min(1, Math.abs(x - edge.x) / Math.max(1e-9, Math.abs(tip - edge.x)));
    return {
      front: edge.front + (centreZ - edge.front) * share,
      back: edge.back + (centreZ - edge.back) * share,
    };
  }
  let c = 0;
  while (c + 1 < ring.length - 1 && ring[c + 1].x < x) c += 1;
  const a = ring[c];
  const b = ring[c + 1];
  const t = (x - a.x) / (b.x - a.x);
  return { front: a.front + (b.front - a.front) * t, back: a.back + (b.back - a.back) * t };
}

/** Height of a flap at x over the brim: a broad arch from tip to tip. */
export function flapHeight(fit: HatFit, x: number): number {
  const u = Math.min(1, Math.abs(x - fit.centreX) / halfSpan(fit));
  return (PAPER_HAT.crestM / fit.unitM) * Math.pow(1 - u * u, 0.55);
}

/** The head's front and back at x and height y over the brim, from the scanned layers. */
function headAt(fit: HatFit, x: number, y: number): { front: number | null; back: number | null } {
  const { ring, layers, layerStep } = fit;
  const width = ring.length > 1 ? ring[1].x - ring[0].x : 1;
  const c = Math.round((x - ring[0].x) / width);
  const out = { front: null as number | null, back: null as number | null };
  for (const k of [c - 1, c, c + 1]) {
    if (k < 0 || k >= ring.length) continue;
    const l = Math.floor((y - fit.brimY) / layerStep);
    for (const layer of [layers[l], layers[l + 1]]) {
      const front = layer?.front[k];
      const back = layer?.back[k];
      if (front != null) out.front = Math.max(out.front ?? -Infinity, front);
      if (back != null) out.back = Math.min(out.back ?? Infinity, back);
    }
  }
  return out;
}

/**
 * The front and back flap at x, `h` over the brim (0 to flapHeight): upright at the brim,
 * leaning to meet over the head, and always clear of the hair.
 */
export function flapAt(fit: HatFit, x: number, h: number): { front: number; back: number } {
  const brim = brimAt(fit, x);
  const height = flapHeight(fit, x);
  const v = height > 0 ? Math.min(1, h / height) : 1;
  const s = 1 - Math.pow(v, PAPER_HAT.leanPower);
  let front = fit.centreZ + (brim.front - fit.centreZ) * s;
  let back = fit.centreZ + (brim.back - fit.centreZ) * s;
  if (h > 0) {
    const head = headAt(fit, x, fit.brimY + h);
    const clear = PAPER_HAT.clearM / fit.unitM;
    if (head.front !== null) front = Math.max(front, head.front + clear);
    if (head.back !== null) back = Math.min(back, head.back - clear);
  }
  return { front, back };
}

/** Columns from tip to tip: a few over each point, the ring columns over the head. */
function hatColumns(fit: HatFit): number[] {
  const half = halfSpan(fit);
  const left = fit.centreX - half;
  const right = fit.centreX + half;
  const first = fit.ring[0].x;
  const last = fit.ring[fit.ring.length - 1].x;
  const k = PAPER_HAT.tipColumns;
  const out: number[] = [];
  for (let i = 0; i < k; i += 1) out.push(left + ((first - left) * i) / k);
  for (const c of fit.ring) out.push(c.x);
  for (let i = 1; i <= k; i += 1) out.push(last + ((right - last) * i) / k);
  return out;
}

/** The hat's geometry in the head joint's frame: two flaps and the folded brim band. */
export function paperHatGeometry(fit: HatFit): BufferGeometry {
  const columns = hatColumns(fit);
  const half = halfSpan(fit);
  const crest = PAPER_HAT.crestM / fit.unitM;
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  /** One strip of quads: `at(column, row)` gives y and z. */
  const strip = (rows: number, at: (x: number, r: number) => [number, number]): void => {
    const first = position.length / 3;
    for (const x of columns) {
      for (let r = 0; r <= rows; r += 1) {
        const [y, z] = at(x, r);
        position.push(x, y, z);
        uv.push((x - fit.centreX + half) / (2 * half), (y - fit.brimY) / crest);
      }
    }
    for (let c = 0; c + 1 < columns.length; c += 1) {
      for (let r = 0; r < rows; r += 1) {
        const a = first + c * (rows + 1) + r;
        const b = a + rows + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  };
  const rows = PAPER_HAT.rows;
  const fold = PAPER_HAT.foldM / fit.unitM;
  const band = PAPER_HAT.brimM / fit.unitM;
  for (const side of ['front', 'back'] as const) {
    const out = side === 'front' ? 1 : -1;
    strip(rows, (x, r) => {
      const h = (flapHeight(fit, x) * r) / rows;
      return [fit.brimY + h, flapAt(fit, x, h)[side]];
    });
    // The band is folded up outside the flap, no higher than the flap at the points.
    strip(1, (x, r) => {
      const h = Math.min(band, flapHeight(fit, x)) * r;
      return [fit.brimY + h, flapAt(fit, x, h)[side] + out * fold];
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** The painted hat print (ORDERS-b4.md `b4-cb-hat-print`): a clean photocopied zine page. */
export const HAT_PRINT_ART = 'cabin-hat-print' satisfies Art2dKey;

/** Size of the hat print in drawing units; the canvas has twice as many pixels. */
const PRINT = { w: 256, h: 128, px: 2 } as const;

/** Toner grain over the hat's paper, code on the painted print too (it is ordered clean). */
function tonerGrain(g: CanvasRenderingContext2D): void {
  for (let i = 0; i < 900; i += 1) {
    const x = (i * 97) % PRINT.w;
    const y = (i * 61 + (i >> 3) * 7) % PRINT.h;
    g.fillStyle = `rgba(40,36,30,${0.04 + ((i * 13) % 7) * 0.012})`;
    g.fillRect(x, y, 1, 1);
  }
}

/**
 * Print of the old zine the hat is folded from: the painted page (headline bar, toner columns,
 * one orange stroke, the brim's crease) once it has loaded, or the code's own drawing; toner
 * grain over either.
 */
function hatPrint(): Texture | null {
  return paintedTexture(HAT_PRINT_ART, PRINT.w * PRINT.px, PRINT.h * PRINT.px, (g, image) => {
    g.save();
    g.scale(PRINT.px, PRINT.px);
    if (image) {
      g.drawImage(image, 0, 0, PRINT.w, PRINT.h);
      tonerGrain(g);
      g.restore();
      return;
    }
    g.fillStyle = '#ede7d7';
    g.fillRect(0, 0, 256, 128);
    tonerGrain(g);
    g.fillStyle = '#f7931a';
    g.globalAlpha = 0.55;
    g.fillRect(30, 50, 120, 11);
    g.globalAlpha = 1;
    g.fillStyle = '#1d1b18';
    g.fillRect(24, 26, 96, 12);
    // Columns of text lines, ragged right.
    for (let col = 0; col < 2; col += 1) {
      for (let row = 0; row < 7; row += 1) {
        const w = 92 - ((row * 37 + col * 23) % 30);
        g.fillStyle = 'rgba(30,28,24,0.78)';
        g.fillRect(20 + col * 118, 52 + row * 9, w, 3);
      }
    }
    // The fold of the brim.
    g.fillStyle = 'rgba(60,52,40,0.35)';
    g.fillRect(0, 110, 256, 2);
    g.restore();
  });
}

/** The printed paper of the hats, shared by every figure that wears one. */
export function paperHatMaterial(): MeshStandardMaterial {
  const map = hatPrint();
  return new MeshStandardMaterial({ color: map ? 0xffffff : 0xe9e4d8, map, roughness: 0.92,
    side: DoubleSide });
}

/**
 * Put a hat fitted to this figure's head on its head joint, as the figure is posed now; null
 * without a head joint or head vertices.
 */
export function wearPaperHat(figure: Figure, material: MeshStandardMaterial): Mesh | null {
  const head = figure.model.joints.head;
  const scan = scanHead(figure);
  if (!head || !scan || scan.points.length === 0 || !scan.hair.some(Boolean)) return null;
  const mesh = new Mesh(paperHatGeometry(fitPaperHat(scan)), material);
  mesh.name = 'cabin-paper-hat';
  mesh.castShadow = true;
  head.add(mesh);
  return mesh;
}
