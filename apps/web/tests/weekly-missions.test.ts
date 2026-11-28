import { describe, expect, it } from 'vitest';
import { createMissionProgress, VENUES } from '../src/missions/progress';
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
    const values = new Map<string, string>();
    const storage = {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => {
        values.set(k, v);
      },
    };
    const progress = createMissionProgress(storage);
    expect(VENUES.length).toBe(MISSIONS.length);
    progress.finish(5);
    expect(progress.done).toBe(0);
    for (let i = 0; i < 6; i++) {
      expect(progress.hasReplacementPhone).toBe(i >= 4);
      progress.track(i);
      progress.finish(i);
      progress.finish(i);
      expect(progress.tracked).toBeNull();
      expect(createMissionProgress(storage).done).toBe(i + 1);
      expect(createMissionProgress(storage).hasReplacementPhone).toBe(i + 1 >= 4);
    }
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
