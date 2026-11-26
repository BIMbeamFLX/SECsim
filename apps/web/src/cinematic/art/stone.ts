/**
 * The seal stone (Felix, 2026-11-26): a hand-sized carved stone with "600 000 000 000" and
 * "www.600.wtf" engraved in its rough rim and a polished stamp face in the middle. The face is
 * blank until the player rolls; then it carries the player's own seal (a glyph from a seed,
 * never a key). Drawn in SVG for the SEAL! tray (minigames/seal-view.ts) and Gigi's split in
 * s22 (art/insets.ts), so both show the same stone.
 */
import { sealGlyph, sealSvg } from '../engine/glyph';

/** The two engravings on the stone, top and bottom of the rim. */
export const STONE_TEXT = { number: '600 000 000 000', url: 'www.600.wtf' } as const;

/** Size of the stone drawing (viewBox). */
export const STONE_ART = { width: 160, height: 140 } as const;

const INK = '#141414';
const PURPLE = '#7a3ee0';
const BODY = '#7d7a74';
const FACET = '#98948c';
const FACE = '#d3cdc0';
const CARVE = '#2b2926';
const LIGHT = '#c9c4ba';

/** Basalt flecks on the body: fixed positions, so the stone looks the same everywhere. */
const FLECKS: readonly (readonly [number, number, number, string])[] = [
  [30, 52, 1.6, '#615d58'],
  [134, 60, 1.4, '#615d58'],
  [124, 98, 1.8, '#b0aba2'],
  [36, 96, 1.3, '#b0aba2'],
  [118, 40, 1.1, '#615d58'],
  [44, 40, 1.2, '#b0aba2'],
  [140, 84, 1.0, '#615d58'],
  [24, 76, 1.1, '#615d58'],
];

/** One engraving: a light lower edge under dark letters, so they read as cut into the stone. */
function carved(text: string, y: number, size: number, length: number): string {
  const attrs =
    `x="80" text-anchor="middle" font-size="${size}" font-weight="800" ` +
    'font-family="system-ui, Arial, sans-serif" letter-spacing="0.4" ' +
    `textLength="${length}" lengthAdjust="spacingAndGlyphs"`;
  return (
    `<text ${attrs} y="${(y + 0.9).toFixed(1)}" fill="${LIGHT}">${text}</text>` +
    `<text ${attrs} y="${y}" fill="${CARVE}">${text}</text>`
  );
}

/**
 * The seal stone from above: rough body, the two engravings, the polished stamp face. With a
 * seed the face shows that seal in purple at `engraved` opacity (0 to 1); without one it is blank.
 */
export function stoneSvg(seed: string | null, engraved = 1): string {
  const glyph = seed ? sealSvg(sealGlyph(seed), PURPLE) : '';
  const face = glyph
    ? glyph.replace(
        '<svg ',
        `<svg x="54" y="46" width="52" height="52" opacity="${engraved}" class="stone-glyph" `,
      )
    : '';
  const flecks = FLECKS.map(
    ([x, y, r, fill]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`,
  ).join('');
  return (
    `<svg viewBox="0 0 ${STONE_ART.width} ${STONE_ART.height}" aria-hidden="true">` +
    `<ellipse cx="82" cy="130" rx="66" ry="8" fill="rgb(0 0 0 / 22%)"/>` +
    // Body: a flat river stone, lopsided, with a chipped edge on the right.
    `<path d="M20 50C14 22 48 10 82 11C118 12 148 24 148 58C150 92 140 122 100 127` +
    `C66 131 24 126 15 96C10 78 22 66 20 50Z" fill="${BODY}" stroke="${INK}" ` +
    'stroke-width="3.5" stroke-linejoin="round"/>' +
    // Lit top facet.
    `<path d="M28 50C24 28 52 19 82 19C114 20 139 30 139 58C141 88 132 114 100 118` +
    `C68 121 32 117 24 94C20 80 30 66 28 50Z" fill="${FACET}"/>` +
    `<path d="M147 70l-7 4 3 7M18 88l6-2" fill="none" stroke="${INK}" stroke-width="1.6" ` +
    'stroke-linecap="round"/>' +
    flecks +
    // Polished stamp face.
    `<circle cx="80" cy="72" r="29" fill="${FACE}" stroke="${INK}" stroke-width="2.5"/>` +
    `<circle cx="80" cy="72" r="25.5" fill="none" stroke="${LIGHT}" stroke-width="1.2"/>` +
    face +
    carved(STONE_TEXT.number, 38, 13, 106) +
    carved(STONE_TEXT.url, 114, 12, 82) +
    '</svg>'
  );
}
