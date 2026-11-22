/**
 * Lettering of the comic (INTRO.md section 6.4): speech balloons with a tail to the speaker,
 * thought clouds, jagged announcement balloons, dashed muffled and whisper balloons, napkins,
 * caption and quote boxes, sound words, handwritten labels with a pointer and crisp DOM signs.
 * Balloons grow with their text, take the first free slot around their anchor (above left,
 * above right, left, right, below) in reading order and keep every face circle free. Every
 * balloon and caption is mirrored into one polite live region. The placement maths at the top
 * is pure and tested in Node.
 */
import './lettering.css';
import { WRAP_LIMITS } from '../script/layout';
import type { LineType } from '../script/lines';
import type { TextPlace } from './types';

/** A rectangle in CSS pixels. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A circle in CSS pixels: a face balloons keep free. */
export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** Slots around an anchor, in the order a balloon tries them. */
export const SLOT_ORDER = ['above-left', 'above-right', 'left', 'right', 'below'] as const;

/** A slot around an anchor. */
export type Slot = (typeof SLOT_ORDER)[number];

/** Labels point at a prop from the side first. */
export const LABEL_SLOTS: readonly Slot[] = ['right', 'above-right', 'below', 'left', 'above-left'];

/** Types drawn by the lettering; the others are drawn by their own pages (phone, zine). */
export const LETTERED_TYPES: ReadonlySet<LineType> = new Set<LineType>([
  'balloon',
  'thought',
  'pa',
  'whisper',
  'muffled',
  'napkin',
  'caption',
  'quote',
  'source',
  'label',
  'sfx',
  'verb',
  'sign',
]);

/** Area two boxes share. */
export function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** True if a circle and a box overlap. */
export function circleHitsBox(c: Circle, b: Box): boolean {
  const nx = Math.min(Math.max(c.x, b.x), b.x + b.width);
  const ny = Math.min(Math.max(c.y, b.y), b.y + b.height);
  return (c.x - nx) ** 2 + (c.y - ny) ** 2 < c.r * c.r;
}

/** Box of a slot: the balloon sits beside the anchor's circle with a gap for the tail. */
export function slotBox(
  slot: Slot,
  size: { width: number; height: number },
  anchor: { x: number; y: number },
  radius: number,
  gap: number,
): Box {
  const { width, height } = size;
  const reach = radius + gap;
  switch (slot) {
    case 'above-left':
      return { x: anchor.x - width + radius * 0.4, y: anchor.y - reach - height, width, height };
    case 'above-right':
      return { x: anchor.x - radius * 0.4, y: anchor.y - reach - height, width, height };
    case 'left':
      return { x: anchor.x - reach - width, y: anchor.y - height * 0.7, width, height };
    case 'right':
      return { x: anchor.x + reach, y: anchor.y - height * 0.7, width, height };
    default:
      return { x: anchor.x - width / 2, y: anchor.y + reach, width, height };
  }
}

/** Move a box inside a frame (with a margin); a box larger than the frame keeps its top left. */
export function clampInside(box: Box, frame: Box, margin: number): Box {
  const x = Math.min(Math.max(box.x, frame.x + margin), frame.x + frame.width - margin - box.width);
  const y = Math.min(
    Math.max(box.y, frame.y + margin),
    frame.y + frame.height - margin - box.height,
  );
  return {
    ...box,
    x: Number.isFinite(x) ? Math.max(x, frame.x) : box.x,
    y: Number.isFinite(y) ? Math.max(y, frame.y) : box.y,
  };
}

/** Result of a balloon placement. */
export interface Placement {
  box: Box;
  slot: Slot | 'fallback';
  /** Area the box covers on faces and taken boxes; 0 for a clean slot. */
  cost: number;
}

