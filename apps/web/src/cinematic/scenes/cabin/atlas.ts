/**
 * The cabin's one texture: a 1024 px atlas painted in code (512 on the low tier). Seat cloth with
 * seams and a headrest cover, the seat's plastic back with tray and pocket, carpet, curtain folds,
 * bin doors, the service unit over each row, signs and the cards in the seat pocket. Every
 * picture is invented: no airline, no maker, no real product. The cell table is pure data (uv
 * rectangles for the mesher); painting needs a DOM.
 */
import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { type Art2dKey, loadArt2d } from '../../../art2d';
import { iconImage, type IconPaint, loadIconImage } from '../../../ui/iconCanvas';
import type { IconName } from '../../../ui/icons';
import { CABIN_SIGN_ICONS } from '../../../ui/iconSlots';
import { createRng } from '../../../util/random';
import type { UvRect } from './mesher';

/** Atlas size in pixels the cells are laid out for. */
export const ATLAS_PX = 1024;

/** Cells: x, y, width, height in pixels from the top left. */
export const ATLAS_CELLS = {
  white: [4, 4, 24, 24],
  seatFront: [36, 4, 200, 328],
  seatRear: [244, 4, 200, 328],
  seatPan: [452, 4, 200, 200],
  carpet: [660, 4, 360, 360],
  pocket: [452, 212, 200, 120],
  curtain: [4, 340, 248, 300],
  bin: [260, 340, 392, 140],
  psu: [260, 488, 392, 96],
  tray: [660, 372, 232, 168],
  card: [900, 372, 120, 168],
  magazine: [900, 548, 120, 168],
  exit: [660, 548, 232, 80],
  lavatory: [660, 636, 232, 80],
  belt: [260, 592, 392, 48],
  bulkhead: [4, 648, 500, 372],
  wall: [512, 724, 248, 296],
  aisle: [768, 724, 252, 296],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** Name of an atlas cell. */
export type AtlasCell = keyof typeof ATLAS_CELLS;

/** uv rectangle of a cell (v up), inset by a pixel against bleeding. */
export function cellUv(name: AtlasCell, inset = 1.5): UvRect {
  const [x, y, w, h] = ATLAS_CELLS[name];
  return [
    (x + inset) / ATLAS_PX,
    1 - (y + h - inset) / ATLAS_PX,
    (x + w - inset) / ATLAS_PX,
    1 - (y + inset) / ATLAS_PX,
  ];
}

/** Part of a cell: fractions from its left, bottom to its right, top. */
export function subUv(name: AtlasCell, u0: number, v0: number, u1: number, v1: number): UvRect {
  const r = cellUv(name);
  const w = r[2] - r[0];
  const h = r[3] - r[1];
  return [r[0] + w * u0, r[1] + h * v0, r[0] + w * u1, r[1] + h * v1];
}

type G = CanvasRenderingContext2D;

/** The painted tops of the seat-pocket print (ORDERS-b4.md `b4-cb-pocket`), twice their cells. */
export const POCKET_ART = {
  card: 'cabin-pocket-card',
  magazine: 'cabin-pocket-magazine',
} as const satisfies Record<'card' | 'magazine', Art2dKey>;

/**
 * Empty title bands of the painted pocket print, as fractions of the height from the top: the
 * red header of the card ("SAFETY") and the magazine's band ("ISLAND").
 */
export const POCKET_BANDS = { card: 0.238, magazine: 0.256 } as const;

/** Glyph colour on the lit EXIT and WC fields: the white of their words. */
export const SIGN_GLYPH: IconPaint = { colour: '#f4fff6' };
/** Glyph colour on the belt strip over each row: its warm light. */
export const BELT_GLYPH: IconPaint = { colour: '#ffd9a0' };

/** Every sign glyph with the colour it is drawn in. */
export const SIGN_GLYPHS: readonly (readonly [IconName, IconPaint])[] = [
  [CABIN_SIGN_ICONS.exitRun, SIGN_GLYPH],
  [CABIN_SIGN_ICONS.exitDoor, SIGN_GLYPH],
  [CABIN_SIGN_ICONS.lavatory, SIGN_GLYPH],
  [CABIN_SIGN_ICONS.fastenBelt, BELT_GLYPH],
  [CABIN_SIGN_ICONS.noSmoking, BELT_GLYPH],
];

/** The loaded pocket pictures; the sign glyphs come from iconImage once decoded. */
interface CabinPrint {
  card?: CanvasImageSource | null;
  magazine?: CanvasImageSource | null;
}

function roundRect(g: G, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Fine cloth weave over a rectangle. */
function weave(g: G, x: number, y: number, w: number, h: number, seed: string, alpha = 1): void {
  const rng = createRng(seed);
  for (let j = 0; j < h; j += 3) {
    for (let i = (j / 3) % 2 ? 0 : 3; i < w; i += 6) {
      g.fillStyle = `rgba(170, 190, 230, ${(rng.range(0.03, 0.1) * alpha).toFixed(3)})`;
      g.fillRect(x + i, y + j, 3, 2);
    }
  }
  for (let i = 0; i < (w * h) / 40; i += 1) {
    g.fillStyle = `rgba(8, 12, 24, ${(rng.range(0.05, 0.16) * alpha).toFixed(3)})`;
    g.fillRect(x + rng.range(0, w), y + rng.range(0, h), 2, 1);
  }
}

/** Soft dark line with a light edge: a seam or a panel gap. */
function seam(g: G, x0: number, y0: number, x1: number, y1: number, width = 2): void {
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
  g.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x0 + 1.5, y0 + 1.5);
  g.lineTo(x1 + 1.5, y1 + 1.5);
  g.stroke();
}

/** Shade a rectangle towards its edges, as a cushion. */
function cushion(g: G, x: number, y: number, w: number, h: number, strength = 0.35): void {
  const lr = g.createLinearGradient(x, 0, x + w, 0);
  lr.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
  lr.addColorStop(0.16, 'rgba(0, 0, 0, 0)');
  lr.addColorStop(0.84, 'rgba(0, 0, 0, 0)');
  lr.addColorStop(1, `rgba(0, 0, 0, ${strength})`);
  g.fillStyle = lr;
  g.fillRect(x, y, w, h);
  const tb = g.createLinearGradient(0, y, 0, y + h);
  tb.addColorStop(0, `rgba(255, 255, 255, ${strength * 0.25})`);
  tb.addColorStop(0.2, 'rgba(0, 0, 0, 0)');
  tb.addColorStop(0.8, 'rgba(0, 0, 0, 0)');
  tb.addColorStop(1, `rgba(0, 0, 0, ${strength})`);
  g.fillStyle = tb;
  g.fillRect(x, y, w, h);
}

const NAVY = '#2a3757';
const NAVY_DARK = '#1d2740';
const ORANGE = '#f7931a';

function paintSeatFront(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle = NAVY;
  g.fillRect(x, y, w, h);
  weave(g, x, y, w, h, 'intro:cabin:seat-front');
  // Headrest: darker leather-like block with a pale cloth cover over its top.
  const head = h * 0.27;
  g.fillStyle = NAVY_DARK;
  roundRect(g, x + w * 0.1, y + 6, w * 0.8, head, 14);
  g.fill();
  cushion(g, x + w * 0.1, y + 6, w * 0.8, head, 0.4);
  g.fillStyle = '#d9d6cf';
  roundRect(g, x + w * 0.16, y + 2, w * 0.68, head * 0.62, 8);
  g.fill();
  g.fillStyle = 'rgba(0, 0, 0, 0.08)';
  for (let i = 0; i < 5; i += 1) g.fillRect(x + w * 0.16, y + 8 + i * 9, w * 0.68, 1);
  g.fillStyle = ORANGE;
  g.fillRect(x + w * 0.16, y + 2 + head * 0.62 - 7, w * 0.68, 3);
  // Back cushion: two vertical seams, a lumbar seam, one orange thread.
  const top = y + head + 12;
  cushion(g, x, top, w, h - head - 12, 0.4);
  seam(g, x + w * 0.2, top + 6, x + w * 0.17, y + h - 8);
  seam(g, x + w * 0.8, top + 6, x + w * 0.83, y + h - 8);
  seam(g, x + w * 0.2, top + (h - head) * 0.42, x + w * 0.8, top + (h - head) * 0.42);
  g.fillStyle = 'rgba(247, 147, 26, 0.75)';
  g.fillRect(x + w * 0.2, top + (h - head) * 0.42 + 5, w * 0.6, 2);
  g.fillStyle = 'rgba(0, 0, 0, 0.3)';
  g.fillRect(x, top - 8, w, 8);
}

function paintSeatRear(g: G, x: number, y: number, w: number, h: number): void {
  const shell = g.createLinearGradient(0, y, 0, y + h);
  shell.addColorStop(0, '#a9abae');
  shell.addColorStop(1, '#7f8286');
  g.fillStyle = shell;
  g.fillRect(x, y, w, h);
  const rng = createRng('intro:cabin:seat-rear');
  for (let i = 0; i < 700; i += 1) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.06)';
    g.fillRect(x + rng.range(0, w), y + rng.range(0, h), 2, 2);
  }
  // Coat hook and the recess the stowed tray sits in, with its latch.
  g.fillStyle = 'rgba(0, 0, 0, 0.28)';
  roundRect(g, x + w * 0.07, y + h * 0.2, w * 0.86, h * 0.36, 10);
  g.fill();
  g.fillStyle = '#b4b6b9';
  roundRect(g, x + w * 0.09, y + h * 0.21, w * 0.82, h * 0.335, 8);
  g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = '#3c3f44';
  roundRect(g, x + w * 0.44, y + h * 0.165, w * 0.12, h * 0.05, 4);
  g.fill();
  g.fillStyle = '#5a5d62';
  g.beginPath();
  g.arc(x + w * 0.88, y + h * 0.12, 5, 0, Math.PI * 2);
  g.fill();
  // Lower shell: dark kick area.
  const low = g.createLinearGradient(0, y + h * 0.8, 0, y + h);
  low.addColorStop(0, 'rgba(0, 0, 0, 0)');
  low.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
  g.fillStyle = low;
  g.fillRect(x, y + h * 0.8, w, h * 0.2);
  g.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  g.lineWidth = 3;
  g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
}

