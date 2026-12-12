/**
 * WEB5 FM's running order (rules in radio.data.ts, weeks and night per track in music.json). Each
 * ride opens with the theme, and the theme comes back after every `themeAfter` picks. In between, a
 * shuffle bag over the other on-air tracks plays the playlist: by day every track whose weeks
 * include the cohort's week, at night only those of them marked for the night. A track that may not
 * play now keeps its place in the bag for its hour, so no track plays twice in one bag, and while
 * the playlist holds every track of it plays once before any repeats. A pair plays as one pick, its
 * second track straight after the first, and only while both are in the playlist (a held track is
 * in none, so its pair sleeps); the theme waits for the pair, and a first that could not play
 * brings no second. No track plays twice in a row. The bag and its position live in the music
 * storage, so the next session goes on where this one stopped; a seed makes every order
 * deterministic for tests.
 */
import type { MusicStorage } from './theme';
import { MUSIC_KEYS } from './theme.data';

/** What the rotation needs of a track: its id, its weeks and whether it plays at night. */
export interface RotationTrack {
  readonly id: string;
  /** The cohort weeks (1 to 6) whose playlist carries the track. */
  readonly weeks: readonly number[];
  readonly night: boolean;
}

/** The station's rules: the theme's cadence and the pairs. */
export interface RotationRules {
  /** Picks between two plays of the theme; a pair counts as one pick. */
  readonly themeAfter: number;
  /** `then` plays straight after `first`, while both are in the playlist. */
  readonly pairs: readonly { readonly first: string; readonly then: string }[];
}

/** When the station plays: the cohort's week (1 to 6) and whether it is night. */
export interface RadioTime {
  readonly week: number;
  readonly night: boolean;
}

/** The stored rotation: the bag in play order, the index of the next track, the bag's seed. */
export interface RotationState {
  bag: string[];
  next: number;
  seed: number;
}

/** The ids that may play now, the theme included: the week's tracks, at night its night ones. */
export function playlist(tracks: readonly RotationTrack[], time: RadioTime): string[] {
  return tracks
    .filter((track) => track.weeks.includes(time.week) && (track.night || !time.night))
    .map((track) => track.id);
}

/** A seeded generator of numbers in [0, 1) (mulberry32): the same seed, the same numbers. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The seed of the bag after the one with this seed. */
export function nextSeed(seed: number): number {
  return Math.floor(seeded(seed)() * 4294967296) >>> 0;
}

