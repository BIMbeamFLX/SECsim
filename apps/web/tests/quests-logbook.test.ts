/**
 * The crew logbook as a model (src/quests/logbook.ts): this week's chain, one stamped line per
 * finished quest and the six weeks. Pure: a log in, rows out.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../src/missions/rules';
import { OBJECTIVES } from '../src/objectives/data';
import {
  cheatFinishQuest,
  cheatJumpToWeek,
  cursor,
  EMPTY_LOG,
  finishStep,
} from '../src/quests/log';
import { annexPrompt, chipText, logbookModel, whereText } from '../src/quests/logbook';
import { LOGBOOK } from '../src/quests/logbook.data';
import { migrate } from '../src/quests/migrate';
import { QUESTS } from '../src/quests/quests.data';
import type { Ending, QuestState } from '../src/quests/types';

/** The log of a save: the story at this step, this many weeks on the old counter. */
function logOf(storyId: string, counter = 0): QuestState {
  const state = migrate(storyId, counter);
  if (!state) throw new Error(`no log for ${storyId}`);
  return state;
}

/** End the current step, whatever it is. */
function step(state: QuestState, how: Ending = 'played'): QuestState {
  const at = cursor(state);
  if (!at) throw new Error('nothing left to finish');
  return finishStep(state, at.step, how);
}

const text = (id: string): string => OBJECTIVES.find((def) => def.id === id)?.text ?? '';
/** A world that has the venue of every Demo Day. */
const model = (state: QuestState): ReturnType<typeof logbookModel> => logbookModel(state, true);

