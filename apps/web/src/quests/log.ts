/**
 * The quest log, pure. The stored state is lists that only grow; the current goal (the cursor),
 * the week and the weeks done are derived from them and never stored, so they cannot disagree
 * with the log (they are worked out once per state object: a state is never changed in place).
 * Every function returns a new state or the same object when nothing changes; none removes an
 * entry (the log has no eraser).
 */
import { OBJECTIVES } from '../objectives/data';
import { QUESTS } from './quests.data';
import type { Cursor, Ending, How, QuestDef, QuestState } from './types';

/** A log with nothing in it. */
export const EMPTY_LOG: QuestState = { finished: [], heard: [], cheated: [] };

/** The last week of the cohort. */
const LAST_WEEK = 6;

/** Step ids the story director runs. */
const DIRECTOR_STEPS: ReadonlySet<string> = new Set(OBJECTIVES.map((def) => def.id));

/** True for the main quest that ends its week: the show of week 1, a phone game after it. */
export function isDemoDay(quest: QuestDef): boolean {
  return (
    quest.kind === 'main' && (quest.endsOn.kind === 'show' || quest.endsOn.kind === 'phone-game')
  );
}

/** True if every step of the quest has ended. */
export function questFinished(state: QuestState, quest: QuestDef): boolean {
  return quest.steps.every((step) => state.finished.includes(step));
}

/** The steps of a quest that have not ended. */
function openSteps(state: QuestState, quest: QuestDef): string[] {
  return quest.steps.filter((step) => !state.finished.includes(step));
}

/**
 * A new state with the steps appended: skipped unless `how` is played, done by the quest's
 * shortcut if it says so, and `weeks` as cheated.
 */
function append(
  state: QuestState,
  steps: readonly string[],
  how: Ending,
  weeks: readonly number[] = [],
): QuestState {
  const fresh = steps.filter((step) => !state.finished.includes(step));
  const cheated = weeks.filter((entry) => !state.cheated.includes(entry));
  if (fresh.length === 0 && cheated.length === 0) return state;
  const skipped = how === 'played' ? [] : fresh.filter((step) => !state.heard.includes(step));
  const shortcut = [...(state.shortcut ?? []), ...(how === 'shortcut' ? fresh : [])];
  return {
    finished: [...state.finished, ...fresh],
    heard: [...state.heard, ...skipped],
    cheated: [...state.cheated, ...cheated],
    ...(shortcut.length > 0 ? { shortcut } : {}),
  };
}

/**
 * What the game derives from a state under QUESTS, kept per state object: a state never
 * changes, and the frame loop asks for its cursor and its weeks several times a frame.
 */
const DERIVED = new WeakMap<QuestState, { cursor?: Cursor | null; weeksDone?: number }>();

/** The kept derivations of a state, or null for another quest list (tests). */
function derived(
  state: QuestState,
  quests: readonly QuestDef[],
): { cursor?: Cursor | null; weeksDone?: number } | null {
  if (quests !== QUESTS) return null;
  let kept = DERIVED.get(state);
  if (!kept) DERIVED.set(state, (kept = {}));
  return kept;
}

/** The current goal: the first open main quest whose requirements are finished, or null. */
export function cursor(state: QuestState, quests: readonly QuestDef[] = QUESTS): Cursor | null {
  const kept = derived(state, quests);
  if (kept && kept.cursor !== undefined) return kept.cursor;
  const at = findCursor(state, quests);
  if (kept) kept.cursor = at;
  return at;
}

/** The cursor, worked out from the lists. */
function findCursor(state: QuestState, quests: readonly QuestDef[]): Cursor | null {
  const met = (id: string): boolean => {
    const required = quests.find((quest) => quest.id === id);
    return required !== undefined && questFinished(state, required);
  };
  for (const quest of quests) {
    if (quest.kind !== 'main' || !(quest.requires ?? []).every(met)) continue;
    const step = openSteps(state, quest)[0];
    if (step !== undefined) return { quest, step, director: DIRECTOR_STEPS.has(step) };
  }
  return null;
}

/**
 * Weeks done, counted from week 1 without a gap (doors, talks, the city's chapter): a week counts
 * once every main quest of it is finished, so week 1 holds until Friday night's end card.
 */