function paintSeatPan(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle = NAVY;
  g.fillRect(x, y, w, h);
  weave(g, x, y, w, h, 'intro:cabin:seat-pan');
  cushion(g, x, y, w, h, 0.45);
  seam(g, x + w * 0.18, y + 8, x + w * 0.18, y + h - 8);
  seam(g, x + w * 0.82, y + 8, x + w * 0.82, y + h - 8);
  seam(g, x + w * 0.18, y + h * 0.55, x + w * 0.82, y + h * 0.55);
}

function paintCarpet(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#39404d';
  g.fillRect(x, y, w, h);
  const rng = createRng('intro:cabin:carpet');
  for (let i = 0; i < 5200; i += 1) {
    const light = rng.chance(0.5);
    g.fillStyle = light ? 'rgba(170, 182, 205, 0.2)' : 'rgba(8, 10, 18, 0.3)';
    g.fillRect(x + rng.range(0, w - 2), y + rng.range(0, h - 2), 2, 2);
  }
  // A woven diamond now and then, with an orange dot: tiles without a visible grid.
  g.strokeStyle = 'rgba(120, 135, 165, 0.28)';
  g.lineWidth = 1.5;
  for (let j = 0; j < 4; j += 1) {
    for (let i = 0; i < 4; i += 1) {
      const cx = x + (i + 0.5 + (j % 2) * 0.5) * (w / 4);
      const cy = y + (j + 0.5) * (h / 4);
      if (cx > x + w - 20) continue;
      g.beginPath();
      g.moveTo(cx, cy - 12);
      g.lineTo(cx + 12, cy);
      g.lineTo(cx, cy + 12);
      g.lineTo(cx - 12, cy);
      g.closePath();
      g.stroke();
      g.fillStyle = 'rgba(247, 147, 26, 0.5)';
      g.fillRect(cx - 1.5, cy - 1.5, 3, 3);
    }
  }
}

