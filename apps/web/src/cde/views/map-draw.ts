/**
 * Canvas drawing of the map view: relief and landcover bitmaps (built once per world) and the
 * vector layers in world metres under one transform. North up, x east, z south.
 */
import type { Grid, RoadClass, RoadPaths, WorldData } from './map-data';

/** Layer switches of the map. */
export interface Layers {
  relief: boolean;
  landcover: boolean;
  roads: boolean;
  buildings: boolean;
  water: boolean;
  patches: boolean;
  links: boolean;
  places: boolean;
  npcs: boolean;
  story: boolean;
  board: boolean;
}

/** Layer names in legend order. */
export const LAYER_NAMES = [
  'relief', 'landcover', 'water', 'buildings', 'roads', 'patches', 'links',
  'places', 'npcs', 'story', 'board',
] as const satisfies readonly (keyof Layers)[];

/** The camera: world point at the canvas centre and pixels (CSS) per metre. */
export interface View {
  cx: number;
  cz: number;
  scale: number;
}

/** A marker to draw on top: a place or an NPC, already in world metres. */
export interface Marker {
  kind: 'place' | 'npc';
  key: string;
  x: number;
  z: number;
  label: string;
  /** Place number shown in the marker. */
  nr?: number;
  story?: number;
  board?: number;
  selected: boolean;
}

/** Data colours of the canvas (UI tokens are read from cde.css at draw time). */
export const COLORS = {
  seaShallow: [33, 64, 79],
  seaDeep: [14, 28, 37],
  water: '#2f6078',
  waterway: '#4f8fb0',
  pier: '#a89a86',
  building: 'rgb(244 236 219 / 30%)',
  buildingEdge: 'rgb(244 236 219 / 55%)',
  road: {
    major: '#f4ecdb', secondary: '#e9d9b8', tertiary: '#cfbf9c',
    minor: 'rgb(244 236 219 / 62%)', path: 'rgb(244 236 219 / 38%)',
  } as Record<RoadClass, string>,
  casing: '#171816',
  tunnel: 'rgb(189 132 89 / 90%)',
  trail: '#ffd27a',
  cable: '#9fc5ff',
  npc: '#9fc5ff',
  cover: {
    urban: [214, 196, 168], forest: [44, 92, 50], farmland: [160, 140, 60], grass: [112, 156, 74],
    sand: [222, 200, 140], rock: [140, 134, 128], scrub: [108, 124, 70], laurel: [26, 78, 42],
  } as Record<string, [number, number, number]>,
} as const;

/** Hypsometric tint stops, metres to RGB. */
const TINT: [number, [number, number, number]][] = [
  [0, [58, 74, 50]], [250, [82, 96, 62]], [700, [118, 118, 82]], [1200, [146, 132, 104]],
  [1700, [186, 176, 158]], [2000, [214, 208, 196]],
];

function tint(h: number): [number, number, number] {
  if (h <= TINT[0][0]) return TINT[0][1];
  for (let i = 1; i < TINT.length; i++) {
    const [h1, c1] = TINT[i];
    if (h <= h1) {
      const [h0, c0] = TINT[i - 1];
      const t = (h - h0) / (h1 - h0);
      return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t,
        c0[2] + (c1[2] - c0[2]) * t];
    }
  }
  return TINT[TINT.length - 1][1];
}

function bitmap(grid: Grid): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas');
  canvas.width = grid.cols;
  canvas.height = grid.rows;
  const ctx = canvas.getContext('2d');
  return ctx ? { canvas, ctx } : null;
}

