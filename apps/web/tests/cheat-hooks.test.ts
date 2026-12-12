/**
 * The hooks that open content ahead of the story work only in a build with cheats, a dev build
 * or one made with VITE_CHEATS=1 (compliance F14; docs/DESIGN-QUESTIONS.md 18). Without them
 * ?talk=<id> names no talk, ?talk=1 opens no CONVINCE!, ?flags= sets no flag and window.__secsim
 * is not installed, so neither Mapsky's week 2 talks nor quests.jumpToWeek reach a beta. ?step= keeps the steps of week 1's quests, and none
 * of them takes the quest log past week 1.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { installDebugApi, parseUrlOptions, urlConvince, urlTalk } from '../src/debug';
import type { Game } from '../src/game';
import { OBJECTIVES } from '../src/objectives/data';
import { decide, type Facts } from '../src/quests';
import { cheatTo, EMPTY_LOG, finishStep, week, weeksDone } from '../src/quests/log';
import { QUESTS } from '../src/quests/quests.data';
import type { QuestState } from '../src/quests/types';
import { TALK_ORDER } from '../src/talks/talks.data';

/** A beta build, a dev build, and a beta build made with VITE_CHEATS=1. */
const BETA = { DEV: false };
const DEV = { DEV: true };
const CHEATS = { DEV: false, VITE_CHEATS: '1' };

/** A game that has done nothing yet: no collectible, talk, table, shortcut or show. */
const NOTHING: Facts = {
  owned: () => [],
  talk: () => null,
  tableOpen: () => false,
  shortcut: () => false,
  shows: () => 0,
};

/** The quest log after ?step=<id>: the cheat to the step, then a sync with the story there. */
function afterStep(id: string): QuestState {
  let log = cheatTo(EMPTY_LOG, id);
  for (const action of decide(log, NOTHING, { phase: 'active', objective: id }, new Set())) {
    if (action.type === 'finish') log = finishStep(log, action.step, action.how);
  }
  return log;
}

describe('?talk=<id>', () => {
  it('names a talk only in a build with cheats', () => {
    expect(TALK_ORDER).toContain('pitch');
    for (const id of TALK_ORDER) {
      expect(urlTalk(`?talk=${id}`, BETA), id).toBeNull();
      expect(urlTalk(`?talk=${id}`, DEV), id).toBe(id);
      expect(urlTalk(`?talk=${id}`, CHEATS), id).toBe(id);
    }
  });

  it('opens no pending CONVINCE! (?talk=1) in a build without cheats', () => {
    expect(urlConvince('?talk=1', BETA)).toBe(false);
    expect(urlConvince('?talk=1', DEV)).toBe(true);
    expect(urlConvince('?talk=1', CHEATS)).toBe(true);
    expect(urlConvince('?talk=kickoff', DEV)).toBe(false);
  });
});

describe('window.__secsim', () => {
  const host = globalThis as unknown as { window?: { __secsim?: unknown } };
  const game = { quests: { jumpToWeek: () => null } } as unknown as Game;

  afterEach(() => {
    delete host.window;
  });

  it('is not installed in a build without cheats', () => {
    host.window = {};
    expect(installDebugApi(game, undefined, BETA)).toBeNull();
    expect(host.window.__secsim).toBeUndefined();
  });

  it('is installed in a dev build and in one made with VITE_CHEATS=1', () => {
    for (const env of [DEV, CHEATS]) {
      host.window = {};
      const api = installDebugApi(game, undefined, env);
      expect(api?.quests).toBe(game.quests);
      expect(host.window.__secsim).toBe(api);
    }
  });
});

describe('?flags=<names>', () => {
  it('sets week 1 flags only in a build with cheats', () => {
    const search = '?flags=end-card,ticket-photo';
    expect(parseUrlOptions(search, BETA).flags).toEqual([]);
    expect(parseUrlOptions(search, DEV).flags).toEqual(['end-card', 'ticket-photo']);
    expect(parseUrlOptions(search, CHEATS).flags).toEqual(['end-card', 'ticket-photo']);
  });
});

describe('?step=<id>', () => {
  const ids = OBJECTIVES.map((def) => def.id);
  const week1 = QUESTS.filter((quest) => quest.week === 1).flatMap((quest) => quest.steps);
  const later = QUESTS.filter((quest) => quest.week > 1).flatMap((quest) => quest.steps);

  it("takes any story step with cheats, without them only the steps of week 1's quests", () => {
    for (const id of ids) {
      expect(parseUrlOptions(`?step=${id}`, DEV).step, id).toBe(id);
      expect(parseUrlOptions(`?step=${id}`, CHEATS).step, id).toBe(id);
      expect(parseUrlOptions(`?step=${id}`, BETA).step, id).toBe(week1.includes(id) ? id : null);
    }
    expect(ids.filter((id) => !week1.includes(id))).toEqual(['free-time']);
    // A later week's step is no story step, so game.ts ignores it in every build.
    expect(later.length).toBeGreaterThan(0);
    for (const step of later) {
      expect(ids, step).not.toContain(step);
      expect(parseUrlOptions(`?step=${step}`, BETA).step, step).toBeNull();
    }
  });

  it('keeps the quest log in week 1 at every step a build without cheats takes', () => {
    for (const id of week1) {
      const log = afterStep(id);
      expect([week(log), weeksDone(log)], id).toEqual([1, 0]);
    }
  });

  it('refuses free time without cheats: the log would finish week 1 and open week 2', () => {
    const log = afterStep('free-time');
    expect([week(log), weeksDone(log)]).toEqual([2, 1]);
  });
});
