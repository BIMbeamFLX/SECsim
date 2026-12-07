/**
 * Old saves become a quest log, pure. Before the log there were two values: the id of the
 * active story objective (secsim.story.v1) and a counter of finished weeks
 * (secsim.weekly-missions.v1). The migration runs once, when no readable log is stored, and
 * only reads the old values; it never marks a week as cheated, because the old game had no other
 * way to end one.
 */
import { MISSIONS } from '../missions/rules';
import { OBJECTIVES, STORY } from '../objectives/data';
import { isDemoDay } from './log';
import { QUESTS } from './quests.data';
import type { QuestState } from './types';

/** The story steps the director runs, in order: the chain without its free-time end. */
export const STORY_STEPS: readonly string[] = OBJECTIVES.map((def) => def.id).filter(
  (id) => id !== STORY.last,
);

/** What the director stored once the chain had ended (older builds). */
const STORY_DONE = 'done';

/** The step ids of the Demo Days, week 1 first. */
const DEMO_STEPS: readonly string[] = QUESTS.filter(isDemoDay)
  .sort((a, b) => a.week - b.week)
  .flatMap((quest) => quest.steps);

/** The counter a weeks value stands for, by the old rule: junk or outside 0..6 counts as 0. */
function saneCounter(value: number): number {
  return Number.isInteger(value) && value >= 0 && value <= MISSIONS.length ? value : 0;
}

/** The stored weekly counter, read with the old rule. */
export function parseCounter(text: string | null): number {
  return saneCounter(Number(text));
}

/**
 * The log of an old save, or null when there is nothing to migrate. `storyId` is the stored
 * objective id (unknown ids count as none), `counter` the stored number of finished weeks.
 *
 * - Story steps before the stored one are finished as played.
 * - A counter of n finishes the Demo Days of weeks 1 to n.
 * - A counter without a story id reads as the default start at the cowork: the way there is
 *   heard.
 * - A counter of 2 or more with the story still open (the weeks were clicked through on the
 *   phone) logs the open story steps as heard. A counter of 1 was the levada game alone, which
 *   could be played on Sunday: it keeps the week 1 goals open.
 */
export function migrate(storyId: string | null, counter: number): QuestState | null {
  const weeks = saneCounter(counter);
  const id = storyId?.trim() ?? null;
  const demos = DEMO_STEPS.slice(0, weeks);
  if (id === STORY.last || id === STORY_DONE) {
    return { finished: [...STORY_STEPS, ...demos], heard: [], cheated: [] };
  }
  const known = id !== null && STORY_STEPS.includes(id);
  if (!known && weeks === 0) return null;
  const at = STORY_STEPS.indexOf(known ? id : STORY.resumeDefault);
  const before = STORY_STEPS.slice(0, at);
  const rest = weeks >= 2 ? STORY_STEPS.slice(at) : [];
  return {
    finished: [...before, ...rest, ...demos],
    heard: [...(known ? [] : before), ...rest],
    cheated: [],
  };
}