/** Cost of a balloon box read before one of the balloons said before it (above or left). */
export const ORDER_PENALTY = 50;
/** Cost of a candidate whose tail would cut through a balloon of another speaker. */
export const TAIL_CROSS_PENALTY = 4000;
/** Weight of the speaker's body (chin, chest) under a face a balloon covers. */
export const BODY_WEIGHT = 0.6;
/** Padding of a balloon's words inside its box, CSS pixels: a tail may touch the box, not this. */
export const TEXT_INSET_PX = 6;

/** The body under a face: chin and chest, which a balloon should not cover (jury: s23). */
export function bodyBox(face: Circle): Box {
  return {
    x: face.x - face.r * 1.4,
    y: face.y + face.r * 0.6,
    width: face.r * 2.8,
    height: face.r * 6,
  };
}

/** A thought cloud's bumps reach this far past its words: other balloons keep off them. */
export const CLOUD_PX = 16;

/** A box grown by `by` on every side. */
export function inflate(box: Box, by: number): Box {
  return { x: box.x - by, y: box.y - by, width: box.width + 2 * by, height: box.height + 2 * by };
}

/** A tail as a straight segment from its root on the balloon to its tip. */
export interface Segment {
  a: { x: number; y: number };
  b: { x: number; y: number };
}

/**
 * The straight line a balloon's tail runs along: to its anchor, or to the earlier balloon of
 * the same speaker it chains to. Null without an anchor.
 */
export function tailSegment(
  box: Box,
  anchor: { x: number; y: number } | null,
  link: Box | null,
): Segment | null {
  if (link) {
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const linkCentre = { x: link.x + link.width / 2, y: link.y + link.height / 2 };
    return { a: edgePoint(box, linkCentre), b: edgePoint(link, centre) };
  }
  return anchor ? { a: edgePoint(box, anchor), b: anchor } : null;
}

/** True if the segment from a to b passes through a box shrunk by `inset` on every side. */
export function segmentHitsBox(
  a: { x: number; y: number },
  b: { x: number; y: number },
  box: Box,
  inset = 0,
): boolean {
  const x0 = box.x + inset;
  const y0 = box.y + inset;
  const x1 = box.x + box.width - inset;
  const y1 = box.y + box.height - inset;
  if (x1 <= x0 || y1 <= y0) return false;
  // Liang-Barsky clipping of the segment against the box.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let lo = 0;
  let hi = 1;
  const edges: [number, number][] = [
    [-dx, a.x - x0],
    [dx, x1 - a.x],
    [-dy, a.y - y0],
    [dy, y1 - a.y],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const r = q / p;
    if (p < 0) lo = Math.max(lo, r);
    else hi = Math.min(hi, r);
    if (lo > hi) return false;
  }
  return true;
}

/**
 * The earlier balloon of the same speaker a balloon chains to: the last one its straight tail
 * would cut through or that it is stacked against. Its tail then runs into that balloon (a
 * short connector) instead of through its words, as comics join one speaker's balloons.
 */
export function chainTo(
  box: Box,
  anchor: { x: number; y: number } | null,
  sameSpeaker: readonly Box[],
): Box | null {
  if (!anchor) return null;
  const root = edgePoint(box, anchor);
  for (let i = sameSpeaker.length - 1; i >= 0; i -= 1) {
    const earlier = sameSpeaker[i];
    const gapX = Math.max(earlier.x - (box.x + box.width), box.x - (earlier.x + earlier.width), 0);
    const gapY = Math.max(
      earlier.y - (box.y + box.height),
      box.y - (earlier.y + earlier.height),
      0,
    );
    const stacked = Math.hypot(gapX, gapY) <= 24;
    if (stacked || segmentHitsBox(root, anchor, earlier, TEXT_INSET_PX)) return earlier;
  }
  return null;
}

/**
 * Reading-order cost of a box against the balloons of its panel said before it: a balloon
 * read later must not sit above an earlier one, nor left of it in the same row.
 */
export function orderCost(box: Box, before: readonly Box[]): number {
  let cost = 0;
  for (const earlier of before) {
    const above = box.y + box.height <= earlier.y + 4;
    const sameRow = box.y < earlier.y + earlier.height && box.y + box.height > earlier.y;
    const left = sameRow && box.x + box.width / 2 < earlier.x + earlier.width / 2;
    if (above || left) cost += ORDER_PENALTY;
  }
  return cost;
}

