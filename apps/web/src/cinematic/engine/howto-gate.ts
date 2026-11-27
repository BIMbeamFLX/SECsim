/**
 * When the intro shows a game's how-to card: at the start of its play shot, before the first
 * input, once per play, for a game whose card is wired and due. The director freezes the
 * film clock while the card is open, so the card never breaks the shot's timing.
 */
import { HOWTO } from '../../ui/howto.data';
import { isHowtoId } from '../../ui/howto-state';
import type { HowtoId } from '../../ui/howto.data';
import type { MinigameId, ShotSpec } from './types';

/** The game whose card should open now, or null. */
export function introHowtoDue(
  shot: Pick<ShotSpec, 'id' | 'minigame'>,
  options: {
    /** The game's code is loaded (else its shot plays as film). */
    loaded: (id: MinigameId) => boolean;
    /** Play shots that already asked in this play. */
    asked: ReadonlySet<string>;
    /** The stored state says the card is due. */
    due: (id: HowtoId) => boolean;
  },
): HowtoId | null {
  const spec = shot.minigame;
  if (!spec || spec.role !== 'play') return null;
  if (!isHowtoId(spec.id) || options.asked.has(shot.id)) return null;
  const entry = HOWTO[spec.id];
  if (!entry.wired || !entry.intro || !options.loaded(spec.id)) return null;
  return options.due(spec.id) ? spec.id : null;
}