function paintAisle(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#4d5462';
  g.fillRect(x, y, w, h);
  const rng = createRng('intro:cabin:aisle');
  for (let i = 0; i < 3600; i += 1) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(190, 200, 220, 0.16)' : 'rgba(10, 12, 20, 0.25)';
    g.fillRect(x + rng.range(0, w - 2), y + rng.range(0, h - 2), 2, 2);
  }
  // Worn middle and darker edges.
  const worn = g.createLinearGradient(x, 0, x + w, 0);
  worn.addColorStop(0, 'rgba(0, 0, 0, 0.35)');
  worn.addColorStop(0.2, 'rgba(0, 0, 0, 0)');
  worn.addColorStop(0.5, 'rgba(255, 255, 255, 0.05)');
  worn.addColorStop(0.8, 'rgba(0, 0, 0, 0)');
  worn.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
  g.fillStyle = worn;
  g.fillRect(x, y, w, h);
}

function paintPocket(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#23262c';
  g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(160, 170, 190, 0.22)';
  g.lineWidth = 1;
  for (let i = -h; i < w; i += 9) {
    g.beginPath();
    g.moveTo(x + i, y + h);
    g.lineTo(x + i + h, y);
    g.moveTo(x + i, y);
    g.lineTo(x + i + h, y + h);
    g.stroke();
  }
  g.fillStyle = '#15171b';
  g.fillRect(x, y, w, 9);
  g.fillStyle = 'rgba(255, 255, 255, 0.1)';
  g.fillRect(x, y + 9, w, 1.5);
  cushion(g, x, y, w, h, 0.4);
}

