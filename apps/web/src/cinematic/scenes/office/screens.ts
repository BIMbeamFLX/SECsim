/**
 * Canvas textures of the office: monitors, signs, plaque and poster, clock face, whiteboard,
 * carpet, ceiling tiles and the grey city behind the rain. Every word comes from
 * script/lines.ts. Browser only (needs a 2D canvas).
 */
import {
  CanvasTexture,
  type ColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { type Art2dKey, withArt2d } from '../../../art2d';
import { createRng, fbm2 } from '../../../util/random';
import { lineCredit, lineText, lineYields } from '../../script/text';
import { CALENDAR_TIMES } from './layout';

// Generic families only: no brand font is named (fonts README, INTRO.md section 6.5).
const FONT = 'system-ui, sans-serif';

/** A picture to paint under the words of a canvas, or null for the code drawing. */
export type Picture = CanvasImageSource | null;

/** The painted office pictures (ORDERS-b3.md E2), all grey: no orange in chapter 1. */
export const OFFICE_ART = {
  chrome: 'office-screens-chrome',
  sheet: 'office-screens-sheet',
  slides: 'office-screens-slides',
  it: 'office-screens-it',
  suspended: 'office-screens-suspended',
  plaque: 'office-pillar-plaque',
  poster: 'office-pillar-poster',
  whiteboard: 'office-whiteboard',
  city: 'office-city',
  banked: 'office-posters-banked',
  pillar: 'office-posters-pillar',
  idle: 'office-posters-idle',
  taped: 'office-notes-taped',
  laminated: 'office-notes-laminated',
  banner: 'office-banner',
} as const satisfies Record<string, Art2dKey>;

/**
 * The batch-4 office print (ORDERS-b4.md I1): the zine on the printer (orange, the one colour
 * of the act), the blank sign plates and the pizza box lid and top, all grey.
 */
export const OFFICE_PRINT_ART = {
  zine: 'office-zine-prop',
  kitchen: 'office-signs-kitchen',
  pillar: 'office-signs-pillar',
  switch: 'office-signs-switch',
  lid: 'office-pizza-lid',
  pizza: 'office-pizza-top',
} as const satisfies Record<string, Art2dKey>;

/**
 * The calm field of the painted sign plates (fractions of the plate): the words stay inside the
 * two screws, the glyph sits above them.
 */
export const PLATE_LAYOUT = {
  wordsW: 0.78,
  glyph: { y: 0.3, size: 0.3 },
  wordsTop: 0.56,
  wordsBottom: 0.86,
} as const;

/** Width over height of the office screens and their pictures (16:10). */
export const SCREEN_ASPECT = 1.6;

/**
 * The screen pictures' layout (1024x640 px, as fractions): title bar, the chrome's scroll bar,
 * the IT banner's frame, the slide's panel and the padlock of the suspended screen.
 */
export const SCREEN_LAYOUT = {
  titleY: 55.5 / 640,
  scrollX: 961 / 1024,
  banner: { x: 80 / 1024, y: 117 / 640, w: 880 / 1024, h: 94 / 640 },
  slide: { x: 231 / 1024, y: 117 / 640, w: 729 / 1024 },
  padlockBottom: 384 / 640,
} as const;

/**
 * Paint a texture's canvas again with its picture once that has loaded: `make` paints a fresh
 * canvas with the picture, which replaces the code drawing. Nothing happens when it fails.
 */
export function swapInPicture(
  key: Art2dKey,
  texture: CanvasTexture,
  make: (image: CanvasImageSource) => Paint,
  then?: () => void,
): void {
  void withArt2d(key, (_url, image) => {
    const canvas = texture.image as HTMLCanvasElement;
    const g = canvas.getContext('2d');
    if (!g) return;
    const fresh = make(image);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(fresh.canvas, 0, 0, canvas.width, canvas.height);
    texture.needsUpdate = true;
    then?.();
  });
}

/** A 2D canvas with its context. */
export interface Paint {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
}

/** New canvas of the given size. */
export function paint(width: number, height: number): Paint {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  return { canvas, g };
}

/** Texture of a canvas; colour data in sRGB unless told otherwise. */
export function toTexture(
  p: Paint,
  space: ColorSpace = SRGBColorSpace,
  repeat = false,
): CanvasTexture {
  const texture = new CanvasTexture(p.canvas);
  texture.colorSpace = space;
  texture.anisotropy = 4;
  if (repeat) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
  }
  return texture;
}

