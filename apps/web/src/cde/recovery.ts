/** A fast browser copy for keystrokes and versioned recovery on the local editor. */
import { onChange, pending, PENDING_KEY, queueIsCurrent } from './api';
import { record, snapshotValid, type Snapshot } from './change';

const FIELDS = 'secsim.cde.drafts.v1';
const LAST = 'secsim.cde.previous.v1';
const ENDPOINT = './__cde/backups';
const headers = { 'X-SECsim-Draft': '1', 'Content-Type': 'application/json' };

export interface Revision {
  id: number;
  createdAt: string;
  proposals: number;
  drafts: number;
}

function get(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

let drafts: Record<string, unknown> = {};
let stored = get(FIELDS);
let dirty = false;
let restoring = false;
let local = false;
let timer = 0;
let status = (_message: string): void => {};
let writes = Promise.resolve(true);
try {
  const saved: unknown = JSON.parse(stored ?? '{}');
  if (record(saved)) drafts = saved;
} catch {
  dirty = true;
}

function snapshot(queue = pending()): Snapshot {
  return { version: 1, queue, drafts: { ...drafts } };
}

/** Keep an undo point even when running the static preview without a backup server. */
function remember(previous: Snapshot): void {
  try { localStorage.setItem(LAST, JSON.stringify(previous)); } catch { /* Disk copy below. */ }
}

async function request(suffix: string, body?: string): Promise<unknown> {
  const response = await fetch(ENDPOINT + suffix, {
    method: body ? 'POST' : 'GET', body, headers, cache: 'no-store',
    mode: 'same-origin', redirect: 'error',
    keepalive: !!body && new Blob([body]).size < 60_000,
  });
  if (!response.ok) throw new Error('Local backup unavailable. Keep a copy of your export.');
  return response.json();
}

function saveDisk(data: Snapshot): Promise<boolean> {
  window.clearTimeout(timer);
  timer = 0;
  if (!local) return Promise.resolve(false);
  // Serialize requests so a slow response cannot put an older version first.
  const body = JSON.stringify(data);
  status('Backing up');
  writes = writes.then(async () => {
    try {
      await request('', body);
      if (!timer) status(dirty ? 'Disk copy only' : 'Backed up');
      return true;
    } catch {
      status(dirty ? 'Backup failed' : 'Browser only');
      return false;
    }
  });
  return writes;
}

/** Restore a field without treating it as a queued proposal. */
export function readDraft<T>(key: string): T | undefined {
  return Object.hasOwn(drafts, key) ? drafts[key] as T : undefined;
}

function persist(): void {
  try {
    if (get(FIELDS) !== stored) throw Error('Another tab changed these drafts.');
    const text = JSON.stringify(drafts);
    localStorage.setItem(FIELDS, text);
    stored = text;
    dirty = false;
  } catch {
    dirty = true;
  }
  status(dirty ? 'Browser save failed' : 'Browser saved');
  if (local) {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void saveDisk(snapshot()), 800);
  }
}

/** Store the current value synchronously, before a tab can disappear. */
export function writeDraft(key: string, value: unknown): void {
  drafts[key] = value;
  persist();
}

/** Preserve the previous version when a field is discarded or queued. */
export function dropDraft(key: string): void {
  if (!Object.hasOwn(drafts, key)) return;
  const before = snapshot();
  remember(before);
  if (timer) void saveDisk(before);
  delete drafts[key];
  persist();
}

export function startRecovery(report: (message: string) => void): void {
  status = report;
  local = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(location.hostname);
  status(dirty ? 'Check drafts' : local ? 'Backups' : 'Browser only');
  let prior = pending();
  if (local && (prior.length || Object.keys(drafts).length)) void saveDisk(snapshot());
  onChange(() => {
    const next = pending();
    if (prior === next) return;
    if (prior.length) {
      remember(snapshot(prior));
      if (!next.length) void saveDisk(snapshot(prior));
    }
    prior = next;
    if (next.length) void saveDisk(snapshot());
  });
  window.addEventListener('beforeunload', (event) => {
    if (restoring) event.stopImmediatePropagation();
    else if (dirty) {
      event.preventDefault();
      event.returnValue = true;
    }
  }, true);
  const flush = () => { if (timer && !restoring) void saveDisk(snapshot()); };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
}

/** Browser undo point plus the local editor's history. */
export async function revisions(): Promise<Revision[]> {
  const items: Revision[] = [];
  let undo: unknown;
  try { undo = JSON.parse(get(LAST) ?? 'null'); } catch { /* Disk history is independent. */ }
  if (snapshotValid(undo)) {
    items.push({ id: 0, createdAt: '', proposals: undo.queue.length,
      drafts: Object.keys(undo.drafts).length });
  }
  if (local) {
    try {
      const rows = await request('');
      if (Array.isArray(rows)) items.push(...rows);
    } catch (error) {
      if (!items.length) throw error;
    }
  }
  return items;
}

/** A restore replaces browser state only, retaining the previous contents for undo. */
export async function restoreRevision(id: number): Promise<void> {
  const data: unknown = id ? await request('/' + id) : JSON.parse(get(LAST) ?? 'null');
  if (!snapshotValid(data)) throw Error('Unreadable backup. Your current draft is unchanged.');
  const previous = snapshot();
  const before = stored;
  const check = () => {
    if (dirty || stored !== before || get(FIELDS) !== before
      || !queueIsCurrent() || pending() !== previous.queue) {
      throw Error('Drafts changed. Export your edits and reload this tab first.');
    }
  };
  check();
  if (previous.queue.length || Object.keys(previous.drafts).length) {
    const disk = await saveDisk(previous);
    check();
    remember(previous);
    if (!disk && get(LAST) !== JSON.stringify(previous)) throw Error('Could not back up this tab.');
  }
  window.clearTimeout(timer);
  const fields = JSON.stringify(data.drafts);
  try {
    localStorage.setItem(FIELDS, fields);
    localStorage.setItem(PENDING_KEY, JSON.stringify(data.queue));
  } catch {
    if (stored === null) localStorage.removeItem(FIELDS);
    else localStorage.setItem(FIELDS, stored);
    throw Error('Browser storage unavailable. Your current draft was kept.');
  }
  restoring = true;
  location.reload();
}
