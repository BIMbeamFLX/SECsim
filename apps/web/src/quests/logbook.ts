/**
 * The crew logbook as a model, pure: what the phone's Logbook app shows for a quest log. Three
 * parts: the main quests of this week that are still open, the six weeks, and one stamped line
 * per finished quest (nothing is ever removed or reordered: the log has no eraser). A quest is
 * in one list only: open under "This week", then logged. The view is logbook-view.ts.
 */
import { cheatsEnabled } from '../buildFlags';
import { OBJECTIVES } from '../objectives/data';
import type { ObjectiveDef } from '../objectives/logic';
import { TABLE_PROMPT } from '../table/model';
import { byShortcut, cursor, isDemoDay, questFinished, stamp, week, weeksDone } from './log';
import { LOGBOOK } from './logbook.data';
import { QUESTS } from './quests.data';
import type { How, QuestDef, QuestState } from './types';

/** The week whose title stays hidden until the weeks before it are done. */
export const HIDDEN_WEEK = 6;

/** The line of every step the story director runs, as the goal chip says it. */
const STEP_TEXT: ReadonlyMap<string, string> = new Map(
  OBJECTIVES.map((def) => [def.id, def.text]),
);

/**
 * Where a story step is and with which key, from its own data: the beacon's name plate, then
 * the taxi key for a ride, E where the step waits for a press, else walking in ends it.
 */
export function whereText(def: ObjectiveDef): string {
  const { keys } = LOGBOOK;
  const press = def.reachM === undefined && def.target.kind !== 'none';
  const key = def.taxi ? keys.taxi : (def.usePrompt ?? (press ? keys.use : keys.walk));
  return LOGBOOK.where.replace('{label}', () => def.label).replace('{key}', () => key);
}

/** The where-and-key line of every step the story director runs. */
const STEP_WHERE: ReadonlyMap<string, string> = new Map(
  OBJECTIVES.map((def) => [def.id, whereText(def)]),
);

/** One open main quest of the current week: the current goal, or one still ahead. */
export interface ChainRow {
  id: string;
  title: string;
  status: 'now' | 'later';
  /**
   * The current step of the current quest; where it only repeats the title, where it is and
   * with which key instead. Null on rows that are not current and on Demo Days.
   */
  text: string | null;
  /** On the current Demo Day: how to get there, or that the world has no place for it. */
  note: string | null;
}

/** One finished quest. */
export interface LogRow {
  id: string;
  /** "W1 · Sunday". */
  line: string;
  stamp: How;
  /** True for the Demo Day of a week a cheat ended. */
  parrot: boolean;
  /** What the quest taught, where the code has a sentence and the player played it. */
  understand: string | null;
  /** The line of who did it for the player, where the quest's shortcut really ran. */
  shortcut: string | null;
}

/** One of the six weeks. */
export interface WeekRow {
  week: number;
  /** "W2 · The Lido ban"; the title of a hidden week reads "???". */
  line: string;
  done: boolean;
  parrot: boolean;
  hidden: boolean;
  /** The side game the week opens, while it is the current week; else null. */
  side: string | null;
}

/** Everything the Logbook app shows. */
export interface LogbookModel {
  /** The week of the current goal; the last week once every quest is finished. */
  week: number;
  /** Empty once every quest is finished. */
  chain: ChainRow[];
  log: LogRow[];
  weeks: WeekRow[];
}

/** "W2 · The Lido ban": a quest's line in the log, and the goal chip of a Demo Day. */
export function chipText(quest: QuestDef, title: string = quest.title): string {
  return LOGBOOK.chip.replace('{n}', String(quest.week)).replace('{title}', () => title);
}

/** Position in the stored list at which the quest's last step ended. */
function endedAt(state: QuestState, quest: QuestDef): number {
  return Math.max(...quest.steps.map((step) => state.finished.indexOf(step)));
}

/**
 * The logbook of a quest log. `hasVenue` says whether the world has a place for the current
 * Demo Day; without one the row says where it can be played instead.
 */
export function logbookModel(
  state: QuestState,
  hasVenue: boolean,
  quests: readonly QuestDef[] = QUESTS,
  cheats: boolean = cheatsEnabled(),
): LogbookModel {
  const noVenue = cheats ? LOGBOOK.noVenue : LOGBOOK.noVenueNoCheats;
  const at = cursor(state, quests);
  const now = week(state, quests);
  const done = weeksDone(state, quests);
  const main = quests.filter((quest) => quest.kind === 'main');

  const chain = main
    .filter((quest) => quest.week === now && !questFinished(state, quest))
    .map((quest): ChainRow => {
      const current = at?.quest.id === quest.id;
      const demo = isDemoDay(quest);
      const line = at && current && !demo ? (STEP_TEXT.get(at.step) ?? null) : null;
      const where = at ? (STEP_WHERE.get(at.step) ?? null) : null;
      return {
        id: quest.id,
        title: quest.title,
        status: current ? 'now' : 'later',
        text: line !== null && line.startsWith(quest.title) ? where : line,
        note: current && demo ? (hasVenue ? LOGBOOK.demoDay : noVenue) : null,
      };
    });

  const log = quests
    .filter((quest) => questFinished(state, quest))
    .sort((a, b) => endedAt(state, a) - endedAt(state, b))
    .map((quest): LogRow => {
      const how = stamp(state, quest.id, quests) ?? 'played';
      return {
        id: quest.id,
        line: chipText(quest),
        stamp: how,
        parrot: isDemoDay(quest) && state.cheated.includes(quest.week),
        // A heard or cheated week taught nothing, and its result line would give the game away.
        understand: how === 'played' ? (quest.understand ?? null) : null,
        shortcut: byShortcut(state, quest) ? (quest.shortcut?.line ?? null) : null,
      };
    });

  const weeks = main.filter(isDemoDay).map((quest): WeekRow => {
    const hidden = quest.week === HIDDEN_WEEK && done < HIDDEN_WEEK - 1;
    return {
      week: quest.week,
      line: chipText(quest, hidden ? LOGBOOK.hidden : quest.title),
      done: quest.week <= done,
      parrot: state.cheated.includes(quest.week),
      hidden,
      side: quest.week === now && at !== null ? (LOGBOOK.side[quest.week] ?? null) : null,
    };
  });

  return { week: now, chain, log, weeks };
}

/**
 * The lock-in's E prompt: once the week 1 Demo Day is the current step, the solved room is the
 * demo, so the annex says the Demo Day words of every other venue (LOGBOOK.venuePrompt). Once
 * that show has run the room is a replay, so the annex never competes with the next goal.
 */
export function annexPrompt(prompt: string | null, state: QuestState): string | null {
  if (prompt === null) return null;
  if (state.finished.includes('demo-w1')) {
    return prompt === TABLE_PROMPT ? prompt : LOGBOOK.replayPrompt;
  }
  return cursor(state)?.quest.id === 'demo-w1' ? LOGBOOK.venuePrompt : prompt;
}