function text(g: CanvasRenderingContext2D, value: string, x: number, y: number, size: number,
  colour: string, weight = 400, align: CanvasTextAlign = 'left', maxWidth?: number): void {
  g.font = `${weight} ${size}px ${FONT}`;
  g.fillStyle = colour;
  g.textAlign = align;
  g.textBaseline = 'middle';
  if (maxWidth === undefined) g.fillText(value, x, y);
  else g.fillText(value, x, y, maxWidth);
}

function windowChrome(g: CanvasRenderingContext2D, w: number, h: number, title: string,
  image: Picture = null): void {
  if (image) {
    // The painted window: its title bar takes the title, its body stays empty for the content.
    g.drawImage(image, 0, 0, w, h);
    text(g, title, w * 0.055, h * SCREEN_LAYOUT.titleY, h * 0.042, '#26292c', 600);
    return;
  }
  g.fillStyle = '#e9ecef';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#5b6b7c';
  g.fillRect(0, 0, w, h * 0.09);
  text(g, title, w * 0.03, h * 0.045, h * 0.05, '#ffffff', 600);
  g.fillStyle = '#cfd5db';
  g.fillRect(0, h * 0.09, w * 0.16, h * 0.91);
  for (let i = 0; i < 7; i += 1) {
    g.fillStyle = '#aab3bc';
    g.fillRect(w * 0.02, h * (0.14 + i * 0.07), w * 0.11, h * 0.025);
  }
}

/** Split a sign text into its lines at sentence ends, colons and middle dots. */
export function signLines(text: string): string[] {
  return text
    .split(/(?<=[.:!?])\s+|\s+·\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/** Greedy word wrap of a sign text at `cols` characters per line. */
export function wrapSign(text: string, cols: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(' ')) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > cols && current) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines;
}

/** Titles of the invitation cards of mg1 in the order of the day on the calendar. */
const CARD_KEYS = [
  'mg1.card.2',
  'mg1.card.3',
  'mg1.card.4',
  'mg1.card.1',
  'mg1.card.6',
  'mg1.card.5',
  'mg1.card.7',
  'mg1.card.8',
] as const;

/** Player monitor: the calendar of meetings about meetings. */
export function calendarScreen(width = 640, height = 400, image: Picture = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  windowChrome(g, width, height, lineText('office.screen.calendar.title'), image);
  // On the painted window the rows fill its body left of the scroll bar, above the lower one.
  const x0 = width * (image ? 0.06 : 0.19);
  const rowW = width * (image ? SCREEN_LAYOUT.scrollX - 0.08 : 0.78);
  const rowH = height * (image ? 0.0875 : 0.1);
  const rows = CALENDAR_TIMES.map((time, i) => [time, lineText(CARD_KEYS[i])] as const);
  rows.forEach(([time, title], i) => {
    const y = height * 0.15 + i * rowH;
    g.fillStyle = i === 3 ? '#c9cfd6' : '#d9dee3';
    g.fillRect(x0, y, rowW, rowH * 0.84);
    g.fillStyle = '#6c7a89';
    g.fillRect(x0, y, width * 0.012, rowH * 0.84);
    text(g, time, x0 + width * 0.03, y + rowH * 0.42, rowH * 0.36, '#3b4652', 600);
    text(g, title, x0 + width * 0.15, y + rowH * 0.42, rowH * 0.38, '#1f2a35');
  });
  return p;
}

/** Player monitor in s09: the auto reply. */
export function autoReplyScreen(width = 640, height = 400, image: Picture = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  windowChrome(g, width, height, lineText('office.screen.mail.title'), image);
  g.fillStyle = '#ffffff';
  g.fillRect(width * 0.24, height * 0.24, width * 0.66, height * 0.56);
  g.strokeStyle = '#8795a3';
  g.lineWidth = 3;
  g.strokeRect(width * 0.24, height * 0.24, width * 0.66, height * 0.56);
  signLines(lineText('office.s09.screen')).forEach((line, i) => {
    text(g, line, width * 0.57, height * (0.36 + i * 0.13), height * (i === 0 ? 0.055 : 0.075),
      i === 0 ? '#5b6b7c' : '#1f2a35', i === 0 ? 400 : 700, 'center');
  });
  return p;
}

