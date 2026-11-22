/**
 * Reading time of intro texts (INTRO.md rule 1.10), as pure functions. A line stays at least
 * max(1.5 s, 0.4 s + characters / 15). Lines that appear one after another chain with 0.25 s
 * gaps; lines shown together count as one text plus 0.25 s per extra line; a shot needs its
 * chain plus a 0.3 s tail. So no text runs faster than 15 characters per second.
 */

/** Constants of the reading rule. */
export const READING = {
  /** Characters read per second. */
  cps: 15,
  /** Seconds added to every text for finding it on the page. */
  baseS: 0.4,
  /** Shortest time any text stays. */
  minS: 1.5,
  /** Gap between two texts of a chain. */
  gapS: 0.25,
  /** Time after the last text before the shot may end. */
  tailS: 0.3,
  /** One page turn of the zine. */
  turnS: 0.35,
} as const;

/** Seconds one text needs on screen. */
export function readS(text: string): number {
  return Math.max(READING.minS, READING.baseS + text.length / READING.cps);
}

/** Seconds for texts shown together: one text plus a gap per extra line. */
export function blockS(texts: readonly string[]): number {
  if (texts.length === 0) return 0;
  if (texts.length === 1) return readS(texts[0]);
  const chars = texts.reduce((sum, text) => sum + text.length, 0);
  const extra = READING.gapS * (texts.length - 1);
  return Math.max(READING.minS, READING.baseS + chars / READING.cps + extra);
}

/** How a text joins the reading chain of its shot. */
export type ChainMode = 'seq' | 'with-previous' | 'glance' | 'pre' | 'play';

/** One step of a chain: a text, or a timed beat without text (a click, a door). */
export type ChainStep =
  | { readonly key: string; readonly text: string; readonly mode: ChainMode }
  | { readonly pauseS: number };

/** One block of the chain: the keys shown together, when and for how long. */
export interface ChainItem {
  readonly keys: readonly string[];
  readonly atS: number;
  readonly durationS: number;
}

/** Result of a chain: where it ends and its blocks. */
export interface Chain {
  readonly endS: number;
  readonly items: readonly ChainItem[];
}

/**
 * Lay out a reading chain from startS. Only steps whose mode is in `modes` are timed; a
 * 'with-previous' step joins the block before it; a pause ends the block and adds its beat.
 */
export function readingChain(
  steps: readonly ChainStep[],
  startS: number,
  modes: readonly ChainMode[] = ['seq', 'with-previous'],
): Chain {
  let t = startS;
  const items: ChainItem[] = [];
  let block: { key: string; text: string }[] = [];
  const flush = (): void => {
    if (block.length === 0) return;
    const durationS = blockS(block.map((item) => item.text));
    if (items.length > 0) t += READING.gapS;
    items.push({ keys: block.map((item) => item.key), atS: t, durationS });
    t += durationS;
    block = [];
  };
  for (const step of steps) {
    if ('pauseS' in step) {
      flush();
      t += step.pauseS;
      continue;
    }
    if (!modes.includes(step.mode)) continue;
    if (step.mode === 'with-previous' && block.length > 0) block.push(step);
    else {
      flush();
      block = [step];
    }
  }
  flush();
  return { endS: t, items };
}

/** Seconds a shot needs for its chain: the chain end plus the tail (0 without text). */
export function chainNeedS(chain: Chain): number {
  return chain.items.length === 0 ? 0 : chain.endS + READING.tailS;
}

/** Share of a play window spent reading the lines allowed during play (rule 1.10, 45 %). */
export function readingShare(playTexts: readonly string[], windowS: number): number {
  if (!(windowS > 0)) return playTexts.length > 0 ? 1 : 0;
  return playTexts.reduce((sum, text) => sum + readS(text), 0) / windowS;
}