/**
 * Place a balloon next to its anchor: the first slot inside the panel that covers no face and
 * no balloon placed before it and reads after the balloons said before it (`before`, in
 * reading order); else stacked under or beside those; else the place that costs least.
 * Without an anchor the balloon goes to the top left of the panel.
 */
export function placeBalloon(
  size: { width: number; height: number },
  anchor: { x: number; y: number } | null,
  radius: number,
  panel: Box,
  faces: readonly Circle[],
  taken: readonly Box[],
  gap = 18,
  margin = 8,
  order: readonly Slot[] = SLOT_ORDER,
  before: readonly Box[] = [],
  sameSpeaker: readonly Box[] = [],
  tails: readonly Segment[] = [],
): Placement {
  if (!anchor) {
    // No speaker in reach: top left, below anything already there.
    const box = clampInside(placeCaption(size, panel, 'top-left', taken, margin), panel, margin);
    return { box, slot: 'fallback', cost: taken.reduce((s, t) => s + overlapArea(box, t), 0) };
  }
  const candidates: { slot: Slot | 'fallback'; box: Box }[] = order.map((slot) => ({
    slot,
    box: clampInside(slotBox(slot, size, anchor, radius, gap), panel, margin),
  }));
  // A crowded speaker stacks its balloons: under or beside the ones said before, also shifted
  // away from the speaker, so a later line can step aside from an earlier tail.
  for (const earlier of before) {
    const below = earlier.y + earlier.height + 8;
    const spots = [
      { x: earlier.x, y: below },
      { x: earlier.x + earlier.width - size.width, y: below },
      { x: earlier.x - size.width * 0.5, y: below },
      { x: earlier.x + earlier.width + 10, y: earlier.y },
      { x: earlier.x - size.width - 10, y: earlier.y + earlier.height * 0.5 },
    ];
    for (const spot of spots) {
      candidates.push({ slot: 'fallback', box: clampInside({ ...spot, ...size }, panel, margin) });
    }
  }
  let best: Placement | null = null;
  for (const { slot, box } of candidates) {
    let cost = orderCost(box, before);
    for (const face of faces) {
      if (circleHitsBox(face, box)) cost += Math.PI * face.r * face.r;
      cost += overlapArea(box, bodyBox(face)) * BODY_WEIGHT;
    }
    for (const other of taken) cost += overlapArea(box, other);
    // A tail never cuts through another speaker's words; one's own earlier balloon is chained to.
    const chained = chainTo(box, anchor, sameSpeaker);
    if (!chained) {
      const root = edgePoint(box, anchor);
      for (const other of before) {
        if (segmentHitsBox(root, anchor, other, TEXT_INSET_PX)) cost += TAIL_CROSS_PENALTY;
      }
    }
    // Nor does a balloon sit on a tail said before it.
    for (const tail of tails) {
      if (segmentHitsBox(tail.a, tail.b, box, 0)) cost += TAIL_CROSS_PENALTY;
    }
    if (cost === 0) return { box, slot, cost };
    if (!best || cost < best.cost) best = { box, slot, cost };
  }
  return best as Placement;
}

/** Box of a caption at a place of its panel; it moves on past boxes already there. */
export function placeCaption(
  size: { width: number; height: number },
  panel: Box,
  place: TextPlace,
  taken: readonly Box[],
  margin = 10,
): Box {
  const left = panel.x + margin;
  const right = panel.x + panel.width - margin - size.width;
  const centreX = panel.x + (panel.width - size.width) / 2;
  const top = panel.y + margin;
  const bottom = panel.y + panel.height - margin - size.height;
  const centreY = panel.y + (panel.height - size.height) / 2;
  const x = place.endsWith('left') ? left : place.endsWith('right') ? right : centreX;
  const fromBottom = place.startsWith('bottom');
  let y = place.startsWith('top') ? top : fromBottom ? bottom : centreY;
  let box: Box = { x, y, ...size };
  for (let i = 0; i < 6 && taken.some((t) => overlapArea(box, t) > 0); i += 1) {
    y += (fromBottom ? -1 : 1) * (size.height + 6);
    box = { x, y, ...size };
  }
  return box;
}

