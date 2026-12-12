/**
 * Old saves become a quest log once (src/quests/migrate.ts): the stored story id and the weekly
 * counter in, the finished and heard lists out. A save of the Monday-only chain reads its story
 * id in that chain's terms (LEGACY_STORY). The second half feeds every old save through the real
 * store and the week 1 upgrade into the real story director: it resumes where it resumed before
 * the log existed, except the cells listed one by one.
 */
import { describe, expect, it } from 'vitest';
import { STORY } from '../src/objectives/data';
import { cursor, weeksDone } from '../src/quests/log';
import {
  LEGACY_STORY,
  migrate,
  parseCounter,
  STORY_STEPS,
  upgradeChain,
} from '../src/quests/migrate';
import { COUNTER_KEY } from '../src/quests/saves.data';
import type { QuestState } from '../src/quests/types';
import { AT, memory, startGame, W1 } from './quests-world';

/** The story steps of the Monday-only chain, as older builds stored them. */
const OLD = [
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
const JUNK = ['junk', '', 'Ride-To-Flat', '{"id":"dinner"}'];
/** Where an id of the Monday-only chain goes on (docs/W1-DEMO-SPEC.md 2.9). */
const LEGACY: Readonly<Record<string, string>> = {
  'walk-lido': 'go-to-cowork',
  'play-match': 'to-lido',
  'hear-pitch': 'to-lido',
  'lock-in': 'to-lido',
  'free-time': 'to-lido',
  done: 'to-lido',
};
/** Every story id a save may hold. */
const STORIES = [...new Set([...W1, ...OLD, ...ENDED, ...JUNK])];

/** Each entry once, in order. */
const unique = (list: readonly string[]): string[] => [...new Set(list)];

/** The table of the spec, written out a second time, independent of the module. */
function expected(story: string | null, counter: number, legacy = false): QuestState | null {
  const demos = DEMOS.slice(0, counter);
  const trimmed = story?.trim() ?? null;
  const id = legacy && trimmed !== null ? (LEGACY[trimmed] ?? trimmed) : trimmed;
  if (id !== null && ENDED.includes(id)) {
    return { finished: unique([...W1, ...demos]), heard: [], cheated: [] };
  }
  const known = id !== null && W1.includes(id);
  if (!known && counter === 0) return null;
  // A counter without a story id is today's default start at the cowork: the way there is heard.
  const at = W1.indexOf(known ? id : 'go-to-cowork');
  const before = W1.slice(0, at);
  const rest = counter >= 1 ? W1.slice(at) : [];
  const kickoff = legacy && known && before.includes('hear-kickoff') ? ['hear-kickoff'] : [];
  return {
    finished: unique([...before, ...rest, ...demos]),
    heard: unique([...(known ? kickoff : before), ...rest]),
    cheated: [],
  };
}

describe('the migration of old saves', () => {
  it('knows the story steps of week 1 in the order the director runs them', () => {
    expect(STORY_STEPS).toEqual(W1);
    expect(STORY_STEPS[0]).toBe('ride-to-flat');
    expect(STORY_STEPS[STORY_STEPS.length - 1]).toBe('week-end');
    expect(LEGACY_STORY).toEqual(LEGACY);
    // Every legacy id goes on at a step of this chain.
    for (const to of Object.values(LEGACY_STORY)) expect(W1).toContain(to);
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
    for (const legacy of [false, true]) {
      for (const story of [...STORIES, null]) {
        for (let counter = 0; counter <= 6; counter += 1) {
          const cell = `S=${story} C=${counter} L=${legacy}`;
          expect(migrate(story, counter, legacy), cell).toEqual(expected(story, counter, legacy));
        }
        for (const junk of [7, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
          const cell = `S=${story} C=${junk} L=${legacy}`;
          expect(migrate(story, junk, legacy), cell).toEqual(expected(story, 0, legacy));
        }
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
    // A finished week stays finished: its open steps are heard, its Demo Day played.
    expect(migrate('sleep', 1)).toEqual({
      finished: [...W1.slice(0, 3), ...W1.slice(3)],
      heard: W1.slice(3),
      cheated: [],
    });
    expect(migrate('play-match', 3)).toEqual({
      finished: [...W1, 'demo-w2', 'demo-w3'],
      heard: W1.slice(W1.indexOf('play-match')),
      cheated: [],
    });
    // A counter without a story id reads as the default start at the cowork.
    expect(migrate(null, 1)).toEqual({ finished: W1, heard: W1, cheated: [] });
    expect(migrate(null, 6)).toEqual({
      finished: [...W1, ...DEMOS.slice(1)],
      heard: W1,
      cheated: [],
    });
    // Free time: everything played, the next Demo Day is the cursor.
    expect(migrate('done', 0)).toEqual({ finished: W1, heard: [], cheated: [] });
    expect(migrate('free-time', 6)).toEqual({
      finished: [...W1, ...DEMOS.slice(1)],
      heard: [],
      cheated: [],
    });
  });

  it('reads a save of the Monday-only chain in its own terms', () => {
    const toLido = W1.slice(0, W1.indexOf('to-lido'));
    // The old Walk sent the player to the cowork.
    expect(migrate('walk-lido', 0, true)).toEqual({
      finished: W1.slice(0, 4),
      heard: [],
      cheated: [],
    });
    // The pitch, the lock-in and the end of the old Monday go on at the Walk; the kick-off,
    // which that chain did not have, is heard.
    for (const story of ['hear-pitch', 'lock-in', 'free-time', 'done']) {
      expect(migrate(story, 0, true), story).toEqual({
        finished: toLido,
        heard: ['hear-kickoff'],
        cheated: [],
      });
    }
    expect(migrate('play-match', 0, true)?.heard).toEqual(['hear-kickoff']);
    expect(migrate('go-to-cowork', 0, true)?.heard).toEqual([]);
    // In this chain's terms the lock-in is Friday's, and the old ids are unknown.
    expect(migrate('lock-in', 0)?.finished).toEqual(W1.slice(0, W1.indexOf('lock-in')));
    expect(migrate('hear-pitch', 0)).toBeNull();
    expect(migrate('walk-lido', 0)).toBeNull();
  });

  it('never marks a migrated week as cheated and leaves the right cursor', () => {
    for (const legacy of [false, true]) {
      for (const story of [...W1, ...OLD, ...ENDED, null]) {
        for (let counter = 0; counter <= 6; counter += 1) {
          const cell = `S=${story} C=${counter} L=${legacy}`;
          const state = migrate(story, counter, legacy);
          if (state === null) continue;
          expect(state.cheated, cell).toEqual([]);
          expect(new Set(state.finished).size, cell).toBe(state.finished.length);
          for (const id of state.heard) expect(state.finished, cell).toContain(id);
          const at = cursor(state);
          const id = legacy && story !== null ? (LEGACY[story] ?? story) : story;
          // In this chain's terms the story's end is the end of week 1.
          const weeks = id !== null && ENDED.includes(id) ? Math.max(counter, 1) : counter;
          expect(weeksDone(state), cell).toBe(weeks);
          if (weeks === 6) {
            expect(at, cell).toBeNull();
          } else if (weeks >= 1) {
            expect(at?.step, cell).toBe(`demo-w${weeks + 1}`);
          } else {
            // The story goes on where it was (or at the default start).
            expect(at?.step, cell).toBe(id !== null && W1.includes(id) ? id : 'go-to-cowork');
          }
        }
      }
    }
  });

  it('upgrades a log of the Monday-only chain, lists only growing', () => {
    const log = (finished: string[]): QuestState => ({ finished, heard: [], cheated: [] });
    // A won match: the kick-off it never had is heard.
    const monday = log(OLD.slice(0, 7));
    expect(upgradeChain(monday)).toEqual({
      finished: [...OLD.slice(0, 7), 'hear-kickoff'],
      heard: ['hear-kickoff'],
      cheated: [],
    });
    expect(cursor(upgradeChain(monday))?.step).toBe('to-lido');
    // A shown week 1 stays finished: every open step of it is heard.
    const shown = log([...OLD, 'demo-w1', 'demo-w2']);
    const up = upgradeChain(shown);
    expect(up.finished.slice(0, shown.finished.length)).toEqual(shown.finished);
    expect(weeksDone(up)).toBe(2);
    expect(cursor(up)?.step).toBe('demo-w3');
    expect(up.heard).toEqual(W1.filter((id) => !shown.finished.includes(id)));
    // Nothing to do: the same object back.
    const sunday = log(OLD.slice(0, 3));
    expect(upgradeChain(sunday)).toBe(sunday);
    expect(upgradeChain(up)).toBe(up);
  });
});

/** The old values as a browser holds them: a save of the Monday-only chain. */
const seed = (story: string | null, counter: string | null): Record<string, string> => ({
  ...(story === null ? {} : { [STORY.storageKey]: story }),
  ...(counter === null ? {} : { [COUNTER_KEY]: counter }),
});

/**
 * The cells where the director resumes elsewhere than before the log: a week finished on the
 * phone while the story was still inside week 1 resumes in free time, and the old Monday's
 * pitch, lock-in and end go on at the Walk.
 */
function changed(story: string | null, counter: number): string | null {
  if (counter >= 1) return story !== null && ENDED.includes(story) ? null : 'free-time';
  return story !== null && ['play-match', 'hear-pitch', 'lock-in', ...ENDED].includes(story) ? 'to-lido' : null;
}

describe('the director over a migrated save', () => {
  it('resumes the objective it resumed before the log, except the cells that moved', () => {
    let moved = 0;
    for (const story of [...OLD, ...ENDED, 'junk', null]) {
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
        const to = changed(story, counter);
        if (to !== null) {
          moved += 1;
          expect(now, cell).toBe(to);
          expect(today, cell).not.toBe(to);
        } else {
          expect(now, cell).toBe(today);
        }
        // After the first sync the log and the director name the same step.
        const at = game.store.cursor();
        expect(at?.director ? at.step : 'free-time', cell).toBe(now);
        expect(game.store.weeksDone(), cell).toBe(counter);
      }
    }
    // 9 old steps and junk and none, 6 counters each; plus 5 moved Monday steps at 0.
    expect(moved).toBe(11 * 6 + 5);
  });

  it('reads a junk counter as none and keeps the old keys', () => {
    for (const junk of ['7', '-1', 'abc', '2.5']) {
      const storage = memory(seed('play-match', junk));
      const game = startGame(storage);
      game.play(1.2, AT.nowhere);
      expect(game.director.state().objective, junk).toBe('to-lido');
      expect(game.store.weeksDone(), junk).toBe(0);
      expect(storage.getItem(COUNTER_KEY), junk).toBe(junk);
      expect(storage.getItem(STORY.storageKey), junk).toBe('to-lido');
    }
  });

  it('plays on from a migrated save: the director writes the step it runs', () => {
    const storage = memory(seed('sleep', null));
    const game = startGame(storage);
    game.play(1.2, AT.bed);
    expect(game.director.state().objective).toBe('sleep');
    expect(game.store.cursor()?.step).toBe('sleep');
    expect(game.store.weeksDone()).toBe(0);
    game.director.use();
    game.endBeat(AT.bed);
    expect(game.director.state().objective).toBe('go-to-cowork');
    expect(storage.getItem(STORY.storageKey)).toBe('go-to-cowork');
    expect(game.store.state.finished).toEqual(W1.slice(0, 4));
    expect(game.store.state.heard).toEqual([]);
    // The old pitch goes on at the Walk, and the director writes that step from then on.
    const pitch = memory(seed('hear-pitch', null));
    const walk = startGame(pitch);
    walk.play(1.2, AT.nowhere);
    expect(walk.director.state().objective).toBe('to-lido');
    expect(pitch.getItem(STORY.storageKey)).toBe('to-lido');
  });
});
