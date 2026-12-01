/**
 * Pictures of the crew logbook below the asset base (art2d.ts): the header strip behind the
 * title, a crest at the start of each week row and the inked stamp frame behind "Got it" and
 * "Heard". Rows keep their plain look while a picture loads and for good when it fails.
 */
import { type Art2dKey, cssUrl, withArt2d } from '../art2d';

/**
 * Crest of each week. Week 6 has only the blank sealed crest (wax over the middle): it stays the
 * same before and after week 6, so the logbook never hints at the finale.
 */
export const CREST_ART = {
  1: 'ui-crests-w1',
  2: 'ui-crests-w2',
  3: 'ui-crests-w3',
  4: 'ui-crests-w4',
  5: 'ui-crests-w5',
  6: 'ui-crests-w6',
} as const satisfies Record<number, Art2dKey>;

/**
 * Shown size of a crest, CSS pixels: at 24 px the painted motifs (stone, noticeboard, door,
 * antenna, hands) read as blobs; from about 32 px they can be told apart (missions.css).
 */
export const CREST_PX = 36;

/** The header strip (`b3-log-header`): log, quill, rope and seal stone; the title is text. */
export const LOG_HEADER_ART = 'ui-log-header' satisfies Art2dKey;

/** Shown size of the header strip, CSS pixels: half its master (missions.css). */
export const LOG_HEADER_PX = { width: 358, height: 100 } as const;

/** The rubber-stamp frame, a white mask the stamp's colour fills (missions.css). */
export const STAMP_ART = 'ui-stamp' satisfies Art2dKey;

/** Crest of a week, or null for a week the logbook does not know. */
export function crestArt(week: number): Art2dKey | null {
  return CREST_ART[week as keyof typeof CREST_ART] ?? null;
}

const loaded = new Map<Art2dKey, string>();

/** URL of the header strip once it has loaded, else null. */
export function logHeaderUrl(): string | null {
  return loaded.get(LOG_HEADER_ART) ?? null;
}

/** Mark the header strip as loaded (tests). */
export function setLogHeader(url: string | null): void {
  if (url) loaded.set(LOG_HEADER_ART, url);
  else loaded.delete(LOG_HEADER_ART);
}

/** URL of a crest that has loaded, or null while it loads or when it failed. */
export function crestUrl(week: number): string | null {
  const key = crestArt(week);
  return key ? (loaded.get(key) ?? null) : null;
}

/** Mark a crest as loaded (the loader below, and tests). */
export function setCrest(week: number, url: string | null): void {
  const key = crestArt(week);
  if (!key) return;
  if (url) loaded.set(key, url);
  else loaded.delete(key);
}

/**
 * Load the logbook pictures once. The stamp goes onto root as a CSS variable plus a class;
 * `redraw` runs after the header or a crest has arrived, so an open logbook can draw it.
 */
export function useLogbookArt(root: HTMLElement, redraw: () => void): void {
  void withArt2d(STAMP_ART, (url) => {
    root.style.setProperty('--logbook-stamp-art', cssUrl(url));
    root.classList.add('logbook-stamp-art');
  });
  for (const key of [LOG_HEADER_ART, ...Object.values(CREST_ART)] as Art2dKey[]) {
    if (loaded.has(key)) continue;
    void withArt2d(key, (url) => {
      loaded.set(key, url);
      redraw();
    });
  }
}
