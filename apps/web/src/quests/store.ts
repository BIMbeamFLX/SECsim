/**
 * The quest log in the browser, stored under secsim.quests.v1. Four rules keep a save from being
 * lost:
 *
 * 1. Merge before write: every write re-reads the key and unions it with the log in memory, so a
 *    second tab can never shrink a list.
 * 2. One instance per game; nothing here creates a second one.
 * 3. The weeks done are mirrored into the old counter key, upwards only, so a lost log migrates
 *    again from live values.
 * 4. Never overwrite what cannot be read: an unreadable value goes into the backup first, and if
 *    that fails, or the value is a newer build's, the log lives in memory for this session.
 *
 * The old keys (story id, counter) are read once by the migration and never removed.
 */
import { readStored, type StorageLike, writeStored } from '../collectibles/store';
import { STORY } from '../objectives/data';
import {
  cheatFinishQuest,
  cheatJumpToWeek,
  cursor,
  EMPTY_LOG,
  finishStep,
  venueWeek,
  week,
  weeksDone,
} from './log';
import { migrate, parseCounter } from './migrate';
import { BACKUP_KEY, BACKUPS_KEPT, COUNTER_KEY, PROGRESS_KEYS, QUESTS_KEY } from './saves.data';
import type { Cursor, How, QuestState } from './types';

/** Version of the stored log. */
const VERSION = 1;

/** What resumeId() says where the director runs no step: its free-time end. */
const RESUME_DONE = 'done';

/** The part of Storage the quest store uses: "New game" also removes keys. */
export interface QuestStorage extends StorageLike {
  removeItem(key: string): void;
}

/** window.localStorage, or null where it is missing or blocked. */
export function questStorage(): QuestStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** What the quests key holds: nothing, a log, junk, or the save of a newer build. */
export type StoredQuests =
  | { kind: 'missing' }
  | { kind: 'ok'; state: QuestState }
  | { kind: 'junk' }
  | { kind: 'newer' };

/** The distinct entries of a stored list that pass the test, in order. */
function entries<T>(value: unknown, test: (entry: unknown) => entry is T): T[] {
  return Array.isArray(value) ? [...new Set(value.filter(test))] : [];
}

/** Read a stored log defensively; ids this build does not know are kept. */
export function parseQuests(text: string | null): StoredQuests {
  if (text === null || text.trim() === '') return { kind: 'missing' };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { kind: 'junk' };
  }
  if (typeof value !== 'object' || value === null) return { kind: 'junk' };
  const { v, finished, heard, cheated } = value as Record<string, unknown>;
  if (typeof v === 'number' && v > VERSION) return { kind: 'newer' };
  if (v !== VERSION || !Array.isArray(finished)) return { kind: 'junk' };
  const isId = (entry: unknown): entry is string => typeof entry === 'string';
  const isWeek = (entry: unknown): entry is number => Number.isInteger(entry);
  return {
    kind: 'ok',
    state: {
      finished: entries(finished, isId),
      heard: entries(heard, isId),
      cheated: entries(cheated, isWeek),
    },
  };
}

/** The stored text of a log. */
function serialise(state: QuestState): string {
  const { finished, heard, cheated } = state;
  return JSON.stringify({ v: VERSION, finished, heard, cheated });
}

/** Both lists, the first one's entries first, each entry once. */
function union<T>(first: readonly T[], second: readonly T[]): T[] {
  return [...first, ...second.filter((entry) => !first.includes(entry))];
}

/** The stored log and the one in memory as one: stored entries first, nothing dropped. */
function merge(stored: QuestState, memory: QuestState): QuestState {
  return {
    finished: union(stored.finished, memory.finished),
    heard: union(stored.heard, memory.heard),
    cheated: union(stored.cheated, memory.cheated),
  };
}

/** One backup: when it was made (ms since 1970) and the raw values by storage key. */
interface Backup {
  at: number;
  keys: Record<string, string>;
}

/** The stored backups, oldest first; a text that is no list is kept as the oldest entry. */
function parseBackups(text: string | null): unknown[] {
  if (text === null) return [];
  try {
    const value: unknown = JSON.parse(text);
    if (Array.isArray(value)) return value;
  } catch {
    // Kept below: a backup is never thrown away because it cannot be read.
  }
  const kept: Backup = { at: 0, keys: { [BACKUP_KEY]: text } };
  return [kept];
}

/** The quest log of this browser. */
export interface QuestStore {
  /** The log in memory. */
  readonly state: QuestState;
  /** The current goal, or null once every main quest is finished. */
  cursor(): Cursor | null;
  /** The week of the current goal. */
  week(): number;
  /** Demo Days finished without a gap: what the old counter counted. */
  weeksDone(): number;
  /** 0-based index of the phone game that ends the current Demo Day, else null. */
  venueWeek(): number | null;
  /** End the current step; false if `stepId` is not the current step. */
  finish(stepId: string, how: How): boolean;
  /** Cheat: end the current quest as heard. */
  cheatFinishQuest(): void;
  /** Cheat: end every open main step of the weeks before `n` as heard. */
  cheatJumpToWeek(n: number): void;
  /** Objective id the director resumes from, 'done' past its steps, null without a save. */
  resumeId(): string | null;
  /** Move the save into a backup, start over and reload; false if the backup failed. */
  newGame(): boolean;
}