export function weeksDone(state: QuestState, quests: readonly QuestDef[] = QUESTS): number {
  const kept = derived(state, quests);
  if (kept && kept.weeksDone !== undefined) return kept.weeksDone;
  let done = 0;
  while (done < LAST_WEEK) {
    const main = quests.filter((quest) => quest.kind === 'main' && quest.week === done + 1);
    if (main.length === 0 || !main.every((quest) => questFinished(state, quest))) break;
    done += 1;
  }
  if (kept) kept.weeksDone = done;
  return done;
}

/** The week of the current goal; the last week once the chain has ended. */
export function week(state: QuestState, quests: readonly QuestDef[] = QUESTS): number {
  return cursor(state, quests)?.quest.week ?? LAST_WEEK;
}

/** The day of the current goal; empty once the chain has ended. */
export function day(state: QuestState, quests: readonly QuestDef[] = QUESTS): QuestDef['day'] | '' {
  return cursor(state, quests)?.quest.day ?? '';
}

/** 0-based index of the phone game that ends the current Demo Day (1..5), else null. */
export function venueWeek(state: QuestState, quests: readonly QuestDef[] = QUESTS): number | null {
  const at = cursor(state, quests);
  if (!at || !isDemoDay(at.quest) || at.quest.endsOn.kind !== 'phone-game') return null;
  return at.quest.endsOn.week - 1;
}

/** End the current step; any other step id changes nothing, so no week closes ahead. */
export function finishStep(
  state: QuestState,
  stepId: string,
  how: Ending,
  quests: readonly QuestDef[] = QUESTS,
): QuestState {
  const at = cursor(state, quests);
  if (!at || at.step !== stepId) return state;
  return append(state, [stepId], how);
}

/** Cheat: the open steps of the current quest become heard; a Demo Day marks its week. */
export function cheatFinishQuest(
  state: QuestState,
  quests: readonly QuestDef[] = QUESTS,
): QuestState {
  const at = cursor(state, quests);
  if (!at) return state;
  const weeks = isDemoDay(at.quest) ? [at.quest.week] : [];
  return append(state, openSteps(state, at.quest), 'heard', weeks);
}

/** Cheat: every open main step of the weeks before `n` becomes heard. Only forward. */
export function cheatJumpToWeek(
  state: QuestState,
  n: number,
  quests: readonly QuestDef[] = QUESTS,
): QuestState {
  if (!Number.isInteger(n) || n < 1 || n > LAST_WEEK) return state;
  const steps: string[] = [];
  const weeks: number[] = [];
  for (const quest of quests) {
    if (quest.kind !== 'main' || quest.week >= n) continue;
    const open = openSteps(state, quest);
    if (open.length === 0) continue;
    steps.push(...open);
    if (isDemoDay(quest)) weeks.push(quest.week);
  }
  return append(state, steps, 'heard', weeks);
}

/**
 * Cheat (?step=, story.jump): every main step before `stepId` in cursor order becomes heard, and
 * a Demo Day it passes marks its week, as cheatFinishQuest does. Only forward: a step that is
 * finished, unknown or never the cursor on the way changes nothing.
 */
export function cheatTo(
  state: QuestState,
  stepId: string,
  quests: readonly QuestDef[] = QUESTS,
): QuestState {
  if (state.finished.includes(stepId)) return state;
  let next = state;
  for (;;) {
    const at = cursor(next, quests);
    if (!at) return state;
    if (at.step === stepId) return next;
    const last = openSteps(next, at.quest).length === 1;
    next = append(next, [at.step], 'heard', last && isDemoDay(at.quest) ? [at.quest.week] : []);
  }
}

/** True if the quest that gives this reward ended heard (a cheat, a skip), not played. */
export function rewardHeard(
  state: QuestState,
  reward: string,
  quests: readonly QuestDef[] = QUESTS,
): boolean {
  return quests.some(
    (quest) =>
      quest.reward === reward &&
      questFinished(state, quest) &&
      quest.steps.some((step) => state.heard.includes(step)),
  );
}

/** True if the quest's shortcut did one of its steps: only then the log shows its line. */
export function byShortcut(state: QuestState, quest: QuestDef): boolean {
  return quest.steps.some((step) => state.shortcut?.includes(step) === true);
}

/** How a finished quest ended, by its last step; null while it is open or unknown. */
export function stamp(
  state: QuestState,
  questId: string,
  quests: readonly QuestDef[] = QUESTS,
): How | null {
  const quest = quests.find((entry) => entry.id === questId);
  if (!quest || !questFinished(state, quest)) return null;
  const last = quest.steps[quest.steps.length - 1];
  return last !== undefined && state.heard.includes(last) ? 'heard' : 'played';
}
