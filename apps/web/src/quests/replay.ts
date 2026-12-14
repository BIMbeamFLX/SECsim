/** The replay picker follows the real log. A step shown early during a beat is still locked. */
import { readStored, type StorageLike } from '../collectibles/store';
import { OBJECTIVES } from '../objectives/data';
import { readW1, W1_CHAIN, writeW1, type W1Flag } from '../week1/flags';
import { cursor } from './log';
import { BACKUP_KEY, SETTINGS_KEYS } from './saves.data';
import type { QuestState } from './types';
import { WEEK1_QUESTS } from './week1.data';

const steps = WEEK1_QUESTS.flatMap((quest) => quest.steps);
const labels = new Map(OBJECTIVES.map((def) => [def.id, def.text]));

export function replayLabel(id: string): string | undefined {
  return labels.get(id);
}

export function replayGroups(state: QuestState) {
  const now = cursor(state)?.step;
  const reached = new Set([...state.finished, now]);
  return WEEK1_QUESTS.flatMap((quest) => {
    const entries = quest.steps.filter((id) => reached.has(id)).map((id) => ({
      id,
      label: replayLabel(id) ?? quest.title,
      current: id === now,
    }));
    return entries.length ? [{ quest, entries }] : [];
  });
}

/** Decisions taken before a scene remain available for callbacks. The scene's own choice
 * and later ones must be open again, including when replaying the Friday table puzzle. */
const earnedAt: Record<W1Flag, string> = {
  'bolo-retry': 'go-to-cowork',
  'coffee-invite-bot': 'hear-kickoff',
  kick: 'rent-kick',
  slip: 'follow-smoke',
  photo: 'follow-smoke',
  poncha: 'pay-poncha',
  'poncha-story': 'pay-poncha',
  coffee: 'market-coffee',
  'coffee-box': 'market-coffee',
  'coffee-nephew': 'market-coffee',
  ofen: 'market-coffee',
  notice: 'notices-0600',
  'notice-lgtm': 'notices-0600',
  shipping: 'notices-0600',
  adapters: 'harbour-crate',
  'adapters-code': 'harbour-crate',
  'adapters-bica': 'harbour-crate',
  'adapters-lgtm': 'harbour-crate',
  ticket: 'bank-ticket',
  'ticket-photo': 'bank-ticket',
  'bank-swap': 'bank-ticket',
  'table-left': 'lock-in',
  'table-centre': 'lock-in',
  'table-right': 'lock-in',
  'seal-valid': 'bedside-notes',
  'end-card': 'week-end',
};

/** No write-through and no restore operation. Even a failed load leaves the live save alone. */
export function replayStorage(source: StorageLike | null, step: string): Storage {
  const data = new Map<string, string>();
  for (const key of SETTINGS_KEYS) {
    if (key === BACKUP_KEY) continue;
    const value = readStored(key, source);
    if (value !== null) data.set(key, value);
  }
  // After the last purchase the end card can safely show the player's actual receipt.
  if (step === 'bedside-notes' || step === 'week-end') {
    const wallet = readStored('secsim.wallet.v1', source);
    if (wallet !== null) data.set('secsim.wallet.v1', wallet);
  }
  const storage: Storage = {
    get length() { return data.size; },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
    clear: () => data.clear(),
  };
  const start = steps.indexOf(step);
  const flags = readW1(source).flags.filter((flag) => {
    const earned = steps.indexOf(earnedAt[flag]);
    return earned >= 0 && earned < start;
  });
  writeW1(storage, { chain: W1_CHAIN, flags });
  return storage;
}

/** A ride can first resume at its rental row. Wait for the requested step, then stop at
 * the next locked step or mission boundary. Never follow the director into a future day. */
export function replayBoundary(state: QuestState, step: string): ((id: string) => boolean) | null {
  const group = replayGroups(state).find(({ entries }) => entries.some((row) => row.id === step));
  if (!group) return null;
  const allowed = new Set(group.entries.map((entry) => entry.id));
  let started = false;
  return (id) => {
    if (id === step) started = true;
    return started && !allowed.has(id);
  };
}
