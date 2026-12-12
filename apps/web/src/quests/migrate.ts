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

/**
 * Story ids of the Monday-only chain (before the week 1 calendar) and the step each stands for
 * now (docs/W1-DEMO-SPEC.md 2.9): the old Walk sent the player to the cowork; the old Monday
 * ended after the match with Mapsky's pitch and the lock-in, so it goes on at the Walk.
 */
export const LEGACY_STORY: Readonly<Record<string, string>> = {
  'walk-lido': 'go-to-cowork',
  'play-match': 'to-lido',
  'hear-pitch': 'to-lido',
  'lock-in': 'to-lido',
  // The old chain's end is the old Monday's end too: the new week goes on at the Walk.
  [STORY.last]: 'to-lido',
  [STORY_DONE]: 'to-lido',
};

/** The talk the old chain did not have: a save of it never heard the kick-off. */
const KICKOFF_STEP = 'hear-kickoff';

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

/** Both lists as one, the first one's entries first, each entry once. */
function union(...lists: (readonly string[])[]): string[] {
  return [...new Set(lists.flat())];
}

/**
 * The log of an old save, or null when there is nothing to migrate. `storyId` is the stored
 * objective id (unknown ids count as none), `counter` the stored number of finished weeks.
 * `legacy` reads the id as the Monday-only chain stored it (LEGACY_STORY): only while the save
 * was never upgraded to this chain, or a Friday lock-in would go back to Monday.
 *
 * - Story steps before the stored one are finished as played; a legacy save never heard the
 *   kick-off, which its chain did not have.
 * - A counter of n finishes the Demo Days of weeks 1 to n.
 * - A counter without a story id reads as the default start at the cowork: the way there is
 *   heard.
 * - A counter of 1 or more with the story still open logs the open story steps as heard: a week
 *   counts once all of it is finished, and a finished week stays finished (the weeks were
 *   clicked through on the phone, or an older build ended week 1 with the levada game).
 */
export function migrate(
  storyId: string | null,
  counter: number,
  legacy = false,
): QuestState | null {
  const weeks = saneCounter(counter);
  const stored = storyId?.trim() ?? null;
  const id = legacy && stored !== null ? (LEGACY_STORY[stored] ?? stored) : stored;
  const demos = DEMO_STEPS.slice(0, weeks);
  if (id === STORY.last || id === STORY_DONE) {
    return { finished: union(STORY_STEPS, demos), heard: [], cheated: [] };
  }
  const known = id !== null && STORY_STEPS.includes(id);
  if (!known && weeks === 0) return null;
  const at = STORY_STEPS.indexOf(known ? id : STORY.resumeDefault);
  const before = STORY_STEPS.slice(0, at);
  const rest = weeks >= 1 ? STORY_STEPS.slice(at) : [];
  const unheard = legacy && known && before.includes(KICKOFF_STEP) ? [KICKOFF_STEP] : [];
  return {
    finished: union(before, rest, demos),
    heard: union(known ? unheard : before, rest),
    cheated: [],
  };
}

/** The steps of week 1's main quests, in cursor order. */
const WEEK1_STEPS: readonly string[] = QUESTS.filter(
  (quest) => quest.week === 1 && quest.kind === 'main',
).flatMap((quest) => quest.steps);

/**
 * A log of the Monday-only chain on the week 1 calendar (docs/W1-DEMO-SPEC.md 2.9, step 2);
 * lists only grow. A shown week 1 stays finished: its open main steps are logged as heard. Else
 * a won match means the kick-off, which that chain did not have, is logged as heard.
 */
export function upgradeChain(state: QuestState): QuestState {
  const open = (ids: readonly string[]): string[] =>
    ids.filter((id) => !state.finished.includes(id));
  const add = state.finished.includes('demo-w1')
    ? open(WEEK1_STEPS)
    : state.finished.includes('play-match')
      ? open([KICKOFF_STEP])
      : [];
  if (add.length === 0) return state;
  return { ...state, finished: [...state.finished, ...add], heard: union(state.heard, add) };
}
