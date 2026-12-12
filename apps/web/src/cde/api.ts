/**
 * The CDE reads a published snapshot and previews proposals in this browser.
 * submit() updates that preview and the export queue. Only the contributor's
 * local CLI applies the exported Change[] on a branch for a GitHub pull request.
 */
import { isChange } from './change';
import type {
  AssetFile, BoardItem, CdeIndex, Change, DocInfo, GitInfo, GlbInfo, LoreFile, LoreString,
  MediaFile, MediaIndex, ModuleInfo, VideoFile, VoiceFile,
} from '../../scripts/cde';

export type {
  AssetFile, BoardItem, CdeIndex, Change, DocInfo, GitInfo, GlbInfo, LoreFile, LoreString,
  MediaFile, MediaIndex, ModuleInfo, VideoFile, VoiceFile,
};

/** URL prefix of the game's files: the dev server serves them at '/', the build sits in cde/. */
export const GAME: string = import.meta.env.DEV ? '/' : '../';

/** GitHub compares the contributor's pushed branch with main. */
export const PR_URL = 'https://github.com/BIMbeamFLX/SECsim/compare';

// Keep the original hosted editor keys. Some preview builds wrote a separate namespace.
export const PENDING_KEY = 'secsim.cde.pending.v1';
const AUTHOR_KEY = 'secsim.cde.author.v1';
const PREVIEW_PENDING = 'cde.secsim-editor.pending.v1';
const PREVIEW_AUTHOR = 'cde.secsim-editor.author.v1';

let index: CdeIndex | null = null;
let published: CdeIndex | null = null;
let storageProblem = '';
let storedQueue: string | null = null;
type Listener = (change?: Change) => void;
const listeners = new Set<Listener>();
let queue: Change[] = readQueue();
let sessionAuthor: string | null = null;

function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStore(key: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function savedQueue(): string | null {
  return readStore(PENDING_KEY) ?? readStore(PREVIEW_PENDING);
}

function readQueue(): Change[] {
  storedQueue = savedQueue();
  try {
    const parsed: unknown = JSON.parse(storedQueue ?? '[]');
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(isChange);
      if (valid.length !== parsed.length) storageProblem = 'Some stored proposals are unreadable.';
      return valid;
    }
  } catch {
    // Leave the original data intact. Edits can still be downloaded in this tab.
  }
  storageProblem = 'The stored proposal queue is unreadable.';
  return [];
}

/** Warn before leaving when the current proposals exist only in memory. */
export function queueWarning(): string {
  return storageProblem ? storageProblem + ' Export before closing this tab.' : '';
}

/** A restore must not silently replace a newer queue from another tab. */
export function queueIsCurrent(): boolean {
  return !storageProblem && savedQueue() === storedQueue;
}

function persistQueue(): void {
  if (storageProblem) return;
  if (savedQueue() !== storedQueue) {
    storageProblem = 'Another tab changed the queue. This tab has its own copy.';
    return;
  }
  const text = JSON.stringify(queue);
  if (writeStore(PENDING_KEY, text)) storedQueue = text;
  else storageProblem = 'Browser storage unavailable. Proposals are temporary.';
}

function notify(change?: Change): void {
  for (const fn of [...listeners]) {
    try {
      fn(change);
    } catch (error) {
      console.error('cde: change listener failed', error);
    }
  }
}

/** The loaded index; throws before the first `loadIndex`. */
export function getIndex(): CdeIndex {
  if (!index) throw new Error('CDE index not loaded yet');
  return index;
}

async function fetchIndex(): Promise<CdeIndex> {
  const res = await fetch('./__cde/index.json', {
    cache: 'no-store', mode: 'same-origin', redirect: 'error',
  });
  if (!res.ok) throw new Error(`Index: HTTP ${res.status}`);
  return res.json();
}

/** Reload the published index and replay the browser queue over an independent copy. */
export async function loadIndex(): Promise<void> {
  published = await fetchIndex();
  index = structuredClone(published);
  for (const change of queue) applyLocal(index, change);
  notify();
}

/** Call `fn` after every load and every queued change; returns the unsubscribe function. */
export function onChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The string a change targets: same text on the line, else the one same text in the file. */
function targetString(target: CdeIndex, file: string, line: number, old: string) {
  const strings = target.lore.find((f) => f.file === file)?.strings ?? [];
  const same = strings.filter((s) => s.text === old);
  const onLine = same.filter((s) => s.line === line);
  const hits = onLine.length > 0 ? onLine : same;
  return hits.length === 1 ? hits[0] : null;
}

function applyLocal(target: CdeIndex, change: Change): void {
  if (change.type === 'board') {
    const rest = target.board.filter((it) => it.id !== change.item.id);
    const at = target.board.findIndex((it) => it.id === change.item.id);
    if (change.op === 'remove') target.board = rest;
    else if (at < 0) target.board = [...target.board, change.item];
    else target.board = target.board.map((it) => (it.id === change.item.id ? change.item : it));
  } else if (change.type === 'string') {
    const hit = targetString(target, change.file, change.line, change.old);
    if (hit) hit.text = change.text;
  }
}