describe('this week', () => {
  it('lists the open main quests of the current week: now, later', () => {
    const monday = model(logOf('go-to-cowork'));
    expect(monday.week).toBe(1);
    expect(monday.chain.map((row) => `${row.status}:${row.title}`)).toEqual([
      'now:Kick-off at the annex',
      'later:Follow the white rabbit',
      'later:Barbecue at Câmara',
      'later:Coffee for the demo',
      'later:The crate on the mole',
      'later:Take a number',
      'later:Proof of Coffee',
      'later:Beat Pablo once',
      'later:Demo Day',
      'later:Friday night',
    ]);
    // What is finished stands in the log, not here: no quest is listed twice.
    expect(monday.log.map((row) => row.line)).toEqual(['W1 · Sunday']);
    for (const state of [EMPTY_LOG, logOf('sleep'), logOf('lock-in'), logOf('free-time', 3)]) {
      const page = model(state);
      const logged = page.log.map((row) => row.id);
      for (const row of page.chain) expect(logged, row.id).not.toContain(row.id);
      expect(page.chain[0]?.status).toBe('now');
    }
    // Sunday evening: the quest is open until its last step, the bed.
    const sunday = model(logOf('sleep'));
    expect(sunday.chain[0]).toMatchObject({ status: 'now', title: 'Sunday', text: text('sleep') });
    expect(sunday.log).toEqual([]);
  });

  it('gives the current quest the text of its current step, and no other row a text', () => {
    const monday = model(logOf('go-to-cowork'));
    expect(monday.chain.map((row) => row.text)).toEqual([
      text('go-to-cowork'),
      ...monday.chain.slice(1).map(() => null),
    ]);
    expect(logbookModel(logOf('dinner'), true).chain[0]).toMatchObject({
      status: 'now',
      title: 'Sunday',
      text: text('dinner'),
    });
    expect(logbookModel(EMPTY_LOG, true).chain[0]).toMatchObject({
      status: 'now',
      text: text('ride-to-flat'),
    });
  });

  it('stamps a skipped quest as heard', () => {
    // A counter without a story starts at the cowork: Sunday was never played, nor the week.
    const start = model(logOf('junk', 1));
    expect(start.log.slice(0, 2).map((row) => `${row.id}:${row.stamp}`)).toEqual([
      'sunday:heard',
      'kickoff:heard',
    ]);
  });

  it('never repeats the title under the current row: it says where and which key', () => {
    // The match and the lock-in have one step, named like the quest: the row adds where and key.
    expect(model(logOf('play-match')).chain[0]).toMatchObject({
      status: 'now',
      text: 'Table tennis beacon · E there',
    });
    expect(model(logOf('lock-in')).chain[0].text).toBe('Annex beacon · E there');
    // The rabbit's ride is named like its quest too.
    expect(model(logOf('follow-rabbit')).chain[0]).toMatchObject({
      title: 'Follow the white rabbit',
      text: 'Rabbit beacon · walk in',
    });
    // The Walk starts at Gigi, with the key his prompt names.
    const walk = model(logOf('to-lido')).chain[0];
    expect(walk).toMatchObject({ status: 'now', title: 'Follow the white rabbit' });
    expect(walk.text).toBe(text('to-lido'));
    // A step line that says more than the title stays as it is; rows ahead stay bare.
    expect(model(logOf('sleep')).chain[0].text).toBe('Poncha with the flatmates · E at the door');
    for (const state of [EMPTY_LOG, logOf('sleep'), logOf('lock-in'), logOf('free-time', 3)]) {
      for (const row of model(state).chain) {
        if (row.text !== null) expect(row.text.startsWith(row.title), row.id).toBe(false);
        if (row.status === 'later') expect(row.text, row.id).toBeNull();
      }
    }
  });

  it('reads the where-and-key line from the step data', () => {
    const def = (id: string) => OBJECTIVES.find((item) => item.id === id)!;
    expect(whereText(def('sleep'))).toBe('Poncha beacon · E: Join the flatmates');
    expect(whereText(def('dinner'))).toBe('Dinner beacon · walk in');
    // The cowork is a short walk from the flat: no taxi on its chip (docs/W1-DEMO-SPEC.md 1.1).
    expect(whereText(def('go-to-cowork'))).toBe('Cowork beacon · walk in');
    expect(whereText(def('taxi-home'))).toBe('Your flat beacon · P: taxi');
    expect(whereText(def('to-lido'))).toBe('Gigi beacon · E · Walk with Gigi');
    expect(whereText(def('market-coffee'))).toBe('Market Hall beacon · P: taxi');
  });

  it('says under the current Demo Day how to get to it', () => {
    const friday = model(logOf('demo-w1'));
    expect(friday.week).toBe(1);
    expect(friday.chain[0]).toMatchObject({
      status: 'now',
      title: 'Demo Day',
      text: null,
      note: LOGBOOK.demoDay,
    });
    const lido = model(logOf('free-time', 1));
    expect(lido.week).toBe(2);
    expect(model(logOf('free-time')).week).toBe(2);
    expect(lido.chain).toEqual([
      {
        id: 'demo-w2',
        title: MISSIONS[1].title,
        status: 'now',
        text: null,
        note: LOGBOOK.demoDay,
      },
    ]);
    // From week 4 the antenna run may own the goal chip, so the line never points at it.
    expect(LOGBOOK.demoDay).not.toMatch(/goal chip/i);
    expect(LOGBOOK.demoDay).toMatch(/^P calls the taxi/);
    // A Demo Day that is still ahead carries no line.
    expect(model(logOf('lock-in')).chain[1]).toMatchObject({ status: 'later', note: null });
  });

  it('says so when the world has no place for the Demo Day', () => {
    const lido = logbookModel(logOf('free-time', 1), false);
    expect(lido.chain[0].note).toBe(LOGBOOK.noVenue);
    // Only the current row carries the note, and only for a Demo Day.
    const monday = logbookModel(logOf('go-to-cowork'), false);
    expect(monday.chain.every((row) => row.note === null)).toBe(true);
    const done = logbookModel(logOf('free-time', 6), false);
    expect(done.chain.every((row) => row.note === null)).toBe(true);
  });

  it('has nothing open once every week has ended', () => {
    const end = model(logOf('free-time', 6));
    expect(end.week).toBe(6);
    expect(end.chain).toEqual([]);
    expect(end.log[end.log.length - 1]).toMatchObject({ id: 'demo-w6', stamp: 'played' });
  });
});