/** Rotation of a sound word in degrees, -8 to 8, fixed per key. */
export function sfxRotation(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) / 4294967295) * 16 - 8;
}

/** Point on the edge of a box towards a target (the root of a tail). */
export function edgePoint(box: Box, target: { x: number; y: number }): { x: number; y: number } {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;
  const sx = dx === 0 ? Infinity : box.width / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : box.height / 2 / Math.abs(dy);
  const s = Math.min(sx, sy, 1);
  return { x: cx + dx * s * 0.94, y: cy + dy * s * 0.94 };
}

/** One text to letter this frame. */
export interface LetterInput {
  key: string;
  type: LineType;
  text: string;
  speaker: string | null;
  /** Panel rectangle on screen, CSS pixels. */
  panel: Box;
  /** Projected anchor in CSS pixels, or null. */
  anchor: { x: number; y: number } | null;
  /** Radius of the anchor's head or prop in pixels. */
  anchorR: number;
  faces: readonly Circle[];
  place: TextPlace | null;
  pos: readonly [number, number] | null;
  /** The balloon switched off: grey and empty. */
  off: boolean;
  /** Source line under a quote. */
  credit: string | null;
  /** Other panels drawn over this one (a thought balloon, an inset): balloons keep off them. */
  avoid?: readonly Box[];
}

/** The lettering layer. */
export interface Lettering {
  readonly root: HTMLDivElement;
  /** Show exactly these texts (in reading order); returns their keys. */
  update(items: readonly LetterInput[], reducedMotion: boolean): string[];
  clear(): void;
  /** A copy of the lettering for a leaving page. */
  snapshot(): HTMLElement;
  dispose(): void;
}

interface Item {
  el: HTMLDivElement;
  text: HTMLDivElement;
  svg: SVGSVGElement | null;
  size: { width: number; height: number };
  box: Box | null;
  placedAt: { x: number; y: number } | null;
  panelKey: string;
  content: string;
  off: boolean;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const BALLOONS: ReadonlySet<LineType> = new Set<LineType>([
  'balloon',
  'thought',
  'pa',
  'whisper',
  'muffled',
  'napkin',
]);
const CAPTIONS: ReadonlySet<LineType> = new Set<LineType>(['caption', 'quote', 'source', 'verb']);

/** Path of a balloon body with its tail as one outline (rounded box plus wedge). */
function balloonPath(box: Box, target: { x: number; y: number } | null, jagged: boolean): string {
  const { x, y, width: w, height: h } = box;
  const r = Math.min(h / 2, 22);
  if (jagged) {
    const points: string[] = [];
    const cx = x + w / 2;
    const cy = y + h / 2;
    const n = 28;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const k = i % 2 === 0 ? 1.12 : 0.94;
      points.push(`${(cx + Math.cos(a) * (w / 2 + 8) * k).toFixed(1)},` +
        `${(cy + Math.sin(a) * (h / 2 + 8) * k).toFixed(1)}`);
    }
    return `M${points.join('L')}Z`;
  }
  return (
    `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}` +
    `A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}` +
    `V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z` +
    (target ? tailPath(box, target) : '')
  );
}

/** Wedge from the balloon edge to the target. */
function tailPath(box: Box, target: { x: number; y: number }): string {
  const root = edgePoint(box, target);
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 9;
  const ny = (dx / len) * 9;
  const f = (v: number): string => v.toFixed(1);
  const c1 = `${f(root.x + dx * 0.55 + nx * 0.3)},${f(root.y + dy * 0.55 + ny * 0.3)}`;
  const c2 = `${f(root.x + dx * 0.4 - nx * 0.4)},${f(root.y + dy * 0.4 - ny * 0.4)}`;
  return (
    `M${f(root.x + nx)},${f(root.y + ny)}Q${c1} ${f(target.x)},${f(target.y)}` +
    `Q${c2} ${f(root.x - nx)},${f(root.y - ny)}Z`
  );
}

