import { describe, expect, it } from 'vitest';
import { OBJECTIVES } from '../src/objectives/data';
import { cheatTo, EMPTY_LOG } from '../src/quests/log';
import { replayBoundary, replayGroups, replayStorage } from '../src/quests/replay';
import { BACKUP_KEY, PROGRESS_KEYS, QUESTS_KEY } from '../src/quests/saves.data';
import { createQuestStore } from '../src/quests/store';
import { WEEK1_QUESTS } from '../src/quests/week1.data';
import { readW1, W1_CHAIN, W1_FLAGS, W1_KEY, writeW1 } from '../src/week1/flags';

const steps = WEEK1_QUESTS.flatMap((quest) => quest.steps);

describe('SicherPhone mission replays', () => {
  it('offers every reached step through the current one and no later steps', () => {
    expect(steps).toEqual(OBJECTIVES.filter((d) => d.id !== 'free-time').map((d) => d.id));
    for (const [index, step] of steps.entries()) {
      const state = cheatTo(EMPTY_LOG, step);
      const entries = replayGroups(state).flatMap((group) => group.entries);
      expect(entries.map((entry) => entry.id)).toEqual(steps.slice(0, index + 1));
      expect(entries.filter((entry) => entry.current).map((entry) => entry.id)).toEqual([step]);
      expect(replayBoundary(state, step)).not.toBeNull();
      expect(replayBoundary(state, steps[index + 1] ?? 'free-time')).toBeNull();
      expect(replayBoundary(state, 'demo-w2')).toBeNull();
    }
  });

  it('a match preserved by migration does not unlock the days around it', () => {
    const state = { ...EMPTY_LOG, finished: ['play-match'] };
    expect(replayGroups(state).flatMap((g) => g.entries.map((row) => row.id)))
      .toEqual(['ride-to-flat', 'play-match']);
    expect(replayBoundary(state, 'demo-w1')).toBeNull();
    expect(replayBoundary(state, 'unknown')).toBeNull();
  });

  it('lets an unlocked ride follow the rental, then stops at the next quest', () => {
    const end = replayBoundary(cheatTo(EMPTY_LOG, 'market-coffee'), 'rent-kick')!;
    expect(['rent-kick', 'follow-rabbit', 'follow-smoke'].map(end)).toEqual([false, false, true]);
    const early = replayBoundary(cheatTo(EMPTY_LOG, 'rent-kick'), 'rent-kick')!;
    expect(['rent-kick', 'follow-rabbit'].map(early)).toEqual([false, true]);
    const ride = replayBoundary(cheatTo(EMPTY_LOG, 'follow-rabbit'), 'follow-rabbit')!;
    expect(['rent-kick', 'follow-rabbit', 'follow-smoke'].map(ride)).toEqual([false, false, true]);
  });

  it('boots each step with an independent quest log, even after a finished week', () => {
    const source = replayStorage(null, steps[0]);
    const live = createQuestStore(source);
    live.cheatTo('demo-w2');
    const before = source.getItem(QUESTS_KEY);
    for (const step of steps) {
      const log = createQuestStore(replayStorage(source, step));
      log.cheatTo(step);
      expect(log.cursor()?.step).toBe(step);
      log.finish(step, 'played');
      expect(source.getItem(QUESTS_KEY)).toBe(before);
    }
  });

  it('copies preferences and earlier choices without copying progress or writing back', () => {
    const live = replayStorage(null, steps[0]);
    for (const key of [...PROGRESS_KEYS, BACKUP_KEY, 'secsim.quality.v2']) live.setItem(key, 'live');
    writeW1(live, { chain: W1_CHAIN, flags: [...W1_FLAGS] });
    expect(readW1(replayStorage(live, 'go-to-cowork')).flags).toEqual([]);
    expect(readW1(replayStorage(live, 'hear-kickoff')).flags).toEqual(['bolo-retry']);
    const preview = replayStorage(live, 'market-coffee');
    expect(preview.getItem('secsim.quality.v2')).toBe('live');
    expect(preview.getItem(BACKUP_KEY)).toBeNull();
    expect(readW1(preview).flags).toEqual([
      'bolo-retry', 'coffee-invite-bot', 'kick', 'slip', 'photo', 'poncha', 'poncha-story',
    ]);
    for (const key of PROGRESS_KEYS) {
      if (key !== W1_KEY) expect(preview.getItem(key)).toBeNull();
      preview.setItem(key, 'changed');
    }
    preview.removeItem('secsim.quality.v2');
    preview.clear();
    expect(live.getItem('secsim.quality.v2')).toBe('live');
    expect(readW1(live).flags).toEqual(W1_FLAGS);
    for (const key of PROGRESS_KEYS) if (key !== W1_KEY) expect(live.getItem(key)).toBe('live');
    const receipt = replayStorage(live, 'week-end');
    expect(readW1(receipt).flags).toEqual(W1_FLAGS.slice(0, -1));
    expect(receipt.getItem('secsim.wallet.v1')).toBe('live');
    receipt.setItem('secsim.wallet.v1', 'preview');
    expect(live.getItem('secsim.wallet.v1')).toBe('live');
  });
});
