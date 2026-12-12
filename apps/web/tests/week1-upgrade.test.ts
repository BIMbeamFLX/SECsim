/**
 * A save of an older build comes to the week 1 calendar once (src/week1/upgrade.ts, spec 2.9):
 * the five save shapes of the QA pass on old saves (spec 7.4, pass 4), an old log with the
 * Monday lock-in finished, and the guard that reads a story id in the old chain's terms only
 * until the save was upgraded.
 */
import { describe, expect, it } from 'vitest';
import { STORY } from '../src/objectives/data';
import { createQuestStore } from '../src/quests';
import { QUESTS_KEY } from '../src/quests/saves.data';
import { readW1, W1_CHAIN, W1_KEY } from '../src/week1/flags';
import { upgradeW1Save } from '../src/week1/upgrade';
import { AT, type Memory, memory, ON_CHAIN, startGame, W1 } from './quests-world';

const SUNDAY = ['ride-to-flat', 'catch-key', 'dinner', 'sleep'];
/** The Monday-only chain of older builds, as its log finished it. */
const OLD = [...SUNDAY, 'walk-lido', 'go-to-cowork', 'play-match', 'hear-pitch', 'lock-in'];

/** A browser of an older build: its story id, its quest log (or none), no week 1 save. */
function oldSave(story: string, finished: readonly string[] | null): Memory {
  return memory({
    [STORY.storageKey]: story,
    ...(finished === null
      ? {}
      : { [QUESTS_KEY]: JSON.stringify({ v: 1, finished, heard: [], cheated: [] }) }),
  });
}

describe('the five old saves of the QA pass', () => {
  it('sends a won match of the old Monday on to the Walk, with the kick-off heard', () => {
    const game = startGame(oldSave('hear-pitch', [...SUNDAY, 'walk-lido', 'go-to-cowork',
      'play-match']));
    game.play(1.2, AT.nowhere);
    expect(game.director.state().objective).toBe('to-lido');
    expect(game.director.day()).toBe('monday');
    expect(game.store.state.heard).toContain('hear-kickoff');
    expect(game.store.state.finished).toContain('hear-kickoff');
    // Old ids stay in the log as inert entries.
    expect(game.store.state.finished).toContain('walk-lido');
    expect(game.store.cursor()?.step).toBe('to-lido');
  });

  it('takes the old Monday lock-in back to the Walk and clears its story id', () => {
    const game = startGame(oldSave('lock-in', OLD.slice(0, OLD.indexOf('lock-in'))));
    expect(game.storage.data.has(STORY.storageKey)).toBe(false);
    game.play(1.2, AT.nowhere);
    expect(game.director.state().objective).toBe('to-lido');
    expect(game.storage.data.get(STORY.storageKey)).toBe('to-lido');
  });

  it("takes the old chain's end back to the Walk while week 1 was never shown", () => {
    const game = startGame(oldSave('free-time', OLD));
    expect(game.storage.data.has(STORY.storageKey)).toBe(false);
    game.play(1.2, AT.nowhere);
    expect(game.director.state().objective).toBe('to-lido');
    expect(game.store.weeksDone()).toBe(0);
  });

  it('keeps a shown week finished: free time, two weeks done, no hold in week 1', () => {
    const log = [...OLD, 'demo-w1', 'demo-w2'];
    const game = startGame(oldSave('free-time', log));
    expect(game.storage.data.get(STORY.storageKey)).toBe('free-time');
    game.play(1.2, AT.nowhere);
    expect(game.director.state().objective).toBe(STORY.last);
    expect(game.store.weeksDone()).toBe(2);
    expect(game.store.cursor()).toMatchObject({ step: 'demo-w3', director: false });
    // Every step of week 1 is finished; the ones the old chain never had are heard.
    for (const id of W1) expect(game.store.state.finished, id).toContain(id);
    expect(game.store.state.heard).toEqual(W1.filter((id) => !log.includes(id)));
  });

  it('starts an old Walk without a log at the way to the cowork', () => {
    const game = startGame(oldSave('walk-lido', null));
    game.play(1.2, AT.nowhere);
    expect(game.director.state().objective).toBe('go-to-cowork');
    expect(game.store.state.finished).toEqual(SUNDAY);
  });
});