/** Hillshade (light from the north-west, 45 deg) times height tint; sea by depth. */
export function buildRelief(world: WorldData): HTMLCanvasElement | null {
  const g = world.grid;
  const h = world.height;
  if (!g || !h) return null;
  const out = bitmap(g);
  if (!out) return null;
  const img = out.ctx.createImageData(g.cols, g.rows);
  const px = img.data;
  const lc = world.landcover;
  const L = [-0.5, Math.SQRT1_2, -0.5];
  // Slopes over +-2 nodes: the source is about 30 m, so 1-node differences show its terraces.
  const exaggerate = 1.2;
  for (let r = 0; r < g.rows; r++) {
    const rUp = Math.max(0, r - 2);
    const rDn = Math.min(g.rows - 1, r + 2);
    for (let c = 0; c < g.cols; c++) {
      const i = r * g.cols + c;
      const o = i * 4;
      const v = h[i];
      const sea = lc ? lc[i] === 1 : v <= 0;
      if (sea) {
        const t = Math.min(1, Math.max(0, -v / 60));
        const a = COLORS.seaShallow;
        const b = COLORS.seaDeep;
        px[o] = a[0] + (b[0] - a[0]) * t;
        px[o + 1] = a[1] + (b[1] - a[1]) * t;
        px[o + 2] = a[2] + (b[2] - a[2]) * t;
        px[o + 3] = 255;
        continue;
      }
      const cL = Math.max(0, c - 2);
      const cR = Math.min(g.cols - 1, c + 2);
      const sx = (h[r * g.cols + cR] - h[r * g.cols + cL]) / ((cR - cL) * g.dx) * exaggerate;
      const sz = (h[rDn * g.cols + c] - h[rUp * g.cols + c]) / ((rDn - rUp) * g.dz) * exaggerate;
      const len = Math.hypot(sx, 1, sz);
      const shade = Math.max(0, (-sx * L[0] + L[1] - sz * L[2]) / len);
      const k = 0.35 + 0.85 * shade;
      const t = tint(v);
      px[o] = Math.min(255, t[0] * k);
      px[o + 1] = Math.min(255, t[1] * k);
      px[o + 2] = Math.min(255, t[2] * k);
      px[o + 3] = 255;
    }
  }
  out.ctx.putImageData(img, 0, 0);
  return out.canvas;
}

/** Landcover classes as translucent colour; sea and unknown stay clear. */
export function buildCover(world: WorldData): HTMLCanvasElement | null {
  const g = world.grid;
  const lc = world.landcover;
  if (!g || !lc) return null;
  const out = bitmap(g);
  if (!out) return null;
  const img = out.ctx.createImageData(g.cols, g.rows);
  const px = img.data;
  const byId: ([number, number, number] | null)[] = [];
  for (let id = 0; id < 256; id++) byId.push(COLORS.cover[world.classes[String(id)] ?? ''] ?? null);
  for (let i = 0; i < g.cols * g.rows; i++) {
    const c = byId[lc[i]];
    if (!c) continue;
    const o = i * 4;
    px[o] = c[0];
    px[o + 1] = c[1];
    px[o + 2] = c[2];
    px[o + 3] = 115;
  }
  out.ctx.putImageData(img, 0, 0);
  return out.canvas;
}

