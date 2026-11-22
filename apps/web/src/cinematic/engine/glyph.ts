/**
 * Seal glyphs: a round stamp drawn from a seed, like an identicon. The sender's seal on the
 * phone and on the zine come from one fixed throwaway seed; the player's seal (section B, the
 * SEAL minigame) from a throwaway seed of its own. A glyph is a picture of a key, never a key:
 * nothing here creates, stores or shows key material.
 */

/** Seed of the unknown sender's seal ("…c0ffee"); a fixed string, not a key. */
export const SENDER_SEED = 'secsim:intro:sender:c0ffee';

/** Bits of a seal: notches on the outer ring and a mirrored 5 x 5 core. */
export interface SealGlyph {
  readonly ring: readonly boolean[];
  readonly cells: readonly (readonly boolean[])[];
}

/** Number of notches on the ring. */
export const RING_NOTCHES = 24;

/** 32-bit FNV-1a hash of a string. */
function fnv(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic bit stream (xorshift32) from a seed string. */
function bits(seed: string): () => boolean {
  let state = fnv(seed) || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return (state & 1) === 1;
  };
}

/** The glyph of a seed: same seed, same seal. */
export function sealGlyph(seed: string): SealGlyph {
  const next = bits(seed);
  const ring = Array.from({ length: RING_NOTCHES }, () => next());
  const cells: boolean[][] = [];
  for (let row = 0; row < 5; row += 1) {
    const left = [next(), next(), next()];
    cells.push([left[0], left[1], left[2], left[1], left[0]]);
  }
  // The centre is always inked, so even a sparse seed reads as a stamp.
  cells[2][2] = true;
  return { ring, cells };
}

/** SVG markup of a seal in one ink colour on a transparent ground (viewBox 0 0 100 100). */
export function sealSvg(glyph: SealGlyph, ink = '#f7931a'): string {
  const parts: string[] = [
    `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`,
    `<circle cx="50" cy="50" r="46" fill="none" stroke="${ink}" stroke-width="5"/>`,
    `<circle cx="50" cy="50" r="35" fill="none" stroke="${ink}" stroke-width="2.5"/>`,
  ];
  glyph.ring.forEach((on, i) => {
    if (!on) return;
    const a = (i / RING_NOTCHES) * Math.PI * 2;
    const x1 = 50 + Math.sin(a) * 37.5;
    const y1 = 50 - Math.cos(a) * 37.5;
    const x2 = 50 + Math.sin(a) * 43;
    const y2 = 50 - Math.cos(a) * 43;
    parts.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" ` +
        `y2="${y2.toFixed(1)}" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`,
    );
  });
  const cell = 9;
  const x0 = 50 - (cell * 5) / 2;
  glyph.cells.forEach((row, r) =>
    row.forEach((on, c) => {
      if (!on) return;
      parts.push(
        `<rect x="${(x0 + c * cell).toFixed(1)}" y="${(x0 + r * cell).toFixed(1)}" ` +
          `width="${cell - 1}" height="${cell - 1}" rx="1.5" fill="${ink}"/>`,
      );
    }),
  );
  parts.push('</svg>');
  return parts.join('');
}
