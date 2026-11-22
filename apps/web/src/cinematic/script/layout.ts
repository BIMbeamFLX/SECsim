/**
 * Layout limits of intro texts (INTRO.md rule 1.9): characters per line times lines, checked
 * by a greedy word wrap. Balloons and boxes grow with their text inside these limits; a text
 * that does not fit is a script error, found by the tests before it reaches the screen.
 */
import type { LineType } from './lines';

/** Characters per line and lines of one text box. */
export interface WrapLimit {
  readonly cols: number;
  readonly rows: number;
}

/** Limit per text type; null: no limit and no reading time (signs, holds, UI). */
export const WRAP_LIMITS: Readonly<Record<LineType, WrapLimit | null>> = {
  balloon: { cols: 28, rows: 3 },
  thought: { cols: 28, rows: 3 },
  pa: { cols: 28, rows: 3 },
  whisper: { cols: 28, rows: 3 },
  muffled: { cols: 28, rows: 3 },
  napkin: { cols: 28, rows: 3 },
  caption: { cols: 36, rows: 3 },
  quote: { cols: 36, rows: 3 },
  label: { cols: 36, rows: 2 },
  phone: { cols: 32, rows: 6 },
  zine: { cols: 40, rows: 3 },
  card: { cols: 34, rows: 2 },
  sfx: { cols: 24, rows: 1 },
  verb: { cols: 12, rows: 1 },
  subtitle: { cols: 50, rows: 1 },
  source: null,
  sign: null,
  hold: null,
  hint: null,
  ui: null,
};

/** Greedy word wrap at `cols` characters; a word longer than a line stands alone. */
export function wrapWords(text: string, cols: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(' ')) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= cols) current = candidate;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** True if the text fits the limit of its type (always true for types without a limit). */
export function fitsLimit(text: string, type: LineType): boolean {
  const limit = WRAP_LIMITS[type];
  if (!limit) return true;
  const lines = wrapWords(text, limit.cols);
  return lines.length <= limit.rows && lines.every((line) => line.length <= limit.cols);
}

/** Widest wrapped line in characters, the width a balloon grows to (at least 1). */
export function wrappedWidth(text: string, type: LineType): number {
  const limit = WRAP_LIMITS[type];
  if (!limit) return Math.max(text.length, 1);
  return Math.max(1, ...wrapWords(text, limit.cols).map((line) => line.length));
}
