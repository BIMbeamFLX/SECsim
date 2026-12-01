/**
 * Drawn insets of the comic (INTRO.md section 9.1): ink drawings in SVG for the small panels the
 * live renders do not cover, so no second 3D render runs. The magnifier uses a game still of the carrack (s15).
 * The brochure and the safety card in the seat pocket (s11), the orange socks
 * (s19b), the seal on the forecourt sign and on the seal stone (s22), the phone with yo's note
 * (s23), the note on the scooter seat (s24) and the doors that tear the page (s21). Words come from lines.ts as live DOM text.
 */
import './insets.css';
import { type Art2dKey, cssUrl, withArt2d } from '../../art2d';
import { SENDER_SEED, sealGlyph, sealSvg } from '../engine/glyph';
import { lineText } from '../script/text';
import { loadStoneArt, stoneSvg } from './stone';

/** Painted art of the insets below the asset base (art2d.ts); CSS and code draw until it loads. */
export const INSET_ART = {
  brochure: 'intro-bank-brochure',
  /** The pictogram panel of the safety card (left third of the card, its own aspect). */
  safety: 'intro-safety-card',
  /** The folded note from the scooter seat, green stain included (`b3-ar-seat-note`). */
  seatNote: 'intro-seat-note',
} as const satisfies Record<string, Art2dKey>;

const INK = '#141414';
const PAPER = '#efebe3';
const ORANGE = '#f7931a';
const PURPLE = '#7a3ee0';

