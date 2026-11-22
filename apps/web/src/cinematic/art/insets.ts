/**
 * Drawn insets of the comic (INTRO.md section 9.1): ink drawings in SVG for the small panels the
 * live renders do not cover, so no second 3D render runs. The pirate ship in the magnifier
 * (s15, s26b), the brochure and the safety card in the seat pocket (s11), the office pizza in
 * the thought balloon when its kept panel is missing (s13), the orange socks (s19b), the seal
 * on Gigi's sign and on the ring (s22), the fallen antenna (s25c), the phone in its holder
 * (s26b) and the doors that tear the page (s21). Words come from lines.ts as live DOM text.
 */
import './insets.css';
import { SENDER_SEED, sealGlyph, sealSvg } from '../engine/glyph';
import { lineText } from '../script/text';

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

/** The three-master at the quay: orange flag without a skull, furled sails, rigging. */
export function shipSvg(): string {
  const masts = [120, 200, 280]
    .map((x, i) => {
      const top = 40 + i * 6;
      return (
        `<path d="M${x} 178V${top}" stroke="${INK}" stroke-width="5"/>` +
        [0, 1, 2]
          .map((k) => {
            const y = top + 22 + k * 34;
            const w = 34 - k * 4 + (i === 1 ? 6 : 0);
            return `<path d="M${x - w} ${y}h${2 * w}" stroke="${INK}" stroke-width="4"/>` +
              `<path d="M${x - w + 4} ${y + 2}q${w - 4} 12 ${2 * w - 8} 0" fill="${PAPER}" ` +
              `stroke="${INK}" stroke-width="2.5"/>`;
          })
          .join('')
      );
    })
    .join('');
  return (
    '<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
    `<rect width="400" height="260" fill="#8ec5e8"/>` +
    `<path d="M0 214H400V260H0z" fill="#1f6fa8"/>` +
    `<path d="M0 222q25-6 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0" fill="none" ` +
    'stroke="#e9f4fb" stroke-width="3" opacity=".7"/>' +
    `<path d="M300 196h100v24H300z" fill="#b9b6af" stroke="${INK}" stroke-width="3"/>` +
    `<path d="M300 200h100M318 196v24M352 196v24M386 196v24" stroke="${INK}" stroke-width="1.5"/>` +
    `<path d="M56 178h300l-28 40H92z" fill="#6b4a2f" stroke="${INK}" stroke-width="4"/>` +
    `<path d="M64 190h284" stroke="${ORANGE}" stroke-width="5"/>` +
    [100, 140, 180, 220, 260, 300]
      .map((x) => `<circle cx="${x}" cy="203" r="5" fill="${INK}"/>`)
      .join('') +
    `<path d="M356 178l30-22" stroke="${INK}" stroke-width="4"/>` +
    `<path d="M120 50L386 156M280 52L60 178M200 40L356 178" stroke="${INK}" stroke-width="1.4" ` +
    'opacity=".7"/>' +
    masts +
    `<path d="M200 46l38 10-38 10z" fill="${ORANGE}" stroke="${INK}" stroke-width="2.5"/>` +
    `<ellipse cx="200" cy="130" rx="190" ry="128" fill="none" stroke="#fff" stroke-width="10" ` +
    'opacity=".35"/>' +
    '</svg>'
  );
}

/**
 * Heads in the window inset, as fractions of its width and height and a radius in widths:
 * the passenger who asks and the neighbour in his paper hat who answers.
 */
export const WINDOW_HEADS: Readonly<Record<string, readonly [number, number, number]>> = {
  PASSENGER: [0.36, 0.8, 0.1],
  NEIGHBOUR: [0.64, 0.78, 0.11],
};

/** Size of the window drawing (viewBox); its heads sit low, the sky above is for balloons. */
export const WINDOW_ART = { width: 200, height: 260 } as const;

/**
 * A cabin window seen from outside (s12, s15): two faces at the glass, a passenger and the
 * neighbour in his orange hood and paper pirate hat, so the balloons over the plane have
 * speakers. Faces are simple shapes, no likeness of anyone.
 */
export function createWindowSpeakers(): HTMLElement {
  const root = el('ai ai-window');
  const [px, py] = WINDOW_HEADS.PASSENGER;
  const [nx, ny] = WINDOW_HEADS.NEIGHBOUR;
  const { width: w, height: h } = WINDOW_ART;
  const at = (fx: number, fy: number): string => `${(fx * w).toFixed(0)} ${(fy * h).toFixed(0)}`;
  drawing(
    'ai-art',
    root,
    `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">` +
      `<rect width="${w}" height="${h}" fill="#dcdad3"/>` +
      `<path d="M0 116h200M0 252h200" stroke="${INK}" stroke-width="1.5" opacity=".35"/>` +
      `<rect x="38" y="124" width="124" height="128" rx="52" fill="#2c3a4a" stroke="${INK}" ` +
      'stroke-width="7"/>' +
      // The passenger: a round head, short hair.
      `<g transform="translate(${at(px, py)})"><path d="M-22 40q0-26 22-26t22 26z" ` +
      `fill="#6f9fd0" stroke="${INK}" stroke-width="3"/><circle r="17" fill="#e0b48c" ` +
      `stroke="${INK}" stroke-width="3"/><path d="M-17-4q4-16 17-15t17 15q-9-6-17-6t-17 6z" ` +
      `fill="#3a2a1e"/><circle cx="-6" cy="2" r="2.2" fill="${INK}"/><circle cx="6" cy="2" ` +
      `r="2.2" fill="${INK}"/><path d="M-5 10q5 3 10 0" fill="none" stroke="${INK}" ` +
      'stroke-width="2"/></g>' +
      // The neighbour: orange hood, purple eyes in the shadow, the paper hat on top.
      `<g transform="translate(${at(nx, ny)})"><path d="M-26 44q0-30 26-30t26 30z" ` +
      `fill="${ORANGE}" stroke="${INK}" stroke-width="3"/><path d="M-21 10q0-30 21-30t21 30` +
      `q0 14-21 14t-21-14z" fill="${ORANGE}" stroke="${INK}" stroke-width="3"/>` +
      `<ellipse cy="4" rx="13" ry="12" fill="#2a2420"/><circle cx="-5" cy="3" r="2.4" ` +
      `fill="${PURPLE}"/><circle cx="5" cy="3" r="2.4" fill="${PURPLE}"/>` +
      `<path d="M-26-16q26-10 52 0l-26-22z" fill="${PAPER}" stroke="${INK}" ` +
      'stroke-width="2.5"/></g></svg>',
  );
  return root;
}

