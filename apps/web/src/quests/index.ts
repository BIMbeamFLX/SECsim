/**
 * The quest log in the game: it keeps the log (store.ts) and the story director in step. The
 * director stays the engine of the active step (target, beacon, leash, beat); the log says which
 * step is the current one and remembers what ended. The game calls sync() on its 0.5 s beat,
 * and the director calls back when an objective starts, so the log takes the step it left in
 * the same tick as the story's own save.
 *
 * decide() is the pure part: the log, the facts of the game and where the director stands in,
 * a list of actions out. createQuests() only applies them. goalChip() is the pure rule of the
 * one goal the HUD shows.
 */
import { VENUES } from '../missions/progress';
import { OBJECTIVES, STORY } from '../objectives/data';
import type { ChainPhase, GroundPoint } from '../objectives/logic';
import type { TalkId } from '../talks/types';
import { cursor, finishStep, isDemoDay, questFinished, venueWeek } from './log';
import { chipText } from './logbook';
import { QUESTS } from './quests.data';
import type { QuestStore } from './store';
import type { Ending, How, QuestDef, QuestState, Week } from './types';

export { createQuestStore, type QuestStore } from './store';

/** The objective ids in the order the director runs them. */
const ORDER: readonly string[] = OBJECTIVES.map((def) => def.id);

/** What the game knows, read lazily: only the fact the current step needs is looked at. */
export interface Facts {
  /** Collectible ids on the shelf. */
  owned(): readonly string[];
  /**
   * How a talk ended: seen is played, skipped is heard, null while it is open, its skip card
   * included (the save says skipped before the card closes).
   */
  talk(id: TalkId): How | null;
  /** True while the table tennis table is open: its reward counts once the table is closed. */
  tableOpen(): boolean;
  /** True if the quest's shortcut really did it for the player (LGTM won the welcome match). */
  shortcut(quest: QuestDef): boolean;
  /** Shows the lock-in has played. */
  shows(): number;
}

/** Where the story director stands. */
export interface DirectorAt {
  phase: ChainPhase;
  /** Id of the active objective; null in a beat, while idle and at the end. */
  objective: string | null;
}

/** One thing a sync does. */
export type Action =
  /** A signal ended the active objective: the director plays its beat and moves on. */
  | { type: 'complete'; id: string }
  /** The log takes a step as ended. */
  | { type: 'finish'; step: string; how: Ending }
  /** The log is ahead (a cheat, a migrated week): the director starts this objective. */
  | { type: 'jump'; id: string };

/** True if the step is the last one of its quest: only that one ends on the quest's signal. */
function isLast(quest: QuestDef, step: string): boolean {
  return quest.steps[quest.steps.length - 1] === step;
}

/** True once the quest's signal says its last director step is over. */
function signalled(quest: QuestDef, facts: Facts): boolean {
  const signal = quest.endsOn;
  if (signal.kind === 'talk') return facts.talk(signal.id) !== null;
  // Week 1's Demo Day is a director step: the first show ends it.
  if (signal.kind === 'show') return facts.shows() >= 1;
  if (signal.kind !== 'collectible' || !facts.owned().includes(signal.id)) return false;
  return quest.opens !== 'pingpong' || !facts.tableOpen();
}

/** How a step the director has left ended. */
function howEnded(
  quest: QuestDef,
  step: string,
  facts: Facts,
  seen: ReadonlySet<string>,
): Ending {
  // A resume or a jump went past it: the player never did it in this session.
  if (!seen.has(step)) return 'heard';
  if (!isLast(quest, step)) return 'played';
  if (quest.endsOn.kind === 'talk' && facts.talk(quest.endsOn.id) === 'heard') return 'heard';
  // Only here the shortcut is known to have run: a cheat or an old save never logs its line.
  return quest.shortcut !== undefined && facts.shortcut(quest) ? 'shortcut' : 'played';
}

/**
 * What one sync does, in order. `seen` holds the objectives the director ran in this session.
 *
 * 1. A signal ends the director's active objective, if it is the current step and the last of
 *    its quest. The show of the lock-in is the signal of week 1's Demo Day, so the room is read
 *    only at that step.
 * 2. Only while an objective is active: the log finishes every current step before it. So the
 *    log takes a step exactly when the director has saved the next one (follow() runs this part
 *    at that very moment), and a reload inside a beat replays that step as before the log
 *    existed.
 * 3. The show of the lock-in ends a Demo Day that is no director step (none in week 1 now).
 * 4. Only while an objective is active: a log that is ahead moves the director, never back. A
 *    ride that needs its start goes to the step that starts it (STORY.resumeAs), as a reload.
 */
