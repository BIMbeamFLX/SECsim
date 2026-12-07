/**
 * The seal stone (Felix, 2026-11-26): "600 000 000 000" and "www.600.wtf" engraved on the
 * outside, and on the other side a flat stamp face that carries the player's key, the pattern
 * rolled with the die (a glyph from a seed). Both views are painted (art2d.ts: seal-stone
 * outside and face, blank); the engravings and the key are always set by code on top. Until the
 * paintings load, and when they fail, code draws both views. Shared by the SEAL! tray
 * (minigames/seal-view.ts) and Gigi's forecourt inset in s22 (art/insets.ts).
 */
import { type Art2dKey, art2dUrl, loadArt2d } from '../../art2d';
import { sealGlyph, sealSvg } from '../engine/glyph';

/** The two engravings on the outside of the stone. */
export const STONE_TEXT = { number: '600 000 000 000', url: 'www.600.wtf' } as const;

/** Size of the stone drawing (viewBox). */
export const STONE_ART = { width: 160, height: 140 } as const;

/** Where the outside view sits in the drawing (the aspect of its 320x400 painting). */
export const STONE_OUTSIDE = { x: 4, y: 2, width: 108, height: 135 } as const;

/** The other side, turned up beside it: the flat stamp face (centre and radius). */
export const STONE_FACE = { cx: 136, cy: 92, r: 17 } as const;

/** Where the face view sits in the drawing, centred on the stamp face. */
export const STONE_FACE_VIEW = { x: 114, y: 64.5, width: 44, height: 55 } as const;

/** The painted views (art2d.ts asset ids). */
export const STONE_ART_KEYS = {
  outside: 'seal-stone-outside',
  face: 'seal-stone-face',
} as const satisfies Record<string, Art2dKey>;

/** What a seal signs: a Nostr note or a Bitcoin transaction. */
export type SealSigns = 'nostr' | 'bitcoin';

/** Ink of the seal by what it signs (Felix 2026-11-30): purple for Nostr, orange for Bitcoin. */
export const SEAL_INK = { nostr: '#7a3ee0', bitcoin: '#f7931a' } as const satisfies Record<
  SealSigns,
  string
>;

/** The ink pad by what the seal signs (art2d.ts asset ids). */
export const INK_PAD_ART = {
  nostr: 'seal-ink-pad-purple',
  bitcoin: 'seal-ink-pad-orange',
} as const satisfies Record<SealSigns, Art2dKey>;

/** URLs of the loaded paintings; null draws that view in code. */
export interface StoneArt {
  readonly outside: string | null;
  readonly face: string | null;
}

/** No paintings: both views in code. */
export const NO_STONE_ART: StoneArt = { outside: null, face: null };

/** Load both paintings; a view whose painting fails stays null (code). */
export async function loadStoneArt(): Promise<StoneArt> {
  const [outside, face] = await Promise.all([
    loadArt2d(STONE_ART_KEYS.outside),
    loadArt2d(STONE_ART_KEYS.face),
  ]);
  return {
    outside: outside ? art2dUrl(STONE_ART_KEYS.outside) : null,
    face: face ? art2dUrl(STONE_ART_KEYS.face) : null,
  };
}

const PURPLE = SEAL_INK.nostr;
const INK = '#141414';
const CARVE = '#1e1c1a';
const LIGHT = '#d9d3c7';

/** An attribute value with its quotes and ampersands escaped. */
function attr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/** An image in a box of the drawing; the box has the painting's aspect, so nothing stretches. */
function painting(url: string, box: { x: number; y: number; width: number; height: number }) {
  return (
    `<image href="${attr(url)}" x="${box.x}" y="${box.y}" width="${box.width}" ` +
    `height="${box.height}" preserveAspectRatio="xMidYMid meet"/>`
  );
}

/** An egg-shaped stone filling a box: the code drawing of a view. */
function eggPath(box: { x: number; y: number; width: number; height: number }): string {
  const { x, y, width: w, height: h } = box;
  const cx = x + w / 2;
  const top = y + h * 0.04;
  const bottom = y + h * 0.96;
  const left = x + w * 0.06;
  const right = x + w * 0.94;
  const mid = y + h * 0.6;
  return (
    `M${cx} ${top}C${cx + w * 0.3} ${top} ${right} ${y + h * 0.3} ${right} ${mid}` +
    `C${right} ${y + h * 0.85} ${cx + w * 0.25} ${bottom} ${cx} ${bottom}` +
    `C${cx - w * 0.25} ${bottom} ${left} ${y + h * 0.85} ${left} ${mid}` +
    `C${left} ${y + h * 0.3} ${cx - w * 0.3} ${top} ${cx} ${top}Z`
  );
}

