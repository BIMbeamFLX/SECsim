/** Whether the intro plays: URL override, first-visit flag in localStorage, automation guard. */

/**
 * localStorage key; the value 'seen' means the intro ended or was skipped once. Version 2 of
 * the intro has its own key, so everyone who saw v1 sees v2 once (INTRO.md rule 1.3).
 */
export const INTRO_STORAGE_KEY = 'secsim.intro.v2';

/** Value stored under INTRO_STORAGE_KEY. */
export const INTRO_SEEN = 'seen';

/** URL parameters of automated or developer runs; they suppress the automatic intro. */
export const DEV_PARAMS = ['photo', 'layers', 'hud', 'world', 'time', 'step'] as const;

/** The part of Storage the intro uses. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** What ?intro= asks for: 1 forces, 0 never plays, anything else is automatic. */
export type IntroMode = 'auto' | 'force' | 'never';

/** False with ?comic=0: the studio stage keeps the v1 grade, texts run as subtitles. */
export function comicEnabled(search: string): boolean {
  return new URLSearchParams(search).get('comic') !== '0';
}

/** Read ?intro=1 / ?intro=0. */
export function introMode(search: string): IntroMode {
  const value = new URLSearchParams(search).get('intro');
  if (value === '1') return 'force';
  if (value === '0') return 'never';
  return 'auto';
}

/** Storage from a getter that may throw (blocked site data, sandboxed frames); null then. */
export function safeStorage(getter: () => StorageLike | null | undefined): StorageLike | null {
  try {
    return getter() ?? null;
  } catch {
    return null;
  }
}

/** True if the flag is set; false if unset or storage is unavailable or throws. */
export function hasSeenIntro(storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(INTRO_STORAGE_KEY) === INTRO_SEEN;
  } catch {
    return false;
  }
}

/** Set the flag; false if storage is unavailable or throws (the intro then plays again). */
export function markIntroSeen(storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    storage.setItem(INTRO_STORAGE_KEY, INTRO_SEEN);
    return true;
  } catch {
    return false;
  }
}

/**
 * Decide whether to play: ?intro=1 always, ?intro=0 never; otherwise only on the first visit
 * of a plain URL that no automation drives.
 */
export function shouldPlayIntro(
  search: string,
  storage: StorageLike | null,
  automated = false,
): boolean {
  const mode = introMode(search);
  if (mode !== 'auto') return mode === 'force';
  if (automated) return false;
  const params = new URLSearchParams(search);
  if (DEV_PARAMS.some((name) => params.has(name))) return false;
  return !hasSeenIntro(storage);
}
