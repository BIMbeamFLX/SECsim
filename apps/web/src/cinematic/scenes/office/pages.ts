/**
 * DOM pages of the office act: the field guide on the back of the zine with the drawn lift
 * strip (s09b) and the zine's front cover with the sender's seal (s09c). Drawn in ink as SVG,
 * objects only, no figures, no logos; every word from lines.ts, shown at its cue time. The
 * calendar of mg1 is the DECLINE! minigame (minigames/decline-view.ts).
 */
import './pages.css';
import { ART2D, type Art2dKey, cssUrl, withArt2d } from '../../../art2d';
import { SENDER_SEED, sealGlyph, sealSvg } from '../../engine/glyph';
import { cuesAt } from '../../engine/timeline';
import type { TimedShot } from '../../engine/types';
import { lineText } from '../../script/text';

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

/** The painted field-guide objects (ORDERS-b3.md `b3-fg-objects`), in the order of the cells. */
export const FIELD_GUIDE_ART = [
  'intro-fieldguide-calendar',
  'intro-fieldguide-pizza',
  'intro-fieldguide-postcard',
  'intro-fieldguide-switch',
] as const satisfies readonly Art2dKey[];

/** The painted hands of the lift strip (`b3-fg-hands`): no card, the code's card flips between. */
export const FIELD_GUIDE_HANDS: Art2dKey = 'intro-fieldguide-hands';

/** viewBox of the lift strip's hands, the card's rect in it and the picture's empty card zone. */
export const HANDS_VIEW = { width: 200, height: 60 } as const;
export const HANDS_CARD = { x: 62, y: 8, width: 76, height: 46 } as const;
/** The zone of `b3-fg-hands` (640x192) that stays empty for the card: x, y, width, height. */
export const HANDS_CARD_ZONE_PX = [198, 26, 244, 147] as const;

/** The blank label plate of the painted switch (400x400 picture px): x, y, width, height. */
export const SWITCH_PLATE_PX = [128, 271, 142, 40] as const;

/**
 * Where the switch's plate word sits in the 100x100 viewBox of a cell: on the code drawing's
 * plate, or centred on the painted plate once the picture is in.
 */
export function switchLabel(painted: boolean): { x: number; y: number; size: number } {
  if (!painted) return { x: 50, y: 89, size: 9 };
  const [x, y, width, height] = SWITCH_PLATE_PX;
  const scale = 100 / ART2D[FIELD_GUIDE_ART[3]].width;
  const size = Math.round(height * scale * 0.7 * 10) / 10;
  return {
    x: Math.round((x + width / 2) * scale * 10) / 10,
    y: Math.round(((y + height / 2) * scale + size * 0.36) * 10) / 10,
    size,
  };
}

/** The drawing of a cell in its 100x100 viewBox: the painted object, or the code's ink. */
export function fieldArtMarkup(index: number, url: string | null): string {
  const ink = [FIELD_ART.calendar, FIELD_ART.pizza, FIELD_ART.postcard, FIELD_ART.switch];
  if (url === null) return ink[index];
  return `<image href="${attr(url)}" x="0" y="0" width="100" height="100"/>`;
}

/** A URL made safe for a double-quoted attribute. */
function attr(url: string): string {
  return url.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/** The two hands of the lift strip in its viewBox: the painted hands, or the code's strokes. */
export function handsMarkup(url: string | null): string {
  if (url === null) {
    return '<path d="M20 52q10-30 34-34" fill="none" stroke="#1a1a1a" stroke-width="5" ' +
      'stroke-linecap="round"/><path d="M180 52q-10-30-34-34" fill="none" stroke="#1a1a1a" ' +
      'stroke-width="5" stroke-linecap="round"/>';
  }
  return `<image href="${attr(url)}" x="0" y="0" width="${HANDS_VIEW.width}" ` +
    `height="${HANDS_VIEW.height}"/>`;
}

/** The back cover of the zine with the lift strip above it (s09b). */
export function createFieldGuide(shot: () => TimedShot | undefined): {
  strip: HTMLElement;
  back: HTMLElement;
  update(localS: number): void;
} {
  const strip = el('div', 'op-strip');
  const floor = el('div', 'op-floor', strip);
  const hands = el('div', 'op-hands', strip);
  const card = HANDS_CARD;
  hands.innerHTML =
    `<svg viewBox="0 0 ${HANDS_VIEW.width} ${HANDS_VIEW.height}" aria-hidden="true">` +
    `<g class="op-hand-art">${handsMarkup(null)}</g>` +
    `<rect class="op-flip" x="${card.x}" y="${card.y}" width="${card.width}" ` +
    `height="${card.height}" fill="#f7931a" stroke="#1a1a1a" stroke-width="3"/></svg>`;
  // The painted hands replace the strokes once they load; the card stays code and flips.
  void withArt2d(FIELD_GUIDE_HANDS, (url) => {
    const group = hands.querySelector('.op-hand-art');
    if (group) group.innerHTML = handsMarkup(url);
  });
  el('div', 'op-doors', strip);
  const back = el('div', 'op-back');
  el('div', 'op-back-title', back, lineText('zine.back.title'));
  const grid = el('div', 'op-grid', back);
  const keys = ['zine.back.1', 'zine.back.2', 'zine.back.3', 'zine.back.4'] as const;
  const cells = keys.map((key, i) => {
    const cell = el('div', 'op-cell', grid);
    const art = el('div', 'op-art', cell);
    const plate = switchLabel(false);
    art.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><g class="op-ink">${
      fieldArtMarkup(i, null)}</g>${
      i === 3 ? `<text x="${plate.x}" y="${plate.y}" text-anchor="middle" ` +
        `font-size="${plate.size}" font-weight="700" fill="#1a1a1a"></text>` : ''}</svg>`;
    const label = art.querySelector('text');
    if (label) label.textContent = lineText('office.s05b.switch');
    // The painted object replaces the ink once it loads; the switch's word moves onto its plate.
    void withArt2d(FIELD_GUIDE_ART[i], (url) => {
      const ink = art.querySelector('.op-ink');
      if (ink) ink.innerHTML = fieldArtMarkup(i, url);
      if (label) {
        const painted = switchLabel(true);
        label.setAttribute('y', String(painted.y));
        label.setAttribute('x', String(painted.x));
        label.setAttribute('font-size', String(painted.size));
      }
    });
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

/** The painted front cover (ORDERS-b4.md `b4-zine-cover`): orange paper and the staple, 16:9. */
export const ZINE_COVER_ART: Art2dKey = 'zine-cover';

/** The zine's front cover, close: title, sub line, the orange seal sticker (s09c). */
export function createZineCover(): HTMLElement {
  const cover = el('div', 'op-cover');
  el('div', 'op-staple', cover);
  // The painted cover lies under the code's grain once it has loaded and brings its own staple;
  // until then, and when it fails, the flat orange cover stays.
  void withArt2d(ZINE_COVER_ART, (url) => {
    cover.style.setProperty('--op-cover-art', cssUrl(url));
    cover.classList.add('op-painted');
  });
  el('div', 'op-cover-title', cover, lineText('zine.z0.title'));
  el('div', 'op-cover-sub', cover, lineText('zine.z0.sub'));
  const seal = el('div', 'op-seal', cover);
  seal.innerHTML = sealSvg(sealGlyph(SENDER_SEED));
  el('div', 'op-seal-tag', seal, lineText('zine.cover.seal'));
  return cover;
}