function paintCurtain(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#27324a';
  g.fillRect(x, y, w, h);
  weave(g, x, y, w, h, 'intro:cabin:curtain', 0.6);
  for (let i = 0; i < 8; i += 1) {
    const fx = x + (i / 8) * w;
    const fold = g.createLinearGradient(fx, 0, fx + w / 8, 0);
    fold.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
    fold.addColorStop(0.45, 'rgba(255, 255, 255, 0.1)');
    fold.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
    g.fillStyle = fold;
    g.fillRect(fx, y, w / 8 + 1, h);
  }
  g.fillStyle = 'rgba(247, 147, 26, 0.7)';
  g.fillRect(x, y + h * 0.9, w, 3);
  const top = g.createLinearGradient(0, y, 0, y + 30);
  top.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
  top.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = top;
  g.fillRect(x, y, w, 30);
}

function paintBin(g: G, x: number, y: number, w: number, h: number): void {
  const door = g.createLinearGradient(0, y, 0, y + h);
  door.addColorStop(0, '#ecebe6');
  door.addColorStop(0.6, '#e2e0da');
  door.addColorStop(1, '#c9c6bf');
  g.fillStyle = door;
  g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(40, 40, 45, 0.5)';
  g.lineWidth = 3;
  g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  g.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  g.lineWidth = 1;
  g.strokeRect(x + 4, y + 4, w - 8, h - 8);
  // Latch handle at the lower edge.
  g.fillStyle = '#8b8e93';
  roundRect(g, x + w * 0.42, y + h * 0.74, w * 0.16, h * 0.14, 6);
  g.fill();
  g.fillStyle = '#4a4d52';
  roundRect(g, x + w * 0.44, y + h * 0.79, w * 0.12, h * 0.06, 3);
  g.fill();
}