export function decide(
  state: QuestState,
  facts: Facts,
  director: DirectorAt,
  seen: ReadonlySet<string>,
): Action[] {
  const actions: Action[] = [];
  const active = director.phase === 'active' ? director.objective : null;
  const activeAt = active === null ? -1 : ORDER.indexOf(active);
  let log = state;
  let at = cursor(log);
  if (at?.director && at.step === active && isLast(at.quest, at.step)) {
    if (signalled(at.quest, facts)) actions.push({ type: 'complete', id: at.step });
  }
  while (at?.director && activeAt >= 0 && ORDER.indexOf(at.step) < activeAt) {
    const how = howEnded(at.quest, at.step, facts, seen);
    actions.push({ type: 'finish', step: at.step, how });
    log = finishStep(log, at.step, how);
    at = cursor(log);
  }
  if (at && !at.director && at.quest.endsOn.kind === 'show' && facts.shows() >= 1) {
    actions.push({ type: 'finish', step: at.step, how: 'played' });
    log = finishStep(log, at.step, 'played');
    at = cursor(log);
  }
  const ahead = at?.director ? at.step : STORY.last;
  if (activeAt >= 0 && ORDER.indexOf(ahead) > activeAt) {
    const target = STORY.resumeAs[ahead] ?? ahead;
    if (ORDER.indexOf(target) > activeAt) actions.push({ type: 'jump', id: target });
  }
  return actions;
}

/**
 * Rewards of finished quests that are not on the shelf: a quest a cheat (or an old save) ended
 * still hands out what it gives, as a played one does. Each id once, in quest order.
 */
export function owedRewards(
  state: QuestState,
  owned: readonly string[],
  quests: readonly QuestDef[] = QUESTS,
): string[] {
  const owed = quests.flatMap((quest) =>
    quest.reward !== undefined && questFinished(state, quest) && !owned.includes(quest.reward)
      ? [quest.reward]
      : [],
  );
  return [...new Set(owed)];
}

/**
 * The log as the logbook draws it. While a beat plays, the step that beat ends counts as done
 * already: the goal chip names the next step by then, and the phone pauses the beat for as
 * long as it is open. The log itself takes the step only when the beat has ended (rule 2 of
 * decide), so this state is never stored.
 */
export function shownLog(
  state: QuestState,
  facts: Facts,
  director: DirectorAt & { beat: string | null },
  seen: ReadonlySet<string>,
): QuestState {
  const at = cursor(state);
  if (director.phase !== 'beat' || !at?.director) return state;
  if (ORDER.indexOf(at.step) !== directorIndex(director)) return state;
  return finishStep(state, at.step, howEnded(at.quest, at.step, facts, seen));
}

/** Location number of the place where the current Demo Day is played (weeks 2 to 6), or null. */
export function venueNr(state: QuestState): number | null {
  const index = venueWeek(state);
  return index === null ? null : (VENUES[index] ?? null);
}

/** Where the taxi sets the player down for a Demo Day, named as the goal chip names it. */
export interface VenueGoal {
  nr: number;
  name: string;
  x: number;
  z: number;
}

/**
 * The taxi's goal once the story has none: the place where the current Demo Day is played, in
 * week 1 the cowork of the lock-in's show. The taxi drives to the venue itself, so a venue off
 * the road (the bank, the harbour bar) is a ride too. Null at the end and in a world without
 * that place.
 */
export function venueGoal(
  state: QuestState,
  venue: (week: Week) => GroundPoint | null,
): VenueGoal | null {
  const at = cursor(state);
  const show = at !== null && isDemoDay(at.quest) && at.quest.endsOn.kind === 'show';
  const nr = show && at ? (VENUES[at.quest.week - 1] ?? null) : venueNr(state);
  const place = at && nr !== null ? venue(at.quest.week) : null;
  return at && nr !== null && place
    ? { nr, name: chipText(at.quest), x: place.x, z: place.z }
    : null;
}

/** The goal chip of the HUD: a line, the distance, where it is and, on a route, the next turn. */
export interface GoalChip {
  text: string;
  /** Metres to the goal; NaN shows no distance. */
  distanceM: number;
  x?: number;
  z?: number;
  next?: string | null;
  nextKind?: string | null;
  aim?: GroundPoint | null;
}

/** Where the game stands when the chip is drawn. */
export interface ChipAt {
  /** The story's objective with its route (or the way to the street), null if it has none. */
  routed: GoalChip | null;
  /** Id of the director's active objective; null in a beat and while idle. */
  objective: string | null;
  /** Where the player stands. */
  at: GroundPoint;
  /** An outing runs: the chip keeps its text and loses distance and needle. */
  muted: boolean;
  /** A refused taxi call leads to the street: `routed` is that way and comes first. */
  street: boolean;
}