describe('the log', () => {
  it('is empty on a new game and takes one line per finished quest', () => {
    expect(logbookModel(EMPTY_LOG, true).log).toEqual([]);
    // Sunday is four steps: no line before the last one ends.
    expect(logbookModel(logOf('sleep'), true).log).toEqual([]);
    expect(logbookModel(logOf('go-to-cowork'), true).log).toEqual([
      {
        id: 'sunday',
        line: 'W1 · Sunday',
        stamp: 'played',
        parrot: false,
        understand: null,
        shortcut: null,
      },
    ]);
  });

  it('keeps the order in which the quests ended, and only ever grows', () => {
    let state = EMPTY_LOG;
    let before: string[] = [];
    while (cursor(state)) {
      state = step(state);
      const lines = logbookModel(state, true).log.map((row) => row.line);
      expect(lines.slice(0, before.length)).toEqual(before);
      before = lines;
    }
    expect(before).toEqual(QUESTS.map((quest) => `W${quest.week} · ${quest.title}`));
  });

  it('follows the stored order, not the data order', () => {
    const base = logOf('free-time', 2);
    const turned: QuestState = { ...base, finished: [...base.finished].reverse() };
    const ids = logbookModel(turned, true).log.map((row) => row.id);
    expect(ids[0]).toBe('demo-w2');
    expect(ids[ids.length - 1]).toBe('sunday');
  });

  it('logs what the week taught where the code has a sentence', () => {
    const log = logbookModel(logOf('free-time', 3), true).log;
    expect(log.find((row) => row.id === 'demo-w2')?.understand).toBe(MISSIONS[1].result);
    expect(log.find((row) => row.id === 'demo-w3')?.understand).toBe(MISSIONS[2].result);
    expect(log.find((row) => row.id === 'demo-w1')?.understand).toBeNull();
    expect(log.find((row) => row.id === 'sunday')?.understand).toBeNull();
    // A week that was only heard (a cheat) logs no lesson: stamp and parrot alone.
    const cheated = model(cheatJumpToWeek(logOf('free-time', 1), 4)).log;
    for (const id of ['demo-w2', 'demo-w3']) {
      expect(cheated.find((row) => row.id === id)).toMatchObject({
        stamp: 'heard',
        parrot: true,
        understand: null,
      });
    }
    expect(JSON.stringify(cheated)).not.toContain(MISSIONS[2].result);
  });

  it('adds the line of who did it only where the shortcut really ran', () => {
    const match = (state: QuestState) =>
      logbookModel(state, true).log.find((row) => row.id === 'welcome-match');
    expect(match(logOf('demo-w1'))).toMatchObject({ stamp: 'played', shortcut: null });
    const lgtm = match(step(logOf('play-match'), 'shortcut'));
    const welcome = QUESTS.find((quest) => quest.id === 'welcome-match');
    expect(lgtm).toMatchObject({ stamp: 'heard', shortcut: welcome?.shortcut?.line });
    expect(lgtm?.shortcut).toMatch(/LGTM/);
    // Heard for any other reason (a cheat, a click-through save, a resume): the stamp alone.
    expect(match(step(logOf('play-match'), 'heard'))).toMatchObject({
      stamp: 'heard',
      shortcut: null,
    });
    expect(match(cheatFinishQuest(logOf('play-match')))?.shortcut).toBeNull();
    expect(match(logOf('play-match', 3))).toMatchObject({ stamp: 'heard', shortcut: null });
    // Heard without a shortcut in the data: the stamp alone.
    const sunday = logbookModel(logOf('junk', 1), true).log.find((row) => row.id === 'sunday');
    expect(sunday).toMatchObject({ stamp: 'heard', shortcut: null });
  });

  it('puts the parrot on the Demo Day of a cheated week only', () => {
    const cheated = cheatFinishQuest(logOf('free-time', 1));
    const log = logbookModel(cheated, true).log;
    expect(log.filter((row) => row.parrot).map((row) => row.id)).toEqual(['demo-w2']);
    expect(log.find((row) => row.id === 'demo-w2')?.stamp).toBe('heard');
    // Migrated weeks carry none.
    expect(logbookModel(logOf('free-time', 6), true).log.some((row) => row.parrot)).toBe(false);
  });

  it('ignores unknown ids in a stored list', () => {
    const base = logOf('go-to-cowork');
    const odd: QuestState = { ...base, finished: ['from-the-future', ...base.finished] };
    expect(logbookModel(odd, true).log.map((row) => row.id)).toEqual(['sunday']);
  });
});

