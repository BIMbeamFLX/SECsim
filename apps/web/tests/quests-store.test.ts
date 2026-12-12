/**
 * The quest store (src/quests/store.ts): secsim.quests.v1 with four rules that keep a save from
 * being lost (merge before write, counter mirror, backup of what cannot be read, in memory when
 * in doubt), and New game, which moves the save into a backup.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { OBJECTIVES, STORY } from '../src/objectives/data';
import {
  BACKUP_KEY,
  BACKUPS_KEPT,
  COUNTER_KEY,
  PROGRESS_KEYS,
  QUESTS_KEY,
  SETTINGS_KEYS,
} from '../src/quests/saves.data';
import { createQuestStore, parseQuests, type QuestStorage } from '../src/quests/store';
import { W1_CHAIN, W1_KEY } from '../src/week1/flags';

const SRC = join(import.meta.dirname, '../src');
/** The steps of week 1 the director runs, Sunday to Friday night. */
const W1 = OBJECTIVES.map((def) => def.id).filter((id) => id !== STORY.last);
/** The week 1 save of this build: a story id stored next to it is one of this chain. */
const ON_CHAIN = { [W1_KEY]: JSON.stringify({ v: 1, chain: W1_CHAIN, flags: [] }) };

interface Memory extends QuestStorage {
  data: Map<string, string>;
  /** Keys in the order they were written. */
  writes: string[];
}

