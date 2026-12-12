/**
 * The Câmara set, built in code (docs/W1-DEMO-SPEC.md 5.1: "code-built deck, grill, folding
 * tables, smoke column"; later a Blender patch of place 10). White houses with basalt corner
 * stones and open shutters close the deck on the north, the tunnel the Walk came through opens
 * in the west wall, the quay wall drops to the basin where the boats lie, and the calçada carries
 * an orange B by the portal. Six draw calls for the solid parts, the bulbs, the coals, the smoke,
 * the glow the lights leave on the deck and the chalkboard at the grill.
 * stageBoxes() gives the colliders from the same numbers (data.ts), so what blocks is what shows.
 *
 * No light of its own: the game warms its programs up for a fixed count of lights, and one more
 * would make every lit material compile again. The glow is an additive pool on the paving.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { extendMaterial, insertAfter, replaceChunk } from '../../render/shader';
import { inRect, type Rect } from '../heightfield';
import { signGlyphs } from '../layers/buildings/signGlyphs';
import { grillBoard } from './board';
import { STAGE, STAGE_BOATS, STAGE_POLES, STAGE_PROPS } from './data';
import { fishingBay, SLIPWAY } from './harbour';

/** One collider box: the deck (walkable), a building or wall, or furniture. */
export interface StageBox {
  readonly kind: 'deck' | 'solid' | 'prop';
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

type Side = 'north' | 'south' | 'east' | 'west';

/** A house: footprint, eaves height, colours, the fronts that face the deck. */
interface House {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  /** Bottom: the deck on the stage, lower on the hill behind it. */
  readonly base: number;
  readonly top: number;
  readonly plaster: number;
  readonly roof: number;
  /** Shutters and doors. */
  readonly trim: number;
  readonly fronts: readonly Side[];
  readonly cafe?: number;
  readonly barSign?: boolean;
  /** An iron balcony on the first floor. */
  readonly balcony?: boolean;
}

const D = STAGE.deckY;
const TILE = [0x9b4936, 0xb76044, 0xa8563a] as const;
const GREEN = 0x3f6b4f;
const TEAL = 0x2f5f6b;
const OXBLOOD = 0x8c3b2e;
const BASALT = 0x645e5b;
const STONE = 0xbdb6a8;

/** The corner blocks on the deck and the row along the north edge, with the alley in it. */
const HOUSES: readonly House[] = [
  { x0: -3775, z0: 815, x1: -3765, z1: 827.5, base: D, top: 13, plaster: 0xf1ebdf,
    roof: TILE[0], trim: GREEN, fronts: ['south'], balcony: true },
  { x0: -3765, z0: 815, x1: -3755, z1: 827.5, base: D, top: 14.6, plaster: 0xe6c9a0,
    roof: TILE[1], trim: TEAL, fronts: ['south'], cafe: 0xe68026 },
  { x0: -3755, z0: 815, x1: -3745, z1: 827.5, base: D, top: 12.4, plaster: 0xdfe6d8,
    roof: TILE[2], trim: OXBLOOD, fronts: ['south', 'east'], balcony: true },
  { x0: -3715, z0: 815, x1: -3705, z1: 825, base: D, top: 13.6, plaster: 0xe8c6b6,
    roof: TILE[0], trim: TEAL, fronts: ['west'] },
  { x0: -3715, z0: 825, x1: -3705, z1: 835, base: D, top: 12, plaster: 0xf3eee4,
    roof: TILE[1], trim: GREEN, fronts: ['west', 'south'], balcony: true, cafe: 0x328575 },
  { x0: -3765, z0: 806, x1: -3745, z1: 815, base: 0, top: 12.5, plaster: 0xe9e1cf,
    roof: TILE[2], trim: GREEN, fronts: [] },
  { x0: -3743, z0: 807, x1: -3736, z1: 815, base: 0, top: 12.8, plaster: 0xebd59f,
    roof: TILE[0], trim: TEAL, fronts: ['south'], cafe: 0xe68026, barSign: true },
  { x0: -3736, z0: 807, x1: -3729.5, z1: 815, base: 0, top: 14.2, plaster: 0xf2ede3,
    roof: TILE[1], trim: OXBLOOD, fronts: ['south'], balcony: true },
  { x0: -3729.5, z0: 807, x1: -3722, z1: 815, base: 0, top: 12.2, plaster: 0xcbdade,
    roof: TILE[2], trim: GREEN, fronts: ['south'], cafe: 0xd8583b },
  { x0: -3722, z0: 807, x1: -3715, z1: 815, base: 0, top: 13.4, plaster: 0xe9c3a2,
    roof: TILE[0], trim: TEAL, fronts: ['south'] },
];

/** The west wall with the tunnel portal, and the retaining wall in the east, as boxes. */
const WEST_WALL = { x0: -3778, x1: STAGE.rect[0], z0: 827.5, z1: 851, top: 13.5 } as const;
const EAST_WALL = { x0: STAGE.rect[2], x1: -3702, z0: 835, z1: 851, top: 9 } as const;
/** The dark back of the alley between the first two houses of the north row. */
const ALLEY = { x0: -3745, x1: -3743, z0: 806.4, z1: 807, top: D + 8 } as const;
/** Height of the string-light poles above the deck, metres. */
const POLE_M = 3.8;
/** Where Zé's coals glow: the smoke rises from here. */
const COALS = { x: -3730, y: D + 0.84, z: 819.6 } as const;

/** The colliders of the set: deck, buildings and walls, furniture and poles. */
export function stageBoxes(): StageBox[] {
  const [x0, z0, x1, z1] = STAGE.rect;
  const boxes: StageBox[] = [
    { kind: 'deck', min: [x0, STAGE.skirtBottomY, z0], max: [x1, D, z1 + STAGE.kerbM] },
  ];
  for (const h of HOUSES) {
    boxes.push({ kind: 'solid', min: [h.x0, h.base, h.z0], max: [h.x1, h.top, h.z1] });
  }
  for (const w of [WEST_WALL, EAST_WALL]) {
    boxes.push({ kind: 'solid', min: [w.x0, STAGE.skirtBottomY, w.z0], max: [w.x1, w.top, w.z1] });
  }
  for (const prop of STAGE_PROPS) {
    const [px0, pz0, px1, pz1] = prop.rect;
    boxes.push({ kind: 'prop', min: [px0, D, pz0], max: [px1, D + prop.heightM, pz1] });
  }
  for (const pole of STAGE_POLES) {
    boxes.push({
      kind: 'prop',
      min: [pole.x - 0.08, D, pole.z - 0.08],
      max: [pole.x + 0.08, D + POLE_M, pole.z + 0.08],
    });
  }
  return boxes;
}

const UP = new Vector3(0, 1, 0);
const ALONG = new Vector3(0, 0, 1);
const ONE = new Vector3(1, 1, 1);

/** One colour on every vertex of a geometry. */
function paint(geometry: BufferGeometry, color: number): void {
  const c = new Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) c.toArray(colors, i * 3);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
}