/** Cloud outline of a thought balloon and its bubbles towards the target. */
function thoughtShapes(box: Box, target: { x: number; y: number } | null): string {
  const circles: string[] = [];
  const bumps = Math.max(6, Math.round((box.width + box.height) / 28));
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  for (let i = 0; i < bumps; i += 1) {
    const a = (i / bumps) * Math.PI * 2;
    const px = cx + Math.cos(a) * (box.width / 2 + 2);
    const py = cy + Math.sin(a) * (box.height / 2 + 2);
    circles.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(14).toFixed(1)}"/>`);
  }
  circles.push(
    `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="16"/>`,
  );
  if (target) {
    const root = edgePoint(box, target);
    for (const [k, r] of [
      [0.35, 7],
      [0.65, 5],
      [0.9, 3.5],
    ] as const) {
      const bx = root.x + (target.x - root.x) * k;
      const by = root.y + (target.y - root.y) * k;
      circles.push(`<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${r}"/>`);
    }
  }
  return circles.join('');
}

/** Stacking level of the first balloon's shape; later ones lie below, every text above. */
const SHAPE_Z = 400;

/** Tip of a connector: a little inside the earlier balloon, towards the later one. */
function connectorTarget(box: Box, earlier: Box): { x: number; y: number } {
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const edge = edgePoint(earlier, centre);
  const ex = earlier.x + earlier.width / 2;
  const ey = earlier.y + earlier.height / 2;
  const len = Math.hypot(ex - edge.x, ey - edge.y) || 1;
  return { x: edge.x + ((ex - edge.x) / len) * 8, y: edge.y + ((ey - edge.y) / len) * 8 };
}

/** Pull the tail tip back from a face so it points at it without touching it. */
function tailTarget(
  anchor: { x: number; y: number },
  radius: number,
  box: Box,
): { x: number; y: number } {
  const root = edgePoint(box, anchor);
  const dx = anchor.x - root.x;
  const dy = anchor.y - root.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return anchor;
  const keep = Math.max(len - radius * 1.05, Math.min(len, 14));
  return { x: root.x + (dx / len) * keep, y: root.y + (dy / len) * keep };
}

