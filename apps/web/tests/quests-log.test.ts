/** The pure quest log (src/quests/log.ts): a finished list that only grows, a derived cursor. */
import { describe, expect, it } from 'vitest';
import {
  cheatFinishQuest,
  cheatJumpToWeek,
  cheatTo,
  cursor,
  day,
  EMPTY_LOG,
  finishStep,
  stamp,
  venueWeek,
  week,
  weeksDone,
} from '../src/quests/log';
import { QUESTS } from '../src/quests/quests.data';
import type { QuestDef, QuestState } from '../src/quests/types';

const ALL_STEPS = QUESTS.flatMap((quest) => quest.steps);
/** The steps of week 1, Sunday to Friday night. */
const WEEK1 = QUESTS.filter((quest) => quest.week === 1).flatMap((quest) => quest.steps);
/** Steps before the show of week 1. */
const TO_SHOW = WEEK1.indexOf('demo-w1');

/** Finish cursor steps, played, until `count` steps are done or the chain ends. */
function play(state: QuestState, count: number): QuestState {
  let next = state;
  for (let i = 0; i < count; i += 1) {
    const at = cursor(next);
    if (!at) break;
    next = finishStep(next, at.step, 'played');
  }
  return next;
}

/** The old finished list is a prefix of the new one: the log has no eraser. */
function expectGrown(before: QuestState, after: QuestState): void {
  expect(after.finished.slice(0, before.finished.length)).toEqual(before.finished);
  for (const id of before.heard) expect(after.heard).toContain(id);
  for (const n of before.cheated) expect(after.cheated).toContain(n);
  for (const id of after.heard) expect(after.finished).toContain(id);
}

