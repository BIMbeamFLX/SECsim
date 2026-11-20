/**
 * Canvas textures of the office: monitors, signs, clock face, whiteboard, carpet, ceiling tiles
 * and the grey city behind the rain. Browser only (needs a 2D canvas).
 */
import {
  CanvasTexture,
  type ColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { createRng, fbm2 } from '../../../util/random';
import { CALENDAR_LINES, OFFICE_TEXT } from './layout';

const FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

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
  colour: string, weight = 400, align: CanvasTextAlign = 'left'): void {
  g.font = `${weight} ${size}px ${FONT}`;
  g.fillStyle = colour;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(value, x, y);
}

function windowChrome(g: CanvasRenderingContext2D, w: number, h: number, title: string): void {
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

/** Player monitor: the calendar of meetings about meetings. */
export function calendarScreen(width = 640, height = 400): Paint {
  const p = paint(width, height);
  const { g } = p;
  windowChrome(g, width, height, 'Calendar · Today');
  const x0 = width * 0.19;
  const rowH = height * 0.1;
  CALENDAR_LINES.forEach(([time, title], i) => {
    const y = height * 0.15 + i * rowH;
    g.fillStyle = i === 3 ? '#c9cfd6' : '#d9dee3';
    g.fillRect(x0, y, width * 0.78, rowH * 0.84);
    g.fillStyle = '#6c7a89';
    g.fillRect(x0, y, width * 0.012, rowH * 0.84);
    text(g, time, x0 + width * 0.03, y + rowH * 0.42, rowH * 0.36, '#3b4652', 600);
    text(g, title, x0 + width * 0.15, y + rowH * 0.42, rowH * 0.38, '#1f2a35');
  });
  return p;
}

/** Player monitor in shot 9: the auto reply. */
export function autoReplyScreen(width = 640, height = 400): Paint {
  const p = paint(width, height);
  const { g } = p;
  windowChrome(g, width, height, 'Mail · Settings');
  g.fillStyle = '#ffffff';
  g.fillRect(width * 0.24, height * 0.24, width * 0.66, height * 0.56);
  g.strokeStyle = '#8795a3';
  g.lineWidth = 3;
  g.strokeRect(width * 0.24, height * 0.24, width * 0.66, height * 0.56);
  OFFICE_TEXT.autoReply.forEach((line, i) => {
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
): Paint {
  const p = paint(width, height);
  const { g } = p;
  const rng = createRng(seed);
  const title = kind === 'sheet' ? 'KPI tracker final_FINAL_v7' : OFFICE_TEXT.deck;
  windowChrome(g, width, height, title);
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
    text(g, OFFICE_TEXT.deck, cx, height * 0.24, height * 0.07, '#22303c', 700, 'center');
    const bars = 5;
    for (let i = 0; i < bars; i += 1) {
      const h = height * rng.range(0.25, 0.27);
      g.fillStyle = '#7d8b99';
      g.fillRect(x0 + width * (0.08 + i * 0.13), height * 0.86 - h, width * 0.08, h);
    }
    text(g, 'Flat is the new up', x0 + width * 0.39, height * 0.36, height * 0.045, '#5b6b7c', 400,
      'center');
  }
  return p;
}

/** Wall clock face; hands are separate meshes. */
export function clockFace(size = 256): Paint {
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

/** Whiteboard with a growth chart; the arrow goes sideways. progress 0 to 1 draws it. */
export function drawWhiteboard(p: Paint, progress: number): void {
  const { g, canvas } = p;
  const w = canvas.width;
  const h = canvas.height;
  g.fillStyle = '#f7f8f8';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2c3440';
  g.lineWidth = w * 0.008;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(w * 0.12, h * 0.12);
  g.lineTo(w * 0.12, h * 0.85);
  g.lineTo(w * 0.9, h * 0.85);
  g.stroke();
  text(g, 'GROWTH', w * 0.14, h * 0.08, h * 0.07, '#2c3440', 700);
  text(g, 'Q1     Q2     Q3     Q4', w * 0.5, h * 0.92, h * 0.05, '#2c3440', 500, 'center');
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
    text(g, 'synergy!', w * 0.62, h * 0.47, h * 0.06, '#2c3440', 500, 'center');
  }
}

/** Office carpet tile: grey-blue loop pile with tile seams, repeats every 1 m. */
export function carpet(size = 512): Paint {
  const p = paint(size, size);
  const { g } = p;
  const image = g.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const n = fbm2(x / 6, y / 6, { octaves: 3, seed: 11 });
      const fleck = fbm2(x * 1.7, y * 1.7, { octaves: 1, seed: 5 });
      const seam = x % (size / 2) < 2 || y % (size / 2) < 2 ? 0.82 : 1;
      const v = (64 + n * 40 + (fleck > 0.8 ? 25 : 0)) * seam;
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
export function greyCity(width = 2048, height = 1024): Paint {
  const p = paint(width, height);
  const { g } = p;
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