/** The ship inside a round magnifier inset (s15, s26b). */
export function createLens(): HTMLElement {
  const root = el('ai ai-lens');
  drawing('ai-art', root, shipSvg());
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
      `<rect width="200" height="120" fill="${PAPER}"/>` +
      `<path d="M20 100h160M20 100V24" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M24 92l30-14 22 10 30-26 24 8 40-50" fill="none" stroke="${INK}" ` +
      'stroke-width="5"/>' +
      `<path d="M158 20l12 0 0 12" fill="none" stroke="${INK}" stroke-width="5"/>` +
      `<text x="106" y="76" font-size="34" font-weight="700" fill="${INK}" opacity=".18" ` +
      'font-family="sans-serif">2×</text></svg>',
  );
  el('ai-headline', root, lineText('cabin.s11.brochure.2'));
  el('ai-fine', root, lineText('cabin.s11.brochure.fine'));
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
  return root;
}

/** The office pizza in 64 slices, drawn: the thought balloon's fallback after a jump (s13). */
export function createPizzaThought(): HTMLElement {
  const root = el('ai ai-pizza');
  const cuts = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2;
    const x = (50 + Math.cos(a) * 42).toFixed(1);
    const y = (50 + Math.sin(a) * 42).toFixed(1);
    return `<path d="M50 50L${x} ${y}" stroke="${INK}" stroke-width=".8"/>`;
  }).join('');
  drawing(
    'ai-art',
    root,
    '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      `<rect width="100" height="100" fill="#b9b6af"/>` +
      `<circle cx="50" cy="50" r="42" fill="#d8d6d0" stroke="${INK}" stroke-width="3"/>` +
      `<circle cx="50" cy="50" r="36" fill="#c9c6bf"/>${cuts}</svg>`,
  );
  return root;
}

/** One leg seen from behind: trousers, an orange sock, the sole of a sneaker. */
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

/** A cardboard sign with a seal (Gigi's sign in s22), in the player's purple. */
export function createSign(seed: string): HTMLElement {
  const root = el('ai ai-sign');
  drawing('ai-seal', root, sealSvg(sealGlyph(seed), PURPLE));
  return root;
}

/** The signet ring with the same pattern (s22): a band and a round face. */
export function createRing(seed: string): HTMLElement {
  const root = el('ai ai-ring');
  drawing(
    'ai-art',
    root,
    '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      `<rect width="100" height="100" fill="#f4f1ea"/>` +
      `<ellipse cx="50" cy="76" rx="30" ry="14" fill="none" stroke="#c9a227" stroke-width="7"/>` +
      `<circle cx="50" cy="44" r="32" fill="#e3c35a" stroke="${INK}" stroke-width="3"/></svg>`,
  );
  drawing('ai-seal ai-seal-ring', root, sealSvg(sealGlyph(seed), PURPLE));
  return root;
}

/** The antenna that fell off, lying on the road with a bounce mark (s25c). */
export function createAntenna(): HTMLElement {
  const root = el('ai ai-antenna');
  drawing(
    'ai-art',
    root,
    '<svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      `<rect width="200" height="120" fill="#4a4d52"/>` +
      `<path d="M0 64h200" stroke="#f2efe6" stroke-width="4" stroke-dasharray="20 14"/>` +
      `<path d="M34 92l120-34" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>` +
      `<path d="M34 92l120-34" stroke="#c9c6bf" stroke-width="3" stroke-linecap="round"/>` +
      `<rect x="146" y="46" width="26" height="22" rx="3" fill="${ORANGE}" stroke="${INK}" ` +
      'stroke-width="3" transform="rotate(-16 159 57)"/>' +
      `<path d="M60 104q8-14 18-2M96 96q6-12 14-2" fill="none" stroke="${PAPER}" ` +
      'stroke-width="2"/></svg>',
  );
  return root;
}

/** The phone in the scooter's holder: a note with the sender's seal, text from lines.ts. */
export function createPhoneNote(): HTMLElement {
  const root = el('ai ai-phone');
  const screen = el('ai-screen', root);
  drawing('ai-seal ai-seal-sender', screen, sealSvg(sealGlyph(SENDER_SEED)));
  el('ai-note', screen, lineText('arrival.s26b.note'));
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