/** CSS custom property of the page, e.g. token('--ui-orange'). */
function token(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

const ROAD_STYLE: Record<RoadClass, { px: number; m: number; minScale: number }> = {
  major: { px: 2.2, m: 12, minScale: 0 },
  secondary: { px: 1.6, m: 9, minScale: 0 },
  tertiary: { px: 1.2, m: 7, minScale: 0 },
  minor: { px: 0.8, m: 5, minScale: 0.25 },
  path: { px: 0.6, m: 2, minScale: 0.6 },
};

function drawBay(ctx: CanvasRenderingContext2D, w: WorldData, L: Layers, s: number): void {
  const px = 1 / s;
  if (L.water && w.water) {
    ctx.fillStyle = COLORS.water;
    ctx.fill(w.water.water);
    ctx.strokeStyle = COLORS.waterway;
    ctx.lineWidth = Math.max(1.2 * px, 3);
    ctx.stroke(w.water.waterways);
    ctx.fillStyle = COLORS.pier;
    ctx.fill(w.water.piers);
    ctx.strokeStyle = COLORS.pier;
    ctx.lineWidth = Math.max(1.5 * px, 4);
    ctx.stroke(w.water.pierLines);
  }
  if (L.buildings && w.buildings) {
    ctx.fillStyle = COLORS.building;
    ctx.fill(w.buildings.path);
    if (s > 1.2) {
      ctx.strokeStyle = COLORS.buildingEdge;
      ctx.lineWidth = px;
      ctx.stroke(w.buildings.path);
    }
  }
  if (L.roads && w.roads) drawRoads(ctx, w.roads, s);
}

/** Roads by class, narrow first: bridges get a dark casing, tunnels a dashed copper line. */
function drawRoads(ctx: CanvasRenderingContext2D, roads: Map<RoadClass, RoadPaths>, s: number) {
  const px = 1 / s;
  const order: RoadClass[] = ['path', 'minor', 'tertiary', 'secondary', 'major'];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cls of order) {
    const style = ROAD_STYLE[cls];
    const p = roads.get(cls);
    if (!p || s < style.minScale) continue;
    const width = Math.max(style.px * px, style.m);
    ctx.setLineDash([]);
    ctx.strokeStyle = COLORS.casing;
    ctx.lineWidth = width + 3 * px;
    ctx.stroke(p.bridge);
    ctx.strokeStyle = COLORS.road[cls];
    ctx.lineWidth = width;
    ctx.stroke(p.open);
    ctx.stroke(p.bridge);
    ctx.strokeStyle = COLORS.tunnel;
    ctx.lineWidth = Math.max(width * 0.7, px);
    ctx.setLineDash([5 * px, 4 * px]);
    ctx.stroke(p.tunnel);
  }
  ctx.setLineDash([]);
}

function rectPath(r: [number, number, number, number]): Path2D {
  const p = new Path2D();
  p.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
  return p;
}

function drawCollage(ctx: CanvasRenderingContext2D, w: WorldData, L: Layers, s: number): void {
  const px = 1 / s;
  const copper = token('--ui-copper', '#bd8459');
  if (L.patches && w.patches) {
    for (const p of w.patches) {
      if (p.rim) {
        ctx.setLineDash([4 * px, 4 * px]);
        ctx.strokeStyle = 'rgb(244 236 219 / 35%)';
        ctx.lineWidth = px;
        ctx.stroke(rectPath(p.rim));
      }
      ctx.setLineDash([]);
      ctx.strokeStyle = copper;
      ctx.lineWidth = 1.5 * px;
      ctx.stroke(rectPath(p.core));
    }
  }
  if (L.roads) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (w.local) drawRoads(ctx, w.local.roads, s);
    if (w.trails) {
      ctx.strokeStyle = COLORS.trail;
      ctx.lineWidth = 1.2 * px;
      ctx.setLineDash([3 * px, 3 * px]);
      ctx.stroke(w.trails.path);
    }
    if (w.cable) {
      ctx.strokeStyle = COLORS.cable;
      ctx.lineWidth = 1.5 * px;
      ctx.setLineDash([1.5 * px, 3 * px]);
      ctx.stroke(w.cable);
    }
    ctx.setLineDash([]);
  }
  if (L.links && w.links) {
    const lk = w.links;
    const width = Math.max(2.2 * px, 12);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = COLORS.casing;
    ctx.lineWidth = width + 3 * px;
    ctx.stroke(lk.viaduct);
    ctx.strokeStyle = COLORS.road.major;
    ctx.lineWidth = width;
    ctx.stroke(lk.road);
    ctx.stroke(lk.viaduct);
    ctx.strokeStyle = COLORS.road.tertiary;
    ctx.setLineDash([2 * px, 2 * px]);
    ctx.stroke(lk.gallery);
    ctx.strokeStyle = COLORS.tunnel;
    ctx.lineWidth = Math.max(1.6 * px, 8);
    ctx.setLineDash([6 * px, 4 * px]);
    ctx.stroke(lk.tunnel);
    ctx.setLineDash([]);
  }
}

