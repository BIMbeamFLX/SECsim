/**
 * The intro minigames by id (INTRO.md section 5.2). The director hands this registry to the
 * minigame frame; a game missing here plays its shots as plain film with default results.
 */
import { CATCH_GAME } from './catch-view';
import { DECLINE_GAME } from './decline-view';
import type { MinigameRegistry } from './frame';
import { SEAL_GAME } from './seal-view';
import { STACK_GAME } from './stack-view';
import { SWAP_GAME } from './swap-view';

/** Every minigame of the intro. */
export const MINIGAMES: MinigameRegistry = {
  decline: DECLINE_GAME,
  stack: STACK_GAME,
  seal: SEAL_GAME,
  catch: CATCH_GAME,
  swap: SWAP_GAME,
};
