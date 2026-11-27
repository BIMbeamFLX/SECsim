/**
 * Results of the intro minigames (INTRO.md section 5.2): what the player did, played or by
 * default. Kept per play in memory for the sets that call back to a game (paler Grey Gentlemen,
 * the tower, the seal on Gigi's sign), and stored once under their own key for the game later,
 * never in the story store. Every storage access is guarded: without storage the defaults hold.
 */
import type { StorageLike } from './storage';
import type { MinigameId } from './types';

/** localStorage key of the results (INTRO.md rule 1.3). */
export const RESULTS_STORAGE_KEY = 'secsim.intro.results.v1';

/** Seed of the player's seal when SEAL was not played: a fixed string, never a key. */
export const PLAYER_DEFAULT_SEED = 'secsim:intro:player:default';

/** What the minigames leave behind. */
export interface IntroResults {
  /** DECLINE: invitations declined, 0..8; kept minutes are 30 per card. */
  declined: number;
  /** STACK: biscuits in the rebuilt tower. */
  towerHeight: number;
  /** SEAL: seed of the player's seal glyph (a picture of a key, never key material). */
  glyphSeed: string;
  /** SEAL: the sealed gm reached the cockpit (the window route always delivers). */
  gmDelivered: boolean;
  /** CATCH: the flat fob was caught on the first try (re-homed to the flat door). */
  caught: boolean;
  /** Games the player played (the others hold their defaults). */
  played: readonly MinigameId[];
}

/** Results of a play in which no minigame was played (a skip, chapter jumps). */
export const DEFAULT_RESULTS: Readonly<IntroResults> = {
  declined: 0,
  towerHeight: 10,
  glyphSeed: PLAYER_DEFAULT_SEED,
  gmDelivered: true,
  caught: true,
  played: [],
};

const GAMES: readonly MinigameId[] = ['decline', 'stack', 'seal', 'catch', 'swap'];

/** Whole number in [min, max], else the fallback. */
function intIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;
}

/** Results from stored JSON; anything missing or malformed falls back to its default. */
export function parseResults(raw: string | null): IntroResults {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      data = parsed as Record<string, unknown>;
    }
  } catch {
    data = {};
  }
  const seed = data.glyphSeed;
  const played = Array.isArray(data.played)
    ? GAMES.filter((id) => (data.played as unknown[]).includes(id))
    : [];
  return {
    declined: intIn(data.declined, 0, 8, DEFAULT_RESULTS.declined),
    towerHeight: intIn(data.towerHeight, 1, 12, DEFAULT_RESULTS.towerHeight),
    glyphSeed:
      typeof seed === 'string' && seed.length > 0 && seed.length <= 80
        ? seed
        : DEFAULT_RESULTS.glyphSeed,
    gmDelivered: typeof data.gmDelivered === 'boolean' ? data.gmDelivered : true,
    caught: typeof data.caught === 'boolean' ? data.caught : true,
    played,
  };
}

/** Stored results, or the defaults when storage is missing, empty or throws. */
export function loadResults(storage: StorageLike | null): IntroResults {
  if (!storage) return { ...DEFAULT_RESULTS };
  try {
    return parseResults(storage.getItem(RESULTS_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_RESULTS };
  }
}

/** Store the results; false if storage is missing or throws (harmless: defaults next time). */
export function saveResults(storage: StorageLike | null, results: IntroResults): boolean {
  if (!storage) return false;
  try {
    storage.setItem(RESULTS_STORAGE_KEY, JSON.stringify(results));
    return true;
  } catch {
    return false;
  }
}

/** Mark a game as played (once, in game order). */
export function withPlayed(results: IntroResults, id: MinigameId): IntroResults {
  if (results.played.includes(id)) return results;
  const played = GAMES.filter((game) => game === id || results.played.includes(game));
  return { ...results, played };
}