/** Draw the whole map: background, bitmaps, vector layers, then markers and labels. */
export function drawMap(
  ctx: CanvasRenderingContext2D,
  world: WorldData,
  view: View,
  layers: Layers,
  markers: Marker[],
  size: { w: number; h: number; dpr: number },
): void {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = `rgb(${COLORS.seaDeep.join(' ')})`;
  ctx.fillRect(0, 0, w, h);
  const s = view.scale;
  const ox = w / 2 - view.cx * s;
  const oz = h / 2 - view.cz * s;
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oz);
  const g = world.grid;
  if (g) {
    const dx = g.x0 - g.dx / 2;
    const dz = g.z0 - g.dz / 2;
    ctx.imageSmoothingEnabled = true;
    if (layers.relief && world.relief) {
      ctx.drawImage(world.relief, dx, dz, g.cols * g.dx, g.rows * g.dz);
    }
    if (layers.landcover && world.cover) {
      ctx.drawImage(world.cover, dx, dz, g.cols * g.dx, g.rows * g.dz);
    }
  }
  if (world.collage) drawCollage(ctx, world, layers, s);
  else drawBay(ctx, world, layers, s);

  // Screen space from here on.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const toScreen = (x: number, z: number) => [ox + x * s, oz + z * s] as const;
  ctx.font = `11px ${token('--ui-font-mono', 'monospace')}`;
  ctx.textBaseline = 'middle';
  if (world.collage && layers.patches && world.patches) {
    ctx.fillStyle = token('--ui-copper', '#bd8459');
    ctx.textAlign = 'left';
    for (const p of world.patches) {
      const [x, z] = toScreen(p.core[0], p.core[1]);
      if ((p.core[2] - p.core[0]) * s > 60) ctx.fillText(p.name, x + 3, z + 8);
    }
  }
  if (world.collage && layers.links && world.stations && s > 0.05) {
    ctx.fillStyle = token('--ui-copper', '#bd8459');
    for (const st of world.stations) {
      const [x, z] = toScreen(st.x, st.z);
      ctx.fillRect(x - 2.5, z - 2.5, 5, 5);
    }
  }
  drawMarkers(ctx, markers, toScreen, s, w);
  drawScale(ctx, s, w, h);
  drawNorth(ctx, w);
}