/** Build the lettering layer inside the overlay root. */
export function createLettering(parent: HTMLElement): Lettering {
  const root = document.createElement('div');
  root.className = 'cl-root';
  const aria = document.createElement('div');
  aria.className = 'cl-aria';
  aria.setAttribute('role', 'status');
  aria.setAttribute('aria-live', 'polite');
  root.append(aria);
  parent.append(root);
  const items = new Map<string, Item>();

  function create(input: LetterInput, reduced: boolean): Item {
    const el = document.createElement('div');
    el.className = `cl cl-${input.type}`;
    el.dataset.key = input.key;
    let svg: SVGSVGElement | null = null;
    // Captions and quotes get a shape layer too: with an anchor they point at it (the bowler
    // on the belt, the Grey Gentleman's ledger).
    const pointing = input.type === 'label' || input.type === 'caption' || input.type === 'quote';
    if (BALLOONS.has(input.type) || pointing) {
      svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'cl-shape');
      el.append(svg);
    }
    const text = document.createElement('div');
    text.className = 'cl-text';
    const limit = WRAP_LIMITS[input.type];
    if (limit) text.style.maxWidth = `${(limit.cols * 0.56).toFixed(2)}em`;
    text.textContent = input.text;
    if (input.credit) {
      const credit = document.createElement('span');
      credit.className = 'cl-credit';
      credit.textContent = input.credit;
      text.append(credit);
    }
    el.append(text);
    if (input.type === 'sfx' || input.type === 'verb') {
      el.style.setProperty('--cl-rot', `${sfxRotation(input.key).toFixed(1)}deg`);
      if (!reduced) el.classList.add('cl-pop');
    }
    root.append(el);
    const size = { width: text.offsetWidth, height: text.offsetHeight };
    if (!['sfx', 'verb', 'sign', 'source', 'label'].includes(input.type)) {
      aria.textContent = input.speaker ? `${input.speaker}: ${input.text}` : input.text;
    }
    return {
      el,
      text,
      svg,
      size,
      box: null,
      placedAt: null,
      panelKey: '',
      content: input.text,
      off: false,
    };
  }

  function drawShape(
    item: Item,
    input: LetterInput,
    box: Box,
    link: Box | null,
    order: number,
  ): void {
    if (!item.svg) return;
    const { panel } = input;
    const svg = item.svg;
    svg.setAttribute('width', `${panel.width}`);
    svg.setAttribute('height', `${panel.height}`);
    svg.style.left = `${panel.x}px`;
    svg.style.top = `${panel.y}px`;
    // Earlier balloons lie over later tails, so a connector ends under its balloon's body.
    svg.style.zIndex = String(SHAPE_Z - order);
    const local: Box = { ...box, x: box.x - panel.x, y: box.y - panel.y };
    const linkLocal = link ? { ...link, x: link.x - panel.x, y: link.y - panel.y } : null;
    const anchor = linkLocal
      ? connectorTarget(local, linkLocal)
      : input.anchor
        ? tailTarget(
            { x: input.anchor.x - panel.x, y: input.anchor.y - panel.y },
            input.anchorR,
            local,
          )
        : null;
    let body: string;
    const pointer = input.type === 'label' || input.type === 'caption' || input.type === 'quote';
    if (input.type === 'thought') body = thoughtShapes(local, anchor);
    else if (pointer) {
      const from = edgePoint(local, anchor ?? { x: local.x, y: local.y + local.height });
      body = anchor
        ? `<path class="cl-pointer" d="M${from.x.toFixed(1)},${from.y.toFixed(1)}` +
          `L${anchor.x.toFixed(1)},${anchor.y.toFixed(1)}"/>`
        : '';
    } else {
      const path = balloonPath(local, input.type === 'napkin' ? null : anchor, input.type === 'pa');
      const tail = input.type === 'pa' && anchor ? tailPath(local, anchor) : '';
      body = `<path d="${path}${tail}"/>`;
    }
    if (pointer) svg.innerHTML = body;
    else svg.innerHTML = `<g class="cl-stroke">${body}</g><g class="cl-fill">${body}</g>`;
  }

  return {
    root,
    update(inputs, reduced): string[] {
      const seen = new Set<string>();
      const taken: Box[] = [];
      /** Balloons placed so far per panel, in reading order, with their speaker. */
      const said = new Map<string, { box: Box; speaker: string | null }[]>();
      /** Their tails per panel, which later balloons keep off. */
      const tailsOf = new Map<string, Segment[]>();
      let order = 0;
      for (const input of inputs) {
        if (!LETTERED_TYPES.has(input.type)) continue;
        seen.add(input.key);
        let item = items.get(input.key);
        if (!item || item.content !== input.text) {
          item?.el.remove();
          item = create(input, reduced);
          items.set(input.key, item);
        }
        if (item.off !== input.off) {
          item.off = input.off;
          item.el.classList.toggle('cl-off', input.off);
        }
        const panelKey = `${input.panel.x.toFixed(0)},${input.panel.y.toFixed(0)},` +
          `${input.panel.width.toFixed(0)},${input.panel.height.toFixed(0)}`;
        const moved =
          !item.box ||
          item.panelKey !== panelKey ||
          (input.anchor !== null &&
            item.placedAt !== null &&
            Math.hypot(input.anchor.x - item.placedAt.x, input.anchor.y - item.placedAt.y) > 24);
        let box = item.box;
        const before = said.get(panelKey) ?? [];
        const balloon = BALLOONS.has(input.type);
        const own = before
          .filter((entry) => entry.speaker !== null && entry.speaker === input.speaker)
          .map((entry) => entry.box);
        if (moved || !box) {
          const earlier = balloon ? before.map((entry) => entry.box) : [];
          const tails = balloon ? (tailsOf.get(panelKey) ?? []) : [];
          box = layoutItem(input, item.size, taken, earlier, balloon ? own : [], tails);
          item.box = box;
          item.placedAt = input.anchor ? { ...input.anchor } : null;
          item.panelKey = panelKey;
          item.text.style.left = `${box.x.toFixed(1)}px`;
          item.text.style.top = `${box.y.toFixed(1)}px`;
        }
        // A thought is a cloud: its bumps reach past its words.
        const solid = input.type === 'thought' ? inflate(box, CLOUD_PX) : box;
        taken.push(solid);
        if (balloon) said.set(panelKey, [...before, { box: solid, speaker: input.speaker }]);
        const link = balloon && input.type !== 'napkin' ? chainTo(box, input.anchor, own) : null;
        const tail = balloon ? tailSegment(box, input.anchor, link) : null;
        if (tail) tailsOf.set(panelKey, [...(tailsOf.get(panelKey) ?? []), tail]);
        drawShape(item, input, box, link, order);
        order += 1;
      }
      for (const [key, item] of items) {
        if (seen.has(key)) continue;
        item.el.remove();
        items.delete(key);
      }
      return [...seen];
    },
    clear(): void {
      for (const item of items.values()) item.el.remove();
      items.clear();
      aria.textContent = '';
    },
    snapshot(): HTMLElement {
      const copy = root.cloneNode(true) as HTMLElement;
      copy.querySelector('.cl-aria')?.remove();
      copy.classList.add('cl-snapshot');
      return copy;
    },
    dispose(): void {
      root.remove();
      items.clear();
    },
  };
}