/** Where the demo of week 1 is shown: the point of the lock-in, at the annex wall. */
const SHOW_AT: GroundPoint | null = ((): GroundPoint | null => {
  const target = OBJECTIVES.find((def) => def.id === 'lock-in')?.target;
  return target?.kind === 'point' ? { x: target.x, z: target.z } : null;
})();

/**
 * The one goal on the chip. The way to the street comes first. While the story chain runs it is
 * the story's routed objective, as before the log. Once the chain has ended it names the current
 * Demo Day with the straight distance to its place, or its line alone where the world has no
 * such place. With all six weeks done the story's last line stays.
 */
export function goalChip(
  state: QuestState,
  where: ChipAt,
  venue: (week: Week) => GroundPoint | null,
): GoalChip | null {
  // The log is read only once the story chain has ended; its cursor is kept per state (log.ts).
  const at = !where.street && where.objective === STORY.last ? cursor(state) : null;
  let chip = where.routed;
  if (at && isDemoDay(at.quest)) {
    const place = at.quest.endsOn.kind === 'show' ? SHOW_AT : venue(at.quest.week);
    chip = place
      ? {
          text: chipText(at.quest),
          distanceM: Math.hypot(where.at.x - place.x, where.at.z - place.z),
          x: place.x,
          z: place.z,
        }
      : { text: chipText(at.quest), distanceM: Number.NaN };
  }
  return chip && where.muted ? { text: chip.text, distanceM: Number.NaN } : chip;
}

/**
 * Index in the objective order of the step the director is at: the active objective, or the one
 * whose beat plays; -1 while idle and at the end. Steps may share a beat (the five sleep steps
 * share "sleep"): the objective that follows the beat, where known, tells them apart.
 */
export function directorIndex(
  director: DirectorAt & { beat: string | null; next?: string | null },
): number {
  if (director.phase === 'active') return ORDER.indexOf(director.objective ?? '');
  if (director.phase !== 'beat') return -1;
  return OBJECTIVES.findIndex(
    (def) =>
      def.beat !== undefined &&
      def.beat === director.beat &&
      (director.next == null || def.next === director.next),
  );
}

/** What the quests need from the game; the real systems fit, and so do small fakes in tests. */
export interface QuestsOptions {
  store: QuestStore;
  story: {
    state(): DirectorAt & { beat: string | null; next?: string | null };
    complete(id: string): boolean;
    jump(id: string): boolean;
    /** Calls back when an objective starts; without it the log follows at the next sync. */
    onStart?(listener: (id: string) => void): void;
  };
  shelf: {
    owned(): readonly string[];
    /** Put a collectible on the shelf; true if it is new there. */
    award(id: string): boolean;
  };
  talks: {
    debug: {
      state(): {
        /** True while a talk's overlay is open, its skip card included. */
        open: boolean;
        /** The talk on screen, or null. */
        talk: TalkId | null;
        // The log reads only the talks its quests end on; a talk left out reads as open.
        save: {
          seen: Readonly<Partial<Record<TalkId, boolean>>>;
          skipped: Readonly<Partial<Record<TalkId, boolean>>>;
        };
      };
    };
  };
  minigames: {
    readonly active: boolean;
    debug: { state(): { welcome: { lgtmWon: boolean } } };
  };
  lockin: { debug: { state(): { shows: number } } };
  /** Where the Demo Day of a week is played in this world, or null if it has no such place. */
  venue(week: Week): GroundPoint | null;
}

/** Snapshot for the debug API and the browser checks. */
export interface QuestsDebugState extends QuestState {
  /** The current goal: quest id and step id, or null once every main quest is finished. */
  cursor: { quest: string; step: string; director: boolean } | null;
  week: number;
  weeksDone: number;
  /** Objective ids the director ran in this session. */
  seen: string[];
  /** Place of the current Demo Day (weeks 2 to 6): its location number and point, or null. */
  venueNr: number | null;
  venue: GroundPoint | null;
}

/** Debug and test access, window.__secsim.quests. */
export interface QuestsDebugApi {
  state(): QuestsDebugState;
  /** Cheat: end the current quest as heard; the director follows at the next sync. */
  finishQuest(): QuestsDebugState;
  /** Cheat: end every open main step of the weeks before `n` as heard. Only forward. */
  jumpToWeek(n: number): QuestsDebugState;
  /**
   * Cheat: end every main step before `id` as heard (a passed Demo Day marks its week); the
   * director follows at the next sync. Only forward.
   */
  cheatTo(id: string): QuestsDebugState;
  /** Move the save into a backup, start over on Sunday and reload; false if the backup failed. */
  newGame(): boolean;
}

