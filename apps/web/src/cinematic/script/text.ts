/**
 * From line keys to timed texts: resolves quote slots and templates and lays out the reading
 * chain of a shot (INTRO.md rule 1.10). Pure, so the tests repeat every check in Node.
 */
import type { ResolvedCue, ShotSpec, TextCue, TextCueSpec } from '../engine/types';
import { fillTemplate, type LineDef, line } from './lines';
import { isFilled, isQuoteSlot, quoteCredit, quoteText } from './quotes';
import {
  type ChainMode,
  type ChainStep,
  chainNeedS,
  READING,
  readingChain,
  readS,
} from './reading';

/** Seconds into a shot of its first timed text when the shot names none. */
export const DEFAULT_TEXT_AT_S = 0.3;

/** The words a line shows: the filled quote of its slot, else its text; templates filled. */
export function lineText(key: string, values?: Readonly<Record<string, string>>): string {
  if (isQuoteSlot(key)) {
    const quote = quoteText(key) ?? '';
    const credit = quoteCredit(key);
    return credit ? `${quote} ${credit}` : quote;
  }
  const def = line(key);
  const slotted = def.slot ? quoteText(def.slot) : null;
  const text = slotted ?? def.text;
  return values ? fillTemplate(text, values) : text;
}

/** The words of a line without the source line of its quote (lettering puts that below). */
export function lineWords(key: string, values?: Readonly<Record<string, string>>): string {
  if (isQuoteSlot(key)) return quoteText(key) ?? '';
  return lineText(key, values);
}

/**
 * The source line of the quote a line shows: a quote slot used as a key, or a line whose slot
 * is filled. Null while it shows its own words. Every place that shows such a line shows its
 * source too (lettering, signs, holds, zine pages, subtitles).
 */
export function lineCredit(key: string): string | null {
  if (isQuoteSlot(key)) return quoteCredit(key);
  const slot = line(key).slot;
  return slot ? quoteCredit(slot) : null;
}

/** A line and the source of its quote as one text (subtitles, holds, reading times). */
export function lineWithCredit(key: string, values?: Readonly<Record<string, string>>): string {
  if (isQuoteSlot(key)) return lineText(key, values);
  const credit = lineCredit(key);
  const words = lineText(key, values);
  return credit ? `${words} ${credit}` : words;
}

/** True if a line gives way to a filled quote (LineDef.yieldsTo) and is not shown. */
export function lineYields(key: string): boolean {
  if (isQuoteSlot(key)) return false;
  const slot = line(key).yieldsTo;
  return slot !== undefined && isFilled(slot);
}

/** The words of a line with the longest template values, for layout and reading checks. */
export function checkText(key: string): string {
  if (isQuoteSlot(key)) return lineText(key);
  const def = line(key);
  return lineText(key, def.sample);
}

/** A cue in its long form. */
function specOf(cue: Exclude<TextCue, { pause: number }>): TextCueSpec {
  return typeof cue === 'string' ? { key: cue } : cue;
}

/** Line of a cue key; quote slots behave as quote lines timed with their source. */
function defOf(key: string): Pick<LineDef, 'type' | 'speaker' | 'mode'> {
  if (isQuoteSlot(key)) return { type: 'quote', speaker: null, mode: 'seq' };
  return line(key);
}

/** Chain mode and variant of a line. */
function modeOf(def: Pick<LineDef, 'mode'>): { mode: ChainMode; variant: string | null } {
  const mode = def.mode ?? 'seq';
  if (mode.startsWith('variant:')) return { mode: 'seq', variant: mode.slice('variant:'.length) };
  return { mode: mode as ChainMode, variant: null };
}

/** Result variants named by the lines of a shot ('none', 'some'), in order. */
export function variantsOf(spec: Pick<ShotSpec, 'text'>): string[] {
  const names: string[] = [];
  for (const cue of spec.text ?? []) {
    if (typeof cue !== 'string' && 'pause' in cue) continue;
    const { variant } = modeOf(defOf(specOf(cue).key));
    if (variant && !names.includes(variant)) names.push(variant);
  }
  return names;
}

