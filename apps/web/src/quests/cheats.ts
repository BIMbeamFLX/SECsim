/**
 * The Cheats section as a model, pure: what a tester may press for a quest log (CLAUDE.md,
 * "Review answers", 2026-11-29: playing or finishing any week from the phone is a cheat). Every
 * item of week 6 is locked and reads "W6 · ???" until five weeks are done; "Jump to week" is the
 * only way in and names no title. The view is cheats-view.ts; it draws the section only in a
 * dev build or with VITE_CHEATS=1 (buildFlags.ts), never in a beta build.
 */
import { MISSIONS } from '../missions/rules';
import { cheatJumpToWeek, cursor, weeksDone } from './log';
import { chipText, HIDDEN_WEEK } from './logbook';
import { LOGBOOK } from './logbook.data';
import { QUESTS } from './quests.data';
import type { QuestDef, QuestState } from './types';

/** A button that stands for a week. */
export interface CheatWeek {
  /** 1..6. */
  week: number;
  label: string;
  disabled: boolean;
}

/** An outing in the world, or the card table. */
export type CheatExtraId = (typeof LOGBOOK.cheats.extras)[number]['id'];

/** The button of an outing or of the card table. */
export interface CheatExtra {
  id: CheatExtraId;
  label: string;
  disabled: boolean;
}

/** Everything the Cheats section shows. */
export interface CheatsModel {
  /** The current quest as "W1 · Sunday"; null once every quest is finished. */
  current: string | null;
  finish: { label: string; disabled: boolean };
  /** W2..W6; a week that is not ahead is disabled. */
  jump: CheatWeek[];
  /** The phone game of each week. */
  games: CheatWeek[];
  /** The rooms behind the doors of each week. */
  rooms: CheatWeek[];
  /** The island scenes of each week. */
  scenes: CheatWeek[];
  extras: CheatExtra[];
}

/** "W3", or "W3 · The bank run" with a title. */
function weekLabel(week: number, title?: string): string {
  const short = LOGBOOK.cheats.week.replace('{n}', String(week));
  if (title === undefined) return short;
  return LOGBOOK.chip.replace('{n}', String(week)).replace('{title}', () => title);
}

/**
 * The Cheats section for a quest log. `outings` says whether this world can start an outing
 * (it needs the city's venues); the card table runs on the phone and is always there.
 */
export function cheatsModel(
  state: QuestState,
  outings: boolean,
  quests: readonly QuestDef[] = QUESTS,
): CheatsModel {
  const at = cursor(state, quests);
  const locked = weeksDone(state, quests) < HIDDEN_WEEK - 1;
  const hidden = weekLabel(HIDDEN_WEEK, LOGBOOK.hidden);
  /** One button per week; a locked week 6 shows no name and cannot be pressed. */
  const weeks = (title?: (week: number) => string): CheatWeek[] =>
    MISSIONS.map((_, index): CheatWeek => {
      const week = index + 1;
      if (week === HIDDEN_WEEK && locked) return { week, label: hidden, disabled: true };
      return { week, label: weekLabel(week, title?.(week)), disabled: false };
    });

  return {
    current: at ? chipText(at.quest) : null,
    finish: { label: LOGBOOK.cheats.finish, disabled: at === null },
    jump: MISSIONS.slice(1).map((_, index): CheatWeek => {
      const week = index + 2;
      const ahead = cheatJumpToWeek(state, week, quests) !== state;
      return { week, label: weekLabel(week), disabled: !ahead };
    }),
    games: weeks((week) => MISSIONS[week - 1]?.title ?? ''),
    rooms: weeks(),
    scenes: weeks(),
    extras: LOGBOOK.cheats.extras
      .filter((extra) => outings || extra.id === 'cards')
      .map((extra): CheatExtra => {
        if (extra.week === HIDDEN_WEEK && locked) {
          return { id: extra.id, label: hidden, disabled: true };
        }
        return { id: extra.id, label: extra.label, disabled: false };
      }),
  };
}
