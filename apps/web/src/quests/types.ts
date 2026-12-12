/**
 * Types of the quest log: one progression over the story steps and the six weeks (CLAUDE.md,
 * "Review answers", Felix 2026-11-29: one quest log, one current goal). Design direction:
 * docs/WEEK-PLAN.md, "Quest log model".
 */

import type { Day } from '../calendar/days';
import type { TalkId } from '../talks/types';

/** A week of the cohort. */
export type Week = 1 | 2 | 3 | 4 | 5 | 6;

/** Only main quests move the cursor; side and party quests are not built yet. */
export type QuestKind = 'main' | 'side' | 'party';

/** What ends a quest's last step. Earlier steps end when the director runs a later objective. */
export type Signal =
  /** The director runs a later objective. */
  | { kind: 'step' }
  /** The collectible is owned on the shelf. */
  | { kind: 'collectible'; id: string }
  /** The talk was seen (played) or skipped (heard). */
  | { kind: 'talk'; id: TalkId }
  /** The lock-in has shown its demo at least once. */
  | { kind: 'show' }
  /** The phone game of that week called finish(). */
  | { kind: 'phone-game'; week: Week };

/** One quest as data (quests.data.ts). */
export interface QuestDef {
  id: string;
  week: Week;
  day: Day;
  kind: QuestKind;
  /** NPC id of who sends the player, null if nobody does in today's code. */
  giver: string | null;
  title: string;
  /** Step ids, at least one. An id that is an ObjectiveDef id is run by the director. */
  steps: readonly string[];
  endsOn: Signal;
  /** What the quest opens: 'pingpong', 'talk:kickoff', 'lockin', 'phone:2'. */
  opens?: string;
  /** Who does it for the player, and the line the log shows then. */
  shortcut?: { by: string; line: string };
  /** Collectible id. */
  reward?: string;
  /** The log sentence, only where code has one. */
  understand?: string;
  /** Quest ids that must be finished first. */
  requires?: readonly string[];
}

/** Stored under secsim.quests.v1 as { v: 1, ...QuestState }. Lists only grow. */
export interface QuestState {
  /** Step ids, in the order they ended. */
  finished: readonly string[];
  /** Subset of finished: skipped, not played. */
  heard: readonly string[];
  /** Weeks whose Demo Day a cheat ended. */
  cheated: readonly number[];
  /** Subset of heard: the quest's shortcut did the step. Absent while there is none. */
  shortcut?: readonly string[];
}

/** How a step ended: the player did it, or it was done or skipped for them. */
export type How = 'played' | 'heard';

/** How a step is ended: as `How`, or heard because the quest's shortcut did it. */
export type Ending = How | 'shortcut';

/** The one current goal: derived from the finished list, never stored. */
export interface Cursor {
  quest: QuestDef;
  step: string;
  /** True if the story director runs this step. */
  director: boolean;
}
