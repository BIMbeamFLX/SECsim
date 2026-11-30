/**
 * The weeks as the phone, the doors and the city read them. There is no counter of its own any
 * more: `done` is the number of Demo Days the quest log has finished (src/quests), so the story
 * and the weeks cannot disagree. The old key secsim.weekly-missions.v1 is only mirrored by the
 * quest store.
 */
import type { QuestStore } from '../quests/store';
import type { QuestState } from '../quests/types';

/** The W1 terrace simulation runs on the phone at the cowork, within the playable bay. */
export const VENUES = [2, 9, 4, 4, 4, 2] as const;

/** The replacement phone arrives with the Demo Day of this week. */
const REPLACEMENT_PHONE_WEEK = 4;

/** The weeks over the quest log of this game; there is one store, so it has no default. */
export function createMissionProgress(store: QuestStore) {
  let tracked: number | null = null;
  let shown: (() => QuestState) | null = null;
  return {
    /** Demo Days finished from week 1 without a gap. */
    get done() {
      return store.weeksDone();
    },
    get hasReplacementPhone() {
      return store.weeksDone() >= REPLACEMENT_PHONE_WEEK;
    },
    get tracked() {
      return tracked;
    },
    track(index: number | null) {
      tracked = index;
    },
    /**
     * The phone game of week index + 1 was finished: it ends that week's Demo Day only if that
     * is the current step, so no week closes ahead. `cheated` marks the week in the log. The
     * levada game (index 0) ends nothing: week 1 ends with the show of the lock-in.
     */
    finish(index: number, cheated = false) {
      const at = store.cursor();
      if (at !== null && store.venueWeek() === index) {
        if (cheated) store.cheatFinishQuest();
        else store.finish(at.step, 'played');
      }
      if (tracked === index) tracked = null;
    },
    /** The quest log behind the weeks. */
    quests: store,
    /** The log as the logbook draws it: the stored one, unless the game shows another. */
    get log(): QuestState {
      return shown?.() ?? store.state;
    },
    /** Let the game say what the logbook draws (a running beat's step shown as done). */
    showLog(source: () => QuestState) {
      shown = source;
    },
  };
}
export type MissionProgress = ReturnType<typeof createMissionProgress>;
