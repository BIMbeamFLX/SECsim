import { describe, expect, it } from 'vitest';
import { createMissionProgress, VENUES } from '../src/missions/progress';
import { STORY } from '../src/objectives/data';
import { createQuestStore } from '../src/quests';
import { COUNTER_KEY } from '../src/quests/saves.data';
import { W1_CHAIN, W1_KEY } from '../src/week1/flags';
import {
  bankShot,
  CARD_HAND,
  CREW_HASH,
  liveBuoy,
  MISSIONS,
  openParcel,
} from '../src/missions/rules';

describe('weekly missions', () => {
  it('offers six venues, unlocks weeks in order, and resumes after reloading', () => {
    // A save of this build at Friday's show: the Demo Day of week 1 is the current step.
    const values = new Map<string, string>([
      [W1_KEY, JSON.stringify({ v: 1, chain: W1_CHAIN, flags: [] })],
      [STORY.storageKey, 'demo-w1'],
    ]);
    const storage = {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => {
        values.set(k, v);
      },
      removeItem: (k: string) => {
        values.delete(k);
      },
    };
    const reload = (): void => {};
    const store = createQuestStore(storage, reload);
    const progress = createMissionProgress(store);
    expect(progress.quests).toBe(store);
    // The logbook draws the stored log unless the game shows it another.
    expect(progress.log).toBe(store.state);
    const view = { ...store.state, finished: [...store.state.finished, 'demo-w1'] };
    const other = createMissionProgress(store);
    other.showLog(() => view);
    expect(other.log).toBe(view);
    expect(VENUES.length).toBe(MISSIONS.length);
    // No phone game closes a week ahead, and the levada game ends no week at all.
    progress.finish(5);
    progress.finish(1);
    progress.track(0);
    progress.finish(0);
    expect(progress.tracked).toBeNull();
    expect(progress.done).toBe(0);
    // Week 1 ends with Friday night's end card, the last step of the story.
    for (let at = store.cursor(); at?.quest.week === 1; at = store.cursor()) {
      expect(store.finish(at.step, 'played')).toBe(true);
    }
    expect(progress.done).toBe(1);
    for (let i = 1; i < 6; i++) {
      expect(progress.hasReplacementPhone).toBe(i >= 4);
      progress.track(i);
      progress.finish(i + 1);
      expect(progress.done).toBe(i);
      expect(progress.tracked).toBe(i);
      progress.finish(i);
      progress.finish(i);
      expect(progress.tracked).toBeNull();
      expect(progress.done).toBe(i + 1);
      const reloaded = createMissionProgress(createQuestStore(storage, reload));
      expect(reloaded.done).toBe(i + 1);
      expect(reloaded.hasReplacementPhone).toBe(i + 1 >= 4);
    }
    expect(store.state.cheated).toEqual([]);
    expect(store.state.heard).toEqual([]);
  });

  it('marks a week a cheat finished, and only the current one', () => {
    const values = new Map<string, string>([
      [STORY.storageKey, 'free-time'],
      [COUNTER_KEY, '1'],
    ]);
    const store = createQuestStore(
      {
        getItem: (k: string) => values.get(k) ?? null,
        setItem: (k: string, v: string) => {
          values.set(k, v);
        },
        removeItem: (k: string) => {
          values.delete(k);
        },
      },
      () => {},
    );
    const progress = createMissionProgress(store);
    expect(progress.done).toBe(1);
    progress.finish(2, true);
    expect(progress.done).toBe(1);
    progress.finish(1, true);
    expect(progress.done).toBe(2);
    expect(store.state.cheated).toEqual([2]);
  });

  it('can afford the second coffee after every legal first hand', () => {
    const sum = (mask: number) => CARD_HAND.reduce((n, v, i) => n + ((mask >> i) & 1 ? v : 0), 0);
    const hands = Array.from({ length: 1 << CARD_HAND.length }, (_, i) => i);
    for (const first of hands.filter((m) => sum(m) === 3)) {
      expect(hands.some((next) => !(next & first) && sum(next) === 6)).toBe(true);
    }
  });

  it('requires two real cushion hits and the receiver, with successful and missed aim settings', () => {
    const shot = bankShot(80);
    expect(shot.won).toBe(true);
    expect(shot.points.map((p) => p[1]).slice(1, -1)).toEqual([8, 112]);
    expect(bankShot(50).won).toBe(false);
    expect(bankShot(100).won).toBe(false);
  });

  it('removes each failed carrier and keeps one delivery route open until the end', () => {
    expect(liveBuoy(1, 0)).toBe(false);
    expect(liveBuoy(2, 1)).toBe(false);
    expect(liveBuoy(2, 2)).toBe(true);
    expect(liveBuoy(3, 2)).toBe(false);
  });

  it('decrypts the actual sample and reproduces the independently stored fingerprint', async () => {
    expect(await openParcel()).toBe(CREW_HASH);
  });
});
