/**
 * The Cheats section as a model (src/quests/cheats.ts): which items the tester gets for a quest
 * log and which of them are locked. Pure: a log in, buttons out.
 */
import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../src/missions/rules';
import { cheatsModel } from '../src/quests/cheats';
import { cheatFinishQuest, cheatJumpToWeek, cursor, EMPTY_LOG } from '../src/quests/log';
import { LOGBOOK } from '../src/quests/logbook.data';
import type { QuestState } from '../src/quests/types';

const W6_TITLE = MISSIONS[5].title;
const LOCKED = 'W6 · ???';
const WALK = LOGBOOK.cheats.extras.find((extra) => extra.id === 'walk')?.label ?? '';

/** A log with every quest ended by the cheat. */
function allDone(): QuestState {
  let state: QuestState = cheatJumpToWeek(EMPTY_LOG, 6);
  while (cursor(state)) state = cheatFinishQuest(state);
  return state;
}

describe('cheats: the items', () => {
  it('offers the current quest, the weeks, the games, rooms, scenes and outings', () => {
    const model = cheatsModel(EMPTY_LOG, true);
    expect(model.current).toBe('W1 · Sunday');
    expect(model.finish).toEqual({ label: 'Finish current quest', disabled: false });
    expect(model.jump.map((item) => item.week)).toEqual([2, 3, 4, 5, 6]);
    for (const group of [model.games, model.rooms, model.scenes]) {
      expect(group.map((item) => item.week)).toEqual([1, 2, 3, 4, 5, 6]);
    }
    expect(model.extras.map((item) => item.id)).toEqual(['workshop', 'photo', 'cards', 'walk']);
  });

  it('names the games by their built titles and the weeks by number', () => {
    const model = cheatsModel(EMPTY_LOG, true);
    expect(model.games.slice(0, 5).map((item) => item.label)).toEqual(
      MISSIONS.slice(0, 5).map((mission, index) => `W${index + 1} · ${mission.title}`),
    );
    const numbers = ['W1', 'W2', 'W3', 'W4', 'W5'];
    expect(model.rooms.slice(0, 5).map((item) => item.label)).toEqual(numbers);
    expect(model.scenes.slice(0, 5).map((item) => item.label)).toEqual(numbers);
    expect(model.jump.map((item) => item.label)).toEqual(['W2', 'W3', 'W4', 'W5', 'W6']);
  });

  it('keeps the built labels of the outings and the card table', () => {
    const labels = cheatsModel(allDone(), true).extras.map((item) => item.label);
    expect(labels).toEqual([
      'Join Wednesday’s crew at the cowork',
      'Photograph the bank handoff',
      'Play cards at the harbour bar',
      'Lead the waterfront walk',
    ]);
  });

  it('drops the outings where the world cannot start one; the card table stays', () => {
    expect(cheatsModel(EMPTY_LOG, false).extras.map((item) => item.id)).toEqual(['cards']);
  });
});

describe('cheats: week 6 stays hidden until week 6', () => {
  it('locks every week 6 item and reads "W6 · ???"', () => {
    for (const state of [EMPTY_LOG, cheatJumpToWeek(EMPTY_LOG, 5)]) {
      const model = cheatsModel(state, true);
      for (const group of [model.games, model.rooms, model.scenes]) {
        expect(group[5]).toEqual({ week: 6, label: LOCKED, disabled: true });
        expect(group.slice(0, 5).every((item) => !item.disabled)).toBe(true);
      }
      expect(model.extras.find((item) => item.id === 'walk')).toEqual({
        id: 'walk',
        label: LOCKED,
        disabled: true,
      });
      const text = JSON.stringify(model);
      expect(text).not.toContain(W6_TITLE);
      expect(WALK).not.toBe('');
      expect(text).not.toContain(WALK);
    }
  });

  it('leaves "Jump to week" W6 as the only way in, without a title', () => {
    const jump = cheatsModel(EMPTY_LOG, true).jump[4];
    expect(jump).toEqual({ week: 6, label: 'W6', disabled: false });
  });

  it('opens the week 6 items once five weeks are done', () => {
    const model = cheatsModel(cheatJumpToWeek(EMPTY_LOG, 6), true);
    expect(model.current).toBe(`W6 · ${W6_TITLE}`);
    expect(model.games[5]).toEqual({ week: 6, label: `W6 · ${W6_TITLE}`, disabled: false });
    expect(model.rooms[5]).toEqual({ week: 6, label: 'W6', disabled: false });
    expect(model.scenes[5]).toEqual({ week: 6, label: 'W6', disabled: false });
    expect(model.extras.find((item) => item.id === 'walk')).toEqual({
      id: 'walk',
      label: WALK,
      disabled: false,
    });
  });
});

describe('cheats: what is disabled', () => {
  it('never jumps backwards or to the current week', () => {
    const at3 = cheatsModel(cheatJumpToWeek(EMPTY_LOG, 3), true);
    expect(at3.current).toBe(`W3 · ${MISSIONS[2].title}`);
    expect(at3.jump.map((item) => item.disabled)).toEqual([true, true, false, false, false]);
    const at6 = cheatsModel(cheatJumpToWeek(EMPTY_LOG, 6), true);
    expect(at6.jump.every((item) => item.disabled)).toBe(true);
    expect(at6.finish.disabled).toBe(false);
  });

  it('has nothing left to finish at the end', () => {
    const model = cheatsModel(allDone(), true);
    expect(model.current).toBeNull();
    expect(model.finish.disabled).toBe(true);
    expect(model.jump.every((item) => item.disabled)).toBe(true);
    expect(model.games.every((item) => !item.disabled)).toBe(true);
  });
});

describe('cheats: texts', () => {
  it('reads as the spec says and stays short', () => {
    const texts = LOGBOOK.cheats;
    expect(texts.heading).toBe('Cheats');
    expect(texts.note).toBe('For testing. A cheated week gets a parrot in the logbook.');
    const values: readonly unknown[] = Object.values(texts);
    const lines = [
      ...values.filter((value): value is string => typeof value === 'string'),
      ...texts.extras.map((extra) => extra.label),
    ];
    expect(lines.length).toBeGreaterThan(8);
    for (const line of lines) {
      expect(line.length, line).toBeLessThanOrEqual(100);
      expect(line).not.toMatch(/blockchain|crypto/i);
    }
  });
});
