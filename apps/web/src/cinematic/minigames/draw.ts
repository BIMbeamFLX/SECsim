/**
 * Small DOM helpers of the game views: elements placed in percent of their panel, inline ink
 * drawings, sound words reconciled from game events (so a seek or a replay draws the same
 * frame), hit targets and their boxes for automated play. Words always come from lines.ts.
 */
import type { GameEvent, MinigameInput } from './types';

/** Ink and paper colours of the comic (INTRO.md section 6.2). */
export const INK = '#141414';
export const PAPER = '#efebe3';
export const ORANGE = '#f7931a';
export const PURPLE = '#7a3ee0';

/** Create an element with a class, optionally inside a parent and with text. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

/** An element holding an inline SVG drawing (markup built in code, never from input). */
export function art(className: string, parent: HTMLElement, svg: string): HTMLDivElement {
  const node = el('div', className, parent);
  node.innerHTML = svg;
  return node;
}

/** Place an element by its top left corner and size in percent of its parent. */
export function box(node: HTMLElement, x: number, y: number, w?: number, h?: number): void {
  node.style.left = `${x.toFixed(2)}%`;
  node.style.top = `${y.toFixed(2)}%`;
  if (w !== undefined) node.style.width = `${w.toFixed(2)}%`;
  if (h !== undefined) node.style.height = `${h.toFixed(2)}%`;
}

/** Move an element by a transform in percent of its own size, with rotation and scale. */
export function shift(node: HTMLElement, x = 0, y = 0, rotateDeg = 0, scale = 1): void {
  const value =
    `translate(${x.toFixed(2)}%, ${y.toFixed(2)}%) rotate(${rotateDeg.toFixed(2)}deg)` +
    (scale === 1 ? '' : ` scale(${scale.toFixed(3)})`);
  if (node.style.transform !== value) node.style.transform = value;
}

/** Show or hide an element without layout work when nothing changes. */
export function show(node: HTMLElement, visible: boolean): void {
  if (node.hidden === !visible) return;
  node.hidden = !visible;
}

/** Set a class only when it changes. */
export function flag(node: HTMLElement, className: string, on: boolean): void {
  if (node.classList.contains(className) !== on) node.classList.toggle(className, on);
}

/** Smooth 0 to 1 between a and b. */
export function ramp(a: number, b: number, t: number): number {
  const x = Math.min(Math.max((t - a) / (b - a), 0), 1);
  return x * x * (3 - 2 * x);
}

/** Make an element a target: a click (or tap) sends a press, entering it sends a hover. */
export function target(
  node: HTMLElement,
  name: string,
  send: (input: MinigameInput) => void,
  hover = false,
): void {
  node.classList.add('mg-hit');
  node.dataset.target = name;
  node.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    send({ kind: 'press', target: name });
  });
  if (hover) node.addEventListener('pointerenter', () => send({ kind: 'hover', target: name }));
}

/** Viewport boxes of the visible targets inside a root, by target name. */
export function targetBoxes(
  root: HTMLElement,
): Record<string, { x: number; y: number; width: number; height: number }> {
  const out: Record<string, { x: number; y: number; width: number; height: number }> = {};
  root.querySelectorAll<HTMLElement>('[data-target]').forEach((node) => {
    if (!node.isConnected || node.closest('[hidden]')) return;
    const rect = node.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const name = node.dataset.target ?? '';
    out[name] = { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  });
  return out;
}

/** One sound word to draw. */
export interface Word {
  /** Stable id (usually the event number). */
  id: string;
  text: string;
  /** Centre in percent of the panel. */
  x: number;
  y: number;
  /** Extra classes: 'mg-sfx-orange', 'mg-sfx-small' ... */
  className?: string;
  rotateDeg?: number;
}

/** A layer of sound words: set the words of this frame, it adds and removes elements. */
export interface WordLayer {
  set(words: readonly Word[]): void;
  clear(): void;
}

/** Create a word layer inside a parent. */
export function wordLayer(parent: HTMLElement): WordLayer {
  const shown = new Map<string, HTMLDivElement>();
  return {
    set(words): void {
      const keep = new Set<string>();
      for (const word of words) {
        keep.add(word.id);
        let node = shown.get(word.id);
        if (!node) {
          node = el('div', `mg-sfx ${word.className ?? ''}`.trim(), parent, word.text);
          node.style.setProperty('--mg-rot', `${(word.rotateDeg ?? -6).toFixed(1)}deg`);
          shown.set(word.id, node);
        }
        node.style.left = `${word.x.toFixed(2)}%`;
        node.style.top = `${word.y.toFixed(2)}%`;
      }
      for (const [id, node] of shown) {
        if (keep.has(id)) continue;
        node.remove();
        shown.delete(id);
      }
    },
    clear(): void {
      for (const node of shown.values()) node.remove();
      shown.clear();
    },
  };
}

/** Events of a kind that happened in the last `forS` seconds of play. */
export function recent(
  events: readonly GameEvent[],
  t: number,
  forS: number,
  kinds: readonly string[],
): GameEvent[] {
  return events.filter((event) => kinds.includes(event.kind) && t - event.at < forS);
}

/** Rotation of a word in degrees from its id, -8 to 8, fixed per id. */
export function tilt(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) / 4294967295) * 16 - 8;
}