function paintPsu(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#d5d2cb';
  g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(40, 40, 45, 0.4)';
  g.lineWidth = 2;
  g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  // Three air vents, three reading lights, the call button.
  for (let i = 0; i < 3; i += 1) {
    const cx = x + w * (0.12 + i * 0.11);
    g.fillStyle = '#74777c';
    g.beginPath();
    g.arc(cx, y + h * 0.5, h * 0.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2c2e33';
    g.beginPath();
    g.arc(cx, y + h * 0.5, h * 0.1, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 3; i += 1) {
    const cx = x + w * (0.5 + i * 0.11);
    g.fillStyle = '#9a9da2';
    g.beginPath();
    g.arc(cx, y + h * 0.5, h * 0.19, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff1cf';
    g.beginPath();
    g.arc(cx, y + h * 0.5, h * 0.12, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#5b5e63';
  roundRect(g, x + w * 0.84, y + h * 0.3, w * 0.1, h * 0.4, 5);
  g.fill();
  g.fillStyle = ORANGE;
  g.beginPath();
  g.arc(x + w * 0.89, y + h * 0.5, h * 0.09, 0, Math.PI * 2);
  g.fill();
}

/** The lit strip over each row: fasten-belt and no-smoking pictograms, invented drawing. */
function paintBelt(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#16181c';
  g.fillRect(x, y, w, h);
  const cy = y + h / 2;
  const belt = iconImage(CABIN_SIGN_ICONS.fastenBelt, BELT_GLYPH);
  const smoke = iconImage(CABIN_SIGN_ICONS.noSmoking, BELT_GLYPH);
  if (belt && smoke) {
    // Phosphor duotone, one family with the EXIT and WC signs.
    const size = h * 0.8;
    g.drawImage(belt, x + w * 0.3 - size / 2, cy - size / 2, size, size);
    g.drawImage(smoke, x + w * 0.7 - size / 2, cy - size / 2, size, size);
    return;
  }
  g.strokeStyle = '#ffd9a0';
  g.fillStyle = '#ffd9a0';
  g.lineWidth = 3;
  // Belt: two straps and a buckle.
  const bx = x + w * 0.3;
  g.beginPath();
  g.moveTo(bx - 34, cy);
  g.lineTo(bx - 10, cy);
  g.moveTo(bx + 12, cy);
  g.lineTo(bx + 34, cy);
  g.stroke();
  g.fillRect(bx - 10, cy - 8, 22, 16);
  g.fillStyle = '#16181c';
  g.fillRect(bx - 4, cy - 3, 10, 6);
  // No smoking: a struck-out cigarette.
  const sx = x + w * 0.7;
  g.strokeStyle = '#ffd9a0';
  g.beginPath();
  g.arc(sx, cy, 15, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#ffd9a0';
  g.fillRect(sx - 9, cy - 2, 18, 4);
  g.beginPath();
  g.moveTo(sx - 11, cy + 11);
  g.lineTo(sx + 11, cy - 11);
  g.stroke();
}

/**
 * Cup recess in the tray picture: centre as fractions of its width (from the left) and depth
 * (from the edge at the seat in front), radius as a fraction of the depth.
 */
export const CUP_RECESS = { u: 0.8, v: 0.3, radius: 0.15 } as const;

function paintTray(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#b9bbbd';
  g.fillRect(x, y, w, h);
  const rng = createRng('intro:cabin:tray');
  for (let i = 0; i < 500; i += 1) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.05)';
    g.fillRect(x + rng.range(0, w), y + rng.range(0, h), 2, 2);
  }
  g.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  g.lineWidth = 3;
  roundRect(g, x + 5, y + 5, w - 10, h - 10, 10);
  g.stroke();
  g.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  g.lineWidth = 1.2;
  roundRect(g, x + 8, y + 8, w - 16, h - 16, 8);
  g.stroke();
  // Cup recess towards the seat in front.
  g.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(x + w * CUP_RECESS.u, y + h * CUP_RECESS.v, h * CUP_RECESS.radius, 0, Math.PI * 2);
  g.stroke();
}

/** Safety card as it peeks from the pocket: invented pictograms, no airline, no aircraft type. */
function paintCard(g: G, x: number, y: number, w: number, h: number,
  image: CanvasImageSource | null = null): void {
  if (image) {
    // The painted card: its empty red header takes the word.
    g.drawImage(image, x, y, w, h);
    bandWord(g, 'SAFETY', x, y, w, h, POCKET_BANDS.card, '#f3efe4', 700);
    return;
  }
  g.fillStyle = '#f3efe4';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#c8362c';
  g.fillRect(x, y, w, h * 0.16);
  g.fillStyle = '#f3efe4';
  g.font = `700 ${Math.round(h * 0.09)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SAFETY', x + w / 2, y + h * 0.085);
  g.strokeStyle = '#2b2b2b';
  g.lineWidth = 2;
  for (let i = 0; i < 2; i += 1) {
    const bx = x + w * (0.12 + i * 0.44);
    g.strokeRect(bx, y + h * 0.24, w * 0.32, h * 0.3);
    g.beginPath();
    g.arc(bx + w * 0.16, y + h * 0.34, w * 0.06, 0, Math.PI * 2);
    g.moveTo(bx + w * 0.16, y + h * 0.38);
    g.lineTo(bx + w * 0.16, y + h * 0.5);
    g.stroke();
  }
  g.fillStyle = ORANGE;
  g.fillRect(x + w * 0.12, y + h * 0.6, w * 0.76, h * 0.05);
  g.fillStyle = '#9b988f';
  for (let i = 0; i < 3; i += 1) g.fillRect(x + w * 0.12, y + h * (0.7 + i * 0.07), w * 0.6, 3);
}

/** A word centred in the empty title band at the top of a painted pocket print. */
function bandWord(g: G, word: string, x: number, y: number, w: number, h: number, band: number,
  ink: string, weight: number): void {
  g.fillStyle = ink;
  g.font = `${weight} ${Math.round(h * band * 0.48)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(word, x + w / 2, y + (h * band) / 2, w * 0.86);
}

/** In-flight magazine cover: an invented island in flat colours, no title of a real one. */
function paintMagazine(g: G, x: number, y: number, w: number, h: number,
  image: CanvasImageSource | null = null): void {
  if (image) {
    // The painted cover: an invented coast under an empty title band.
    g.drawImage(image, x, y, w, h);
    bandWord(g, 'ISLAND', x, y, w, h, POCKET_BANDS.magazine, '#1b1b1b', 800);
    return;
  }
  const sky = g.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#f3b25a');
  sky.addColorStop(0.55, '#f6dcb0');
  sky.addColorStop(0.56, '#2e7fa6');
  sky.addColorStop(1, '#1d5b82');
  g.fillStyle = sky;
  g.fillRect(x, y, w, h);
  g.fillStyle = '#3f7d5a';
  g.beginPath();
  g.moveTo(x + w * 0.1, y + h * 0.56);
  g.lineTo(x + w * 0.38, y + h * 0.3);
  g.lineTo(x + w * 0.55, y + h * 0.42);
  g.lineTo(x + w * 0.7, y + h * 0.34);
  g.lineTo(x + w * 0.95, y + h * 0.56);
  g.closePath();
  g.fill();
  g.fillStyle = '#1b1b1b';
  g.font = `800 ${Math.round(h * 0.11)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('ISLAND', x + w / 2, y + h * 0.1);
}

/**
 * A lit sign face: dark plate, coloured field and its word. The glyphs (all decoded, or none)
 * sit left of the word in the word's white.
 */
function paintSign(g: G, x: number, y: number, w: number, h: number, text: string,
  ink: string, glyphs: readonly (HTMLImageElement | null)[] = []): void {
  g.fillStyle = '#0f1512';
  g.fillRect(x, y, w, h);
  g.fillStyle = ink;
  roundRect(g, x + 5, y + 5, w - 10, h - 10, 6);
  g.fill();
  g.fillStyle = '#f4fff6';
  g.font = `800 ${Math.round(h * 0.5)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const drawn = glyphs.filter((item): item is HTMLImageElement => item !== null);
  if (drawn.length === 0 || drawn.length < glyphs.length) {
    g.fillText(text, x + w / 2, y + h * 0.54, w - 24);
    return;
  }
  const size = h * 0.62;
  let left = x + 12;
  for (const image of drawn) {
    g.drawImage(image, left, y + (h - size) / 2, size, size);
    left += size * 0.94;
  }
  left += 6;
  const room = x + w - 12 - left;
  g.fillText(text, left + room / 2, y + h * 0.54, room);
}

function paintBulkhead(g: G, x: number, y: number, w: number, h: number): void {
  const wall = g.createLinearGradient(0, y, 0, y + h);
  wall.addColorStop(0, '#d9d5cc');
  wall.addColorStop(0.75, '#cfcac0');
  wall.addColorStop(1, '#a7a299');
  g.fillStyle = wall;
  g.fillRect(x, y, w, h);
  const rng = createRng('intro:cabin:bulkhead');
  for (let i = 0; i < 1800; i += 1) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)';
    g.fillRect(x + rng.range(0, w), y + rng.range(0, h), 2, 2);
  }
  seam(g, x + w * 0.5, y, x + w * 0.5, y + h, 2);
  // Literature pocket with two leaflets.
  g.fillStyle = '#8b8e93';
  roundRect(g, x + w * 0.58, y + h * 0.42, w * 0.3, h * 0.2, 6);
  g.fill();
  g.fillStyle = '#f3efe4';
  g.fillRect(x + w * 0.61, y + h * 0.38, w * 0.1, h * 0.1);
  g.fillStyle = ORANGE;
  g.fillRect(x + w * 0.74, y + h * 0.37, w * 0.1, h * 0.11);
  g.fillStyle = '#6f7277';
  roundRect(g, x + w * 0.58, y + h * 0.47, w * 0.3, h * 0.15, 6);
  g.fill();
  // Kick strip.
  g.fillStyle = '#6b6e73';
  g.fillRect(x, y + h * 0.9, w, h * 0.1);
  g.fillStyle = 'rgba(255, 255, 255, 0.2)';
  g.fillRect(x, y + h * 0.9, w, 2);
}

function paintWall(g: G, x: number, y: number, w: number, h: number): void {
  const wall = g.createLinearGradient(0, y, 0, y + h);
  wall.addColorStop(0, '#e9e6df');
  wall.addColorStop(1, '#dcd8d0');
  g.fillStyle = wall;
  g.fillRect(x, y, w, h);
  const rng = createRng('intro:cabin:wall');
  for (let i = 0; i < 1500; i += 1) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(255, 255, 255, 0.06)' : 'rgba(60, 50, 40, 0.035)';
    g.fillRect(x + rng.range(0, w), y + rng.range(0, h), 2, 2);
  }
  // Panel joint at both ends of the pitch.
  g.fillStyle = 'rgba(40, 36, 30, 0.3)';
  g.fillRect(x, y, 2.5, h);
  g.fillStyle = 'rgba(255, 255, 255, 0.4)';
  g.fillRect(x + 2.5, y, 1.5, h);
  g.fillStyle = 'rgba(40, 36, 30, 0.18)';
  g.fillRect(x + w - 2, y, 2, h);
}

/** Draw every cell of the atlas into g (in ATLAS_PX units), with the print it has. */
function drawAtlas(g: G, print: CabinPrint): void {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, ATLAS_PX, ATLAS_PX);
  const cell = (name: AtlasCell, paint: (x: number, y: number, w: number, h: number) => void) => {
    const [x, y, w, h] = ATLAS_CELLS[name];
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    paint(x, y, w, h);
    g.restore();
  };
  cell('seatFront', (x, y, w, h) => paintSeatFront(g, x, y, w, h));
  cell('seatRear', (x, y, w, h) => paintSeatRear(g, x, y, w, h));
  cell('seatPan', (x, y, w, h) => paintSeatPan(g, x, y, w, h));
  cell('carpet', (x, y, w, h) => paintCarpet(g, x, y, w, h));
  cell('aisle', (x, y, w, h) => paintAisle(g, x, y, w, h));
  cell('pocket', (x, y, w, h) => paintPocket(g, x, y, w, h));
  cell('curtain', (x, y, w, h) => paintCurtain(g, x, y, w, h));
  cell('bin', (x, y, w, h) => paintBin(g, x, y, w, h));
  cell('psu', (x, y, w, h) => paintPsu(g, x, y, w, h));
  cell('belt', (x, y, w, h) => paintBelt(g, x, y, w, h));
  cell('tray', (x, y, w, h) => paintTray(g, x, y, w, h));
  cell('card', (x, y, w, h) => paintCard(g, x, y, w, h, print.card ?? null));
  cell('magazine', (x, y, w, h) => paintMagazine(g, x, y, w, h, print.magazine ?? null));
  cell('exit', (x, y, w, h) => paintSign(g, x, y, w, h, 'EXIT', '#1f8a4c', [
    iconImage(CABIN_SIGN_ICONS.exitRun, SIGN_GLYPH),
    iconImage(CABIN_SIGN_ICONS.exitDoor, SIGN_GLYPH),
  ]));
  cell('lavatory', (x, y, w, h) => paintSign(g, x, y, w, h, 'WC', '#2f5f9a', [
    iconImage(CABIN_SIGN_ICONS.lavatory, SIGN_GLYPH),
  ]));
  cell('bulkhead', (x, y, w, h) => paintBulkhead(g, x, y, w, h));
  cell('wall', (x, y, w, h) => paintWall(g, x, y, w, h));
}

/**
 * Paint the atlas; undefined without a DOM (tests, server). `scale` 0.5 on the low tier. The
 * code drawing comes first; once the pocket pictures and the sign glyphs (Phosphor duotone)
 * are in, the atlas is painted again with them. What fails keeps its code drawing.
 */
export function paintAtlas(scale = 1): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(ATLAS_PX * scale);
  canvas.height = Math.round(ATLAS_PX * scale);
  const g = canvas.getContext('2d');
  if (!g) return undefined;
  g.scale(scale, scale);
  drawAtlas(g, {});
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.name = 'cabin-atlas';
  void Promise.all([
    loadArt2d(POCKET_ART.card),
    loadArt2d(POCKET_ART.magazine),
    ...SIGN_GLYPHS.map(([name, paint]) => loadIconImage(name, paint)),
  ]).then(([card, magazine, ...glyphs]) => {
    if (!card && !magazine && glyphs.every((item) => !item)) return;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    drawAtlas(g, { card, magazine });
    texture.needsUpdate = true;
  });
  return texture;
}
