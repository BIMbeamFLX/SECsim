/**
 * Old saves become a quest log once (src/quests/migrate.ts): the stored story id and the weekly
 * counter in, the finished and heard lists out. This file covers the lists; how the director
 * resumes from them is tested with the wiring.
 */
import { describe, expect, it } from 'vitest';
import { cursor, weeksDone } from '../src/quests/log';
import { migrate, parseCounter, STORY_STEPS } from '../src/quests/migrate';
import type { QuestState } from '../src/quests/types';

const NINE = [
  'ride-to-flat',
  'catch-key',
  'dinner',
  'sleep',
  'walk-lido',
  'go-to-cowork',
  'play-match',
  'hear-pitch',
  'lock-in',
];
const DEMOS = ['demo-w1', 'demo-w2', 'demo-w3', 'demo-w4', 'demo-w5', 'demo-w6'];
const ENDED = ['free-time', 'done'];
const JUNK = ['junk', '', 'Ride-To-Flat', 'demo-w1', '{"id":"dinner"}'];

/** The table of the spec, written out a second time, independent of the module. */
function expected(story: string | null, counter: number): QuestState | null {
  const demos = DEMOS.slice(0, counter);
  if (story !== null && ENDED.includes(story)) {
    return { finished: [...NINE, ...demos], heard: [], cheated: [] };
  }
  const known = story !== null && NINE.includes(story);
  if (!known && counter === 0) return null;
  // A counter without a story id is today's default start at the cowork: the way there is heard.
  const at = NINE.indexOf(known ? story : 'go-to-cowork');
  const before = NINE.slice(0, at);
  const rest = counter >= 2 ? NINE.slice(at) : [];
  return {
    finished: [...before, ...rest, ...demos],
    heard: [...(known ? [] : before), ...rest],
    cheated: [],
  };
}

describe('the migration of old saves', () => {
  it('knows the nine story steps in the order the director runs them', () => {
    expect(STORY_STEPS).toEqual(NINE);
  });

  it('reads the weekly counter with the old rule: junk or outside 0..6 counts as 0', () => {
    expect(parseCounter(null)).toBe(0);
    expect(parseCounter('')).toBe(0);
    expect(parseCounter('0')).toBe(0);
    expect(parseCounter('3')).toBe(3);
    expect(parseCounter(' 4 ')).toBe(4);
    expect(parseCounter('6')).toBe(6);
    for (const junk of ['7', '-1', '2.5', 'abc', 'NaN', '[]x', '{"done":2}']) {
      expect(parseCounter(junk)).toBe(0);
    }
  });

  it('fills the finished and heard lists for every stored story id and counter', () => {
    for (const story of [...NINE, ...ENDED, ...JUNK, null]) {
      for (let counter = 0; counter <= 6; counter += 1) {
        const cell = `S=${story} C=${counter}`;
        expect(migrate(story, counter), cell).toEqual(expected(story, counter));
      }
      for (const junk of [7, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(migrate(story, junk), `S=${story} C=${junk}`).toEqual(expected(story, 0));
      }
    }
  });

  it('writes the cells of the table as the spec lists them', () => {
    // Nothing stored: no log, the store stays pristine.
    expect(migrate(null, 0)).toBeNull();
    expect(migrate('junk', 0)).toBeNull();
    // The very first objective is a save too: an empty log, not "no log".
    expect(migrate('ride-to-flat', 0)).toEqual({ finished: [], heard: [], cheated: [] });
    expect(migrate(' dinner\n', 0)?.finished).toEqual(['ride-to-flat', 'catch-key']);
    // Counter 1 meant "Water for coffee" on the phone: week 1 goals stay open, week 2 opens.
    expect(migrate('sleep', 1)).toEqual({
      finished: ['ride-to-flat', 'catch-key', 'dinner', 'demo-w1'],
      heard: [],
      cheated: [],
    });
    // F2: a click-through save (counter 2 or more) has its open week 1 steps logged as heard.
    expect(migrate('hear-pitch', 3)).toEqual({
      finished: [...NINE.slice(0, 7), 'hear-pitch', 'lock-in', 'demo-w1', 'demo-w2', 'demo-w3'],
      heard: ['hear-pitch', 'lock-in'],
      cheated: [],
    });
    // A counter without a story id reads as the default start at the cowork.
    expect(migrate(null, 1)).toEqual({
      finished: [...NINE.slice(0, 5), 'demo-w1'],
      heard: NINE.slice(0, 5),
      cheated: [],
    });
    expect(migrate(null, 6)).toEqual({ finished: [...NINE, ...DEMOS], heard: NINE, cheated: [] });
    // Free time: everything played, the next Demo Day is the cursor.
    expect(migrate('done', 0)).toEqual({ finished: NINE, heard: [], cheated: [] });
    const all = [...NINE, ...DEMOS];
    expect(migrate('free-time', 6)).toEqual({ finished: all, heard: [], cheated: [] });
  });

  it('never marks a migrated week as cheated and leaves the right cursor', () => {
    for (const story of [...NINE, ...ENDED, null]) {
      for (let counter = 0; counter <= 6; counter += 1) {
        const state = migrate(story, counter);
        if (state === null) continue;
        expect(state.cheated).toEqual([]);
        expect(new Set(state.finished).size).toBe(state.finished.length);
        for (const id of state.heard) expect(state.finished).toContain(id);
        expect(weeksDone(state)).toBe(counter);
        const at = cursor(state);
        const storyOpen = story === null || NINE.includes(story);
        if (storyOpen && counter < 2) {
          // The story goes on where it was (or at the default start).
          expect(at?.step).toBe(story ?? 'go-to-cowork');
        } else if (counter === 6) {
          expect(at).toBeNull();
        } else {
          expect(at?.step).toBe(`demo-w${counter + 1}`);
        }
      }
    }
  });
});
