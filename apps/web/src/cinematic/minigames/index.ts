/**
 * The intro minigames by id (INTRO.md section 5.2). The director hands this registry to the
 * minigame frame; a game missing here plays its shots as plain film with default results.
 */
import { DECLINE_GAME } from './decline-view';
import type { MinigameRegistry } from './frame';

/** Every minigame of the intro. */
export const MINIGAMES: MinigameRegistry = {
  decline: DECLINE_GAME,
};