/** The quest log wired into the game. */
export interface Quests {
  /** Bring the log and the director in step; the game calls it every 0.5 s. */
  sync(): void;
  /**
   * The goal chip: `routed` is the story's objective with its route, `at` where the player
   * stands, `muted` true during an outing, `street` true while a refused taxi call leads to the
   * street. Null if there is nothing to show.
   */
  chip(
    routed: GoalChip | null | undefined,
    at: GroundPoint,
    muted: boolean,
    street: boolean,
  ): GoalChip | null;
  /** 0-based index of the phone game that ends the current Demo Day, else null. */
  venueWeek(): number | null;
  /** Location number of the place of the current Demo Day (weeks 2 to 6), else null. */
  venueNr(): number | null;
  /** The taxi's goal while the story has none: the venue of the current Demo Day, or null. */
  taxiGoal(): VenueGoal | null;
  /** The log as the logbook draws it: during a beat the step it ends is shown as done. */
  shown(): QuestState;
  readonly debug: QuestsDebugApi;
}

/** Wire the quest log to the story and to the systems whose progress ends a step. */
export function createQuests(options: QuestsOptions): Quests {
  const { store, story } = options;
  /** Objectives the director ran in this session; any other step it left was skipped. */
  const seen = new Set<string>();
  let lastAt = -1;

  const facts: Facts = {
    owned: () => options.shelf.owned(),
    talk(id): How | null {
      const { open, talk, save } = options.talks.debug.state();
      // S writes "skipped" and then shows the skip card with its voiced lines: the step ends
      // when the card closes, so the next beat does not play under it.
      if (open && talk === id) return null;
      return save.seen[id] ? 'played' : save.skipped[id] ? 'heard' : null;
    },
    tableOpen: () => options.minigames.active,
    // Only a welcome match LGTM played and won: three losses alone, a cheat or an old save
    // never write its line.
    shortcut: (quest) =>
      quest.opens === 'pingpong' && options.minigames.debug.state().welcome.lgtmWon,
    shows: () => options.lockin.debug.state().shows,
  };

  /**
   * Note the step the director is at. Between two syncs it moves on one objective at a time,
   * so every step from the last one seen to this one was run, however short. A jump is no
   * exception worth a flag: it only skips steps the log has already finished.
   */
  function observe(at: number): void {
    if (at < 0) return;
    const from = lastAt < 0 || lastAt > at ? at : lastAt;
    for (let index = from; index <= at; index += 1) seen.add(ORDER[index]);
    lastAt = at;
  }

  function sync(): void {
    const director = story.state();
    observe(directorIndex(director));
    for (const action of decide(store.state, facts, director, seen)) {
      if (action.type === 'complete') story.complete(action.id);
      else if (action.type === 'finish') store.finish(action.step, action.how);
      else story.jump(action.id);
    }
    // A cheated quest gives its reward too; a played one has it on the shelf already.
    for (const id of owedRewards(store.state, options.shelf.owned())) options.shelf.award(id);
  }

  /**
   * The director has just started an objective and saved its id: the log takes the steps
   * before it now, while it still knows how they ended. A reload in the next half second would
   * otherwise resume past a step the log never took, and stamp it "Heard". Only the log is
   * written here: this runs inside the director, which must not be moved from in there.
   */
  function follow(): void {
    const director = story.state();
    observe(directorIndex(director));
    for (const action of decide(store.state, facts, director, seen)) {
      if (action.type === 'finish') store.finish(action.step, action.how);
    }
  }
  story.onStart?.(follow);

  function state(): QuestsDebugState {
    const at = store.cursor();
    const index = store.venueWeek();
    return {
      ...store.state,
      cursor: at ? { quest: at.quest.id, step: at.step, director: at.director } : null,
      week: store.week(),
      weeksDone: store.weeksDone(),
      seen: [...seen],
      venueNr: venueNr(store.state),
      venue: index === null ? null : options.venue((index + 1) as Week),
    };
  }

  return {
    sync,
    chip(routed, at, muted, street): GoalChip | null {
      const director = story.state();
      const objective = director.phase === 'active' ? director.objective : null;
      const where = { routed: routed ?? null, objective, at, muted, street };
      return goalChip(store.state, where, options.venue);
    },
    venueWeek: () => store.venueWeek(),
    venueNr: () => venueNr(store.state),
    taxiGoal: () => venueGoal(store.state, options.venue),
    shown(): QuestState {
      const director = story.state();
      observe(directorIndex(director));
      return shownLog(store.state, facts, director, seen);
    },
    debug: {
      state,
      finishQuest(): QuestsDebugState {
        store.cheatFinishQuest();
        return state();
      },
      jumpToWeek(n: number): QuestsDebugState {
        store.cheatJumpToWeek(n);
        return state();
      },
      cheatTo(id: string): QuestsDebugState {
        store.cheatTo(String(id));
        return state();
      },
      newGame: () => store.newGame(),
    },
  };
}