/** Chain steps of a shot for one variant: timed lines in order, beats as pauses. */
function stepsOf(
  spec: Pick<ShotSpec, 'text'>,
  variant: string | null,
  sample: boolean,
): ChainStep[] {
  const steps: ChainStep[] = [];
  for (const cue of spec.text ?? []) {
    if (typeof cue !== 'string' && 'pause' in cue) {
      steps.push({ pauseS: cue.pause });
      continue;
    }
    const item = specOf(cue);
    if (item.at !== undefined || item.prop || lineYields(item.key)) continue;
    const def = defOf(item.key);
    const own = modeOf(def);
    if (own.variant && own.variant !== variant) continue;
    const credit = isQuoteSlot(item.key) ? null : lineCredit(item.key);
    const words = sample ? checkText(item.key) : lineText(item.key, item.values);
    const text = credit ? `${words} ${credit}` : words;
    steps.push({ key: item.key, text, mode: own.mode });
  }
  return steps;
}

/** Seconds a shot's text needs: the longest variant's chain plus the tail (rule 1.10). */
export function shotNeedS(spec: Pick<ShotSpec, 'text' | 'textAt' | 'kind'>): number {
  const start = spec.textAt ?? DEFAULT_TEXT_AT_S;
  const modes: ChainMode[] =
    spec.kind === 'play' ? ['seq', 'with-previous', 'pre'] : ['seq', 'with-previous'];
  let worst = 0;
  for (const variant of [null, ...variantsOf(spec)]) {
    const chain = readingChain(stepsOf(spec, variant, true), start, modes);
    worst = Math.max(worst, chainNeedS(chain));
  }
  return worst;
}

/** End of the pre-roll of a play shot, seconds into the shot (0 without one). */
export function preRollS(spec: Pick<ShotSpec, 'text' | 'textAt'>): number {
  const chain = readingChain(stepsOf(spec, null, true), spec.textAt ?? DEFAULT_TEXT_AT_S, [
    'pre',
  ]);
  return chain.items.length === 0 ? 0 : chain.endS;
}

/**
 * Timed texts of a shot. Chained lines appear at their chain time and stay to the end of the
 * shot (a comic keeps its balloons); cues with `at` appear then; glance items without `at`
 * appear at the start. Variant lines get the chain of their own variant.
 */
export function resolveCues(
  spec: Pick<ShotSpec, 'text' | 'textAt' | 'kind'>,
  durationS: number,
): ResolvedCue[] {
  const start = spec.textAt ?? DEFAULT_TEXT_AT_S;
  const modes: ChainMode[] =
    spec.kind === 'play' ? ['seq', 'with-previous', 'pre'] : ['seq', 'with-previous'];
  const timing = new Map<string, { atS: number; durationS: number }>();
  for (const variant of [null, ...variantsOf(spec)]) {
    const chain = readingChain(stepsOf(spec, variant, false), start, modes);
    for (const item of chain.items) {
      for (const key of item.keys) {
        if (!timing.has(key)) timing.set(key, { atS: item.atS, durationS: item.durationS });
      }
    }
  }
  const cues: ResolvedCue[] = [];
  for (const cue of spec.text ?? []) {
    if (typeof cue !== 'string' && 'pause' in cue) continue;
    const item = specOf(cue);
    // A line that gives way to a filled quote is not on the page at all.
    if (lineYields(item.key)) continue;
    const def = defOf(item.key);
    const { mode, variant } = modeOf(def);
    const text = lineWithCredit(item.key, item.values);
    const glance = mode === 'glance' || mode === 'play';
    const chained = timing.get(item.key);
    const atS = item.at ?? chained?.atS ?? 0;
    const reading = glance ? 0 : readS(text);
    const shown = item.for !== undefined ? Math.max(item.for, reading) : reading;
    cues.push({
      key: item.key,
      type: def.type,
      speaker: def.speaker,
      text,
      atS,
      durationS: chained && item.at === undefined ? chained.durationS : shown,
      untilS: item.until ?? durationS,
      offS: item.off ?? null,
      anchor: item.anchor ?? def.speaker,
      panel: item.panel ?? null,
      place: item.place ?? null,
      pos: item.pos ?? null,
      glance,
      prop: item.prop === true,
      byGame: item.byGame === true,
      variant,
      phase: mode === 'pre' ? 'pre' : mode === 'play' ? 'play' : 'film',
    });
  }
  return cues;
}

/** Reading time of a zine page: its lines as one block, at least 2.5 s (INTRO.md, zine). */
export function pageReadS(texts: readonly string[]): number {
  const chars = texts.reduce((sum, text) => sum + text.length, 0);
  const extra = READING.gapS * Math.max(texts.length - 1, 0);
  return Math.max(2.5, READING.baseS + chars / READING.cps + extra);
}