/** Colleague monitors: spreadsheets of the Q3 synergy deck, or slides. */
export function workScreen(
  kind: 'sheet' | 'slides',
  seed: string,
  width = 512,
  height = 320,
  image: Picture = null,
): Paint {
  const p = paint(width, height);
  const { g } = p;
  const rng = createRng(seed);
  const deck = lineText('office.screen.deck.title');
  const title = kind === 'sheet' ? lineText('office.screen.sheet.title') : deck;
  windowChrome(g, width, height, title, image);
  if (image) {
    // The painted sheet carries its grid and grey bars; the painted slide its bar chart, with
    // the deck's title and sub line set over the panel's empty top.
    if (kind === 'slides') {
      const { slide } = SCREEN_LAYOUT;
      const cx = width * (slide.x + slide.w / 2);
      text(g, deck, cx, height * (slide.y + 0.065), height * 0.06, '#22303c', 700, 'center');
      text(g, lineText('office.screen.deck.sub'), cx, height * (slide.y + 0.13), height * 0.04,
        '#5b6b7c', 400, 'center');
    }
    return p;
  }
  const x0 = width * 0.18;
  if (kind === 'sheet') {
    const cols = 6;
    const rows = 11;
    const cw = (width * 0.8) / cols;
    const rh = (height * 0.86) / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = x0 + c * cw;
        const y = height * 0.11 + r * rh;
        g.fillStyle = r === 0 ? '#c3cbd3' : '#fafbfc';
        g.fillRect(x + 1, y + 1, cw - 2, rh - 2);
        const value = r === 0 ? `Q${c % 4 + 1}` : `${(rng.range(-9, 99)).toFixed(1)}%`;
        text(g, value, x + cw - 6, y + rh / 2, rh * 0.5, '#33404c', r === 0 ? 700 : 400, 'right');
      }
    }
  } else {
    g.fillStyle = '#fafbfc';
    g.fillRect(x0, height * 0.14, width * 0.78, height * 0.8);
    const cx = x0 + width * 0.39;
    text(g, deck, cx, height * 0.24, height * 0.07, '#22303c', 700, 'center');
    const bars = 5;
    for (let i = 0; i < bars; i += 1) {
      const h = height * rng.range(0.25, 0.27);
      g.fillStyle = '#7d8b99';
      g.fillRect(x0 + width * (0.08 + i * 0.13), height * 0.86 - h, width * 0.08, h);
    }
    text(g, lineText('office.screen.deck.sub'), x0 + width * 0.39, height * 0.36, height * 0.045,
      '#5b6b7c', 400, 'center');
  }
  return p;
}

/** Wall clock face; hands are separate meshes. */
export function clockFace(size = 256, image: Picture = null): Paint {
  const p = paint(size, size);
  const { g } = p;
  const c = size / 2;
  g.fillStyle = '#f4f4f2';
  g.beginPath();
  g.arc(c, c, c, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#2b2b2b';
  g.lineWidth = size * 0.045;
  g.beginPath();
  g.arc(c, c, c * 0.95, 0, Math.PI * 2);
  g.stroke();
  if (image) {
    // Centre the bare dial inside its painted metal bezel. The rim is inset in the art.
    g.drawImage(image, -size * 0.05, -size * 0.05, size * 1.1, size * 1.1);
  }
  g.fillStyle = '#242322';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold ' + size * 0.093 + 'px ' + FONT;
  for (const n of [3, 6, 9, 12]) {
    const angle = n * Math.PI / 6;
    g.fillText(String(n), c + Math.sin(angle) * c * 0.59, c - Math.cos(angle) * c * 0.59);
  }
  // Stamped branch number between the pin and six o'clock.
  g.font = 'bold ' + size * 0.053 + 'px monospace';
  g.fillText('384', c, c * 1.29);
  g.lineWidth = size * 0.005;
  g.strokeRect(c * 0.85, c * 1.20, c * 0.30, c * 0.165);
  for (let i = 0; i < 60; i += 1) {
    const a = (i / 60) * Math.PI * 2;
    const long = i % 5 === 0;
    const r0 = c * (long ? 0.72 : 0.8);
    g.lineWidth = size * (long ? 0.025 : 0.008);
    g.beginPath();
    g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0);
    g.lineTo(c + Math.sin(a) * c * 0.86, c - Math.cos(a) * c * 0.86);
    g.stroke();
  }
  return p;
}