/** A storage in memory; writes to the keys in `refuse` throw like a full quota. */
function memory(seed: Record<string, string> = {}, refuse: readonly string[] = []): Memory {
  const data = new Map(Object.entries(seed));
  const writes: string[] = [];
  return {
    data,
    writes,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (refuse.includes(key)) throw new Error('QuotaExceededError');
      writes.push(key);
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

const stored = (storage: Memory, key: string = QUESTS_KEY): unknown =>
  JSON.parse(storage.data.get(key) ?? 'null');
/** The stored text of a log; `n` is its start-over number, written from 1 on. */
function text(finished: string[], heard: string[] = [], cheated: number[] = [], n = 0): string {
  return JSON.stringify({ v: 1, ...(n > 0 ? { n } : {}), finished, heard, cheated });
}
const reload = (): void => {};

/** Finish cursor steps as played until `count` steps are done. */
function play(store: ReturnType<typeof createQuestStore>, count: number): void {
  for (let i = 0; i < count; i += 1) {
    const at = store.cursor();
    if (!at) return;
    store.finish(at.step, 'played');
  }
}

describe('the quest store', () => {
  it('starts pristine, writes nothing, and stores the log under its key once a step ends', () => {
    const storage = memory();
    const store = createQuestStore(storage, reload);
    expect(QUESTS_KEY).toBe('secsim.quests.v1');
    expect(store.state).toEqual({ finished: [], heard: [], cheated: [] });
    expect(store.resumeId()).toBeNull();
    expect(store.cursor()).toMatchObject({ step: 'ride-to-flat', director: true });
    expect(store.week()).toBe(1);
    expect(store.weeksDone()).toBe(0);
    expect(store.venueWeek()).toBeNull();
    expect(storage.writes).toEqual([]);
    expect(store.finish('ride-to-flat', 'played')).toBe(true);
    expect(storage.data.get(QUESTS_KEY)).toBe(text(['ride-to-flat']));
    expect(store.resumeId()).toBe('catch-key');
    expect(store.finish('catch-key', 'heard')).toBe(true);
    expect(stored(storage)).toEqual({
      v: 1,
      finished: ['ride-to-flat', 'catch-key'],
      heard: ['catch-key'],
      cheated: [],
    });
  });

  it('writes only when the stored text would change', () => {
    const storage = memory();
    const store = createQuestStore(storage, reload);
    expect(store.finish('demo-w3', 'played')).toBe(false);
    expect(store.finish('catch-key', 'played')).toBe(false);
    store.cheatJumpToWeek(1);
    expect(storage.writes).toEqual([]);
    store.finish('ride-to-flat', 'played');
    expect(store.finish('ride-to-flat', 'played')).toBe(false);
    expect(storage.writes).toEqual([QUESTS_KEY]);
    // A reload reads the log and writes nothing.
    const again = createQuestStore(storage, reload);
    expect(again.state.finished).toEqual(['ride-to-flat']);
    expect(again.resumeId()).toBe('catch-key');
    expect(storage.writes).toEqual([QUESTS_KEY]);
  });

  it('cheats a fresh profile to a step, so the director resumes there (?step=)', () => {
    const storage = memory();
    const store = createQuestStore(storage, reload);
    expect(store.cheatTo('ride-to-flat')).toBe(false);
    expect(store.resumeId()).toBeNull();
    expect(store.cheatTo('lock-in')).toBe(true);
    expect(store.resumeId()).toBe('lock-in');
    expect(store.weeksDone()).toBe(0);
    expect(store.cheatTo('go-to-cowork')).toBe(false);
    expect(createQuestStore(storage, reload).resumeId()).toBe('lock-in');
  });

  it('merges before every write, so a second tab with a stale log loses nothing', () => {
    const storage = memory();
    const first = createQuestStore(storage, reload);
    const second = createQuestStore(storage, reload);
    play(first, 3);
    // The second tab still thinks nothing is done and ends the first step its own way.
    expect(second.finish('ride-to-flat', 'heard')).toBe(true);
    expect(stored(storage)).toEqual({
      v: 1,
      finished: ['ride-to-flat', 'catch-key', 'dinner'],
      heard: ['ride-to-flat'],
      cheated: [],
    });
    expect(second.state.finished).toEqual(['ride-to-flat', 'catch-key', 'dinner']);
    expect(second.cursor()).toMatchObject({ step: 'sleep' });
    // The first tab cheats ahead; the second one, stale again, keeps every entry of it.
    first.cheatJumpToWeek(3);
    second.finish('sleep', 'played');
    const log = stored(storage) as { finished: string[]; heard: string[]; cheated: number[] };
    expect(log.finished).toEqual([...W1, 'demo-w2']);
    expect(log.heard).toEqual(['ride-to-flat', ...W1.slice(3), 'demo-w2']);
    expect(log.cheated).toEqual([1, 2]);
    expect(second.week()).toBe(3);
  });

  it('mirrors the weeks into the old counter, upwards only', () => {
    const storage = memory();
    const store = createQuestStore(storage, reload);
    play(store, W1.length - 1);
    expect(storage.data.has(COUNTER_KEY)).toBe(false);
    play(store, 1);
    expect(store.weeksDone()).toBe(1);
    expect(storage.data.get(COUNTER_KEY)).toBe('1');
    store.cheatJumpToWeek(4);
    expect(storage.data.get(COUNTER_KEY)).toBe('3');
    // Never lowered: another build may have counted further.
    storage.data.set(COUNTER_KEY, '5');
    play(store, 1);
    expect(store.weeksDone()).toBe(4);
    expect(storage.data.get(COUNTER_KEY)).toBe('5');
    // A lost counter comes back from the log at the next start.
    storage.data.delete(COUNTER_KEY);
    createQuestStore(storage, reload);
    expect(storage.data.get(COUNTER_KEY)).toBe('4');
  });

  it('reads the counter back when an older build has counted further', () => {
    // One week done in the log; a stale tab of an older build then clicked on to week 4.
    const storage = memory({ ...ON_CHAIN, [STORY.storageKey]: 'lock-in' });
    const friday = W1.length - W1.indexOf('lock-in');
    play(createQuestStore(storage, reload), friday);
    expect(storage.data.get(COUNTER_KEY)).toBe('1');
    storage.data.set(COUNTER_KEY, '4');
    const store = createQuestStore(storage, reload);
    expect(store.weeksDone()).toBe(4);
    expect(store.cursor()).toMatchObject({ step: 'demo-w5' });
    expect(store.state).toEqual({
      finished: [...W1, 'demo-w2', 'demo-w3', 'demo-w4'],
      heard: [],
      cheated: [],
    });
    expect(stored(storage)).toMatchObject({ finished: store.state.finished });
    expect(storage.data.get(COUNTER_KEY)).toBe('4');
    // Inside week 1 it reads as the migration does: the open steps are heard.
    for (const counter of ['1', '2']) {
      const early = memory({ [QUESTS_KEY]: text(W1.slice(0, 6)), [COUNTER_KEY]: counter });
      const skipped = createQuestStore(early, reload);
      expect(skipped.state.heard, counter).toEqual(W1.slice(6));
      expect(skipped.weeksDone(), counter).toBe(Number(counter));
      expect(skipped.resumeId(), counter).toBe('done');
    }
    // Junk and a counter that is not ahead change nothing.
    for (const counter of ['junk', '9', '0', '1']) {
      const same = memory({ [QUESTS_KEY]: text(W1), [COUNTER_KEY]: counter });
      expect(createQuestStore(same, reload).state.finished, counter).toEqual(W1);
      expect(same.writes.filter((key) => key === QUESTS_KEY), counter).toEqual([]);
    }
  });

  it('migrates an old save at once and removes no old key', () => {
    // A save of the Monday-only chain: its match came without a kick-off, which is heard.
    const storage = memory({ [STORY.storageKey]: 'play-match', [COUNTER_KEY]: '0' });
    const store = createQuestStore(storage, reload);
    expect(store.state.finished).toEqual(W1.slice(0, 6));
    expect(stored(storage)).toEqual({
      v: 1,
      finished: W1.slice(0, 6),
      heard: ['hear-kickoff'],
      cheated: [],
    });
    expect(store.resumeId()).toBe('to-lido');
    expect(store.weeksDone()).toBe(0);
    expect(storage.data.get(STORY.storageKey)).toBe('play-match');
    expect(storage.data.get(COUNTER_KEY)).toBe('0');
    expect(storage.data.has(BACKUP_KEY)).toBe(false);
    // The migration runs once: later changes of the old keys do not rewrite the log.
    storage.data.set(STORY.storageKey, 'dinner');
    expect(createQuestStore(storage, reload).state.finished).toEqual(store.state.finished);
  });

  it('resumes the director at the cursor step, and says "done" where it runs no step', () => {
    const story = memory({ [STORY.storageKey]: 'ride-to-flat' });
    expect(createQuestStore(story, reload).resumeId()).toBe('ride-to-flat');
    const storage = memory({ ...ON_CHAIN, [STORY.storageKey]: 'lock-in' });
    const store = createQuestStore(storage, reload);
    expect(store.resumeId()).toBe('lock-in');
    play(store, 1);
    expect(store.resumeId()).toBe('play-match');
    play(store, 1);
    // Week 1's Demo Day is a director step; the phone's Demo Days are not.
    expect(store.cursor()).toMatchObject({ step: 'demo-w1', director: true });
    expect(store.resumeId()).toBe('demo-w1');
    play(store, W1.length - W1.indexOf('demo-w1'));
    expect(store.cursor()).toMatchObject({ step: 'demo-w2', director: false });
    expect(store.resumeId()).toBe('done');
    play(store, 99);
    expect(store.cursor()).toBeNull();
    expect(store.resumeId()).toBe('done');
    expect(store.week()).toBe(6);
    expect(store.weeksDone()).toBe(6);
  });

  it('stores which step a shortcut did, and keeps it through a merge', () => {
    const storage = memory({ ...ON_CHAIN, [STORY.storageKey]: 'play-match' });
    const store = createQuestStore(storage, reload);
    const other = createQuestStore(storage, reload);
    expect(store.finish('play-match', 'shortcut')).toBe(true);
    expect(stored(storage)).toMatchObject({ heard: ['play-match'], shortcut: ['play-match'] });
    expect(other.finish('play-match', 'heard')).toBe(true);
    expect(other.state.shortcut).toEqual(['play-match']);
    expect(createQuestStore(storage, reload).state.shortcut).toEqual(['play-match']);
    // A log without the list reads as before, and writes none.
    const plain = parseQuests(text(['a']));
    expect(plain.kind === 'ok' && 'shortcut' in plain.state).toBe(false);
    expect(storage.data.get(QUESTS_KEY)).toContain('"shortcut":["play-match"]');
    expect(text(['a'])).not.toContain('shortcut');
    expect(parseQuests('{"v":1,"finished":["a"],"shortcut":["a",3]}')).toMatchObject({
      state: { shortcut: ['a'] },
    });
  });

  it('passes both cheats through and stores their parrots', () => {
    const storage = memory();
    const store = createQuestStore(storage, reload);
    store.cheatFinishQuest();
    expect(store.state.finished).toEqual(W1.slice(0, 4));
    expect(store.state.heard).toEqual(W1.slice(0, 4));
    store.cheatJumpToWeek(2);
    expect(store.state.cheated).toEqual([1]);
    expect(store.venueWeek()).toBe(1);
    store.cheatFinishQuest();
    expect((stored(storage) as { cheated: number[] }).cheated).toEqual([1, 2]);
    expect(store.venueWeek()).toBe(2);
  });

  it('backs up a quests key it cannot read before it writes, then migrates', () => {
    const storage = memory({ [QUESTS_KEY]: '{"v":1,"finished":', [STORY.storageKey]: 'dinner' });
    const store = createQuestStore(storage, reload, () => 1234);
    expect(stored(storage, BACKUP_KEY)).toEqual([
      { at: 1234, keys: { [QUESTS_KEY]: '{"v":1,"finished":' } },
    ]);
    expect(storage.writes).toEqual([BACKUP_KEY, QUESTS_KEY]);
    expect(store.state.finished).toEqual(['ride-to-flat', 'catch-key']);
    expect(stored(storage)).toEqual({
      v: 1,
      finished: ['ride-to-flat', 'catch-key'],
      heard: [],
      cheated: [],
    });
    // With nothing to migrate the junk is replaced too, so it is backed up only once.
    const empty = memory({ [QUESTS_KEY]: 'not json' });
    const fresh = createQuestStore(empty, reload);
    expect(fresh.resumeId()).toBeNull();
    expect(empty.data.get(QUESTS_KEY)).toBe(text([]));
    createQuestStore(empty, reload);
    expect(stored(empty, BACKUP_KEY)).toHaveLength(1);
  });

  it('never overwrites the save of a newer build, and the session still plays', () => {
    const newer = '{"v":2,"log":[["sleep",9]]}';
    const storage = memory({ [QUESTS_KEY]: newer, [STORY.storageKey]: 'sleep' });
    const store = createQuestStore(storage, reload);
    expect(store.state.finished).toEqual(['ride-to-flat', 'catch-key', 'dinner']);
    expect(store.resumeId()).toBe('sleep');
    expect(store.finish('sleep', 'played')).toBe(true);
    play(store, W1.length - 4);
    expect(store.weeksDone()).toBe(1);
    expect(store.cursor()).toMatchObject({ step: 'demo-w2' });
    expect(storage.data.get(QUESTS_KEY)).toBe(newer);
    expect(storage.data.has(BACKUP_KEY)).toBe(false);
    expect(storage.writes).not.toContain(QUESTS_KEY);
  });

  it('leaves an unreadable key alone when the backup cannot be written', () => {
    const storage = memory({ [QUESTS_KEY]: '[1,2', [STORY.storageKey]: 'dinner' }, [BACKUP_KEY]);
    const store = createQuestStore(storage, reload);
    expect(store.state.finished).toEqual(['ride-to-flat', 'catch-key']);
    expect(store.finish('dinner', 'played')).toBe(true);
    expect(store.cursor()).toMatchObject({ step: 'sleep' });
    expect(storage.data.get(QUESTS_KEY)).toBe('[1,2');
    expect(storage.writes).toEqual([]);
  });

  it('stops writing when the key turns unreadable during the session', () => {
    const storage = memory();
    const store = createQuestStore(storage, reload);
    play(store, 2);
    storage.data.set(QUESTS_KEY, '{"v":3}');
    expect(store.finish('dinner', 'played')).toBe(true);
    expect(store.state.finished).toEqual(['ride-to-flat', 'catch-key', 'dinner']);
    expect(storage.data.get(QUESTS_KEY)).toBe('{"v":3}');
  });

  it('plays in memory where the browser gives no storage or refuses every call', () => {
    const none = createQuestStore(null, reload);
    expect(none.resumeId()).toBeNull();
    expect(none.finish('ride-to-flat', 'played')).toBe(true);
    expect(none.resumeId()).toBe('catch-key');
    const broken: QuestStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    const calls = vi.fn();
    const store = createQuestStore(broken, calls);
    play(store, W1.length);
    expect(store.weeksDone()).toBe(1);
    // The backup cannot be written: nothing is removed, nothing reloads.
    expect(store.newGame()).toBe(false);
    expect(calls).not.toHaveBeenCalled();
    expect(store.weeksDone()).toBe(1);
  });

  it('reads the stored log defensively', () => {
    expect(parseQuests(null)).toEqual({ kind: 'missing' });
    expect(parseQuests('  ')).toEqual({ kind: 'missing' });
    expect(parseQuests(text(['a'], ['a'], [2]))).toEqual({
      kind: 'ok',
      state: { finished: ['a'], heard: ['a'], cheated: [2] },
      n: 0,
    });
    expect(parseQuests(text(['a'], [], [], 3))).toMatchObject({ kind: 'ok', n: 3 });
    for (const n of ['-1', '1.5', '"2"', 'null']) {
      expect(parseQuests(`{"v":1,"n":${n},"finished":[]}`), n).toMatchObject({ kind: 'ok', n: 0 });
    }
    // Entries of the wrong type and doubles are dropped; missing lists are empty.
    expect(parseQuests('{"v":1,"finished":["a",7,null,"a","b"],"cheated":[1,"2",1.5,1]}')).toEqual({
      kind: 'ok',
      state: { finished: ['a', 'b'], heard: [], cheated: [1] },
      n: 0,
    });
    for (const junk of ['{', 'null', '[]', '7', '{}', '{"v":1}', '{"v":1,"finished":"a"}',
      '{"v":0,"finished":[]}', '{"v":"1","finished":[]}']) {
      expect(parseQuests(junk), junk).toEqual({ kind: 'junk' });
    }
    expect(parseQuests('{"v":2,"finished":[]}')).toEqual({ kind: 'newer' });
    expect(parseQuests('{"v":17}')).toEqual({ kind: 'newer' });
  });
});

describe('New game', () => {
  /** A played save with a value under every registered key. */
  function fullSave(): Record<string, string> {
    const seed: Record<string, string> = {};
    for (const key of [...PROGRESS_KEYS, ...SETTINGS_KEYS]) seed[key] = `value of ${key}`;
    seed[QUESTS_KEY] = text(W1.slice(0, 4));
    seed[STORY.storageKey] = 'go-to-cowork';
    seed[COUNTER_KEY] = '0';
    delete seed[BACKUP_KEY];
    return seed;
  }

  it('moves the save into a backup, keeps the settings, and reloads', () => {
    const seed = fullSave();
    const storage = memory(seed);
    const calls = vi.fn();
    const store = createQuestStore(storage, calls, () => 77);
    expect(store.newGame()).toBe(true);
    expect(calls).toHaveBeenCalledTimes(1);
    const backups = stored(storage, BACKUP_KEY) as { at: number; keys: Record<string, string> }[];
    expect(backups).toHaveLength(1);
    expect(backups[0]!.at).toBe(77);
    expect(Object.keys(backups[0]!.keys).sort()).toEqual([...PROGRESS_KEYS].sort());
    for (const key of PROGRESS_KEYS) expect(backups[0]!.keys[key]).toBe(seed[key]);
    for (const key of PROGRESS_KEYS) {
      if (key !== QUESTS_KEY) expect(storage.data.has(key), key).toBe(false);
    }
    for (const key of SETTINGS_KEYS) {
      if (key !== BACKUP_KEY) expect(storage.data.get(key), key).toBe(seed[key]);
    }
    // An empty log is written, so the next start is not pristine: it is Sunday again.
    expect(storage.data.get(QUESTS_KEY)).toBe(text([], [], [], 1));
    expect(store.state.finished).toEqual([]);
    const next = createQuestStore(storage, calls);
    expect(next.resumeId()).toBe('ride-to-flat');
    expect(next.weeksDone()).toBe(0);
  });

  it('shuts the log until the page has reloaded', () => {
    const storage = memory(fullSave());
    const store = createQuestStore(storage, reload);
    expect(store.newGame()).toBe(true);
    // The frame loop runs on until the reload: its old story must not come back.
    expect(store.finish('ride-to-flat', 'played')).toBe(false);
    store.cheatFinishQuest();
    store.cheatJumpToWeek(4);
    expect(store.state.finished).toEqual([]);
    expect(storage.data.get(QUESTS_KEY)).toBe(text([], [], [], 1));
    expect(storage.data.has(COUNTER_KEY)).toBe(false);
    // The reload opens it again; the start-over number stays in the log.
    const next = createQuestStore(storage, reload);
    expect(next.finish('ride-to-flat', 'played')).toBe(true);
    expect(storage.data.get(QUESTS_KEY)).toBe(text(['ride-to-flat'], [], [], 1));
    expect(next.newGame()).toBe(true);
    expect(storage.data.get(QUESTS_KEY)).toBe(text([], [], [], 2));
  });

  it('is not undone by a second tab that still plays the old game', () => {
    const storage = memory({ [QUESTS_KEY]: text(W1.slice(0, 4)) });
    const reloads = vi.fn();
    const old = createQuestStore(storage, reloads);
    const fresh = createQuestStore(storage, reload);
    play(fresh, W1.length - 4);
    expect(storage.data.get(COUNTER_KEY)).toBe('1');
    expect(fresh.newGame()).toBe(true);
    // The old tab ends its next step: it must not union its log into the new game.
    expect(old.finish('go-to-cowork', 'played')).toBe(false);
    old.cheatJumpToWeek(4);
    expect(storage.data.get(QUESTS_KEY)).toBe(text([], [], [], 1));
    expect(storage.data.has(COUNTER_KEY)).toBe(false);
    expect(old.state.finished).toEqual([]);
    // A tab loaded after the new game plays on it and merges as ever.
    const next = createQuestStore(storage, reload);
    const other = createQuestStore(storage, reload);
    play(next, 2);
    expect(other.finish('ride-to-flat', 'heard')).toBe(true);
    expect(stored(storage)).toMatchObject({ n: 1, finished: ['ride-to-flat', 'catch-key'] });
  });

  it('reloads a tab at once when another tab starts a new game', () => {
    const storage = memory({ [QUESTS_KEY]: text(W1.slice(0, 4)) });
    const reloads = vi.fn();
    let changed: (value: string | null) => void = () => {};
    const store = createQuestStore(storage, reloads, Date.now, (listener) => {
      changed = listener;
    });
    // Another tab logs a step, removes the key or writes junk: no reason to reload.
    changed(text(W1.slice(0, 5)));
    changed(null);
    changed('junk');
    expect(reloads).not.toHaveBeenCalled();
    expect(store.finish('go-to-cowork', 'played')).toBe(true);
    // Another tab starts over: this one shuts its log and reloads, once.
    storage.data.set(QUESTS_KEY, text([], [], [], 1));
    changed(text([], [], [], 1));
    changed(text([], [], [], 1));
    expect(reloads).toHaveBeenCalledTimes(1);
    expect(store.finish('hear-kickoff', 'played')).toBe(false);
    expect(storage.data.get(QUESTS_KEY)).toBe(text([], [], [], 1));
  });

  it('backs up only what is there', () => {
    const storage = memory({ [STORY.storageKey]: 'dinner', 'secsim.music.on.v1': '1' });
    const store = createQuestStore(storage, reload, () => 5);
    expect(store.newGame()).toBe(true);
    expect(stored(storage, BACKUP_KEY)).toEqual([
      {
        at: 5,
        keys: { [STORY.storageKey]: 'dinner', [QUESTS_KEY]: text(['ride-to-flat', 'catch-key']) },
      },
    ]);
    expect(storage.data.get('secsim.music.on.v1')).toBe('1');
    expect(storage.data.has(STORY.storageKey)).toBe(false);
  });

  it('keeps the newest three backups', () => {
    const old = [1, 2, 3].map((at) => ({ at, keys: { [STORY.storageKey]: `save ${at}` } }));
    const storage = memory({ ...fullSave(), [BACKUP_KEY]: JSON.stringify(old) });
    expect(BACKUPS_KEPT).toBe(3);
    expect(createQuestStore(storage, reload, () => 4).newGame()).toBe(true);
    const backups = stored(storage, BACKUP_KEY) as { at: number }[];
    expect(backups.map((entry) => entry.at)).toEqual([2, 3, 4]);
  });

  it('keeps a backup list it cannot read as the oldest entry', () => {
    const storage = memory({ ...fullSave(), [BACKUP_KEY]: 'half a list [' });
    expect(createQuestStore(storage, reload, () => 9).newGame()).toBe(true);
    const backups = stored(storage, BACKUP_KEY) as { at: number; keys: Record<string, string> }[];
    expect(backups).toHaveLength(2);
    expect(backups[0]).toEqual({ at: 0, keys: { [BACKUP_KEY]: 'half a list [' } });
    expect(backups[1]!.at).toBe(9);
  });

  it('skips the backup only when there is nothing to move', () => {
    const seeds: Record<string, string>[] = [
      {},
      { [QUESTS_KEY]: text([]) },
      { 'secsim.music.on.v1': '1' },
    ];
    for (const seed of seeds) {
      const storage = memory(seed);
      const calls = vi.fn();
      expect(createQuestStore(storage, calls).newGame()).toBe(true);
      expect(storage.data.has(BACKUP_KEY)).toBe(false);
      expect(storage.data.get(QUESTS_KEY)).toBe(text([], [], [], 1));
      expect(calls).toHaveBeenCalledTimes(1);
    }
  });

  it('backs up a save whose log is still empty: the first ride', () => {
    const seed = {
      [STORY.storageKey]: 'ride-to-flat',
      'secsim.wallet.v1': '{"sats":100000}',
      'secsim.intro.v2': 'seen',
    };
    const storage = memory(seed);
    const store = createQuestStore(storage, reload, () => 8);
    expect(store.state.finished).toEqual([]);
    expect(store.newGame()).toBe(true);
    expect(stored(storage, BACKUP_KEY)).toEqual([
      { at: 8, keys: { ...seed, [QUESTS_KEY]: text([]) } },
    ]);
    for (const key of Object.keys(seed)) expect(storage.data.has(key), key).toBe(false);
  });

  it('backs up what lies behind a log that was lost', () => {
    const seed = { [QUESTS_KEY]: 'junk', 'secsim.collectibles.v1': '["meshtastic"]' };
    const storage = memory(seed, [BACKUP_KEY]);
    const calls = vi.fn();
    const store = createQuestStore(storage, calls);
    // No room for the backup: the shelf stays where it is.
    expect(store.newGame()).toBe(false);
    expect(Object.fromEntries(storage.data)).toEqual(seed);
    expect(calls).not.toHaveBeenCalled();
    const roomy = memory(seed);
    expect(createQuestStore(roomy, reload, () => 2).newGame()).toBe(true);
    const backups = stored(roomy, BACKUP_KEY) as { at: number; keys: Record<string, string> }[];
    expect(backups[backups.length - 1]).toEqual({
      at: 2,
      keys: { [QUESTS_KEY]: text([]), 'secsim.collectibles.v1': '["meshtastic"]' },
    });
  });

  it('does nothing but return false when the backup cannot be written', () => {
    const seed = fullSave();
    const storage = memory(seed, [BACKUP_KEY]);
    const calls = vi.fn();
    const store = createQuestStore(storage, calls);
    expect(store.newGame()).toBe(false);
    expect(calls).not.toHaveBeenCalled();
    expect(Object.fromEntries(storage.data)).toEqual(seed);
    expect(store.state.finished).toEqual(W1.slice(0, 4));
    expect(store.resumeId()).toBe('go-to-cowork');
  });

  it('puts the save of a newer build into the backup before it starts over', () => {
    const newer = '{"v":2,"log":[]}';
    const storage = memory({ [QUESTS_KEY]: newer });
    const store = createQuestStore(storage, reload, () => 3);
    expect(store.newGame()).toBe(true);
    expect(stored(storage, BACKUP_KEY)).toEqual([{ at: 3, keys: { [QUESTS_KEY]: newer } }]);
    expect(storage.data.get(QUESTS_KEY)).toBe(text([], [], [], 1));
  });
});

describe('the save registry', () => {
  /** Every .ts file under a directory. */
  function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sources(path);
      return entry.name.endsWith('.ts') ? [path] : [];
    });
  }

  it('lists every storage key the game uses, and only keys it uses', () => {
    const registry = join(SRC, 'quests', 'saves.data.ts');
    const used = new Map<string, string>();
    for (const file of sources(SRC)) {
      if (file === registry) continue;
      for (const match of readFileSync(file, 'utf8').matchAll(/['"`](secsim\.[\w.-]+)['"`]/g)) {
        used.set(match[1]!, relative(SRC, file));
      }
    }
    const listed: readonly string[] = [...PROGRESS_KEYS, ...SETTINGS_KEYS];
    expect(new Set(listed).size).toBe(listed.length);
    // A key missing here would survive "New game" unseen, or be removed unseen: list it.
    for (const [key, file] of used) expect(listed, `${key} (${file})`).toContain(key);
    // The log, its backup and the old counter (only mirrored by the store since the weeks are
    // counted from the log) are this module's own keys; every other entry must be in use.
    const own: readonly string[] = [QUESTS_KEY, BACKUP_KEY, COUNTER_KEY];
    for (const key of listed) if (!own.includes(key)) expect(used.has(key), key).toBe(true);
    expect(PROGRESS_KEYS).toContain(QUESTS_KEY);
    expect(PROGRESS_KEYS).toContain(STORY.storageKey);
    expect(PROGRESS_KEYS).toContain(COUNTER_KEY);
    expect(SETTINGS_KEYS).toContain(BACKUP_KEY);
  });
});
