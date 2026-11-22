/**
 * The intro minigames by id (INTRO.md section 5.2). The director hands this registry to the
 * minigame frame; a game missing here plays its shots as plain film with default results.
 */
import { CATCH_GAME } from './catch-view';
import { DECLINE_GAME } from './decline-view';
import type { MinigameRegistry } from './frame';
import { PACK_GAME } from './pack-view';
import { SEAL_GAME } from './seal-view';
import { STACK_GAME } from './stack-view';

/** Every minigame of the intro. */
export const MINIGAMES: MinigameRegistry = {
  decline: DECLINE_GAME,
  pack: PACK_GAME,
  stack: STACK_GAME,
  seal: SEAL_GAME,
  catch: CATCH_GAME,
};
