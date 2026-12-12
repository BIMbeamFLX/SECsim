/**
 * Bring a save of an older build to the week 1 calendar, once (docs/W1-DEMO-SPEC.md 2.9). It
 * runs after the quest store has loaded (and migrated a save without a log), before the story
 * starts. The talks save stays as it is: a seen pitch stays seen, it is week 2 content now.
 */
import { readStored } from '../collectibles/store';
import { STORY } from '../objectives/data';
import type { QuestStorage, QuestStore } from '../quests/store';
import { readW1, W1_CHAIN, writeW1 } from './flags';

/** What the Monday-only chain stored once it had ended: free time, or 'done' in older builds. */
const ENDED: readonly string[] = [STORY.last, 'done'];

/** Upgrade the save unless it is on this chain already; true if it ran. */
export function upgradeW1Save(storage: QuestStorage | null, store: QuestStore): boolean {
  const save = readW1(storage);
  if (save.chain >= W1_CHAIN) return false;
  if (save.chain < 2) store.upgradeChain();
  const story = readStored(STORY.storageKey, storage)?.trim() ?? null;
  const shown = store.state.finished.includes('demo-w1');
  // The old Monday lock-in, or the old chain's end before any show: the log's step decides,
  // or the director would resume on Friday.
  // A pending Monday match now resumes at the Walk. Keep completed wins in the log.
  const staleMonday = save.chain < 2 &&
    (story === 'lock-in' || (story !== null && ENDED.includes(story) && !shown));
  if (story === 'play-match' || staleMonday) {
    try {
      storage?.removeItem(STORY.storageKey);
    } catch {
      // A blocked storage keeps nothing anyway.
    }
  }
  writeW1(storage, { chain: W1_CHAIN, flags: save.flags });
  return true;
}