/** Simple printed sign: dark text on a pale plate. */
export function sign(lines: readonly string[], width = 512, height = 256, plate = '#e6e6e2',
  ink = '#2a2a2a'): Paint {
  const p = paint(width, height);
  const { g } = p;
  g.fillStyle = plate;
  g.fillRect(0, 0, width, height);
  g.strokeStyle = ink;
  g.lineWidth = height * 0.03;
  g.strokeRect(height * 0.05, height * 0.05, width - height * 0.1, height * 0.9);
  const size = (height * 0.7) / Math.max(lines.length, 1);
  lines.forEach((line, i) => {
    const y = height * 0.5 + (i - (lines.length - 1) / 2) * size * 1.15;
    text(g, line, width / 2, y, size * 0.75, ink, i === 0 ? 700 : 500, 'center');
  });
  return p;
}

/**
 * A printed sign on its painted grey plate (`b4-of-signs`): the words between the screws, and
 * an optional glyph (the kitchen's coffee cup) above them. The plate fills the canvas, which has
 * the picture's aspect.
 */
export function plateSign(lines: readonly string[], width: number, height: number,
  image: CanvasImageSource, ink = '#2a2e33', glyph: CanvasImageSource | null = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  g.drawImage(image, 0, 0, width, height);
  const L = PLATE_LAYOUT;
  if (glyph) {
    const size = height * L.glyph.size;
    g.drawImage(glyph, (width - size) / 2, height * L.glyph.y - size / 2, size, size);
  }
  const top = glyph ? L.wordsTop : 0.5 - (L.wordsBottom - L.wordsTop);
  const bottom = glyph ? L.wordsBottom : 0.5 + (L.wordsBottom - L.wordsTop);
  const step = (height * (bottom - top)) / Math.max(lines.length, 1);
  const size = Math.min(step * 0.62, height * 0.2);
  lines.forEach((line, i) => {
    const y = height * top + step * (i + 0.5);
    text(g, line, width / 2, y, size, ink, i === 0 ? 700 : 500, 'center', width * L.wordsW);
  });
  return p;
}

/** Whiteboard with a growth chart; the arrow goes sideways. progress 0 to 1 draws it. */
export function drawWhiteboard(p: Paint, progress: number, base: Picture = null): void {
  const { g, canvas } = p;
  const w = canvas.width;
  const h = canvas.height;
  // The painted board (ghost smudges, old grid, magnets) or plain white under the chart.
  if (base) {
    g.drawImage(base, 0, 0, w, h);
  } else {
    g.fillStyle = '#f7f8f8';
    g.fillRect(0, 0, w, h);
  }
  g.strokeStyle = '#2c3440';
  g.lineWidth = w * 0.008;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(w * 0.12, h * 0.12);
  g.lineTo(w * 0.12, h * 0.85);
  g.lineTo(w * 0.9, h * 0.85);
  g.stroke();
  text(g, lineText('office.s05.board'), w * 0.14, h * 0.07, h * 0.065, '#2c3440', 700);
  const labels = lineText('office.s05.board.axis').split(' ');
  labels.forEach((label, i) => {
    const x = w * (0.2 + (0.62 * i) / Math.max(labels.length - 1, 1));
    text(g, label, x, h * 0.92, h * 0.05, '#2c3440', 500, 'center');
  });
  // The line climbs a little, then decides to go sideways.
  const path: [number, number][] = [
    [0.14, 0.75],
    [0.3, 0.62],
    [0.42, 0.58],
    [0.6, 0.58],
    [0.78, 0.585],
    [0.86, 0.58],
  ];
  const total = path.length - 1;
  const upto = progress * total;
  g.strokeStyle = '#b03030';
  g.lineWidth = w * 0.012;
  g.beginPath();
  g.moveTo(w * path[0][0], h * path[0][1]);
  let end = path[0];
  for (let i = 1; i <= total; i += 1) {
    const k = Math.min(1, Math.max(0, upto - (i - 1)));
    if (k <= 0) break;
    const a = path[i - 1];
    const b = path[i];
    end = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    g.lineTo(w * end[0], h * end[1]);
  }
  g.stroke();
  if (progress > 0.97) {
    g.fillStyle = '#b03030';
    g.beginPath();
    g.moveTo(w * (end[0] + 0.05), h * end[1]);
    g.lineTo(w * end[0], h * (end[1] - 0.04));
    g.lineTo(w * end[0], h * (end[1] + 0.04));
    g.closePath();
    g.fill();
    text(g, lineText('office.s05.board.note'), w * 0.62, h * 0.47, h * 0.06, '#2c3440', 500,
      'center');
  }
}

