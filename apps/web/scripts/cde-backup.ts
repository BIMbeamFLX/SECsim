/** Local draft archives only. A proposal's file field is data, never a filesystem target. */
import { existsSync, mkdirSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { snapshotValid, type Snapshot } from '../src/cde/change';

const MAX_BYTES = 3 * 1024 * 1024;
const META = 'id, createdAt, proposals, drafts';
const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function localRequest({ headers, method, socket }: IncomingMessage): boolean {
  if (!LOCAL.has(socket.remoteAddress ?? '') || headers['x-secsim-draft'] !== '1') return false;
  const secure = 'encrypted' in socket && socket.encrypted;
  const scheme = secure ? 'https' : 'http';
  const port = socket.localPort === (secure ? 443 : 80) ? '' : ':' + socket.localPort;
  const host = headers.host?.toLowerCase();
  if (host !== 'localhost' + port && host !== '127.0.0.1' + port) return false;
  return headers.origin === scheme + '://' + host
    || (method === 'GET' && headers.origin === undefined);
}

type Reply = { status: number; body: unknown };

async function readSnapshot(req: IncomingMessage): Promise<Snapshot | Reply> {
  const mime = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (mime !== 'application/json') return { status: 415, body: { error: 'Expected JSON.' } };
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_BYTES) {
      req.resume();
      return { status: 413, body: { error: 'Draft exceeds 3 MiB.' } };
    }
    chunks.push(chunk);
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    const data = JSON.parse(text);
    if (snapshotValid(data)) return data;
  } catch { /* Invalid UTF-8 or JSON. */ }
  return { status: 400, body: { error: 'Invalid draft snapshot.' } };
}

/** List, restore or append a version in the local CDE dev server's private SQLite file. */
export async function draftBackup(repo: string, req: IncomingMessage, id?: string): Promise<Reply> {
  if (!localRequest(req)) return { status: 403, body: { error: 'Local editor access only.' } };
  const data = req.method === 'POST' ? await readSnapshot(req) : undefined;
  if (data && 'status' in data) return data;
  const cache = join(repo, '.cache');
  const file = join(cache, 'cde-drafts.sqlite');
  const missing = { status: 404, body: { error: 'Draft not found.' } };
  if (!data && !existsSync(file)) return id ? missing : { status: 200, body: [] };
  const { DatabaseSync } = await import('node:sqlite');
  mkdirSync(cache, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS backups (
      id INTEGER PRIMARY KEY, createdAt TEXT NOT NULL, proposals INTEGER NOT NULL,
      drafts INTEGER NOT NULL, snapshot TEXT NOT NULL
    )`);
    if (id) {
      const row = db.prepare('SELECT snapshot FROM backups WHERE id = ?').get(id);
      return row ? { status: 200, body: JSON.parse(String(row.snapshot)) } : missing;
    }
    const list = db.prepare(`SELECT ${META} FROM backups ORDER BY id DESC`);
    if (!data) return { status: 200, body: list.all() };
    const json = JSON.stringify(data);
    db.exec('BEGIN IMMEDIATE');
    const previous = db.prepare('SELECT snapshot FROM backups ORDER BY id DESC LIMIT 1').get();
    if (previous?.snapshot !== json) {
      db.prepare('INSERT INTO backups VALUES (NULL, ?, ?, ?, ?)').run(
        new Date().toISOString(), data.queue.length, Object.keys(data.drafts).length, json,
      );
      db.exec('DELETE FROM backups WHERE id <= (SELECT max(id) - 50 FROM backups)');
    }
    const body = list.get();
    db.exec('COMMIT');
    return { status: 200, body };
  } finally {
    db.close();
  }
}