/** Load the quest log from storage (default localStorage); an old save is migrated at once. */
export function createQuestStore(
  storage: QuestStorage | null = questStorage(),
  reload: () => void = () => location.reload(),
  now: () => number = () => Date.now(),
): QuestStore {
  let state: QuestState = EMPTY_LOG;
  /** Rule 4: true once the stored value must not be touched in this session. */
  let memoryOnly = false;
  /** The unreadable text that is already in the backup. */
  let backedUp: string | null = null;
  /** True from "New game" until the page has reloaded: the game still runs, the log is shut. */
  let closed = false;

  /** Append one entry to the backups and keep the newest ones; false if the write failed. */
  function backup(keys: Record<string, string>): boolean {
    const entry: Backup = { at: now(), keys };
    const list = [...parseBackups(readStored(BACKUP_KEY, storage)), entry];
    return writeStored(BACKUP_KEY, JSON.stringify(list.slice(-BACKUPS_KEPT)), storage);
  }

  /** Rule 4 for the value just read: true if the quests key may be written. */
  function writable(stored: StoredQuests, text: string | null): boolean {
    if (stored.kind === 'newer') return false;
    if (stored.kind !== 'junk' || text === null || text === backedUp) return true;
    if (!backup({ [QUESTS_KEY]: text })) return false;
    backedUp = text;
    return true;
  }

  /** Rule 3: raise the old counter to the weeks done; never lower it. */
  function mirror(): void {
    if (closed) return;
    const done = weeksDone(state);
    if (done > parseCounter(readStored(COUNTER_KEY, storage))) {
      writeStored(COUNTER_KEY, String(done), storage);
    }
  }

  /** Rule 1: take over a new log, merged with what is stored, and write it if it differs. */
  function commit(next: QuestState): void {
    state = next;
    if (!memoryOnly) {
      const text = readStored(QUESTS_KEY, storage);
      const stored = parseQuests(text);
      if (!writable(stored, text)) {
        memoryOnly = true;
      } else {
        if (stored.kind === 'ok') state = merge(stored.state, next);
        const out = serialise(state);
        if (out !== text) writeStored(QUESTS_KEY, out, storage);
      }
    }
    mirror();
  }

  const first = parseQuests(readStored(QUESTS_KEY, storage));
  /** True while nothing was stored and nothing migrated: a start as before the log existed. */
  let pristine = false;
  if (first.kind === 'ok') {
    state = first.state;
    mirror();
  } else {
    const migrated = migrate(
      readStored(STORY.storageKey, storage),
      parseCounter(readStored(COUNTER_KEY, storage)),
    );
    pristine = migrated === null;
    // Junk is replaced even when nothing migrates, so it is backed up only once.
    if (migrated !== null || first.kind !== 'missing') commit(migrated ?? EMPTY_LOG);
  }

  /** Apply a change of the pure log; true if it changed anything. */
  function apply(next: QuestState): boolean {
    // After "New game" the frame loop runs on until the reload and must not log its old story.
    if (closed || next === state) return false;
    commit(next);
    return true;
  }

  return {
    get state() {
      return state;
    },
    cursor: () => cursor(state),
    week: () => week(state),
    weeksDone: () => weeksDone(state),
    venueWeek: () => venueWeek(state),
    finish: (stepId, how) => apply(finishStep(state, stepId, how)),
    cheatFinishQuest(): void {
      apply(cheatFinishQuest(state));
    },
    cheatJumpToWeek(n: number): void {
      apply(cheatJumpToWeek(state, n));
    },
    resumeId(): string | null {
      if (pristine && state.finished.length === 0) return null;
      const at = cursor(state);
      return at?.director ? at.step : RESUME_DONE;
    },
    newGame(): boolean {
      const keys: Record<string, string> = {};
      for (const key of PROGRESS_KEYS) {
        const value = readStored(key, storage);
        if (value !== null) keys[key] = value;
      }
      // Anything but an empty log is a save: a wallet on the first ride, a shelf behind a log
      // that was lost, an unreadable or newer log. It is moved, never dropped.
      const worth = Object.entries(keys).some(([key, value]) => {
        if (key !== QUESTS_KEY) return true;
        const log = parseQuests(value);
        return log.kind !== 'ok' || serialise(log.state) !== serialise(EMPTY_LOG);
      });
      if ((worth || state.finished.length > 0) && !backup(keys)) return false;
      for (const key of PROGRESS_KEYS) {
        try {
          storage?.removeItem(key);
        } catch {
          // A blocked storage keeps nothing anyway.
        }
      }
      // An empty log, so the next start is not pristine: it resumes on Sunday.
      state = EMPTY_LOG;
      pristine = false;
      closed = true;
      writeStored(QUESTS_KEY, serialise(state), storage);
      // Every module still holds its old save in memory and would write it back.
      reload();
      return true;
    },
  };
}