/**
 * Office carpet tiles, 0.5 m, laid quarter-turned like real ones: the pile streaks run across
 * in one tile and along in the next, so the floor reads as tiles in the grey wash. Repeats
 * every 1 m.
 */
export function carpet(size = 512): Paint {
  const p = paint(size, size);
  const { g } = p;
  const image = g.createImageData(size, size);
  const half = size / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const n = fbm2(x / 6, y / 6, { octaves: 3, seed: 11 });
      const fleck = fbm2(x * 1.7, y * 1.7, { octaves: 1, seed: 5 });
      const turned = (Math.floor(x / half) + Math.floor(y / half)) % 2 === 1;
      const streak = turned
        ? fbm2(x / 1.4, y / 14, { octaves: 1, seed: 21 })
        : fbm2(x / 14, y / 1.4, { octaves: 1, seed: 21 });
      const seam = x % half < 2 || y % half < 2 ? 0.8 : 1;
      const v = (60 + n * 30 + streak * 18 + (turned ? 5 : 0) + (fleck > 0.8 ? 22 : 0)) * seam;
      const i = (y * size + x) * 4;
      image.data[i] = v * 0.92;
      image.data[i + 1] = v * 0.96;
      image.data[i + 2] = v * 1.05;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return p;
}

/** Suspended ceiling: 0.6 m tiles with grid, repeats every 1.2 m. */
export function ceilingTiles(size = 256): Paint {
  const p = paint(size, size);
  const { g } = p;
  const image = g.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const pores = fbm2(x * 0.9, y * 0.9, { octaves: 2, seed: 3 });
      const v = 214 - (pores > 0.72 ? 40 : 0) - pores * 10;
      const i = (y * size + x) * 4;
      image.data[i] = v;
      image.data[i + 1] = v;
      image.data[i + 2] = v * 1.01;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  g.fillStyle = '#9da2a6';
  const step = size / 2;
  for (let i = 0; i < 2; i += 1) {
    g.fillRect(i * step, 0, 3, size);
    g.fillRect(0, i * step, size, 3);
  }
  return p;
}

/** Partition fabric: fine grey weave, repeats every 0.5 m. */
export function fabric(size = 128): Paint {
  const p = paint(size, size);
  const { g } = p;
  const image = g.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const weave = ((x + y) % 2) * 6 + fbm2(x / 3, y / 3, { octaves: 2, seed: 9 }) * 26;
      const v = 118 + weave;
      const i = (y * size + x) * 4;
      image.data[i] = v;
      image.data[i + 1] = v;
      image.data[i + 2] = v + 4;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return p;
}

/**
 * Grey city across the street, seen from the fourth floor: office blocks with window grids
 * under low cloud. Wide plate (2:1) meant to repeat horizontally.
 */