function el(className: string, parent?: HTMLElement, text?: string): HTMLDivElement {
  const node = document.createElement('div');
  node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

function drawing(className: string, parent: HTMLElement, svg: string): HTMLDivElement {
  const node = el(className, parent);
  node.innerHTML = svg;
  return node;
}

/**
 * Heads in the window inset, as fractions of its width and height and a radius in widths:
 * the passenger who asks and the neighbour in his paper hat who answers.
 */
export const WINDOW_HEADS: Readonly<Record<string, readonly [number, number, number]>> = {
  PASSENGER: [0.35, 0.70, 0.1],
  NEIGHBOUR: [0.68, 0.74, 0.11],
};

/** Size of the window drawing (viewBox); its heads sit low, the sky above is for balloons. */
export const WINDOW_ART = { width: 200, height: 260 } as const;

/**
 * Unused, kept for a later shot: no shot has an approach `window` panel today (s12 and s15
 * have none; s11c is real 3D). A cabin window seen from outside: two faces at the glass, a
 * passenger and the neighbour in his orange hood and paper pirate hat, so the balloons over the
 * plane have speakers. Faces are simple shapes, no likeness of anyone.
 */
export function createWindowSpeakers(): HTMLElement {
  const root = el('ai ai-window');
  const windowArt = document.createElement('img');
  windowArt.className = 'ai-art';
  windowArt.alt = '';
  windowArt.src = new URL('./window-speakers.webp', import.meta.url).href;
  root.append(windowArt);
  return root;
}

/** The bow seen through the passenger’s spyglass before the cut to the live ship. */
export function createLens(): HTMLElement {
  const root = el('ai ai-lens');
  const bow = document.createElement('img');
  bow.className = 'ai-art';
  bow.alt = '';
  bow.src = new URL('./carrack-bow.webp', import.meta.url).href;
  root.append(bow);
  el('ai-glare', root);
  return root;
}

/** The brochure of the bank, open at its product page, in the seat pocket (s11, no bowler). */
export function createBrochure(): HTMLElement {
  const root = el('ai ai-brochure');
  drawing(
    'ai-art',
    root,
    '<svg viewBox="0 0 200 120" aria-hidden="true">' +
      `<path d="M20 100h160M20 100V24" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M24 92l30-14 22 10 30-26 24 8 40-50" fill="none" stroke="${INK}" ` +
      'stroke-width="5"/>' +
      `<path d="M158 20l12 0 0 12" fill="none" stroke="${INK}" stroke-width="5"/>` +
      `<text x="106" y="76" font-size="34" font-weight="700" fill="${INK}" opacity=".18" ` +
      'font-family="sans-serif">2×</text></svg>',
  );
  el('ai-headline', root, lineText('cabin.s11.brochure.2'));
  el('ai-fine', root, lineText('cabin.s11.brochure.fine'));
  // The painted brochure in its seat pocket (no words in it); the chart and the words move
  // onto its open pages once it has loaded.
  void withArt2d(INSET_ART.brochure, (url) => {
    root.style.backgroundImage = cssUrl(url);
    root.classList.add('ai-brochure-art');
  });
  return root;
}

/** The safety card: a mask over a drawn head of nobody, the seed rule and twelve joke words. */
export function createSafetyCard(): HTMLElement {
  const root = el('ai ai-safety');
  drawing(
    'ai-art',
    root,
    '<svg viewBox="0 0 120 100" aria-hidden="true">' +
      `<rect width="120" height="100" fill="#f7e9a8"/>` +
      `<circle cx="44" cy="52" r="24" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M30 60q14 14 28 0v10q-14 10-28 0z" fill="${ORANGE}" stroke="${INK}" ` +
      'stroke-width="2.5"/>' +
      `<path d="M44 66V14M44 14h40" stroke="${INK}" stroke-width="2" stroke-dasharray="4 3"/>` +
      `<rect x="78" y="44" width="30" height="36" rx="3" fill="${PAPER}" stroke="${INK}" ` +
      'stroke-width="2.5"/>' +
      `<path d="M84 54h18M84 62h18M84 70h12" stroke="${INK}" stroke-width="2"/></svg>`,
  );
  el('ai-rule', root, lineText('cabin.s11.safety'));
  el('ai-seed', root, lineText('cabin.s11.seed'));
  // The painted pictogram panel replaces the drawing at its own aspect (contained, never
  // stretched); the rule and the joke words stay text beside it.
  const art = root.querySelector<HTMLElement>('.ai-art');
  void withArt2d(INSET_ART.safety, (url) => {
    if (!art) return;
    art.innerHTML = '';
    art.style.background = `${cssUrl(url)} left center / contain no-repeat`;
    root.classList.add('ai-safety-art');
  });
  return root;
}

function legFromBehind(x: number, lift: number): string {
  const y = -lift;
  return (
    `<path d="M${x - 16} ${y}V${y + 66}h32V${y}z" fill="#3a3d44" stroke="${INK}" ` +
    'stroke-width="3"/>' +
    `<path d="M${x - 14} ${y + 66}h28v26q0 8-8 8h-12q-8 0-8-8z" fill="${ORANGE}" ` +
    `stroke="${INK}" stroke-width="3"/>` +
    `<path d="M${x - 14} ${y + 76}h28" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="${x - 18}" y="${y + 98}" width="36" height="12" rx="5" fill="#f2efe6" ` +
    `stroke="${INK}" stroke-width="3"/>`
  );
}

/** Orange socks walking off down the aisle, seen from behind (s19b, the lower panel). */
export function createSocks(reduced: boolean): HTMLElement {
  const root = el('ai ai-socks');
  root.classList.toggle('ai-still', reduced);
  drawing(
    'ai-art',
    root,
    '<svg viewBox="0 0 400 140" aria-hidden="true">' +
      `<rect width="400" height="140" fill="#5a5f6a"/>` +
      `<path d="M140 0l-40 140M260 0l40 140" stroke="${INK}" stroke-width="2" opacity=".5"/>` +
      `<path d="M0 132h400" stroke="${INK}" stroke-width="3"/>` +
      `<g class="ai-step ai-step-a">${legFromBehind(178, 6)}</g>` +
      `<g class="ai-step ai-step-b">${legFromBehind(222, 0)}</g></svg>`,
  );
  return root;
}

/** The painted cardboard of the s22 panel (ORDERS-b4.md `b4-ar-cardboard`), centre empty. */
export const SIGN_INSET_ART: Art2dKey = 'airport-cardboard-inset';

/** A cardboard sign with a seal (the sign on the easel in s22), in the player's purple. */
export function createSign(seed: string): HTMLElement {
  const root = el('ai ai-sign');
  drawing('ai-seal', root, sealSvg(sealGlyph(seed), PURPLE));
  // The painted cardboard under the code's seal once it has loaded; the plain card until then.
  void withArt2d(SIGN_INSET_ART, (url) => {
    root.style.setProperty('--ai-sign-art', cssUrl(url));
    root.classList.add('ai-sign-art');
  });
  return root;
}

/** The seal stone with the same pattern on its stamp face (s22), engravings and all. */
export function createStone(seed: string): HTMLElement {
  const root = el('ai ai-stone');
  const art = drawing('ai-stone-art', root, stoneSvg(seed));
  void loadStoneArt().then((loaded) => {
    art.innerHTML = stoneSvg(seed, 1, loaded);
  });
  return root;
}

/**
 * The phone with a note from yo: the sender's seal on top, the note's paragraphs (line keys of
 * lines.ts) below it (s23, arrival v3).
 */
export function createPhoneNote(keys: readonly string[] = ['arrival.s23.note']): HTMLElement {
  const root = el('ai ai-phone');
  const screen = el('ai-screen', root);
  el('ai-sender', screen, 'yo');
  drawing('ai-seal ai-seal-sender ai-seal-top', screen, sealSvg(sealGlyph(SENDER_SEED)));
  const body = el('ai-note ai-note-long', screen);
  for (const key of keys) el('ai-note-line', body, lineText(key));
  return root;
}

/** The paper note from the scooter seat, unsigned, with a green ink stain (s24). */
export function createSeatNote(): HTMLElement {
  const root = el('ai ai-seatnote');
  const paper = el('ai-paper', root);
  for (const key of ['arrival.s24.seat', 'arrival.s24.seat2']) {
    el('ai-hand', paper, lineText(key));
  }
  el('ai-stain', paper);
  // The painted note (folds and its own green stain) replaces the CSS paper once it loads.
  void withArt2d(INSET_ART.seatNote, (url) => {
    paper.style.backgroundImage = cssUrl(url);
    root.classList.add('ai-seatnote-art');
  });
  return root;
}

/** The page torn open by the terminal doors (s21): two paper halves part as `open` goes 0 to 1. */
export function createDoorBreak(): { element: HTMLElement; update(open: number): void } {
  const root = el('ai ai-break');
  const top = el('ai-tear ai-tear-top', root);
  const bottom = el('ai-tear ai-tear-bottom', root);
  const light = el('ai-burst', root);
  return {
    element: root,
    update(open: number): void {
      const k = Math.min(Math.max(open, 0), 1);
      top.style.transform = `translateY(${(-k * 105).toFixed(1)}%)`;
      bottom.style.transform = `translateY(${(k * 105).toFixed(1)}%)`;
      light.style.opacity = (Math.sin(Math.PI * k) * 0.85).toFixed(3);
    },
  };
}