/** Parts of one merged mesh: non-indexed, a colour per vertex, no uv. */
export class Parts {
  private readonly list: BufferGeometry[] = [];
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly at = new Vector3();
  private readonly size = new Vector3();

  /** Add a geometry in one colour, moved by matrix; the geometry is consumed. */
  add(geometry: BufferGeometry, color: number, matrix: Matrix4): void {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    if (flat.hasAttribute('uv')) flat.deleteAttribute('uv');
    flat.applyMatrix4(matrix);
    paint(flat, color);
    this.list.push(flat);
  }

  /** A shape at (x, y, z), scaled by (sx, sy, sz) and turned by yaw around +y. */
  place(geometry: BufferGeometry, color: number, x: number, y: number, z: number,
    sx = 1, sy = 1, sz = 1, yaw = 0): void {
    this.turn.setFromAxisAngle(UP, yaw);
    this.matrix.compose(this.at.set(x, y, z), this.turn, this.size.set(sx, sy, sz));
    this.add(geometry, color, this.matrix);
  }

  /** A box between two corners. */
  span(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number,
    color: number): void {
    this.place(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), color,
      (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  }

  /** A square bar r thick from a to b: a wire, a rope, a stick. */
  beam(a: Vector3, b: Vector3, r: number, color: number): void {
    const length = a.distanceTo(b);
    if (length < 1e-6) return;
    this.turn.setFromUnitVectors(ALONG, this.size.subVectors(b, a).normalize());
    this.matrix.compose(this.at.addVectors(a, b).multiplyScalar(0.5), this.turn, ONE);
    this.add(new BoxGeometry(r, r, length), color, this.matrix);
  }

  /**
   * Flat-shaded triangles from xyz triples, each turned to face away from inside (convex
   * solids) or along a normal (flat faces).
   */
  facets(points: readonly number[], color: number, away: { inside?: Vector3; normal?: Vector3; inward?: boolean }):
    void {
    const positions: number[] = [];
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const n = new Vector3();
    const mid = new Vector3();
    for (let i = 0; i + 8 < points.length; i += 9) {
      a.fromArray(points, i);
      b.fromArray(points, i + 3);
      c.fromArray(points, i + 6);
      n.subVectors(b, a).cross(mid.subVectors(c, a));
      if (n.lengthSq() < 1e-12) continue;
      const out = away.normal ?? mid.addVectors(a, b).add(c).divideScalar(3).sub(away.inside ?? a);
      const flip = (n.dot(out) < 0) !== !!away.inward;
      positions.push(...a.toArray(), ...(flip ? c : b).toArray(), ...(flip ? b : c).toArray());
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    this.add(geometry, color, this.matrix.identity());
  }

  /** Add pre-coloured triangles (position, normal and color set). */
  raw(geometry: BufferGeometry): void {
    this.list.push(geometry);
  }

  /** All parts as one geometry. */
  merge(): BufferGeometry {
    const merged = mergeGeometries(this.list, false);
    for (const part of this.list) part.dispose();
    this.list.length = 0;
    if (!merged) throw new Error('stage set: parts do not merge');
    merged.computeBoundingSphere();
    return merged;
  }
}

/** A hip roof over a footprint with an overhang, its ridge along the longer side. */
function hipRoof(parts: Parts, h: House): void {
  const o = 0.35;
  const [x0, z0, x1, z1] = [h.x0 - o, h.z0 - o, h.x1 + o, h.z1 + o];
  const y = h.top;
  const rise = Math.min(2.2, 0.32 * Math.min(x1 - x0, z1 - z0));
  const w = x1 - x0;
  const d = z1 - z0;
  const along = w >= d;
  const r0 = along ? [x0 + d / 2, y + rise, (z0 + z1) / 2] : [(x0 + x1) / 2, y + rise, z0 + w / 2];
  const r1 = along ? [x1 - d / 2, y + rise, (z0 + z1) / 2] : [(x0 + x1) / 2, y + rise, z1 - w / 2];
  const a = [x0, y, z0];
  const b = [x1, y, z0];
  const c = [x1, y, z1];
  const e = [x0, y, z1];
  const faces = along
    ? [a, b, r1, a, r1, r0, e, c, r1, e, r1, r0, a, e, r0, b, c, r1]
    : [a, e, r1, a, r1, r0, b, c, r1, b, r1, r0, a, b, r0, e, c, r1];
  const inside = new Vector3((x0 + x1) / 2, y + rise * 0.3, (z0 + z1) / 2);
  parts.facets([...faces, a, b, c, a, c, e].flat(), h.roof, { inside });
}

/** A box on a house front: u along the front from its start, y its centre, proud of the wall. */
function onFront(parts: Parts, h: House, side: Side, u: number, y: number, width: number,
  height: number, proud: number, color: number): void {
  if (side === 'south') parts.place(new BoxGeometry(width, height, proud), color,
    h.x0 + u, y, h.z1 + proud / 2);
  else if (side === 'north') parts.place(new BoxGeometry(width, height, proud), color,
    h.x0 + u, y, h.z0 - proud / 2);
  else if (side === 'east') parts.place(new BoxGeometry(proud, height, width), color,
    h.x1 + proud / 2, y, h.z0 + u);
  else parts.place(new BoxGeometry(proud, height, width), color, h.x0 - proud / 2, y, h.z0 + u);
}

/** Striped canvas shades over the ground-floor bars, kept above head height. */
function cafe(parts: Parts, h: House, length: number, paint: number): void {
  const centre = h.x0 + length / 2;
  const z = h.z1;
  const width = (length - 1.2) / 15;
  for (let i = 0; i < 15; i += 1) {
    const x = centre + (i - 7) * width;
    const color = i % 2 ? 0xffeed0 : paint;
    const canvas = new BoxGeometry(width, 0.055, 1.54).rotateX(0.26);
    parts.place(canvas, color, x, D + 2.73, z + 0.73);
    parts.span(x - width / 2, D + 2.32, z + 1.45, x + width / 2, D + 2.55, z + 1.5, color);
  }
  if (!h.barSign) return;
  // Raised enamel lettering, readable on foot in the grill conversation.
  const y = D + 3.19;
  onFront(parts, h, 'south', length / 2, y, 1.56, 0.58, 0.12, 0xf6d296);
  onFront(parts, h, 'south', length / 2, y, 1.49, 0.51, 0.13, 0x15414a);
  const letters: number[] = [];
  for (const [k, letter] of Array.from('BAR').entries()) {
    signGlyphs[letter].forEach((row, j) => {
      for (let i = 0; i < row.length; i += 1) {
        if (row[i] !== '1') continue;
        const x0 = centre + (7 * k + i - 9.5) * 0.062;
        const y0 = y + (2.5 - j) * 0.052;
        const a = [x0, y0, z + 0.145];
        const b = [x0 + 0.062, y0, z + 0.145];
        const c = [x0 + 0.062, y0 + 0.052, z + 0.145];
        const d = [x0, y0 + 0.052, z + 0.145];
        letters.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    });
  }
  parts.facets(letters, 0xffdf9b, { normal: ALONG });
}

/** An open iron rail with flowers outside the top edge. */
function balcony(parts: Parts, h: House, side: Side, u: number, y: number): void {
  const rail = 0x34343a;
  const bar = (a: number, b: number, offset: number, c: number, d: number, depth: number) => {
    const point = (dx: number, dy: number, dz: number) => side === 'east'
      ? new Vector3(h.x1 + dz, y + dy, h.z0 + u + dx)
      : side === 'west' ? new Vector3(h.x0 - dz, y + dy, h.z0 + u + dx)
        : new Vector3(h.x0 + u + dx, y + dy, h.z1 + dz);
    parts.beam(point(a, b, offset), point(c, d, depth), 0.043, rail);
  };
  onFront(parts, h, side, u, y - 0.68, 2.2, 0.12, 0.78, STONE);
  for (const v of [-1, 1]) bar(v, 0.2, 0, v, 0.2, 0.73);
  bar(-1, 0.2, 0.73, 1, 0.2, 0.73);
  bar(-1, -0.5, 0.73, 1, -0.5, 0.73);
  for (let i = -6; i <= 6; i += 1) bar(i / 6, -0.64, 0.73, i / 6, 0.2, 0.73);
  if (side !== 'south') return;
  const x = h.x0 + u;
  const z = h.z1 + 0.84;
  parts.span(x - 0.69, y - 0.03, z - 0.14, x + 0.69, y + 0.18, z + 0.14, 0xb95233);
  for (let i = 0; i <= 6; i += 1) {
    const px = x + 0.2 * (i - 3);
    const py = y + 0.23 + Math.sin(i * 4) * 0.057;
    parts.place(new IcosahedronGeometry(0.21, 0), i % 2 ? 0x557833 : 0x458040, px, py, z);
    parts.place(new IcosahedronGeometry(0.105, 0), i % 2 ? 0xf73e5a : 0xff9985,
      px, py + 0.1, z + 0.13);
  }
}

/** Doors, windows with open shutters, basalt corner stones, plinth and balcony on one front. */
function front(parts: Parts, h: House, side: Side): void {
  const length = side === 'south' || side === 'north' ? h.x1 - h.x0 : h.z1 - h.z0;
  const floors = Math.max(1, Math.round((h.top - D) / 3.1));
  const storey = (h.top - D) / floors;
  const slots = Math.max(1, Math.floor((length - 1.2) / 2.6));
  const step = length / slots;
  const door = Math.floor((slots - 1) / 2);
  for (let k = 0; k < floors; k += 1) {
    for (let i = 0; i < slots; i += 1) {
      const u = (i + 0.5) * step;
      if (k === 0 && i === door) {
        onFront(parts, h, side, u, D + 1.22, 1.4, 2.45, 0.04, BASALT);
        onFront(parts, h, side, u, D + 1.1, 1.1, 2.2, 0.07, h.trim);
        onFront(parts, h, side, u, D + 1.52, 0.91, 1.12, 0.09, 0x354e59);
        onFront(parts, h, side, u, D + 1.52, 0.05, 1.12, 0.11, 0xefe5d0);
        onFront(parts, h, side, u, D + 1.52, 0.91, 0.05, 0.11, 0xefe5d0);
        onFront(parts, h, side, u + 0.4, D + 0.9, 0.1, 0.12, 0.14, 0xe2a53f);
        continue;
      }
      const y = D + storey * k + storey * 0.55;
      onFront(parts, h, side, u, y, 1.04, 1.39, 0.05, 0xf8f2dd);
      const glass = (k + i + Math.floor(length)) % 5 === 0 ? 0xe9b871 : 0x3b5863;
      onFront(parts, h, side, u, y, 0.9, 1.25, 0.064, glass);
      onFront(parts, h, side, u, y, 0.04, 1.25, 0.09, 0xf8f2dd);
      onFront(parts, h, side, u, y + 0.12, 0.9, 0.04, 0.09, 0xf8f2dd);
      onFront(parts, h, side, u - 0.68, y, 0.42, 1.25, 0.08, h.trim);
      onFront(parts, h, side, u + 0.68, y, 0.42, 1.25, 0.08, h.trim);
      onFront(parts, h, side, u, y - 0.68, 1.15, 0.09, 0.16, STONE);
      if (k === 1 && i === door && h.balcony) {
        balcony(parts, h, side, u, y);
      }
    }
  }
  if (h.cafe && side === 'south') cafe(parts, h, length, h.cafe);
  onFront(parts, h, side, length / 2, h.top - 0.15, length, 0.17, 0.18, 0xfff5df);
  const height = h.top - D;
  for (const u of [0.16, length - 0.16]) {
    onFront(parts, h, side, u, D + height / 2, 0.32, height, 0.06, BASALT);
  }
  onFront(parts, h, side, length / 2, D + 0.28, length, 0.56, 0.05, BASALT);
}

/**
 * The calçada: thin waves of soft basalt in limestone, every 5 m, a border. The waves are
 * strips along smooth curves just over the limestone, so their edges read as laid stone, not
 * as the stair-steps of a broken shadow map. The wave phase is (z - z0) k + amp sin((x - x0) w).
 */
const CALCADA = {
  /** Limestone and border cells, metres; the coin's 0.5 m grid sits on it. */
  cellM: 0.25,
  /** A wave strip's segment along x, metres. */
  stepM: 0.25,
  k: 0.62,
  amp: 1.4,
  w: 0.19,
  /** Half-width of a wave, metres (0.4 m bands). */
  halfM: 0.19,
  /** The strips lie this far over the limestone, the coin that far over the strips. */
  liftM: 0.01,
  coinLiftM: 0.02,
  borderM: 0.5,
  basalt: 0x5c5650,
  border: 0x4a4642,
  /**
   * As bright as the town's calçada (roads/materials.ts, mean 0.42 linear), not near white: the
   * whiter stone glared under the evening sky.
   */
  lime: 0xc3bcae,
} as const;

/** One cell colour under the waves, or null under a house: limestone, the coin, a border. */
function pavingAt(x: number, z: number): number | null {
  const [x0, z0, x1, z1] = STAGE.rect;
  if (inRect(STAGE.blocks.northWest, x, z) || inRect(STAGE.blocks.northEast, x, z)) return null;
  const glyph = coinCell(x, z);
  if (glyph !== null) return glyph;
  const b = CALCADA.borderM;
  if (x - x0 < b || x1 - x < b || z - z0 < b || z1 - z < b) return CALCADA.border;
  return CALCADA.lime;
}

/** The B by the portal, read from the arrival spot: top to the east, left to the north. */
const COIN = [
  '..X.X..',
  'XXXXXX.',
  '.XX..XX',
  '.XX..XX',
  '.XX..XX',
  '.XXXXX.',
  '.XX..XX',
  '.XX..XX',
  '.XX..XX',
  'XXXXXX.',
  '..X.X..',
] as const;
/** Its cell size and its east (top) and north (left) edge, metres. */
const COIN_AT = { cellM: 0.5, top: -3753.75, left: 830.75 } as const;

function coinCell(x: number, z: number): number | null {
  const row = Math.floor((COIN_AT.top - x) / COIN_AT.cellM);
  const col = Math.floor((z - COIN_AT.left) / COIN_AT.cellM);
  if (row < -1 || col < -1 || row > COIN.length || col > COIN[0].length) return null;
  const on = COIN[row]?.[col] === 'X';
  return on ? 0xf7931a : 0xe9e3d4;
}

/** North edge of the paving under the waves at x: the border, or a corner block's front. */
function waveNorth(x: number): number {
  const north = STAGE.rect[1] + CALCADA.borderM;
  const { northWest, northEast } = STAGE.blocks;
  if (x > northWest[0] && x < northWest[2]) return Math.max(north, northWest[3]);
  if (x > northEast[0] && x < northEast[2]) return Math.max(north, northEast[3]);
  return north;
}

/**
 * One repeating 128² linear mask for limestone, basalt and the coin. The same UVs run
 * across the different strips. Mips soften the joints at grazing angles along the quay.
 */
const MASK_SIZE = 128;
function calcadaMask(solid: BufferGeometry): DataTexture {
  const rgba = new Uint8Array(MASK_SIZE * MASK_SIZE * 4);
  for (let j = 0; j < MASK_SIZE; j += 1) {
    const row = j >> 3;
    for (let i = 0; i < MASK_SIZE; i += 1) {
      const x = (i + (row % 2) * 4) % MASK_SIZE;
      const stone = (row * 16 + (x >> 3)) * 2654435761;
      const joint = (x & 7) === 0 || (j & 7) === 0;
      const value = (joint ? 135 : 198) + ((stone >>> 16) & 47);
      const at = (j * MASK_SIZE + i) * 4;
      rgba[at] = rgba[at + 1] = rgba[at + 2] = value;
      rgba[at + 3] = 255;
    }
  }
  // Non-paving faces sample a single white texel in the centre of the first stone.
  const white = 4 * MASK_SIZE + 4;
  rgba.fill(255, 4 * white, 4 * white + 4);
  const points = solid.getAttribute('position');
  const uv = new Float32Array(points.count * 2).fill(4.5 / MASK_SIZE);
  // Every paving triangle is horizontal and in the thin band immediately above deck level.
  for (let i = 0; i < points.count; i += 3) {
    const y = points.getY(i);
    if (y < D || y > D + 0.021 || points.getY(i + 1) !== y || points.getY(i + 2) !== y) continue;
    for (let k = i; k < i + 3; k += 1) {
      uv[k * 2] = (points.getX(k) - STAGE.rect[0]) / 2;
      uv[k * 2 + 1] = (points.getZ(k) - STAGE.rect[1]) / 2;
    }
  }
  solid.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  const texture = new DataTexture(rgba, MASK_SIZE, MASK_SIZE);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** The deck top: limestone, border and coin as runs of equal cells, the waves as strips. */
function paving(): BufferGeometry {
  const [x0, z0, x1, z1] = STAGE.rect;
  const cell = CALCADA.cellM;
  const positions: number[] = [];
  const colors: number[] = [];
  /** Two triangles facing up: a and b on the west edge (north, south), c and d on the east. */
  const quad = (a: number[], b: number[], c: number[], d: number[], color: number): void => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    const rgb = new Color(color);
    for (let i = 0; i < 6; i += 1) colors.push(rgb.r, rgb.g, rgb.b);
  };
  const coin = new Set([0xf7931a, 0xe9e3d4]);
  for (let z = z0; z < z1 - 1e-6; z += cell) {
    let start = x0;
    let run: number | null = pavingAt(x0 + cell / 2, z + cell / 2);
    for (let x = x0 + cell; x <= x1 + 1e-6; x += cell) {
      const next = x < x1 - 1e-6 ? pavingAt(x + cell / 2, z + cell / 2) : null;
      if (next === run && x < x1 - 1e-6) continue;
      if (run !== null) {
        const y = D + (coin.has(run) ? CALCADA.coinLiftM : 0);
        quad([start, y, z], [start, y, z + cell], [x, y, z + cell], [x, y, z], run);
      }
      start = x;
      run = next;
    }
  }
  const { k, amp, w, halfM, stepM } = CALCADA;
  const y = D + CALCADA.liftM;
  const south = z1 - CALCADA.borderM;
  const centre = (x: number, n: number): number =>
    z0 + (n * Math.PI - amp * Math.sin((x - x0) * w)) / k;
  const lastWave = Math.ceil(((z1 - z0) * k + amp) / Math.PI);
  for (let n = 0; n <= lastWave; n += 1) {
    for (let xa = x0 + CALCADA.borderM; xa < x1 - CALCADA.borderM - 1e-6; xa += stepM) {
      const xb = Math.min(xa + stepM, x1 - CALCADA.borderM);
      const north = waveNorth((xa + xb) / 2);
      const clamp = (v: number): number => Math.min(Math.max(v, north), south);
      const [na, sa] = [clamp(centre(xa, n) - halfM), clamp(centre(xa, n) + halfM)];
      const [nb, sb] = [clamp(centre(xb, n) - halfM), clamp(centre(xb, n) + halfM)];
      if (sa - na < 1e-3 && sb - nb < 1e-3) continue;
      quad([xa, y, na], [xa, y, sa], [xb, y, sb], [xb, y, nb], CALCADA.basalt);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(
    positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** Deck sides down to the seabed, the kerb, bollards and a ladder on the quay wall. */
function quay(parts: Parts): void {
  const [x0, z0, x1, z1] = STAGE.rect;
  const kerb = z1 + STAGE.kerbM;
  parts.span(x0, STAGE.skirtBottomY, z0, x1, D - 0.02, kerb, 0x3d3b3c);
  parts.raw(paving());
  const { left, right } = SLIPWAY;
  parts.span(x0, D - 0.02, z1, left, D + 0.24, kerb, 0x5a5755);
  parts.span(right, D - 0.02, z1, x1, D + 0.24, kerb, 0x5a5755);
  // Close the launch ramp to pedestrians without carrying the kerb across the slipway.
  for (const x of [left, right]) {
    parts.place(new CylinderGeometry(0.08, 0.09, 1.1, 6), 0xcb6033, x, D + 0.55, kerb - 0.2);
  }
  const rope = sagging(new Vector3(left, D + 1, kerb - 0.2),
    new Vector3(right, D + 1, kerb - 0.2), 0.42, 8);
  for (let i = 1; i < rope.length; i += 1) parts.beam(rope[i - 1], rope[i], 0.04, 0xd6bc8e);
  for (const boat of STAGE_BOATS) {
    const post = new Vector3(boat.x + 0.6, D + 0.6, z1 + STAGE.kerbM / 2);
    parts.place(new CylinderGeometry(0.15, 0.2, 0.55, 8), 0x2b2b2e, post.x, D + 0.5, post.z);
    parts.beam(post, new Vector3(boat.x, 0.55, boat.z - boat.lengthM / 2 + 0.3), 0.035,
      0xb9a27a);
  }
  for (const x of [-3758.2, -3757.6]) {
    parts.span(x - 0.03, -0.8, kerb, x + 0.03, D + 0.3, kerb + 0.06, 0x2a2b2d);
  }
  for (let y = -0.5; y < D; y += 0.32) {
    parts.span(-3758.2, y, kerb, -3757.6, y + 0.04, kerb + 0.05, 0x2a2b2d);
  }
}

/** The west wall with the tunnel bore the Walk came out of, and the east retaining wall. */
function walls(parts: Parts): void {
  const w = WEST_WALL;
  parts.span(w.x0, STAGE.skirtBottomY, w.z0, w.x1, w.top, w.z1, 0x8f877b);
  parts.span(w.x0 - 0.1, w.top, w.z0, w.x1 + 0.15, w.top + 0.35, w.z1, STONE);
  const e = EAST_WALL;
  parts.span(e.x0, STAGE.skirtBottomY, e.z0, e.x1, e.top, e.z1, 0x8f877b);
  parts.span(e.x0 - 0.15, e.top, e.z0, e.x1 + 0.1, e.top + 0.35, e.z1, STONE);
  // Boat stores set into the retaining wall beside the slip. Recessed green slats and a
  // basalt lintel break up the once blank wall directly ahead of the tunnel exit.
  for (const z of [837.7, 842.8, 847.9]) {
    parts.span(e.x0 - 0.045, D, z - 1.97, e.x0, D + 3.75, z + 1.97, BASALT);
    for (let i = 0; i < 10; i++) {
      const start = z - 1.72 + 0.345 * i;
      parts.span(e.x0 - 0.065, D + 0.04, start, e.x0 - 0.04, D + 3.39, start + 0.33,
        z === 842.8 ? TEAL : GREEN);
    }
    parts.span(e.x0 - 0.09, D + 2.8, z - 1.71, e.x0 - 0.06, D + 2.94, z + 1.71, 0xe5e2d0);
    parts.span(e.x0 - 0.13, D + 3.75, z - 2.04, e.x0, D + 3.96, z + 2.04, STONE);
  }
  const { z, widthM, heightM } = STAGE.portal;
  const face = w.x1;
  const arch = (half: number, rise: number, x: number): number[] => {
    const points: number[][] = [[x, D, z - half], [x, D, z + half]];
    const spring = D + heightM - half + rise;
    for (let i = 0; i <= 12; i += 1) {
      const t = (i / 12) * Math.PI;
      points.push([x, spring + Math.sin(t) * half, z + Math.cos(t) * half]);
    }
    const centre = [x, D + (heightM + rise) / 2, z];
    const tris: number[] = [];
    for (let i = 0; i < points.length; i += 1) {
      tris.push(...centre, ...points[i], ...points[(i + 1) % points.length]);
    }
    return tris;
  };
  const east = new Vector3(1, 0, 0);
  parts.facets(arch(widthM / 2 + 0.45, 0.45, face + 0.03), STONE, { normal: east });
  parts.facets(arch(widthM / 2, 0, face + 0.06), 0x0e0e10, { normal: east });
  for (const side of [-1, 1]) {
    const zc = z + side * (widthM / 2 + 1.45);
    parts.span(face, D, zc - 1, face + 0.12, D + heightM + 0.9, zc + 1, 0xa39b8d);
  }
}

/** Zé's grill (brick, iron rim, laurel skewers), the grill table, long tables, crates. */
function furniture(parts: Parts, coals: Parts): void {
  const prop = (id: string): Rect => {
    const found = STAGE_PROPS.find((p) => p.id === id);
    if (!found) throw new Error(`stage set: no prop ${id}`);
    return found.rect;
  };
  const [gx0, gz0, gx1, gz1] = prop('grill');
  parts.span(gx0, D, gz0, gx1, D + 0.76, gz1, 0x7d3f2c);
  parts.span(gx0 - 0.03, D + 0.76, gz0 - 0.03, gx1 + 0.03, D + 0.83, gz1 + 0.03, 0x262626);
  coals.span(gx0 + 0.15, D + 0.8, gz0 + 0.12, gx1 - 0.15, D + 0.86, gz1 - 0.12, 0xff5a1f);
  for (let i = 0; i < 5; i += 1) {
    const x = COALS.x - 0.8 + i * 0.4;
    parts.beam(new Vector3(x, D + 0.95, gz0 - 0.15), new Vector3(x, D + 0.95, gz1 + 0.15), 0.025,
      0x8a7a50);
    for (let j = 0; j < 5; j += 1) {
      parts.place(new BoxGeometry(0.1, 0.09, 0.1), 0x5a3020, x, D + 0.95, gz0 + 0.18 + j * 0.16);
    }
  }
  table(parts, prop('grill-table'), 0xe9e5dc, false);
  parts.span(-3738.2, D + 0.76, 822.85, -3737.9, D + 0.765, 823.15, 0xfafafa);
  for (let i = 0; i < 3; i += 1) {
    const y = D + 0.78 + i * 0.036;
    parts.place(new CylinderGeometry(0.11, 0.11, 0.035, 10), 0xd8b98a, -3737.4, y, 823);
  }
  parts.place(new CylinderGeometry(0.07, 0.08, 0.22, 10), 0xe0a030, -3738.6, D + 0.87, 822.85);
  table(parts, prop('table-west'), 0xdbe6ec, true);
  table(parts, prop('table-east'), 0xdbe6ec, true);
  const [cx0, cz0, cx1, cz1] = prop('crates');
  parts.span(cx0, D, cz0 + 0.1, cx0 + 0.6, D + 0.36, cz0 + 0.55, 0x9a7a52);
  parts.span(cx0 + 0.65, D, cz0 + 0.1, cx0 + 1.25, D + 0.36, cz0 + 0.55, 0x8f6f48);
  parts.span(cx0 + 0.3, D + 0.36, cz0 + 0.12, cx0 + 0.9, D + 0.72, cz0 + 0.57, 0xa3845a);
  parts.place(new SphereGeometry(1, 10, 6), 0x3c4a3e, (cx0 + cx1) / 2 + 0.5, D + 0.12,
    (cz0 + cz1) / 2 + 0.6, 1, 0.35, 0.9);
  parts.place(new CylinderGeometry(0.32, 0.32, 0.14, 12), 0xb89f74, cx1 - 0.45, D + 0.07,
    cz1 - 0.45);
}

/** A folding table over the footprint's long middle, with a bench each side if benches. */
function table(parts: Parts, rect: Rect, cloth: number, benches: boolean): void {
  const [x0, z0, x1, z1] = rect;
  const cz = (z0 + z1) / 2;
  const half = benches ? 0.45 : (z1 - z0) / 2;
  parts.span(x0, D + 0.71, cz - half, x1, D + 0.76, cz + half, cloth);
  for (const x of [x0 + 0.15, x1 - 0.15]) {
    for (const z of [cz - half + 0.1, cz + half - 0.1]) {
      parts.span(x - 0.025, D, z - 0.025, x + 0.025, D + 0.71, z + 0.025, 0x55575a);
    }
  }
  if (!benches) return;
  for (const z of [z0 + 0.18, z1 - 0.18]) {
    parts.span(x0, D + 0.4, z - 0.18, x1, D + 0.45, z + 0.18, 0x8a6a4a);
    for (const x of [x0 + 0.2, x1 - 0.2]) {
      parts.span(x - 0.04, D, z - 0.12, x + 0.04, D + 0.4, z + 0.12, 0x6f5338);
    }
  }
  for (let x = x0 + 0.45; x < x1 - 0.3; x += 0.8) {
    for (const z of [cz - 0.25, cz + 0.25]) {
      parts.place(new CylinderGeometry(0.12, 0.1, 0.02, 10), 0xf4f1ea, x, D + 0.77, z);
    }
  }
  parts.place(new CylinderGeometry(0.07, 0.08, 0.22, 10), 0xe0a030, (x0 + x1) / 2, D + 0.87, cz);
}

/** Wire points of a sagging span from a to b, n segments. */
function sagging(a: Vector3, b: Vector3, sag: number, n: number): Vector3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return new Vector3().lerpVectors(a, b, t).setY(a.y + (b.y - a.y) * t - 4 * sag * t * (1 - t));
  });
}

/** Poles, wires and bulbs over the long tables and across the grill yard. */
function stringLights(parts: Parts, bulbs: Parts): void {
  const top = D + POLE_M - 0.1;
  for (const pole of STAGE_POLES) {
    parts.place(new CylinderGeometry(0.055, 0.07, POLE_M, 6), 0x2f3a33, pole.x, D + POLE_M / 2,
      pole.z);
  }
  const p = STAGE_POLES.map((pole) => new Vector3(pole.x, top, pole.z));
  const spans: [Vector3, Vector3, number][] = [
    [p[0], p[1], 0.45], [p[2], p[3], 0.45], [p[0], p[2], 0.2], [p[1], p[3], 0.2],
    // Behind Zé, off the buyer's line: the orbit camera at the grill sees it over the coals,
    // never across the top of the frame.
    [new Vector3(-3745, D + 5.2, 816.4), new Vector3(-3715, D + 5.2, 816.4), 0.6],
    [new Vector3(-3746.5, D + 4.2, 827.5), p[0], 0.35],
  ];
  for (const [a, b, sag] of spans) {
    const length = a.distanceTo(b);
    const wire = sagging(a, b, sag, Math.max(4, Math.round(length / 2)));
    for (let i = 1; i < wire.length; i += 1) parts.beam(wire[i - 1], wire[i], 0.02, 0x222222);
    const count = Math.max(2, Math.round(length / 1.1));
    for (const point of sagging(a, b, sag, count).slice(1, -1)) {
      bulbs.place(new IcosahedronGeometry(0.075, 0), 0xffffff, point.x, point.y - 0.09, point.z);
    }
  }
}

/** Warm pools the string lights leave on the deck: centre and radius, metres. */
const GLOW_POOLS: readonly { readonly x: number; readonly z: number; readonly r: number }[] = [
  /** The grill yard, from the long wire behind Zé to the buyer's spot (inside the deck). */
  { x: -3730, z: 821, r: 6 },
  /** The two long tables. */
  { x: -3745, z: 836.5, r: 6.5 },
  { x: -3733, z: 836.5, r: 6.5 },
];
/** Glow at a pool's centre and halfway out (linear colour at full level), and its height. */
const GLOW = { centre: 0x8a5a2c, half: 0x3a2412, liftM: 0.02, segments: 24 } as const;

/** The pools as fans with a ring halfway: warm in the middle, black (nothing added) at the rim. */
function glowPools(): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const centre = new Color(GLOW.centre);
  const half = new Color(GLOW.half);
  const black = new Color(0);
  const y = D + GLOW.liftM;
  const vertex = (x: number, z: number, color: Color): void => {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
  };
  for (const pool of GLOW_POOLS) {
    const ring = (k: number, share: number): [number, number] => {
      const angle = (k / GLOW.segments) * Math.PI * 2;
      return [pool.x + Math.cos(angle) * pool.r * share, pool.z + Math.sin(angle) * pool.r * share];
    };
    for (let k = 0; k < GLOW.segments; k += 1) {
      const [ax, az] = ring(k, 0.5);
      const [bx, bz] = ring(k + 1, 0.5);
      const [cx, cz] = ring(k, 1);
      const [dx, dz] = ring(k + 1, 1);
      // Every triangle winds counter-clockwise seen from above: it faces up.
      vertex(pool.x, pool.z, centre);
      vertex(bx, bz, half);
      vertex(ax, az, half);
      vertex(ax, az, half);
      vertex(bx, bz, half);
      vertex(dx, dz, black);
      vertex(ax, az, half);
      vertex(dx, dz, black);
      vertex(cx, cz, black);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/** The built set: meshes in a group, the smoke, and what changes per frame. */
export interface StageSet {
  readonly group: Group;
  /** Smoke drift over the coals. */
  update(dt: number): void;
  /**
   * String lights and their glow on the deck: 0 off (bulbs dim, no glow), 1 full, the evening.
   * The smoke is unlit, so it greys with them instead of glowing in the dark.
   */
  setLamps(level: number): void;
  /** Draw calls of the meshes (shadow passes not counted). */
  readonly drawCalls: number;
  readonly triangles: number;
  dispose(): void;
}

/**
 * Puffs in the smoke column, their rise time and the evening land breeze that leans it down to
 * the sea (east and south). The first metres rise straight off the coals, so close by the smoke
 * visibly leaves the grill; above them the breeze takes it. A puff is dark grey over the coals and
 * turns pale and warm as it climbs, lit by the low sun: the low plume reads against the white
 * house fronts, the high one against the dark hillside behind the bay. With the lamps full on,
 * at night, this share of the colour is left. A puff fades in over its first share of the rise
 * and out over its last; its sprite is this many times its size wide.
 */
const SMOKE = {
  puffs: 32,
  riseS: 11,
  heightM: 24,
  /**
   * Where the breeze has carried a puff at the top, metres. The tunnel exit sees the coals
   * only past the north-west houses: leaning south, the low plume stands in the arrival frame.
   */
  drift: { x: 4, z: 40 },
  /** Share of the rise that goes straight up off the coals before the breeze leans it. */
  straight: 0.14,
  /** Above that, the lean grows with this power of the rest of the rise. */
  driftPower: 0.8,
  // "Follow the smoke" needs a smoke to follow, from the tunnel exit at 17:30 on low quality:
  // dark where it passes the beige walls, near white where it stands against the hill.
  low: 0x5a5550,
  high: 0xf2e6d4,
  /** Share of the rise over which a puff turns from low to high. */
  turn: [0.08, 0.3],
  night: 0.16,
  opacity: 0.85,
  fadeIn: 0.04,
  fadeOutFrom: 0.74,
  spriteScale: 2.4,
  /** The column widens with the rise: a puff at the top is this many times its base size. */
  spread: 1.6,
} as const;

/**
 * The smoke's shader: each puff is a quad turned to the camera around its centre (instance
 * matrix: position and size), its alpha soft towards the rim and scaled by its fade. The core
 * is dense, so the plume reads as smoke against a lit wall, not as a soft shadow on it.
 */
const SMOKE_VERTEX_PARS = `
attribute float secFade;
varying float vSecFade;
varying vec2 vSecPuff;
`;
const SMOKE_PROJECT = `
vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
mvPosition.xy += position.xy * length(instanceMatrix[0].xyz);
gl_Position = projectionMatrix * mvPosition;
// Keep the chef visible across the coals without thinning the plume on the approach.
vSecFade = secFade * mix(0.09, 1.0, smoothstep(3.0, 9.0, -mvPosition.z));
vSecPuff = position.xy * 2.0;
`;
const SMOKE_FRAGMENT_PARS = `
varying float vSecFade;
varying vec2 vSecPuff;
`;
const SMOKE_ALPHA = `
float secRim = clamp((1.0 - length(vSecPuff)) * 1.6, 0.0, 1.0);
diffuseColor.a *= vSecFade * secRim * secRim * (3.0 - 2.0 * secRim);
`;

/** How much of a puff shows at this share of its rise: in, full, then out. */
export function puffFade(p: number): number {
  const rise = Math.min(Math.max(p / SMOKE.fadeIn, 0), 1);
  const out = Math.min(Math.max((p - SMOKE.fadeOutFrom) / (1 - SMOKE.fadeOutFrom), 0), 1);
  return rise * (1 - out * out);
}

/** How far a puff at this share of its rise has turned from the low colour to the high, 0..1. */
export function puffTint(p: number): number {
  const [a, b] = SMOKE.turn;
  const t = Math.min(Math.max((p - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

/** How far the breeze has carried a puff at this share of its rise, 0..1 of the drift. */
export function puffLean(p: number): number {
  const t = Math.min(Math.max((p - SMOKE.straight) / (1 - SMOKE.straight), 0), 1);
  return t ** SMOKE.driftPower;
}

/** Soft smoke puffs: one instanced quad each, turned to the camera in the shader. */
function smokePuffs(material: MeshBasicMaterial): InstancedMesh {
  const quad = new PlaneGeometry(1, 1);
  quad.setAttribute('secFade', new InstancedBufferAttribute(new Float32Array(SMOKE.puffs), 1));
  extendMaterial(material, {
    key: 'sec-stage-smoke',
    edit(shader) {
      shader.vertexShader = replaceChunk(
        insertAfter(shader.vertexShader, 'common', SMOKE_VERTEX_PARS),
        'project_vertex',
        SMOKE_PROJECT,
      );
      shader.fragmentShader = insertAfter(
        insertAfter(shader.fragmentShader, 'common', SMOKE_FRAGMENT_PARS),
        'alphamap_fragment',
        SMOKE_ALPHA,
      );
    },
  });
  const smoke = new InstancedMesh(quad, material, SMOKE.puffs);
  smoke.name = 'stage:smoke';
  smoke.frustumCulled = false;
  return smoke;
}

/** Build the set's meshes. They are added to a scene by the stage (index.ts). */
export function buildStageSet(): StageSet {
  const parts = new Parts();
  const bulbParts = new Parts();
  const coalParts = new Parts();
  quay(parts);
  walls(parts);
  for (const h of HOUSES) {
    parts.span(h.x0, h.base, h.z0, h.x1, h.top, h.z1, h.plaster);
    hipRoof(parts, h);
    for (const side of h.fronts) front(parts, h, side);
  }
  parts.span(ALLEY.x0, D, ALLEY.z0, ALLEY.x1, ALLEY.top, ALLEY.z1, 0x1c1b1d);
  furniture(parts, coalParts);
  stringLights(parts, bulbParts);
  fishingBay(parts);
  // The return of the waterfront seen beyond the slip, entirely outside the playable quay.
  parts.span(-3706.4, 2.32, 864, -3702, D, 887, BASALT);
  for (let step = 0; step < 9; step++) {
    const x = -3706.4 - (9 - step) * 0.29;
    parts.span(x, 2.35, 875.4, x + 0.29, 2.36 + (step + 1) * (D - 2.36) / 9, 877.2, STONE);
  }
  for (const [i, top] of [10.8, 13.8, 10.2].entries()) {
    const z0 = 864.4 + i * 7.4;
    const h: House = {
      x0: -3705.4, x1: -3702, z0, z1: z0 + 7.4, base: D, top,
      plaster: [0xf1ddaf, 0xfff5df, 0xe7baa0][i], roof: TILE[i],
      trim: [TEAL, GREEN, OXBLOOD][i], fronts: i === 2 ? ['west', 'south'] : ['west'],
    };
    parts.span(h.x0, D, h.z0, h.x1, h.top, h.z1, h.plaster);
    hipRoof(parts, h);
    for (const side of h.fronts) front(parts, h, side);
  }

  const solidGeometry = parts.merge();
  const pavingMask = calcadaMask(solidGeometry);
  const solidMaterial = new MeshStandardMaterial({
    vertexColors: true, roughness: 0.88, map: pavingMask,
  });
  const solid = new Mesh(solidGeometry, solidMaterial);
  solid.name = 'stage:set';
  solid.castShadow = true;
  solid.receiveShadow = true;
  const bulbMaterial = new MeshBasicMaterial({ color: 0xffd9a0 });
  const bulbs = new Mesh(bulbParts.merge(), bulbMaterial);
  bulbs.name = 'stage:bulbs';
  const coalMaterial = new MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  const coals = new Mesh(coalParts.merge(), coalMaterial);
  coals.name = 'stage:coals';
  const smokeMaterial = new MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: SMOKE.opacity,
    depthWrite: false,
  });
  const smoke = smokePuffs(smokeMaterial);
  // Puffs are placed relative to the coals. Three sorts transparent meshes by their origin: at
  // the world origin, 3.7 km off, the smoke was drawn before the backdrop's fading tiles,
  // which then painted over every puff in front of them.
  smoke.position.set(COALS.x, COALS.y, COALS.z);
  const fades = smoke.geometry.getAttribute('secFade') as InstancedBufferAttribute;
  const glowMaterial = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const glow = new Mesh(glowPools(), glowMaterial);
  glow.name = 'stage:glow';
  const board = grillBoard();
  const group = new Group();
  group.name = 'stage';
  group.add(solid, bulbs, coals, smoke, glow, board);

  const phases = Array.from({ length: SMOKE.puffs }, (_, i) => i / SMOKE.puffs);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const at = new Vector3();
  const size = new Vector3();
  const low = new Color(SMOKE.low);
  const high = new Color(SMOKE.high);
  const tint = new Color();
  const update = (dt: number): void => {
    for (let i = 0; i < phases.length; i += 1) {
      phases[i] = (phases[i] + dt / SMOKE.riseS) % 1;
      const p = phases[i];
      // Big from the first metres on, so the low plume over the roofs is a column, not wisps.
      const grow = (0.6 + 2.2 * Math.sin(Math.PI * p) ** 0.5) * (1 + (SMOKE.spread - 1) * p);
      const lean = puffLean(p);
      at.set(
        SMOKE.drift.x * lean + 0.4 * Math.sin(p * 9 + i),
        0.3 + SMOKE.heightM * p,
        SMOKE.drift.z * lean + 0.3 * Math.cos(p * 7 + i * 2),
      );
      smoke.setMatrixAt(i, matrix.compose(at, turn, size.setScalar(grow * SMOKE.spriteScale)));
      smoke.setColorAt(i, tint.lerpColors(low, high, puffTint(p)));
      fades.setX(i, puffFade(p));
    }
    smoke.instanceMatrix.needsUpdate = true;
    if (smoke.instanceColor) smoke.instanceColor.needsUpdate = true;
    fades.needsUpdate = true;
  };
  update(0);
  const setLamps = (level: number): void => {
    const on = Math.min(Math.max(level, 0), 1);
    bulbMaterial.color.setHex(0xffd9a0).multiplyScalar(0.18 + 0.82 * on);
    // Squared: at dusk the smoke keeps its colours, at night it is a dark plume over the coals.
    smokeMaterial.color.setScalar(1 - (1 - SMOKE.night) * on * on);
    glowMaterial.opacity = on;
    // Off is no draw call at all.
    glow.visible = on > 0;
  };
  setLamps(0);
  const meshes = [solid, bulbs, coals, smoke, glow, board];
  const triangles = meshes.reduce((sum, mesh) => {
    const index = mesh.geometry.index;
    const count = index ? index.count : mesh.geometry.getAttribute('position').count;
    return sum + (count / 3) * (mesh instanceof InstancedMesh ? mesh.count : 1);
  }, 0);
  const boardMaterial = board.material as MeshStandardMaterial;
  const materials = [solidMaterial, bulbMaterial, coalMaterial, smokeMaterial, glowMaterial,
    boardMaterial];
  return {
    group,
    update,
    setLamps,
    drawCalls: meshes.length,
    triangles,
    dispose(): void {
      for (const mesh of meshes) mesh.geometry.dispose();
      boardMaterial.map?.dispose();
      pavingMask.dispose();
      for (const material of materials) material.dispose();
      smoke.dispose();
    },
  };
}