export function greyCity(width = 2048, height = 1024, image: Picture = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  if (image) {
    // The painted grey city: towers, rain haze and the street below, at the plate's 2 : 1.
    g.drawImage(image, 0, 0, width, height);
    return p;
  }
  const rng = createRng('intro:office:city');
  const sky = g.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#8d949b');
  sky.addColorStop(0.6, '#a9afb4');
  sky.addColorStop(1, '#9fa5aa');
  g.fillStyle = sky;
  g.fillRect(0, 0, width, height);
  // Street level sits low in the plate: the office looks down onto it.
  const street = height * 0.84;
  const layers = [
    { tone: 150, minH: 0.45, maxH: 0.7, minW: 120, maxW: 260, lit: 0.04 },
    { tone: 122, minH: 0.3, maxH: 0.62, minW: 180, maxW: 380, lit: 0.08 },
    { tone: 96, minH: 0.18, maxH: 0.5, minW: 260, maxW: 520, lit: 0.12 },
  ];
  for (const layer of layers) {
    let x = -rng.range(0, 100);
    while (x < width) {
      const w = rng.range(layer.minW, layer.maxW);
      const top = street - height * rng.range(layer.minH, layer.maxH);
      const v = layer.tone + rng.range(-10, 10);
      g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      g.fillRect(x, top, w - 6, street - top);
      const cell = rng.range(14, 22);
      for (let wy = top + cell; wy < street - cell; wy += cell * 1.6) {
        for (let wx = x + cell * 0.6; wx < x + w - cell; wx += cell * 1.3) {
          const lit = rng.chance(layer.lit);
          const s = lit ? v + 70 : v - 22;
          g.fillStyle = `rgb(${s},${s + 2},${s + (lit ? -6 : 6)})`;
          g.fillRect(wx, wy, cell * 0.8, cell * 0.9);
        }
      }
      x += w;
    }
    // Low cloud swallows the tops between layers.
    const fog = g.createLinearGradient(0, 0, 0, street);
    fog.addColorStop(0, 'rgba(160,166,171,0.85)');
    fog.addColorStop(0.55, 'rgba(160,166,171,0.25)');
    fog.addColorStop(1, 'rgba(160,166,171,0.0)');
    g.fillStyle = fog;
    g.fillRect(0, 0, width, street);
  }
  g.fillStyle = '#5d6266';
  g.fillRect(0, street, width, height - street);
  for (let i = 0; i < 40; i += 1) {
    g.fillStyle = `rgba(200,200,200,${rng.range(0.05, 0.2)})`;
    g.fillRect(rng.range(0, width), street + rng.range(4, height - street), rng.range(20, 60), 3);
  }
  return p;
}

/** Player monitor in s07 and s08: the grey IT banner over a dimmed desktop. */
export function itNoticeScreen(width = 640, height = 400, image: Picture = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  if (image) {
    // The painted warning banner frame takes the IT title; two grey rules stand for its text.
    windowChrome(g, width, height, lineText('office.screen.calendar.title'), image);
    const { banner } = SCREEN_LAYOUT;
    text(g, lineText('office.screen.it.title'), width * (banner.x + banner.w / 2),
      height * (banner.y + banner.h / 2), height * 0.07, '#1d2329', 700, 'center');
    g.fillStyle = '#9aa0a6';
    for (let i = 0; i < 2; i += 1) {
      g.fillRect(width * 0.2, height * (0.42 + i * 0.07), width * (0.6 - i * 0.18), height * 0.03);
    }
    return p;
  }
  windowChrome(g, width, height, lineText('office.screen.calendar.title'));
  g.fillStyle = 'rgba(40,44,48,0.55)';
  g.fillRect(0, height * 0.09, width, height * 0.91);
  g.fillStyle = '#d4d7da';
  g.fillRect(width * 0.08, height * 0.32, width * 0.84, height * 0.34);
  g.strokeStyle = '#2a2e33';
  g.lineWidth = height * 0.012;
  g.strokeRect(width * 0.08, height * 0.32, width * 0.84, height * 0.34);
  text(g, lineText('office.screen.it.title'), width * 0.5, height * 0.42, height * 0.085,
    '#1d2329', 700, 'center');
  g.fillStyle = '#7b828a';
  for (let i = 0; i < 2; i += 1) {
    g.fillRect(width * 0.2, height * (0.51 + i * 0.07), width * (0.6 - i * 0.18), height * 0.03);
  }
  return p;
}

/** Monitor of the colleague with the scarf after the click: the account is suspended. */
export function suspendedScreen(width = 512, height = 320, image: Picture = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  if (image) g.drawImage(image, 0, 0, width, height);
  else {
    g.fillStyle = '#2b2f33';
    g.fillRect(0, 0, width, height);
  }
  // Under the painted padlock, or centred on the plain dark screen.
  const top = image ? SCREEN_LAYOUT.padlockBottom + 0.1 : 0.42;
  const step = image ? 0.13 : 0.2;
  const lines = signLines(lineText('office.s05b.monitor'));
  lines.forEach((line, i) => {
    const size = image ? (i === 0 ? 0.085 : 0.065) : i === 0 ? 0.1 : 0.075;
    text(g, line, width / 2, height * (top + i * step), height * size,
      i === 0 ? '#f0f0ee' : '#d0d3d6', i === 0 ? 700 : 400, 'center');
  });
  return p;
}

