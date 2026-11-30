/**
 * The seal stone (Felix, 2026-11-26), from the photographed 600.wtf stone: "600 000 000 000"
 * and "www.600.wtf" engraved on the outside, and on the other side a polished stamp face that
 * carries the player's key, the pattern rolled with the die (a glyph from a seed). Shared by
 * the SEAL! tray (minigames/seal-view.ts) and Gigi's forecourt inset in s22 (art/insets.ts).
 */
import { sealGlyph, sealSvg } from '../engine/glyph';
import stoneUrl from './sacred-stone.webp?url';

/** The two engravings on the outside of the stone. */
export const STONE_TEXT = { number: '600 000 000 000', url: 'www.600.wtf' } as const;

/** Size of the stone drawing (viewBox). */
export const STONE_ART = { width: 160, height: 140 } as const;

/** Where the photographed outside sits in the drawing. */
export const STONE_PHOTO = { x: 8, y: 1, width: 105, height: 133 } as const;

/** The other side, turned up beside it: the polished stamp face (centre and radius). */
export const STONE_FACE = { cx: 136, cy: 92, r: 17 } as const;

const PURPLE = '#7a3ee0';
const INK = '#141414';
const CARVE = '#2b2926';
const LIGHT = '#c9c4ba';

/** The URL cut into the free lower part of the photographed stone. */
function engravedUrl(): string {
  const attrs =
    'x="61" text-anchor="middle" font-size="9" font-weight="800" ' +
    'font-family="system-ui, Arial, sans-serif" textLength="58" lengthAdjust="spacingAndGlyphs"';
  return (
    `<text ${attrs} y="119.8" fill="${LIGHT}" opacity="0.55">${STONE_TEXT.url}</text>` +
    `<text ${attrs} y="119" fill="${CARVE}" opacity="0.85">${STONE_TEXT.url}</text>`
  );
}

/** The underside: a small grey stone with the polished stamp face, blank or sealed. */
function stampSide(glyph: string): string {
  const { cx, cy, r } = STONE_FACE;
  return (
    `<g class="stone-back">` +
    `<path d="M${cx - 22} ${cy - 6}C${cx - 24} ${cy - 26} ${cx + 18} ${cy - 30} ${cx + 22} ${cy - 8}` +
    `C${cx + 26} ${cy + 14} ${cx + 12} ${cy + 26} ${cx - 4} ${cy + 25}` +
    `C${cx - 20} ${cy + 24} ${cx - 21} ${cy + 10} ${cx - 22} ${cy - 6}Z" fill="#7d7a74" ` +
    `stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#d3cdc0" stroke="${INK}" stroke-width="1.6"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r - 2.5}" fill="none" stroke="${LIGHT}" stroke-width="0.9"/>` +
    glyph +
    // A turn arrow: this is the same stone, other side up.
    `<path d="M${cx - 14} ${cy - 34}q14 -8 28 0" fill="none" stroke="${INK}" stroke-width="1.4" ` +
    `stroke-linecap="round"/><path d="M${cx + 14} ${cy - 34}l-4.5 -0.6l2.4 3.8z" fill="${INK}"/>` +
    `</g>`
  );
}

/**
 * The seal stone: the photographed outside with both engravings, and its stamp face beside it.
 * With a seed the face shows that seal in purple at `engraved` opacity (0 to 1); without one it
 * is blank.
 */
export function stoneSvg(seed: string | null, engraved = 1): string {
  const { cx, cy, r } = STONE_FACE;
  const size = (r - 3) * 2;
  const glyph = seed
    ? sealSvg(sealGlyph(seed), PURPLE).replace(
        '<svg ',
        `<svg x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" ` +
          `class="stone-glyph" opacity="${engraved}" `,
      )
    : '';
  const p = STONE_PHOTO;
  return (
    `<svg viewBox="0 0 ${STONE_ART.width} ${STONE_ART.height}" aria-hidden="true">` +
    `<title>${STONE_TEXT.number}</title>` +
    `<image href="${stoneUrl}" x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}"/>` +
    engravedUrl() +
    stampSide(glyph) +
    '</svg>'
  );
}