function drawMarkers(
  ctx: CanvasRenderingContext2D,
  markers: Marker[],
  toScreen: (x: number, z: number) => readonly [number, number],
  s: number,
  w: number,
): void {
  const orange = token('--ui-orange', '#f7931a');
  const paper = token('--ui-paper', '#f4ecdb');
  const ink = token('--ui-ink', '#171816');
  const copper = token('--ui-copper', '#bd8459');
  const sorted = [...markers].sort((a, b) => Number(a.selected) - Number(b.selected)
    || Number(a.kind === 'place') - Number(b.kind === 'place'));
  // A label goes right of its marker (left at the canvas edge); it may not cover a place
  // circle or a label of higher rank (selected, place, lower nr). Else it is dropped.
  const shown = new Map<Marker, number>();
  type Box = [number, number, number, number];
  const boxes: Box[] = [];
  for (const m of markers) {
    if (m.kind !== 'place') continue;
    const [x, y] = toScreen(m.x, m.z);
    boxes.push([x - 10, y - 10, x + 10, y + 10]);
  }
  const free = (box: Box) => box[0] >= 2 && box[2] <= w - 2
    && !boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
  const ranked = [...markers].sort((a, b) => Number(b.selected) - Number(a.selected)
    || Number(b.kind === 'place') - Number(a.kind === 'place') || (a.nr ?? 0) - (b.nr ?? 0));
  for (const m of ranked) {
    if (m.kind === 'npc' && !m.selected && s <= 3) continue;
    const [x, y] = toScreen(m.x, m.z);
    const off = m.kind === 'place' ? 13 : 8;
    const tw = ctx.measureText(m.label).width;
    const right: Box = [x + off, y - 7, x + off + tw, y + 7];
    const left: Box = [x - off - tw, y - 7, x - off, y + 7];
    // Left only at the right edge: a left label elsewhere reads as the neighbour's.
    const side = right[2] <= w - 2 ? right : left;
    const box = free(side) || m.selected ? side : null;
    if (!box) continue;
    boxes.push(box);
    shown.set(m, box[0]);
  }
  for (const m of sorted) {
    const [x, y] = toScreen(m.x, m.z);
    if (m.kind === 'npc') {
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 5, y);
      ctx.lineTo(x, y + 5);
      ctx.lineTo(x - 5, y);
      ctx.closePath();
      ctx.fillStyle = m.selected ? orange : COLORS.npc;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.stroke();
      const lx = shown.get(m);
      if (lx !== undefined) label(ctx, m.label, lx, y, m.selected ? orange : COLORS.npc);
      continue;
    }
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = m.selected ? orange : ink;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = m.selected ? paper : orange;
    ctx.stroke();
    ctx.fillStyle = m.selected ? ink : paper;
    ctx.textAlign = 'center';
    ctx.font = `bold 10px ${token('--ui-font-mono', 'monospace')}`;
    ctx.fillText(String(m.nr ?? ''), x, y + 0.5);
    ctx.font = `11px ${token('--ui-font-mono', 'monospace')}`;
    if (m.story) chip(ctx, String(m.story), x + 9, y - 10, copper, ink);
    if (m.board) chip(ctx, String(m.board), x - 9, y - 10, orange, ink);
    const lx = shown.get(m);
    if (lx !== undefined) label(ctx, m.label, lx, y + 1, m.selected ? orange : paper);
  }
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string) {
  ctx.textAlign = 'left';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgb(16 17 15 / 85%)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function chip(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string,
  fg: string): void {
  const w = Math.max(12, ctx.measureText(text).width + 6);
  ctx.fillStyle = bg;
  ctx.fillRect(x - w / 2, y - 6, w, 12);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = `bold 9px ${token('--ui-font-mono', 'monospace')}`;
  ctx.fillText(text, x, y + 0.5);
  ctx.font = `11px ${token('--ui-font-mono', 'monospace')}`;
}

/** Bar length in metres: 1, 2 or 5 times a power of ten, about 120 px long. */
export function niceLength(scale: number, targetPx = 120): number {
  const raw = targetPx / scale;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p;
}

function drawScale(ctx: CanvasRenderingContext2D, s: number, _w: number, h: number): void {
  const m = niceLength(s);
  const len = m * s;
  const x = 14;
  const y = h - 18;
  const paper = token('--ui-paper', '#f4ecdb');
  ctx.fillStyle = 'rgb(16 17 15 / 75%)';
  ctx.fillRect(x - 6, y - 16, len + 70, 26);
  ctx.strokeStyle = paper;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y - 5);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  ctx.lineTo(x + len, y - 5);
  ctx.stroke();
  ctx.fillStyle = paper;
  ctx.textAlign = 'left';
  ctx.fillText(m >= 1000 ? `${m / 1000} km` : `${m} m`, x + len + 8, y - 2);
}

function drawNorth(ctx: CanvasRenderingContext2D, w: number): void {
  const x = w - 26;
  const y = 30;
  const paper = token('--ui-paper', '#f4ecdb');
  const orange = token('--ui-orange', '#f7931a');
  ctx.fillStyle = 'rgb(16 17 15 / 75%)';
  ctx.fillRect(x - 14, y - 22, 28, 42);
  ctx.beginPath();
  ctx.moveTo(x, y - 14);
  ctx.lineTo(x + 6, y + 4);
  ctx.lineTo(x, y);
  ctx.lineTo(x - 6, y + 4);
  ctx.closePath();
  ctx.fillStyle = orange;
  ctx.fill();
  ctx.fillStyle = paper;
  ctx.textAlign = 'center';
  ctx.fillText('N', x, y + 12);
}