describe('the weeks', () => {
  it('lists six weeks with the titles of their Demo Days', () => {
    const weeks = logbookModel(EMPTY_LOG, true).weeks;
    expect(weeks.map((row) => row.week)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(weeks.slice(0, 5).map((row) => row.line)).toEqual([
      'W1 · Demo Day',
      ...[1, 2, 3, 4].map((index) => `W${index + 1} · ${MISSIONS[index].title}`),
    ]);
    expect(weeks.every((row) => !row.done && !row.parrot)).toBe(true);
  });

  it('hides the week 6 title until week 6, and only that one', () => {
    for (let done = 0; done <= 6; done += 1) {
      const weeks = logbookModel(logOf('free-time', done), true).weeks;
      const hidden = done < 5;
      expect(weeks[5].line, `${done} weeks done`).toBe(
        hidden ? `W6 · ${LOGBOOK.hidden}` : `W6 · ${MISSIONS[5].title}`,
      );
      expect(weeks[5].hidden).toBe(hidden);
      for (const row of weeks.slice(0, 5)) {
        expect(row.hidden).toBe(false);
        expect(row.line).not.toContain(LOGBOOK.hidden);
      }
    }
  });

  it('never shows the week 6 title anywhere on the page before week 6', () => {
    const week5 = cheatJumpToWeek(EMPTY_LOG, 5);
    const early = [EMPTY_LOG, logOf('lock-in'), logOf('free-time', 4), week5];
    for (const state of early) {
      for (const hasVenue of [true, false]) {
        const page = JSON.stringify(logbookModel(state, hasVenue));
        expect(page).not.toContain(MISSIONS[5].title);
        expect(page).not.toContain(MISSIONS[5].result);
      }
    }
    const week6 = JSON.stringify(logbookModel(cheatJumpToWeek(EMPTY_LOG, 6), true));
    expect(week6).toContain(MISSIONS[5].title);
  });

  it('ticks the weeks that are done and marks the cheated ones', () => {
    const weeks = logbookModel(cheatJumpToWeek(logOf('free-time', 1), 4), true).weeks;
    expect(weeks.map((row) => row.done)).toEqual([true, true, true, false, false, false]);
    expect(weeks.map((row) => row.parrot)).toEqual([false, true, true, false, false, false]);
  });
});

describe('texts', () => {
  it('fills the chip pattern', () => {
    expect(chipText(QUESTS[QUESTS.length - 1])).toBe(`W6 · ${MISSIONS[5].title}`);
    const demo = QUESTS.find((quest) => quest.id === 'demo-w1');
    expect(demo && chipText(demo)).toBe('W1 · Demo Day');
  });

  it('keeps every line short, and the house words', () => {
    const lines: string[] = [];
    const collect = (value: unknown): void => {
      if (typeof value === 'string') lines.push(value);
      else if (value && typeof value === 'object') Object.values(value).forEach(collect);
    };
    collect(LOGBOOK);
    expect(lines.length).toBeGreaterThan(10);
    for (const line of lines) {
      expect(line.length, line).toBeLessThanOrEqual(100);
      expect(line.toLowerCase(), line).not.toMatch(/blockchain|crypto/);
    }
  });
});

describe('words at the venue', () => {
  it('names the Demo Day and the logbook, as the chip and the phone do', () => {
    expect(LOGBOOK.venuePrompt).toMatch(/^E: .*Demo Day$/);
    expect(LOGBOOK.back).toMatch(/logbook/);
    const sources = ['../src/game.ts', '../src/world/expeditions/view.ts'].map((file) =>
      readFileSync(new URL(file, import.meta.url), 'utf8'),
    );
    for (const source of sources) expect(source).not.toMatch(/weekly mission|Back to mission/);
  });

  it('says the Demo Day words at the annex once the lock-in is solved', () => {
    const lockin = 'E · Proof of Coffee';
    const solved = migrate('demo-w1', 0);
    const before = migrate('lock-in', 0);
    if (!solved || !before) throw new Error('no log');
    expect(annexPrompt(lockin, solved)).toBe(LOGBOOK.venuePrompt);
    expect(annexPrompt(lockin, before)).toBe(lockin);
    expect(annexPrompt(null, solved)).toBeNull();
    // After the show the annex is a replay, not a second goal next to week 2 (repair round 1).
    const shown = { ...solved, finished: [...solved.finished, 'demo-w1'] };
    expect(annexPrompt(lockin, shown)).toBe('E · Replay the lock-in');
    expect(annexPrompt(lockin, shown)).not.toMatch(/Demo Day|your demo/);
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(game).toContain('annexPrompt(lockin.prompt(), questStore.state) ??');
  });
});
