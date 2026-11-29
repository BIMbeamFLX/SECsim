/**
 * Old saves become a quest log once (src/quests/migrate.ts): the stored story id and the weekly
 * counter in, the finished and heard lists out. The second half feeds every old save through
 * the real store into the real story director: it resumes where it resumed before the log
 * existed, except the click-through saves (F2), which are listed one by one.
 */
import { describe, expect, it } from 'vitest';
import { STORY } from '../src/objectives/data';
import { cursor, weeksDone } from '../src/quests/log';
import { migrate, parseCounter, STORY_STEPS } from '../src/quests/migrate';
import { COUNTER_KEY } from '../src/quests/saves.data';
import type { QuestState } from '../src/quests/types';
import { AT, memory, startGame } from './quests-world';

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

/**
 * The F2 cells: a weekly counter of 2 or more with the story still inside week 1 (the weeks
 * were clicked through on the phone). Before the log the director resumed the stored step, or
 * the cowork without one; now the open week 1 steps are heard and it resumes in free time.
 */
const F2_CELLS: readonly string[] = [
  'ride-to-flat|2', 'ride-to-flat|3', 'ride-to-flat|4', 'ride-to-flat|5', 'ride-to-flat|6',
  'catch-key|2', 'catch-key|3', 'catch-key|4', 'catch-key|5', 'catch-key|6',
  'dinner|2', 'dinner|3', 'dinner|4', 'dinner|5', 'dinner|6',
  'sleep|2', 'sleep|3', 'sleep|4', 'sleep|5', 'sleep|6',
  'walk-lido|2', 'walk-lido|3', 'walk-lido|4', 'walk-lido|5', 'walk-lido|6',
  'go-to-cowork|2', 'go-to-cowork|3', 'go-to-cowork|4', 'go-to-cowork|5', 'go-to-cowork|6',
  'play-match|2', 'play-match|3', 'play-match|4', 'play-match|5', 'play-match|6',
  'hear-pitch|2', 'hear-pitch|3', 'hear-pitch|4', 'hear-pitch|5', 'hear-pitch|6',
  'lock-in|2', 'lock-in|3', 'lock-in|4', 'lock-in|5', 'lock-in|6',
  // A story id no build knows, or none: read as the default start at the cowork.
  'junk|2', 'junk|3', 'junk|4', 'junk|5', 'junk|6',
  'null|2', 'null|3', 'null|4', 'null|5', 'null|6',
];

describe('the director over a migrated save', () => {
  /** The old values as a browser holds them. */
  const seed = (story: string | null, counter: string | null): Record<string, string> => ({
    ...(story === null ? {} : { [STORY.storageKey]: story }),
    ...(counter === null ? {} : { [COUNTER_KEY]: counter }),
  });

  it('resumes the objective it resumed before the log, except the F2 cells', () => {
    const seen: string[] = [];
    for (const story of [...NINE, ...ENDED, 'junk', null]) {
      for (let counter = 0; counter <= 6; counter += 1) {
        const cell = `${story}|${counter}`;
        const text = counter === 0 ? null : String(counter);
        const before = startGame(memory(seed(story, text)), false);
        before.play(1.2, AT.nowhere);
        const game = startGame(memory(seed(story, text)));
        game.play(1.2, AT.nowhere);
        const today = before.director.state().objective;
        const now = game.director.state().objective;
        expect(today, cell).not.toBeNull();
        if (F2_CELLS.includes(cell)) {
          seen.push(cell);
          expect(now, cell).toBe('free-time');
          expect(today, cell).not.toBe('free-time');
        } else {
          expect(now, cell).toBe(today);
        }
        // After the first sync the log and the director name the same step.
        const at = game.store.cursor();
        expect(at?.director ? at.step : 'free-time', cell).toBe(now);
        expect(game.store.weeksDone(), cell).toBe(counter);
      }
    }
    expect(seen).toEqual(F2_CELLS);
  });

  it('reads a junk counter as none and keeps the old keys', () => {
    for (const junk of ['7', '-1', 'abc', '2.5']) {
      const storage = memory(seed('hear-pitch', junk));
      const game = startGame(storage);
      game.play(1.2, AT.nowhere);
      expect(game.director.state().objective, junk).toBe('hear-pitch');
      expect(game.store.weeksDone(), junk).toBe(0);
      expect(storage.getItem(COUNTER_KEY), junk).toBe(junk);
      expect(storage.getItem(STORY.storageKey), junk).toBe('hear-pitch');
    }
  });

  it('plays on from a migrated save: the old story id stays the one the director writes', () => {
    const storage = memory(seed('sleep', '1'));
    const game = startGame(storage);
    game.play(1.2, AT.bed);
    expect(game.director.state().objective).toBe('sleep');
    expect(game.store.cursor()?.step).toBe('sleep');
    // Week 2 is open (the levada game was played), week 1 goals stay.
    expect(game.store.weeksDone()).toBe(1);
    game.director.use();
    game.endBeat(AT.bed);
    expect(game.director.state().objective).toBe('walk-lido');
    expect(storage.getItem(STORY.storageKey)).toBe('walk-lido');
    expect(game.store.state.finished).toEqual([...NINE.slice(0, 3), 'demo-w1', 'sleep']);
    expect(game.store.state.heard).toEqual([]);
  });
});
