/**
 * DOM pages of the office act: the DECLINE! placeholder over the frozen calendar panel (mg1,
 * until the minigame of section B), the calendar after it (mg1r), the field guide on the back
 * of the zine with the drawn lift strip (s09b) and the zine's front cover with the sender's
 * seal (s09c). Drawn in ink as SVG, objects only, no figures, no logos; every word from
 * lines.ts, shown at its cue time.
 */
import './pages.css';
import { SENDER_SEED, sealGlyph, sealSvg } from '../../engine/glyph';
import { cuesAt } from '../../engine/timeline';
import type { TimedShot } from '../../engine/types';
import { lineText } from '../../script/text';
import { CARD_COUNT, CARD_STEP_S, clockHands, clockMinutes } from './layout';

/** Card keys of mg1 in the order they slide in. */
const CARDS = [
  'mg1.card.1',
  'mg1.card.2',
  'mg1.card.3',
  'mg1.card.4',
  'mg1.card.5',
  'mg1.card.6',
  'mg1.card.7',
  'mg1.card.8',
] as const;

function el<K extends keyof HTMLElementTagNameMap>(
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

/** Round wall clock inset as SVG, hands at the given minutes. */
function clockSvg(minutes: number): string {
  const { hour, minute } = clockHands(minutes);
  const hand = (angle: number, length: number, width: number): string => {
    const x = 50 + Math.sin(angle) * length;
    const y = 50 - Math.cos(angle) * length;
    return `<line x1="50" y1="50" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" ` +
      `stroke="#141414" stroke-width="${width}" stroke-linecap="round"/>`;
  };
  const point = (a: number, r: number): [string, string] => [
    (50 + Math.sin(a) * r).toFixed(1),
    (50 - Math.cos(a) * r).toFixed(1),
  ];
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const [x1, y1] = point(a, 38);
    const [x2, y2] = point(a, 44);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#141414" stroke-width="3"/>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" ` +
    `fill="#efebe3" stroke="#141414" stroke-width="5"/>${ticks}${hand(hour, 24, 6)}` +
    `${hand(minute, 36, 4)}<circle cx="50" cy="50" r="4" fill="#141414"/></svg>`;
}

/** The DECLINE! placeholder: cards slide in and accept themselves; the clock eats the day. */
export function createDeclinePage(): {
  element: HTMLElement;
  update(localS: number, result: boolean): void;
} {
  const element = el('div', 'op-decline');
  const sheet = el('div', 'op-calendar', element);
  el('div', 'op-calendar-from', sheet, lineText('mg1.sender'));
  const list = el('div', 'op-cards', sheet);
  const cards = CARDS.map((key, i) => {
    const card = el('div', 'op-card', list);
    const minutes = 12 * 60 + 30 + i * 31;
    const time = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
    el('span', 'op-card-time', card, time);
    el('span', 'op-card-title', card, lineText(key));
    if (key === 'mg1.card.5') el('span', 'op-card-fine', card, lineText('mg1.card.5.fine'));
    el('span', 'op-card-accept', card, lineText('mg1.accept'));
    el('span', 'op-card-x', card, '✕');
    const stamp = el('span', 'op-card-stamp', card, lineText('mg1.sfx.accept'));
    return { card, stamp };
  });
  const clock = el('div', 'op-clock', element);
  let lastMinutes = -1;
  return {
    element,
    update(localS: number, result: boolean): void {
      const step = Math.floor(localS / CARD_STEP_S) + 1;
      const shown = result ? CARD_COUNT : Math.min(step, CARD_COUNT);
      cards.forEach(({ card }, i) => {
        card.hidden = i >= shown;
        const accepted = result || localS >= (i + 1) * CARD_STEP_S - 0.5;
        card.classList.toggle('op-card-done', accepted);
      });
      const minutes = result ? clockMinutes('mg1r', 0) : clockMinutes('mg1', localS);
      if (minutes !== lastMinutes) {
        lastMinutes = minutes;
        clock.innerHTML = clockSvg(minutes);
      }
    },
  };
}

/** Ink drawings of the field guide: four objects, no figures. */
const FIELD_ART = {
  calendar:
    '<rect x="14" y="16" width="56" height="62" rx="4" fill="#f2efe6" stroke="#1a1a1a" ' +
    'stroke-width="3"/><path d="M14 30h56M26 10v12M58 10v12" stroke="#1a1a1a" stroke-width="3"/>' +
    '<path d="M22 40h40M22 50h40M22 60h28" stroke="#1a1a1a" stroke-width="2" opacity=".5"/>' +
    '<path d="M70 44l8-6 4 10 6-8 4 10" fill="none" stroke="#1a1a1a" stroke-width="3"/>' +
    '<circle cx="86" cy="62" r="14" fill="#f2efe6" stroke="#1a1a1a" stroke-width="3"/>' +
    '<path d="M86 62v-9M86 62l6 4" stroke="#1a1a1a" stroke-width="3"/>',
  pizza:
    '<circle cx="50" cy="56" r="32" fill="#f2efe6" stroke="#1a1a1a" stroke-width="3"/>' +
    Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return `<path d="M50 56L${(50 + Math.cos(a) * 32).toFixed(1)} ` +
        `${(56 + Math.sin(a) * 32).toFixed(1)}" stroke="#1a1a1a" stroke-width="1.2"/>`;
    }).join('') +
    '<rect x="30" y="8" width="40" height="10" fill="#1a1a1a"/><path d="M34 18v8M66 18v8" ' +
    'stroke="#1a1a1a" stroke-width="3"/><rect x="32" y="24" width="36" height="6" rx="3" ' +
    'fill="#f2efe6" stroke="#1a1a1a" stroke-width="2"/>',
  postcard:
    '<rect x="8" y="22" width="84" height="56" fill="#f2efe6" stroke="#1a1a1a" stroke-width="3"/>' +
    '<path d="M50 30v42M56 44h26M56 54h26M56 64h20" stroke="#1a1a1a" stroke-width="2"/>' +
    '<path d="M16 32h26M16 40h22M16 48h24" stroke="#1a1a1a" stroke-width="2" opacity=".5"/>' +
    '<rect x="66" y="27" width="20" height="14" fill="#f2efe6" stroke="#1a1a1a" stroke-width="2" ' +
    'stroke-dasharray="2 2"/><path d="M68 34q8-7 16 0q-8 7-16 0z" fill="none" stroke="#1a1a1a" ' +
    'stroke-width="1.6"/><circle cx="76" cy="34" r="2.4" fill="#1a1a1a"/>',
  switch:
    '<rect x="30" y="14" width="40" height="58" rx="4" fill="#f2efe6" stroke="#1a1a1a" ' +
    'stroke-width="3"/><rect x="43" y="26" width="14" height="22" rx="3" fill="#1a1a1a"/>' +
    '<rect x="24" y="78" width="52" height="14" fill="#f2efe6" stroke="#1a1a1a" ' +
    'stroke-width="2"/>',
} as const;

