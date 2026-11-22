/**
 * The comic-lite look over the world stage (INTRO.md section 6.6): the paper page margin with
 * an ink frame round the live panel, a printed halftone screen and paper grain over the game
 * picture. Pure DOM over the game canvas, so the game renderer and its passes stay untouched.
 * It dissolves (s26b) by sliding its frame off the screen and fading screen and grain, so the
 * first playable frame is the normal game look. The frame maths at the top is pure.
 */
import './worldcomic.css';
import { PAPER_CSS, type Rect } from './page';
import type { PaletteId } from './types';

/** Strongest opacity of the halftone screen and of the paper grain over the world. */
export const WORLD_TONE = { screen: 0.2, grain: 0.22 } as const;

/**
 * The frame of the live panel while the comic dissolves: at amount 1 the panel's own rect, at
 * 0 pushed out past every screen edge by its margin plus a frame line, so nothing of the page
 * is left on screen. Linear in amount on each edge.
 */
export function dissolvedFrame(
  frame: Rect,
  viewport: { width: number; height: number },
  amount: number,
): Rect {
  const a = Math.min(Math.max(amount, 0), 1);
  const out = 12;
  const left = frame.x * a - out * (1 - a);
  const top = frame.y * a - out * (1 - a);
  const right = (frame.x + frame.width) * a + (viewport.width + out) * (1 - a);
  const bottom = (frame.y + frame.height) * a + (viewport.height + out) * (1 - a);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The comic-lite layer. */
export interface WorldComic {
  readonly root: HTMLDivElement;
  /**
   * Show the look at a strength (0 hides it) in the paper of a palette, the live panel in
   * `frame` (CSS pixels; null: no page margin, only screen and grain). `printed`: the world
   * pass prints the dots and the grain into the picture, so this layer keeps only its paper.
   */
  set(amount: number, palette: PaletteId, frame: Rect | null, printed?: boolean): void;
  hide(): void;
  dispose(): void;
}

/**
 * A paper grain tile as a data URL: brown ink whose alpha is the darkness of the fibre, so it
 * darkens the picture like paper multiplied over it, without a blend mode. Static.
 */
function grainTile(size: number): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return '';
  const image = g.createImageData(size, size);
  let seed = 0x2545f491;
  for (let i = 0; i < size * size; i += 1) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const dark = (seed >>> 0) % 56;
    image.data[i * 4] = 60;
    image.data[i * 4 + 1] = 48;
    image.data[i * 4 + 2] = 30;
    image.data[i * 4 + 3] = Math.round((dark / 55) * 255);
  }
  g.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

/** Build the layer as the first child of the comic stage (under pages and lettering). */
export function createWorldComic(parent: HTMLElement): WorldComic {
  const root = document.createElement('div');
  root.className = 'wc';
  root.hidden = true;
  const tone = document.createElement('div');
  tone.className = 'wc-tone';
  const grain = document.createElement('div');
  grain.className = 'wc-grain';
  const tile = grainTile(128);
  if (tile) grain.style.backgroundImage = `url(${tile})`;
  const frameEl = document.createElement('div');
  frameEl.className = 'wc-frame';
  root.append(tone, grain, frameEl);
  parent.prepend(root);
  let last = '';
  return {
    root,
    set(amount, palette, frame, printed = false): void {
      const a = Math.min(Math.max(amount, 0), 1);
      if (a <= 0.001) {
        root.hidden = true;
        last = '';
        return;
      }
      root.hidden = false;
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      const box = frame ? dissolvedFrame(frame, viewport, a) : null;
      const where = box ? [box.x, box.y, box.width, box.height].map((v) => v.toFixed(1)) : ['-'];
      const key = `${a.toFixed(3)}|${palette}|${where.join(',')}|${printed}`;
      if (key === last) return;
      last = key;
      root.style.setProperty('--wc-paper', PAPER_CSS[palette]);
      tone.style.opacity = printed ? '0' : (WORLD_TONE.screen * a).toFixed(3);
      grain.style.opacity = printed ? '0' : (WORLD_TONE.grain * a).toFixed(3);
      frameEl.hidden = box === null;
      if (box) {
        frameEl.style.left = `${box.x.toFixed(1)}px`;
        frameEl.style.top = `${box.y.toFixed(1)}px`;
        frameEl.style.width = `${box.width.toFixed(1)}px`;
        frameEl.style.height = `${box.height.toFixed(1)}px`;
      }
    },
    hide(): void {
      root.hidden = true;
      last = '';
    },
    dispose(): void {
      root.remove();
    },
  };
}