/** Where a text goes: balloons by their anchor, boxes by their place, sound words by pos. */
function layoutItem(
  input: LetterInput,
  size: { width: number; height: number },
  placed: readonly Box[],
  before: readonly Box[],
  sameSpeaker: readonly Box[] = [],
  tails: readonly Segment[] = [],
): Box {
  const { panel } = input;
  const taken = input.avoid && input.avoid.length > 0 ? [...placed, ...input.avoid] : placed;
  if (BALLOONS.has(input.type) && input.pos) {
    // An author's spot in a tight inset (the window of s15): the tail still finds the speaker.
    return clampInside(
      {
        x: panel.x + input.pos[0] * panel.width - size.width / 2,
        y: panel.y + input.pos[1] * panel.height - size.height / 2,
        ...size,
      },
      panel,
      8,
    );
  }
  if (BALLOONS.has(input.type) || input.type === 'label') {
    const label = input.type === 'label';
    const order = label ? LABEL_SLOTS : SLOT_ORDER;
    const { anchor, anchorR, faces } = input;
    const gap = label ? 26 : 18;
    const placed2 = placeBalloon(
      size,
      anchor,
      anchorR,
      panel,
      faces,
      taken,
      gap,
      8,
      order,
      before,
      sameSpeaker,
      tails,
    );
    return placed2.box;
  }
  if (CAPTIONS.has(input.type)) {
    const place = input.place ?? (input.type === 'verb' ? 'top-left' : 'top-left');
    return placeCaption(size, panel, place, taken);
  }
  if (input.pos) {
    return clampInside(
      {
        x: panel.x + input.pos[0] * panel.width - size.width / 2,
        y: panel.y + input.pos[1] * panel.height - size.height / 2,
        ...size,
      },
      panel,
      4,
    );
  }
  if (input.anchor) {
    return clampInside(
      { x: input.anchor.x - size.width / 2, y: input.anchor.y - size.height / 2, ...size },
      panel,
      4,
    );
  }
  return placeCaption(size, panel, input.place ?? 'center', taken);
}
