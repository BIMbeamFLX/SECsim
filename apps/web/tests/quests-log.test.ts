/** The pure quest log (src/quests/log.ts): a finished list that only grows, a derived cursor. */
import { describe, expect, it } from 'vitest';
import {
  cheatFinishQuest,
  cheatJumpToWeek,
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
    const atShow = play(EMPTY_LOG, 9);
    expect(cursor(atShow)).toMatchObject({ step: 'demo-w1', director: false });
    expect(cursor(atShow)?.quest.id).toBe('demo-w1');
  });

  it('finishes only the cursor step, and each step once', () => {
    expect(finishStep(EMPTY_LOG, 'demo-w3', 'played')).toBe(EMPTY_LOG);
    expect(finishStep(EMPTY_LOG, 'catch-key', 'played')).toBe(EMPTY_LOG);
    expect(finishStep(EMPTY_LOG, 'nope', 'heard')).toBe(EMPTY_LOG);
    const one = finishStep(EMPTY_LOG, 'ride-to-flat', 'played');
    expect(one.finished).toEqual(['ride-to-flat']);
    expect(finishStep(one, 'ride-to-flat', 'heard')).toBe(one);
    // No week can be closed ahead: the Demo Day is the cursor only after all earlier steps.
    const monday = play(EMPTY_LOG, 8);
    expect(finishStep(monday, 'demo-w1', 'played')).toBe(monday);
    expect(finishStep(monday, 'demo-w2', 'played')).toBe(monday);
  });

  it('derives week, day and the phone game of the cursor', () => {
    expect(week(EMPTY_LOG)).toBe(1);
    expect(day(EMPTY_LOG)).toBe('sunday');
    expect(day(play(EMPTY_LOG, 4))).toBe('monday');
    expect(venueWeek(EMPTY_LOG)).toBeNull();
    const atShow = play(EMPTY_LOG, 9);
    expect(day(atShow)).toBe('friday');
    expect(week(atShow)).toBe(1);
    // Week 1 ends at the show in the annex, not at a phone game.
    expect(venueWeek(atShow)).toBeNull();
    for (let n = 2; n <= 6; n += 1) {
      const state = play(EMPTY_LOG, 8 + n);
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

  it('counts finished Demo Days from week 1 without a gap', () => {
    expect(weeksDone(EMPTY_LOG)).toBe(0);
    expect(weeksDone({ finished: ['demo-w2', 'demo-w3'], heard: [], cheated: [] })).toBe(0);
    expect(weeksDone({ finished: ['demo-w1', 'demo-w3'], heard: [], cheated: [] })).toBe(1);
    expect(weeksDone({ finished: ['demo-w2', 'demo-w1'], heard: [], cheated: [] })).toBe(2);
    // An old save may have ended week 1 on the phone while the story was still open.
    const old: QuestState = { finished: ['ride-to-flat', 'demo-w1'], heard: [], cheated: [] };
    expect(weeksDone(old)).toBe(1);
    expect(cursor(old)).toMatchObject({ step: 'catch-key' });
    expect(cursor(play(old, 8))).toMatchObject({ step: 'demo-w2' });
  });

  it('stamps a quest by how its last step ended', () => {
    expect(stamp(EMPTY_LOG, 'sunday')).toBeNull();
    expect(stamp(EMPTY_LOG, 'nope')).toBeNull();
    let state = play(EMPTY_LOG, 3);
    expect(stamp(state, 'sunday')).toBeNull();
    state = finishStep(state, 'sleep', 'played');
    expect(stamp(state, 'sunday')).toBe('played');
    state = finishStep(state, 'walk-lido', 'heard');
    expect(state.heard).toEqual(['walk-lido']);
    expect(stamp(state, 'walk')).toBe('heard');
    // A skipped first step does not make the quest "Heard" if its last step was played.
    state = finishStep(state, 'go-to-cowork', 'heard');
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
    expect(cursor(sunday)).toMatchObject({ step: 'walk-lido' });
    const atShow = play(EMPTY_LOG, 9);
    const shown = cheatFinishQuest(atShow);
    expect(shown.cheated).toEqual([1]);
    expect(shown.heard).toEqual(['demo-w1']);
    expect(weeksDone(shown)).toBe(1);
    const end = play(EMPTY_LOG, 99);
    expect(cheatFinishQuest(end)).toBe(end);
  });

  it('jumps to a week only forward, closing the open main steps as heard', () => {
    const started = play(EMPTY_LOG, 5);
    const w3 = cheatJumpToWeek(started, 3);
    expectGrown(started, w3);
    expect(w3.finished).toEqual(ALL_STEPS.slice(0, 11));
    expect(w3.heard).toEqual(ALL_STEPS.slice(5, 11));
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
    const played = play(EMPTY_LOG, 10);
    const w6 = cheatJumpToWeek(played, 6);
    expectGrown(played, w6);
    expect(w6.cheated).toEqual([2, 3, 4, 5]);
    expect(stamp(w6, 'demo-w1')).toBe('played');
    expect(stamp(w6, 'demo-w5')).toBe('heard');
    expect(cursor(w6)).toMatchObject({ step: 'demo-w6' });
    expect(cheatJumpToWeek(EMPTY_LOG, 1)).toBe(EMPTY_LOG);
  });

  it('works the cursor and the weeks out once per state, and anew for every new state', () => {
    const state = play(EMPTY_LOG, 10);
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
    const short = QUESTS.slice(0, 1);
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
    expect(weeksDone(next, quests)).toBe(1);
    expect(cheatFinishQuest(next, quests).finished).toEqual(['c1', 'a1']);
    expect(frozen.finished).toEqual([]);
  });
});
