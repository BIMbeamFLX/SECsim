/**
 * Which how-to cards the player has seen, as plain data without DOM, so Node tests drive it.
 * A card shows once before the first play of its game; the menu's Games tab reopens any card
 * without changing this. K on a card ("Skip, OG") turns every card off; the menu turns them on
 * again. ?howto=0 switches the cards off for a session (automation, QA).
 */
import { HOWTO_IDS, type HowtoId } from './howto.data';

/** Storage key of the seen cards. */
export const HOWTO_KEY = 'secsim.howto.v1';

/** What the player has seen. */
export interface HowtoState {
  seen: HowtoId[];
  /** True after "Skip (OG)": no card shows before a first play any more. */
  off: boolean;
}

/** How a card was closed: played on, skipped as an OG, or closed (menu, Esc). */
export type HowtoChoice = 'play' | 'skip' | 'close';

/** A fresh player: nothing seen, cards on. */
export function emptyHowto(): HowtoState {
  return { seen: [], off: false };
}

/** True for the id of a game with a card. */
export function isHowtoId(value: unknown): value is HowtoId {
  return typeof value === 'string' && (HOWTO_IDS as readonly string[]).includes(value);
}

/** The state from storage text; a fresh player for anything unreadable. */
export function parseHowto(text: string | null): HowtoState {
  if (!text) return emptyHowto();
  try {
    const value = JSON.parse(text) as { seen?: unknown; off?: unknown } | null;
    const seen = Array.isArray(value?.seen) ? value.seen.filter(isHowtoId) : [];
    return { seen: [...new Set(seen)], off: value?.off === true };
  } catch {
    return emptyHowto();
  }
}

/** True if the card of a game should show before this play. */
export function needsHowto(state: HowtoState, id: HowtoId): boolean {
  return !state.off && !state.seen.includes(id);
}

/** The state after a card closed with a choice; "skip" turns every card off. */
export function closeHowto(state: HowtoState, id: HowtoId, choice: HowtoChoice): HowtoState {
  const seen = state.seen.includes(id) ? state.seen : [...state.seen, id];
  return { seen, off: state.off || choice === 'skip' };
}

/** Cards on or off (the menu's switch); turning them on keeps what was seen. */
export function setHowtoOn(state: HowtoState, on: boolean): HowtoState {
  return { ...state, off: !on };
}

/** Every card shows again, as for a newcomer. */
export function resetHowto(): HowtoState {
  return emptyHowto();
}

/** False for ?howto=0. */
export function howtoEnabled(search: string): boolean {
  return new URLSearchParams(search).get('howto') !== '0';
}
