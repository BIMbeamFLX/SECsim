import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ownerKey, verifyAuth } from './cde-auth';
import { applyChange, type Change } from './cde';

/** Only one valid owner pin in this clone permits writes. */
export function localOwner(repo: string): string | null {
  try {
    const args = ['config', '--local', '--get-all', '--null', 'secsim.cdeOwnerNpub'];
    const values = execFileSync('git', args, {
      cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).split('\0');
    // Git terminates each value with NUL. Never select the last of several pins.
    if (values.length !== 2 || values[1] !== '' || /[\r\n]/.test(values[0])) return null;
    return ownerKey(values[0]);
  } catch {
    return null;
  }
}

/** Only the fixed loopback endpoint is writable. Never infer the signing URL from a proxy. */
export function saveUrl(req: IncomingMessage): string | null {
  const { headers, socket } = req;
  const host = '127.0.0.1:' + socket.localPort;
  if (socket.remoteAddress !== '127.0.0.1' || socket.localAddress !== '127.0.0.1' ||
      headers.host !== host || headers.origin !== 'http://' + host ||
      req.method !== 'POST' || req.url !== '/__cde/change' ||
      Object.keys(headers).some(k => k === 'forwarded' || k.startsWith('x-forwarded-')) ||
      headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return null;
  }
  return 'http://' + host + req.url;
}

type Result = { status: number; body: { error: string } | { ok: true; file: string } };

/** Reserve the signed event before applying its exact bytes, including across server restarts. */
export function signedSave(
  repo: string, owner: string | null, url: string, authorization: string | undefined, bytes: Buffer,
): Result {
  const event = verifyAuth(authorization, url, bytes, owner);
  if (!event) return { status: 403, body: { error: 'A fresh owner signature is required.' } };
  let change: Change;
  try {
    change = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { status: 400, body: { error: 'Expected a UTF-8 JSON change.' } };
  }
  const cache = join(repo, '.cache');
  mkdirSync(cache, { recursive: true });
  const db = new DatabaseSync(join(cache, 'cde-saves.sqlite'));
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS saves (
      id TEXT PRIMARY KEY, signer TEXT NOT NULL, signed_at INTEGER NOT NULL,
      status TEXT NOT NULL, reason TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    ) STRICT`);
    const reserve = db.prepare(`INSERT INTO saves (id, signer, signed_at, status, reason)
      VALUES (?, ?, ?, 'PENDING', 'Owner signature verified') ON CONFLICT(id) DO NOTHING`);
    if (!reserve.run(event.id, event.pubkey, event.created_at).changes) {
      return { status: 409, body: { error: 'Signature already used. Reload before retrying.' } };
    }
    const finish = db.prepare(`UPDATE saves SET status=?, reason=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?`);
    let file: string;
    try {
      file = applyChange(repo, change);
    } catch (error) {
      finish.run('SKIP', 'Change rejected by editor', event.id);
      return { status: 409, body: { error: (error as Error).message } };
    }
    finish.run('APPLIED', file, event.id);
    return { status: 200, body: { ok: true, file } };
  } finally {
    db.close();
  }
}