/** Brass plaque of the branch on the second pillar (s02). */
export function plaque(width = 512, height = 160, image: Picture = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  if (image) {
    // The painted brushed-steel plaque: the branch line engraved dark into its empty field.
    g.drawImage(image, 0, 0, width, height);
    const lines = signLines(lineText('office.s02.sign.plaque'));
    lines.forEach((line, i) => {
      const y = height * (0.5 + (i - (lines.length - 1) / 2) * 0.3);
      text(g, line, width / 2, y, height * (i === 0 ? 0.2 : 0.17), '#26292c', 700, 'center');
    });
    return p;
  }
  const metal = g.createLinearGradient(0, 0, 0, height);
  metal.addColorStop(0, '#c9b27a');
  metal.addColorStop(0.5, '#a88f55');
  metal.addColorStop(1, '#8a7442');
  g.fillStyle = metal;
  g.fillRect(0, 0, width, height);
  g.strokeStyle = '#5a4a28';
  g.lineWidth = height * 0.05;
  g.strokeRect(height * 0.06, height * 0.06, width - height * 0.12, height * 0.88);
  const lines = signLines(lineText('office.s02.sign.plaque'));
  lines.forEach((line, i) => {
    const y = height * (0.5 + (i - (lines.length - 1) / 2) * 0.34);
    text(g, line, width / 2, y, height * (i === 0 ? 0.24 : 0.2), '#2e2410', 700, 'center');
  });
  return p;
}

/**
 * Motivational poster of the bank: an hourglass over its slogan (Mr Fusi's shop sign from Momo
 * once quote slot Q3 is filled), with fine print: the slogan's footnote, or the quote's source.
 */
export function poster(width = 384, height = 512, image: Picture = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  if (image) {
    // The painted hourglass fills the top half; the slogan (or the Momo quote) the plain lower.
    g.drawImage(image, 0, 0, width, height);
    posterWords(g, width, height, 0.6);
    return p;
  }
  g.fillStyle = '#1e2124';
  g.fillRect(0, 0, width, height);
  g.fillStyle = '#e8e6df';
  g.fillRect(width * 0.06, height * 0.05, width * 0.88, height * 0.9);
  // Hourglass with the sand run down, drawn in ink.
  const cx = width / 2;
  const top = height * 0.14;
  const bottom = height * 0.52;
  g.strokeStyle = '#1e2124';
  g.lineWidth = width * 0.02;
  g.beginPath();
  g.moveTo(cx - width * 0.18, top);
  g.lineTo(cx + width * 0.18, top);
  g.lineTo(cx + width * 0.03, (top + bottom) / 2);
  g.lineTo(cx + width * 0.18, bottom);
  g.lineTo(cx - width * 0.18, bottom);
  g.lineTo(cx - width * 0.03, (top + bottom) / 2);
  g.closePath();
  g.stroke();
  g.fillStyle = '#6d6a63';
  g.beginPath();
  g.moveTo(cx - width * 0.12, bottom - height * 0.01);
  g.lineTo(cx + width * 0.12, bottom - height * 0.01);
  g.lineTo(cx, bottom - height * 0.09);
  g.closePath();
  g.fill();
  posterWords(g, width, height, 0.62);
  return p;
}

/** The pillar poster's slogan (or quote) from `top` down and its fine print at the foot. */
function posterWords(g: CanvasRenderingContext2D, width: number, height: number,
  top: number): void {
  const cx = width / 2;
  const lines = wrapSign(lineText('office.s02.poster'), 13);
  lines.forEach((line, i) => {
    text(g, line, cx, height * (top + i * 0.08), height * 0.06, '#1e2124', 800, 'center');
  });
  const fine =
    lineCredit('office.s02.poster') ??
    (lineYields('office.s02.poster.fine') ? '' : lineText('office.s02.poster.fine'));
  if (fine) text(g, fine, cx, height * 0.88, height * 0.028, '#4a4844', 400, 'center');
}

