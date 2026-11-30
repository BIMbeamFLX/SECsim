/** Original 600.wtf stone shared by the SEAL! tray and Gigi's forecourt inset. */
import { sealGlyph, sealSvg } from '../engine/glyph';
import stoneUrl from './sacred-stone.webp?url';

export const STONE_TEXT = { number: '600 000 000 000', url: 'www.600.wtf' } as const;
export const STONE_ART = { width: 160, height: 140 } as const;

/** The photographed inscription stays visible as the player's ink impression develops. */
export function stoneSvg(seed: string | null, engraved = 1): string {
  const print = seed ? sealSvg(sealGlyph(seed), '#7a3ee0').replace('<svg ',
    `<svg x="108" y="72" width="49" height="49" class="stone-glyph" opacity="${engraved}" `) : '';
  return `<svg viewBox="0 0 160 140" aria-hidden="true"><title>${STONE_TEXT.number}</title>` +
    `<image href="${stoneUrl}" x="8" y="1" width="105" height="133"/>${print}` +
    `<text x="61" y="137" text-anchor="middle" font-family="monospace" font-size="10" ` +
    `font-weight="bold" fill="#141414" stroke="#efebe3" stroke-width="2" paint-order="stroke">${STONE_TEXT.url}</text></svg>`;
}