/** The ids in a shuffled order (Fisher-Yates with the seeded generator); ids stay untouched. */
export function shuffleBag(ids: readonly string[], seed: number): string[] {
  const random = seeded(seed);
  const bag = [...ids];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

/** True if the state is a bag over exactly these ids with a position inside it. */
export function validRotation(state: unknown, ids: readonly string[]): state is RotationState {
  if (typeof state !== 'object' || state === null) return false;
  const { bag, next, seed } = state as Partial<RotationState>;
  if (!Array.isArray(bag) || bag.length !== ids.length) return false;
  const wanted = new Set(ids);
  if (new Set(bag).size !== bag.length || !bag.every((id) => wanted.has(id))) return false;
  if (!Number.isInteger(next) || (next as number) < 0 || (next as number) > bag.length) {
    return false;
  }
  return Number.isInteger(seed) && (seed as number) >= 0 && (seed as number) < 4294967296;
}

/** The stored rotation; null when absent, unreadable or for another set of tracks. */
export function readRotation(
  storage: MusicStorage | null,
  ids: readonly string[],
): RotationState | null {
  try {
    const text = storage?.getItem(MUSIC_KEYS.rotation) ?? null;
    const state: unknown = text === null ? null : JSON.parse(text);
    return validRotation(state, ids) ? { ...state, bag: [...state.bag] } : null;
  } catch {
    return null;
  }
}

/** Remember the rotation; false if the browser refused. */
export function writeRotation(storage: MusicStorage | null, state: RotationState): boolean {
  try {
    if (!storage) return false;
    storage.setItem(MUSIC_KEYS.rotation, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * The bag with the track just drawn (`id`) moved to its end and the position one back: the
 * next draw is the track after it, and `id` comes again later in this bag. Unchanged for
 * another id, before the first draw, or for the bag's last track (it would come straight back).
 */
export function putBack(state: RotationState, id: string): RotationState {
  const at = state.next - 1;
  if (at < 0 || state.bag[at] !== id || state.next >= state.bag.length) return state;
  const bag = [...state.bag.slice(0, at), ...state.bag.slice(at + 1), id];
  return { ...state, bag, next: at };
}

/** The bag with `id` moved to the position and the position past it; unchanged if behind. */
function takeAt(state: RotationState, id: string): RotationState {
  const at = state.bag.indexOf(id, state.next);
  if (at < 0) return state;
  const bag = [...state.bag];
  [bag[at], bag[state.next]] = [bag[state.next], bag[at]];
  return { ...state, bag, next: state.next + 1 };
}

/**
 * The next pick from the bag: the first track from the position on that may play now (`ok`)
 * and is not `previous`. It moves to the position, so the tracks it passed keep their order and
 * wait for their hour. With none left the next bag is shuffled; a new bag never starts with
 * `previous`. null, and nothing changes, when no track other than `previous` may play now.
 */
export function draw(
  state: RotationState,
  ids: readonly string[],
  previous: string,
  ok: (id: string) => boolean = () => true,
): { id: string; state: RotationState } | null {
  const pick = (from: RotationState): { id: string; state: RotationState } | null => {
    const id = from.bag.slice(from.next).find((item) => item !== previous && ok(item));
    return id === undefined ? null : { id, state: takeAt(from, id) };
  };
  const seed = nextSeed(state.seed);
  return pick(state) ?? pick({ bag: shuffleBag(ids, seed), next: 0, seed });
}

/** The station's order for one session. */
export interface Rotation {
  /** The track on air: the theme until the first next(). */
  readonly current: string;
  /** Picks since the theme last played (a pair counts once); the theme is due at themeAfter. */
  readonly picks: number;
  /** Move on to the next track for this time and remember the bag's position. */
  next(time: RadioTime): string;
  /** A ride opens: the theme is on air, the count to its return starts again. */
  open(): void;
  /**
   * The track just drawn did not play: back to the end of the bag (see putBack), stored. The
   * first of a pair goes back without its second, which then waits for it.
   */
  putBack(id: string): void;
  /** A copy of the state as stored. */
  state(): RotationState;
}

/**
 * The rotation of a session over the on-air tracks, opened by `theme` (one of them). The stored
 * bag goes on; without one (or for another set of tracks) a new bag is shuffled from `seed`.
 */
export function createRotation(
  tracks: readonly RotationTrack[],
  theme: string,
  rules: RotationRules,
  storage: MusicStorage | null,
  seed: number,
): Rotation {
  const ids = tracks.map((track) => track.id).filter((id) => id !== theme);
  let state = readRotation(storage, ids) ?? {
    bag: shuffleBag(ids, seed >>> 0),
    next: 0,
    seed: seed >>> 0,
  };
  writeRotation(storage, state);
  let current = theme;
  let picks = 0;
  /** The second track of the pair whose first track is on air. */
  let pending: string | null = null;

  function choose(time: RadioTime): string {
    const now = new Set(playlist(tracks, time));
    const previous = current;
    const second = pending;
    pending = null;
    // A pair plays as one pick: its second track follows at once, the theme waits for it. Only
    // from the bag's rest: a second that already played in this bag (alone while its first was
    // out of the playlist) does not come twice; the pick then goes on as usual.
    if (second !== null && second !== previous && now.has(second)) {
      const taken = takeAt(state, second);
      if (taken !== state) {
        state = taken;
        return second;
      }
    }
    if (picks >= rules.themeAfter && previous !== theme && now.has(theme)) {
      picks = 0;
      return theme;
    }
    // While a pair is in the playlist, its second track never plays on its own.
    const seconds = new Set(
      rules.pairs.filter((pair) => now.has(pair.first) && now.has(pair.then)).map((p) => p.then),
    );
    const step = draw(state, ids, previous, (id) => now.has(id) && !seconds.has(id));
    if (!step) {
      // Nothing else may play now: the theme, or the same track again as the last resort.
      picks = 0;
      return previous !== theme && now.has(theme) ? theme : previous;
    }
    state = step.state;
    picks += 1;
    const pair = rules.pairs.find((item) => item.first === step.id && now.has(item.then));
    pending = pair?.then ?? null;
    return step.id;
  }

  return {
    get current(): string {
      return current;
    },
    get picks(): number {
      return picks;
    },
    next(time: RadioTime): string {
      current = choose(time);
      writeRotation(storage, state);
      return current;
    },
    open(): void {
      current = theme;
      picks = 0;
      pending = null;
    },
    putBack(id: string): void {
      // The first of a pair did not play: its second does not follow alone.
      if (rules.pairs.some((pair) => pair.first === id && pair.then === pending)) pending = null;
      const back = putBack(state, id);
      if (back === state) return;
      state = back;
      writeRotation(storage, state);
    },
    state(): RotationState {
      return { ...state, bag: [...state.bag] };
    },
  };
}