describe('the quest log', () => {
  it('walks every step in data order and ends without a cursor', () => {
    let state: QuestState = EMPTY_LOG;
    const walked: string[] = [];
    for (;;) {
      const at = cursor(state);
      if (!at) break;
      walked.push(at.step);
      expect(at.quest.steps).toContain(at.step);
      const next = finishStep(state, at.step, 'played');
      expectGrown(state, next);
      state = next;
    }
    expect(walked).toEqual(ALL_STEPS);
    expect(state.finished).toEqual(ALL_STEPS);
    expect(state.heard).toEqual([]);
    expect(state.cheated).toEqual([]);
    expect(EMPTY_LOG).toEqual({ finished: [], heard: [], cheated: [] });
  });

  it('marks the steps the director runs', () => {
    expect(cursor(EMPTY_LOG)).toMatchObject({ step: 'ride-to-flat', director: true });
    const atShow = play(EMPTY_LOG, TO_SHOW);
    // Week 1's Demo Day is a director step: the show ends it, Friday night follows.
    expect(cursor(atShow)).toMatchObject({ step: 'demo-w1', director: true });
    expect(cursor(atShow)?.quest.id).toBe('demo-w1');
    expect(cursor(play(atShow, 1))).toMatchObject({ step: 'bbq-friday', director: true });
    expect(cursor(play(EMPTY_LOG, WEEK1.length))).toMatchObject({
      step: 'demo-w2',
      director: false,
    });
  });

  it('finishes only the cursor step, and each step once', () => {
    expect(finishStep(EMPTY_LOG, 'demo-w3', 'played')).toBe(EMPTY_LOG);
    expect(finishStep(EMPTY_LOG, 'catch-key', 'played')).toBe(EMPTY_LOG);
    expect(finishStep(EMPTY_LOG, 'nope', 'heard')).toBe(EMPTY_LOG);
    const one = finishStep(EMPTY_LOG, 'ride-to-flat', 'played');
    expect(one.finished).toEqual(['ride-to-flat']);
    expect(finishStep(one, 'ride-to-flat', 'heard')).toBe(one);
    // No week can be closed ahead: the Demo Day is the cursor only after all earlier steps.
    const friday = play(EMPTY_LOG, TO_SHOW - 1);
    expect(cursor(friday)).toMatchObject({ step: 'play-match' });
    expect(finishStep(friday, 'demo-w1', 'played')).toBe(friday);
    expect(finishStep(friday, 'demo-w2', 'played')).toBe(friday);
  });

  it('derives week, day and the phone game of the cursor', () => {
    expect(week(EMPTY_LOG)).toBe(1);
    expect(day(EMPTY_LOG)).toBe('sunday');
    expect(day(play(EMPTY_LOG, 4))).toBe('monday');
    expect(day(play(EMPTY_LOG, WEEK1.indexOf('market-coffee')))).toBe('tuesday');
    expect(day(play(EMPTY_LOG, WEEK1.indexOf('notices-0600')))).toBe('wednesday');
    expect(day(play(EMPTY_LOG, WEEK1.indexOf('bank-ticket')))).toBe('thursday');
    expect(venueWeek(EMPTY_LOG)).toBeNull();
    const atShow = play(EMPTY_LOG, TO_SHOW);
    expect(day(atShow)).toBe('friday');
    expect(week(atShow)).toBe(1);
    // Week 1 ends at the show in the annex, not at a phone game.
    expect(venueWeek(atShow)).toBeNull();
    for (let n = 2; n <= 6; n += 1) {
      const state = play(EMPTY_LOG, WEEK1.length + n - 2);
      expect(week(state)).toBe(n);
      expect(day(state)).toBe('friday');
      expect(venueWeek(state)).toBe(n - 1);
      expect(weeksDone(state)).toBe(n - 1);
    }
    const end = play(EMPTY_LOG, 99);
    expect(cursor(end)).toBeNull();
    expect(week(end)).toBe(6);
    expect(day(end)).toBe('');
    expect(venueWeek(end)).toBeNull();
    expect(weeksDone(end)).toBe(6);
  });

  it('counts weeks whose main quests are all finished, from week 1 without a gap', () => {
    const log = (finished: string[]): QuestState => ({ finished, heard: [], cheated: [] });
    expect(weeksDone(EMPTY_LOG)).toBe(0);
    expect(weeksDone(log(['demo-w2', 'demo-w3']))).toBe(0);
    // Week 1 counts only with Friday night's end card, not with its show alone.
    expect(weeksDone(log(['demo-w1', 'demo-w3']))).toBe(0);
    expect(weeksDone(log(WEEK1.filter((step) => step !== 'week-end')))).toBe(0);
    expect(weeksDone(log([...WEEK1, 'demo-w3']))).toBe(1);
    expect(weeksDone(log(['demo-w2', ...WEEK1]))).toBe(2);
    // An old save may have ended week 1 on the phone while the story was still open.
    const old = log(['ride-to-flat', 'demo-w1']);
    expect(weeksDone(old)).toBe(0);
    expect(cursor(old)).toMatchObject({ step: 'catch-key' });
    const rest = play(old, WEEK1.length - 2);
    expect(cursor(rest)).toMatchObject({ step: 'demo-w2' });
    expect(weeksDone(rest)).toBe(1);
  });

  it('stamps a quest by how its last step ended', () => {
    expect(stamp(EMPTY_LOG, 'sunday')).toBeNull();
    expect(stamp(EMPTY_LOG, 'nope')).toBeNull();
    let state = play(EMPTY_LOG, 3);
    expect(stamp(state, 'sunday')).toBeNull();
    state = finishStep(state, 'sleep', 'played');
    expect(stamp(state, 'sunday')).toBe('played');
    state = finishStep(state, 'go-to-cowork', 'heard');
    state = finishStep(state, 'hear-kickoff', 'heard');
    expect(state.heard).toEqual(['go-to-cowork', 'hear-kickoff']);
    expect(stamp(state, 'kickoff')).toBe('heard');
    // A skipped first step does not make the quest "Heard" if its last step was played.
    state = finishStep(state, 'to-lido', 'heard');
    state = finishStep(state, 'rent-kick', 'played');
    state = finishStep(state, 'follow-rabbit', 'played');
    expect(stamp(state, 'walk')).toBe('played');
    state = play(state, TO_SHOW - 1 - state.finished.length);
    state = finishStep(state, 'play-match', 'played');
    expect(stamp(state, 'welcome-match')).toBe('played');
  });

  it('lets the cheat finish the current quest as heard and marks a cheated Demo Day', () => {
    const started = play(EMPTY_LOG, 1);
    const sunday = cheatFinishQuest(started);
    expectGrown(started, sunday);
    expect(sunday.finished).toEqual(['ride-to-flat', 'catch-key', 'dinner', 'sleep']);
    expect(sunday.heard).toEqual(['catch-key', 'dinner', 'sleep']);
    expect(sunday.cheated).toEqual([]);
    expect(stamp(sunday, 'sunday')).toBe('heard');
    expect(cursor(sunday)).toMatchObject({ step: 'go-to-cowork' });
    const atShow = play(EMPTY_LOG, TO_SHOW);
    const shown = cheatFinishQuest(atShow);
    expect(shown.cheated).toEqual([1]);
    expect(shown.heard).toEqual(['demo-w1']);
    // Friday night still holds the week.
    expect(weeksDone(shown)).toBe(0);
    expect(cursor(shown)).toMatchObject({ step: 'bbq-friday' });
    expect(weeksDone(cheatFinishQuest(shown))).toBe(1);
    const end = play(EMPTY_LOG, 99);
    expect(cheatFinishQuest(end)).toBe(end);
  });

  it('jumps to a week only forward, closing the open main steps as heard', () => {
    const started = play(EMPTY_LOG, 5);
    const w3 = cheatJumpToWeek(started, 3);
    expectGrown(started, w3);
    expect(w3.finished).toEqual(ALL_STEPS.slice(0, WEEK1.length + 1));
    expect(w3.heard).toEqual(ALL_STEPS.slice(5, WEEK1.length + 1));
    expect(w3.cheated).toEqual([1, 2]);
    expect(week(w3)).toBe(3);
    expect(weeksDone(w3)).toBe(2);
    expect(cursor(w3)).toMatchObject({ step: 'demo-w3' });
    // Never back, never sideways, never out of range.
    expect(cheatJumpToWeek(w3, 3)).toBe(w3);
    expect(cheatJumpToWeek(w3, 2)).toBe(w3);
    expect(cheatJumpToWeek(w3, 1)).toBe(w3);
    expect(cheatJumpToWeek(w3, 0)).toBe(w3);
    expect(cheatJumpToWeek(w3, 7)).toBe(w3);
    expect(cheatJumpToWeek(w3, 4.5)).toBe(w3);
    expect(cheatJumpToWeek(w3, Number.NaN)).toBe(w3);
    // A played week keeps its stamp and gets no parrot.
    const played = play(EMPTY_LOG, WEEK1.length);
    const w6 = cheatJumpToWeek(played, 6);
    expectGrown(played, w6);
    expect(w6.cheated).toEqual([2, 3, 4, 5]);
    expect(stamp(w6, 'demo-w1')).toBe('played');
    expect(stamp(w6, 'demo-w5')).toBe('heard');
    expect(cursor(w6)).toMatchObject({ step: 'demo-w6' });
    expect(cheatJumpToWeek(EMPTY_LOG, 1)).toBe(EMPTY_LOG);
  });

  it('cheats to a step only forward, closing the main steps before it as heard (?step=)', () => {
    const kickoff = cheatTo(EMPTY_LOG, 'hear-kickoff');
    expect(kickoff.finished).toEqual(WEEK1.slice(0, WEEK1.indexOf('hear-kickoff')));
    expect(kickoff.heard).toEqual(kickoff.finished);
    expect(cursor(kickoff)).toMatchObject({ step: 'hear-kickoff', director: true });
    // Past the show: week 1 is marked as cheated, and Friday night still holds the week.
    const night = cheatTo(kickoff, 'bedside-notes');
    expectGrown(kickoff, night);
    expect(night.cheated).toEqual([1]);
    expect(cursor(night)).toMatchObject({ step: 'bedside-notes' });
    expect(weeksDone(night)).toBe(0);
    // A played step stays played; the cheat only adds.
    const started = play(EMPTY_LOG, 2);
    const coffee = cheatTo(started, 'market-coffee');
    expectGrown(started, coffee);
    expect(coffee.heard).not.toContain('catch-key');
    expect(cursor(coffee)).toMatchObject({ step: 'market-coffee' });
    // Never back, never to the cursor itself, never to an unknown or a non-main step.
    expect(cheatTo(night, 'hear-kickoff')).toBe(night);
    expect(cheatTo(night, 'bedside-notes')).toBe(night);
    expect(cheatTo(night, 'no-such-step')).toBe(night);
    expect(cheatTo(EMPTY_LOG, 'ride-to-flat')).toBe(EMPTY_LOG);
  });

  it('works the cursor and the weeks out once per state, and anew for every new state', () => {
    const state = play(EMPTY_LOG, WEEK1.length);
    expect(cursor(state)).toBe(cursor(state));
    expect(cursor(state)).toMatchObject({ step: 'demo-w2' });
    expect(weeksDone(state)).toBe(1);
    const next = finishStep(state, 'demo-w2', 'played');
    expect(cursor(next)).toMatchObject({ step: 'demo-w3' });
    expect(weeksDone(next)).toBe(2);
    expect(venueWeek(next)).toBe(2);
    // The older state still answers for itself, and an equal copy gets the same answer.
    expect(cursor(state)).toMatchObject({ step: 'demo-w2' });
    expect(weeksDone({ ...state })).toBe(1);
    expect(cursor({ ...state })).toEqual(cursor(state));
    // Another quest list is never answered from what was kept for the game's own.
    // Week 6 alone: no main quest of week 1 in it, and its requirement is not listed.
    const short = QUESTS.slice(-1);
    expect(cursor(state, short)).toBeNull();
    expect(weeksDone(state, short)).toBe(0);
    expect(cursor(state)).toMatchObject({ step: 'demo-w2' });
    const done = play(EMPTY_LOG, 99);
    expect(cursor(done)).toBeNull();
    expect(cursor(done)).toBeNull();
    expect(weeksDone(done)).toBe(6);
  });

  it('keeps unknown ids in a stored list and ignores them', () => {
    const stored: QuestState = {
      finished: ['from-a-newer-build', 'ride-to-flat'],
      heard: ['from-a-newer-build'],
      cheated: [9],
    };
    expect(cursor(stored)).toMatchObject({ step: 'catch-key' });
    expect(weeksDone(stored)).toBe(0);
    const next = finishStep(stored, 'catch-key', 'heard');
    expect(next.finished).toEqual(['from-a-newer-build', 'ride-to-flat', 'catch-key']);
    expect(next.heard).toEqual(['from-a-newer-build', 'catch-key']);
    expect(next.cheated).toEqual([9]);
    expectGrown(stored, cheatJumpToWeek(stored, 4));
  });

  it('skips a quest whose requirement is open and never mutates its input', () => {
    const quests: readonly QuestDef[] = [
      { id: 'a', week: 1, day: 'monday', kind: 'main', giver: null, title: 'A', steps: ['a1'],
        endsOn: { kind: 'step' }, requires: ['c'] },
      { id: 'b', week: 1, day: 'monday', kind: 'side', giver: null, title: 'B', steps: ['b1'],
        endsOn: { kind: 'step' } },
      { id: 'c', week: 1, day: 'friday', kind: 'main', giver: null, title: 'C', steps: ['c1'],
        endsOn: { kind: 'show' } },
    ];
    // Side quests never hold the main cursor.
    expect(cursor(EMPTY_LOG, quests)).toMatchObject({ step: 'c1' });
    expect(finishStep(EMPTY_LOG, 'a1', 'played', quests)).toBe(EMPTY_LOG);
    expect(finishStep(EMPTY_LOG, 'b1', 'played', quests)).toBe(EMPTY_LOG);
    const frozen: QuestState = Object.freeze({
      finished: Object.freeze([]) as readonly string[],
      heard: Object.freeze([]) as readonly string[],
      cheated: Object.freeze([]) as readonly number[],
    });
    const next = finishStep(frozen, 'c1', 'played', quests);
    expect(cursor(next, quests)).toMatchObject({ step: 'a1' });
    // The week counts once every main quest of it is finished; the side quest does not count.
    expect(weeksDone(next, quests)).toBe(0);
    expect(weeksDone(finishStep(next, 'a1', 'played', quests), quests)).toBe(1);
    expect(cheatFinishQuest(next, quests).finished).toEqual(['c1', 'a1']);
    expect(frozen.finished).toEqual([]);
  });
});