/** Small engraved plate under the wall switch: "VOICE". */
export function switchLabel(width = 256, height = 96, image: Picture = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  if (image) {
    // The painted brushed grey plate: the word engraved dark inside its border.
    g.drawImage(image, 0, 0, width, height);
    text(g, lineText('office.s05b.switch'), width / 2, height / 2, height * 0.46, '#2b2d30', 800,
      'center', width * 0.78);
    return p;
  }
  g.fillStyle = '#b39a5e';
  g.fillRect(0, 0, width, height);
  g.strokeStyle = '#5a4a28';
  g.lineWidth = height * 0.06;
  g.strokeRect(height * 0.06, height * 0.06, width - height * 0.12, height * 0.88);
  text(g, lineText('office.s05b.switch'), width / 2, height / 2, height * 0.5, '#2e2410', 800,
    'center');
  return p;
}

/** Lid of the pizza box with the label of the bonus. */
export function pizzaBox(width = 512, height = 512, image: Picture = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  if (image) {
    // The painted grey lid: its empty label band in the top tenth takes the bonus line.
    g.drawImage(image, 0, 0, width, height);
    text(g, lineText('office.s05c.box'), width / 2, height * 0.1, height * 0.06, '#2f3033', 800,
      'center', width * 0.84);
    return p;
  }
  g.fillStyle = '#b9ab92';
  g.fillRect(0, 0, width, height);
  g.strokeStyle = '#7d705a';
  g.lineWidth = width * 0.012;
  g.strokeRect(width * 0.03, height * 0.03, width * 0.94, height * 0.94);
  text(g, lineText('office.s05c.box'), width / 2, height * 0.1, height * 0.07, '#3b3225', 800,
    'center');
  return p;
}

/** The calm margin of the painted pizza top on each side (ORDERS-b4.md: 2 %). */
export const PIZZA_MARGIN = 0.02;

/** Pizza top: dough rim, sauce, cheese and a few toppings (grey in act 1 anyway). */
export function pizzaTop(size = 512, image: Picture = null): Paint {
  const p = paint(size, size);
  const { g } = p;
  if (image) {
    // The painted pizza fills its square but for a 2 % margin: crop that margin evenly, so the
    // disc's rim (UV radius 0.5) meets the dough and not the grey corners.
    const { width, height } = image as { width: number; height: number };
    const m = PIZZA_MARGIN;
    g.drawImage(image, width * m, height * m, width * (1 - 2 * m), height * (1 - 2 * m), 0, 0,
      size, size);
    return p;
  }
  const c = size / 2;
  const rng = createRng('intro:office:pizza');
  g.fillStyle = '#c9a46a';
  g.beginPath();
  g.arc(c, c, c, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#b5452e';
  g.beginPath();
  g.arc(c, c, c * 0.86, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 70; i += 1) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * c * 0.8;
    g.fillStyle = 'rgba(246,224,160,0.85)';
    g.beginPath();
    g.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, rng.range(size * 0.03, size * 0.07), 0,
      Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 14; i += 1) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * c * 0.75;
    g.fillStyle = '#7a2418';
    g.beginPath();
    g.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, size * 0.04, 0, Math.PI * 2);
    g.fill();
  }
  return p;
}

/** Orange zine cover with its title, for the zine that comes out of the printer. */
export function zineCover(width = 256, height = 360, image: Picture = null): Paint {
  const p = paint(width, height);
  const { g } = p;
  if (image) {
    // The painted cover (paper, staple, a slight curl) under the title and the ring.
    g.drawImage(image, 0, 0, width, height);
  } else {
    g.fillStyle = '#f7931a';
    g.fillRect(0, 0, width, height);
  }
  // Two lines, as on the gate's title page, inside the cover's side margins.
  wrapSign(lineText('zine.z0.title'), 12).forEach((line, i) => {
    text(g, line, width / 2, height * (0.18 + i * 0.1), height * 0.07, '#1a1a1a', 800, 'center',
      width * 0.84);
  });
  g.lineWidth = width * 0.03;
  g.strokeStyle = '#1a1a1a';
  g.beginPath();
  g.arc(width / 2, height * 0.66, width * 0.18, 0, Math.PI * 2);
  g.stroke();
  return p;
}