/** Text cut into the dark stone: light, freshly cut letters over a dark groove shadow. */
function engraving(text: string, x: number, y: number, size: number, length: number): string {
  const attrs =
    `x="${x}" text-anchor="middle" font-size="${size}" font-weight="700" ` +
    `font-family="'Chakra Petch', system-ui, Arial, sans-serif" textLength="${length}" ` +
    'lengthAdjust="spacingAndGlyphs"';
  return (
    `<text ${attrs} y="${(y + 0.9).toFixed(1)}" fill="${CARVE}" opacity="0.9">${text}</text>` +
    `<text ${attrs} y="${y}" fill="${LIGHT}" opacity="0.92">${text}</text>`
  );
}

/** The outside: painted or drawn, with both engravings set across its widest part. */
function outsideView(url: string | null): string {
  const box = STONE_OUTSIDE;
  const cx = box.x + box.width / 2;
  const stone = url
    ? painting(url, box)
    : `<path d="${eggPath(box)}" fill="#6d6964" stroke="${INK}" stroke-width="2" ` +
      'stroke-linejoin="round"/>';
  return (
    stone +
    engraving(STONE_TEXT.number, cx, box.y + box.height * 0.54, 11.5, box.width * 0.7) +
    engraving(STONE_TEXT.url, cx, box.y + box.height * 0.67, 9, box.width * 0.48)
  );
}

/** The underside: the stamp face, painted or drawn, blank or carrying the key. */
function faceView(url: string | null, glyph: string): string {
  const { cx, cy, r } = STONE_FACE;
  const face = url
    ? painting(url, STONE_FACE_VIEW)
    : `<path d="${eggPath(STONE_FACE_VIEW)}" fill="#7d7a74" stroke="${INK}" ` +
      'stroke-width="2" stroke-linejoin="round"/>' +
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#d3cdc0" stroke="${INK}" stroke-width="1.6"/>`;
  return (
    `<g class="stone-back">${face}${glyph}` +
    // A turn arrow: this is the same stone, other side up.
    `<path d="M${cx - 14} ${cy - 34}q14 -8 28 0" fill="none" stroke="${INK}" stroke-width="1.4" ` +
    `stroke-linecap="round"/><path d="M${cx + 14} ${cy - 34}l-4.5 -0.6l2.4 3.8z" fill="${INK}"/>` +
    `</g>`
  );
}

/** The key on the stamp face: the seal glyph in purple, cut in with a light edge. */
function keyOnFace(seed: string, engraved: number): string {
  const { cx, cy, r } = STONE_FACE;
  const size = (r - 3) * 2;
  const place = (ink: string, dx: number, extra: string): string =>
    sealSvg(sealGlyph(seed), ink).replace(
      '<svg ',
      `<svg x="${cx - size / 2 + dx}" y="${cy - size / 2 + dx}" width="${size}" ` +
        `height="${size}" ${extra}`,
    );
  return (
    place(LIGHT, 0.5, `opacity="${(engraved * 0.55).toFixed(2)}" `) +
    place(PURPLE, 0, `class="stone-glyph" opacity="${engraved}" `)
  );
}

/**
 * The seal stone: the outside with both engravings, and its stamp face beside it. With a seed
 * the face shows that key in purple at `engraved` opacity (0 to 1); without one it is blank.
 * `art` holds the loaded paintings (loadStoneArt); without them code draws the stone.
 */
export function stoneSvg(seed: string | null, engraved = 1, art: StoneArt = NO_STONE_ART): string {
  return (
    `<svg viewBox="0 0 ${STONE_ART.width} ${STONE_ART.height}" aria-hidden="true">` +
    `<title>${STONE_TEXT.number}</title>` +
    outsideView(art.outside) +
    faceView(art.face, seed ? keyOnFace(seed, engraved) : '') +
    '</svg>'
  );
}