/**
 * Queue a change; doc edits of one file keep the first base, board edits of one id collapse,
 * and a second edit of a string folds into the first, so the export names the text on disk.
 */
function enqueue(change: Change): void {
  if (change.type === 'string') {
    const prior = queue.find((c) => c.type === 'string' && c.file === change.file
      && c.line === change.line && c.text === change.old);
    if (prior && prior.type === 'string') {
      queue = change.text === prior.old
        ? queue.filter((c) => c !== prior)
        : queue.map((c) => (c === prior ? { ...prior, text: change.text } : c));
      return;
    }
  }
  if (change.type === 'doc') {
    const prior = queuedDoc(change.file);
    if (prior) {
      queue = queue.map((c) => (c === prior ? { ...change, base: prior.base } : c));
      return;
    }
  }
  if (change.type === 'board') {
    queue = queue.filter((c) => !(c.type === 'board' && c.item.id === change.item.id));
  }
  queue = [...queue, change];
}

function queuedDoc(file: string) {
  return queue.find((c): c is Extract<Change, { type: 'doc' }> =>
    c.type === 'doc' && c.file === file);
}

/** Preview an edit locally. The checkout is only updated via a reviewed branch. */
export async function submit(change: Change): Promise<void> {
  const target = getIndex();
  if (change.type !== 'board' && !change.text.trim()) {
    throw new Error('Empty text cannot be applied. Use a pull request to delete a line or file.');
  }
  if (change.type === 'string' && change.base === undefined) {
    const file = change.file;
    const base = target.lore.find((f) => f.file === file)?.hash;
    if (base !== undefined) change = { ...change, base };
  }
  if (change.type === 'doc') {
    // Screenplay and Lore can edit the same document. Keep the first base for the CLI,
    // but only replace a proposal if the editor started from its current text.
    const prior = queuedDoc(change.file);
    if (prior && (change.base !== await textHash(prior.text) || prior !== queuedDoc(change.file)
      || index !== target)) {
      throw new Error('Another edit changed this draft. Copy your text and reopen the document.');
    }
  }
  enqueue(change);
  persistQueue();
  applyLocal(target, change);
  notify(change);
}

/** Proposals stay in the browser after an export, until explicitly cleared. */
export function pending(): readonly Change[] {
  return queue;
}

/** Download the queue as cde-changes.json. */
export function exportPending(): void {
  downloadProposals('cde-changes.json');
}

/** Name a local handoff so the agent cannot mistake it for an older export. */
export function downloadProposals(name: string): void {
  const blob = new Blob([`${JSON.stringify(queue, null, 1)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Restore the last published snapshot even if the server is now offline. */
export function clearPending(): void {
  if (savedQueue() !== storedQueue) {
    throw new Error('Another tab changed the queue. Export your copy before reloading the page.');
  }
  if (storedQueue !== null && (!writeStore(PREVIEW_PENDING, null) || !writeStore(PENDING_KEY, null))) {
    throw new Error('Unable to clear browser storage. Your proposals are still available.');
  }
  storedQueue = null;
  storageProblem = '';
  queue = [];
  if (published) index = structuredClone(published);
  notify();
}

/** Text of a doc or lore file; a pending doc change for that path wins. */
export async function fileText(path: string): Promise<string> {
  const doc = queuedDoc(path);
  if (doc) return doc.text;
  const url = `./__cde/file/${path.split('/').map(encodeURIComponent).join('/')}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.text();
}

/** Base hash of a document, as scripts/cde.ts computes it (sha1 hex, first 12 chars). */
export async function textHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
    .slice(0, 12);
}

/** 'user:<name>' for board items; asks once per browser, 'user:anon' when refused. */
export function author(): string {
  const clean = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  const stored = clean(readStore(AUTHOR_KEY) ?? readStore(PREVIEW_AUTHOR) ?? '');
  if (stored) return `user:${stored}`;
  if (sessionAuthor) return sessionAuthor;
  const asked = clean(window.prompt('Your name for board items (a-z, 0-9, -), e.g. felix') ?? '');
  if (asked) writeStore(AUTHOR_KEY, asked);
  sessionAuthor = `user:${asked || 'anon'}`;
  return sessionAuthor;
}

/** The one LoreString in that lore file whose text equals `text`; null for none or several. */
export function findString(file: string, text: string): LoreString | null {
  const strings = index?.lore.find((f) => f.file === file)?.strings ?? [];
  const hits = strings.filter((s) => s.text === text);
  return hits.length === 1 ? hits[0] : null;
}

/** New board item id: base-36 time plus 4 random chars. */
export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6).padEnd(4, '0');
}

/** A board item stamped with author and time. */
export function boardItem(kind: BoardItem['kind'], text: string, ref?: string): BoardItem {
  const at = new Date().toISOString();
  return { id: newId(), kind, text, ref, status: 'open', by: author(), at };
}