describe('the upgrade', () => {
  it('keeps an old finished lock-in: on Friday the log moves the director on to the show', () => {
    const game = startGame(oldSave('free-time', OLD));
    game.play(1.2, AT.nowhere);
    expect(game.director.state().objective).toBe('to-lido');
    expect(game.store.state.finished).toContain('lock-in');
    expect(game.director.jump('lock-in')).toBe(true);
    game.play(0.6, AT.nowhere);
    expect(game.director.state().objective).toBe('demo-w1');
    expect(game.director.day()).toBe('friday');
    // Lists only grow: every entry of the old log is still there.
    for (const id of OLD) expect(game.store.state.finished, id).toContain(id);
  });

  it('runs once, writes this chain and keeps the flags it finds', () => {
    const storage = oldSave('go-to-cowork', null);
    storage.setItem(W1_KEY, '{"v":1,"flags":["kick","bogus","slip"]}');
    const game = startGame(storage);
    expect(readW1(storage)).toEqual({ chain: W1_CHAIN, flags: ['kick', 'slip'] });
    // A second run changes nothing, not even a story id it would clear on an old save.
    storage.setItem(STORY.storageKey, 'lock-in');
    const before = game.store.state;
    expect(upgradeW1Save(storage, game.store)).toBe(false);
    expect(storage.getItem(STORY.storageKey)).toBe('lock-in');
    expect(game.store.state).toBe(before);
    // Without a storage it runs in memory and throws nothing.
    expect(upgradeW1Save(null, createQuestStore(null, () => {}))).toBe(true);
  });

  it('reads a Friday lock-in of this chain as Friday, even when the log is unreadable', () => {
    const junk = { [STORY.storageKey]: 'lock-in', [QUESTS_KEY]: 'not a log' };
    const friday = startGame(memory({ ...ON_CHAIN, ...junk }));
    friday.play(1.2, AT.nowhere);
    expect(friday.director.state().objective).toBe('lock-in');
    expect(friday.director.day()).toBe('friday');
    // The same id stored by an older build is the old Monday lock-in.
    const monday = startGame(memory(junk));
    monday.play(1.2, AT.nowhere);
    expect(monday.director.state().objective).toBe('to-lido');
  });
});

describe('Friday table tennis', () => {
  const calendar = JSON.stringify({ v: 1, chain: 2, flags: ['slip'] });
  it('resumes an unfinished Monday match at the Walk with no lost days', () => {
    for (const log of [null, W1.slice(0, W1.indexOf('to-lido'))]) {
      const save = oldSave('play-match', log);
      save.setItem(W1_KEY, calendar);
      const game = startGame(save);
      game.play(1.2, AT.nowhere);
      expect(game.director.state().objective).toBe('to-lido');
      expect(game.store.state.finished).toEqual(W1.slice(0, W1.indexOf('to-lido')));
      expect(readW1(save)).toEqual({ chain: W1_CHAIN, flags: ['slip'] });
    }
  });

  it('keeps the old win and goes from the Friday brew straight to the show', () => {
    const save = oldSave('lock-in', [...W1.slice(0, W1.indexOf('lock-in')), 'play-match']);
    save.setItem(W1_KEY, calendar);
    const game = startGame(save);
    game.play(1.2, AT.nowhere);
    expect(game.director.state().objective).toBe('lock-in');
    expect(game.facts.owned).toContain('meshtastic');
    game.facts.owned.push('bitcoin-node');
    game.play(1.2, AT.cowork);
    expect(game.director.state().objective).toBe('demo-w1');
  });
});
