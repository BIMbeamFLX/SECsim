/**
 * Data contract of the CDE page. Every view reads the index through this module and writes
 * only through `submit`; nothing else talks to the server.
 *
 * - `loadIndex()` once (main does it), then `getIndex()` anywhere. The index is the shape of
 *   `CdeIndex` in scripts/cde.ts; treat it as read-only, `submit` is the only way to change it.
 * - `onChange(fn)` fires after every load and after every queued change; main re-renders the
 *   current view then, so views rarely need it themselves.
 * - A connected owner signs each POST. The server checks it and the client reloads the index.
 * - By default `submit` queues the change in localStorage and applies
 *   it to the in-memory index (board items, lore strings; doc texts via `fileText`). The
 *   header offers Export (cde-changes.json for a GitHub pull request or issue) and Clear.
 * - A string change carries `base`, the LoreFile.hash of the index it was made on; `submit`
 *   fills it in when the caller leaves it out. A second queued edit of one string folds into
 *   the first.
 * - URLs: `./__cde/...` for the CDE's own data, `GAME + path` for the game's files
 *   (assets/, models/, world*, credits.json, the game page).
 */
import { ownerSigner, signChange, SignerUnavailable } from './owner';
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

// Keep the original hosted editor keys. Some preview builds wrote a separate namespace.
const PENDING_KEY = 'secsim.cde.pending.v1';
const AUTHOR_KEY = 'secsim.cde.author.v1';
const PREVIEW_PENDING = 'cde.secsim-editor.pending.v1';
const PREVIEW_AUTHOR = 'cde.secsim-editor.author.v1';

let index: CdeIndex | null = null;
let connected: string | null = null;
const listeners = new Set<() => void>();
let queue: Change[] = readQueue();
let sessionAuthor: string | null = null;

function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStore(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Blocked storage: the queue lives for this page only.
  }
}

function readQueue(): Change[] {
  try {
    const parsed: unknown = JSON.parse(readStore(PENDING_KEY) ?? readStore(PREVIEW_PENDING) ?? '[]');
    return Array.isArray(parsed) ? (parsed as Change[]) : [];
  } catch {
    return [];
  }
}

function notify(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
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

/** Only an explicit connection grants local write mode, including after a refresh. */
export async function loadIndex(): Promise<void> {
  const next = await fetchIndex();
  if (next.ownerPubkey !== connected || queue.length) connected = null;
  next.writable = connected !== null;
  if (!next.writable) for (const change of queue) applyLocal(next, change);
  index = next;
  notify();
}

/** Start with a clean server snapshot, keeping browser proposals separate from signed edits. */
export async function connectOwner(): Promise<void> {
  const before = getIndex();
  const owner = before.ownerPubkey;
  if (!owner) throw new Error('This editor accepts proposals only.');
  if (queue.length) throw new Error('Export your proposals and clear them before connecting.');
  await ownerSigner(owner);
  const fresh = await fetchIndex();
  if (index !== before || fresh.ownerPubkey !== owner || queue.length) {
    throw new Error('The workspace changed. Review it and connect again.');
  }
  connected = owner;
  fresh.writable = true;
  index = fresh;
  notify();
}

/** Return to local proposals immediately, even if a signature is outstanding. */
export function disconnectOwner(): void {
  connected = null;
  getIndex().writable = false;
  notify();
}

/** Call `fn` after every load and every queued change; returns the unsubscribe function. */
export function onChange(fn: () => void): () => void {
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
    const prior = queue.find((c) => c.type === 'doc' && c.file === change.file);
    if (prior && prior.type === 'doc') {
      queue = queue.map((c) => (c === prior ? { ...change, base: prior.base } : c));
      return;
    }
  }
  if (change.type === 'board') {
    queue = queue.filter((c) => !(c.type === 'board' && c.item.id === change.item.id));
  }
  queue = [...queue, change];
}

/** Send an owner-signed change or keep a proposal in this browser. */
export async function submit(change: Change): Promise<void> {
  const target = getIndex();
  if (change.type === 'string' && change.base === undefined) {
    // The file as this index saw it; the server refuses a repeated text against another one.
    const file = change.file;
    const base = target.lore.find((f) => f.file === file)?.hash;
    if (base !== undefined) change = { ...change, base };
  }
  if (target.writable) {
    if (!connected || target.ownerPubkey !== connected) throw new Error('Reconnect your signer.');
    const body = JSON.stringify(change);
    const request = await signChange(connected, body).catch((error: unknown) => {
      if (error instanceof SignerUnavailable && index === target) disconnectOwner();
      throw error;
    });
    if (index !== target || !target.writable) {
      throw new Error('The workspace changed. No change was sent.');
    }
    const res = await fetch(request.url, {
      method: 'POST',
      mode: 'same-origin',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: request.authorization },
      body,
    });
    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        message = ((await res.json()) as { error?: string }).error ?? message;
      } catch {
        // Keep the status as the message.
      }
      throw new Error(message);
    }
    await loadIndex();
    return;
  }
  enqueue(change);
  writeStore(PENDING_KEY, JSON.stringify(queue));
  applyLocal(target, change);
  notify();
}

/** Changes queued in this browser and not yet exported. */
export function pending(): readonly Change[] {
  return queue;
}

/** Download the queue as cde-changes.json. */
export function exportPending(): void {
  const blob = new Blob([`${JSON.stringify(queue, null, 1)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'cde-changes.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Drop the queue and reload the index without it. */
export function clearPending(): void {
  queue = [];
  writeStore(PREVIEW_PENDING, null);
  writeStore(PENDING_KEY, null);
  loadIndex().catch((error: unknown) => console.error('cde: reload failed', error));
}

/** Text of a doc or lore file; a pending doc change for that path wins. */
export async function fileText(path: string): Promise<string> {
  const doc = [...queue].reverse().find((c) => c.type === 'doc' && c.file === path);
  if (doc && doc.type === 'doc') return doc.text;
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