/** The back cover of the zine with the lift strip above it (s09b). */
export function createFieldGuide(shot: () => TimedShot | undefined): {
  strip: HTMLElement;
  back: HTMLElement;
  update(localS: number): void;
} {
  const strip = el('div', 'op-strip');
  const floor = el('div', 'op-floor', strip);
  const hands = el('div', 'op-hands', strip);
  hands.innerHTML =
    '<svg viewBox="0 0 200 60" aria-hidden="true"><path d="M20 52q10-30 34-34" fill="none" ' +
    'stroke="#1a1a1a" stroke-width="5" stroke-linecap="round"/><path d="M180 52q-10-30-34-34" ' +
    'fill="none" stroke="#1a1a1a" stroke-width="5" stroke-linecap="round"/>' +
    '<rect class="op-flip" x="62" y="8" width="76" height="46" fill="#f7931a" stroke="#1a1a1a" ' +
    'stroke-width="3"/></svg>';
  el('div', 'op-doors', strip);
  const back = el('div', 'op-back');
  el('div', 'op-back-title', back, lineText('zine.back.title'));
  const grid = el('div', 'op-grid', back);
  const keys = ['zine.back.1', 'zine.back.2', 'zine.back.3', 'zine.back.4'] as const;
  const arts = [FIELD_ART.calendar, FIELD_ART.pizza, FIELD_ART.postcard, FIELD_ART.switch];
  const cells = keys.map((key, i) => {
    const cell = el('div', 'op-cell', grid);
    const art = el('div', 'op-art', cell);
    art.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${arts[i]}${
      i === 3 ? '<text x="50" y="89" text-anchor="middle" font-size="9" font-weight="700" ' +
        'fill="#1a1a1a"></text>' : ''}</svg>`;
    const label = art.querySelector('text');
    if (label) label.textContent = lineText('office.s05b.switch');
    const caption = el('div', 'op-cell-text', cell, lineText(key));
    return { key, caption };
  });
  const foot = el('div', 'op-foot', back, lineText('zine.back.foot'));
  const floorStart = Number(lineText('office.lift.floor')) || 4;
  return {
    strip,
    back,
    update(localS: number): void {
      const timed = shot();
      const visible = new Set(timed ? cuesAt(timed, localS, null).map((cue) => cue.key) : []);
      for (const { key, caption } of cells) {
        caption.classList.toggle('op-hidden', !visible.has(key));
      }
      foot.classList.toggle('op-hidden', !visible.has('zine.back.foot'));
      const level = Math.max(floorStart - Math.floor(localS / 3.5), 0);
      floor.textContent = String(level);
    },
  };
}

/** The zine's front cover, close: title, sub line, the orange seal sticker (s09c). */
export function createZineCover(): HTMLElement {
  const cover = el('div', 'op-cover');
  el('div', 'op-staple', cover);
  el('div', 'op-cover-title', cover, lineText('zine.z0.title'));
  el('div', 'op-cover-sub', cover, lineText('zine.z0.sub'));
  const seal = el('div', 'op-seal', cover);
  seal.innerHTML = sealSvg(sealGlyph(SENDER_SEED));
  el('div', 'op-seal-tag', seal, lineText('zine.cover.seal'));
  return cover;
}
