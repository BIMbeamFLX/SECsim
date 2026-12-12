import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { schnorr } from '@noble/curves/secp256k1.js';
import { bech32 } from '@scure/base';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { textHash } from '../scripts/cde';
import { localOwner, saveUrl, signedSave } from '../scripts/cde-write';

const host = '127.0.0.1:5184';
const origin = 'http://' + host;
const route = '/__cde/change';
const url = origin + route;
const owner = schnorr.keygen();
const key = Buffer.from(owner.publicKey).toString('hex');

function request(headers: IncomingHttpHeaders = {}, socket = {}): IncomingMessage {
  return {
    method: 'POST',
    url: route,
    headers: { host, origin, 'content-type': 'application/json; charset=utf-8', ...headers },
    socket: { localAddress: '127.0.0.1', remoteAddress: '127.0.0.1', localPort: 5184, ...socket },
  } as IncomingMessage;
}

describe('the local CDE save endpoint', () => {
  it('binds the signed URL to the direct loopback socket, host and browser origin', () => {
    expect(saveUrl(request())).toBe(url);
    for (const headers of [
      { host: 'localhost:5184' }, { host: '127.0.0.1:5185' }, { origin: undefined },
      { origin: 'https://example.org' }, { origin: 'null' }, { forwarded: 'for=127.0.0.1' },
      { 'x-forwarded-for': '127.0.0.1' }, { 'x-forwarded-host': host },
      { 'x-forwarded-proto': 'http' }, { 'content-type': 'text/plain' },
    ]) expect(saveUrl(request(headers))).toBeNull();
    expect(saveUrl(request({}, { remoteAddress: '192.0.2.5' }))).toBeNull();
    expect(saveUrl(request({}, { localAddress: '192.0.2.5' }))).toBeNull();
    expect(saveUrl(Object.assign(request(), { method: 'GET' }))).toBeNull();
    expect(saveUrl(Object.assign(request(), { url: route + '?test' }))).toBeNull();
  });
});

/** Produce a fresh, valid owner or visitor HTTP event over the supplied bytes. */
function sign(bytes: Buffer, keys = owner) {
  const pubkey = Buffer.from(keys.publicKey).toString('hex');
  const created_at = Math.floor(Date.now() / 1000);
  const tags = [
    ['u', url], ['method', 'POST'], ['payload', createHash('sha256').update(bytes).digest('hex')],
    ['nonce', randomUUID()],
  ];
  const json = JSON.stringify([0, pubkey, created_at, 27235, tags, '']);
  const digest = createHash('sha256').update(json).digest();
  const id = digest.toString('hex');
  const sig = Buffer.from(schnorr.sign(digest, keys.secretKey)).toString('hex');
  const event = { id, sig, pubkey, created_at, tags, kind: 27235, content: '' };
  const header = 'Nostr ' + Buffer.from(JSON.stringify(event)).toString('base64');
  return { id, header, created_at };
}

describe('signed CDE document saves', () => {
  const file = 'docs/story.md';
  const original = '# Coffee\n';
  const text = '# Café\n';
  const body = Buffer.from(JSON.stringify({ type: 'doc', file, base: textHash(original), text }));
  let repo: string;
  const read = () => readFileSync(join(repo, file), 'utf8');
  const ledger = () => join(repo, '.cache', 'cde-saves.sqlite');

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'cde-write-'));
    mkdirSync(join(repo, 'docs'));
    writeFileSync(join(repo, file), original);
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  function records() {
    const db = new DatabaseSync(ledger(), { readOnly: true });
    try {
      return db.prepare('SELECT id, signer, signed_at, status FROM saves').all();
    } finally {
      db.close();
    }
  }

  it('disables writes for duplicate or multiline owner pins', () => {
    execFileSync('git', ['init', '-q'], { cwd: repo });
    const npub = bech32.encodeFromBytes('npub', owner.publicKey);
    const other = bech32.encodeFromBytes('npub', schnorr.keygen().publicKey);
    const pin = (mode: '--add' | '--replace-all', value: string) =>
      execFileSync('git', ['config', '--local', mode, 'secsim.cdeOwnerNpub', value], { cwd: repo });

    for (const second of [npub, other]) {
      pin('--replace-all', npub);
      pin('--add', second);
      expect(localOwner(repo)).toBeNull();
    }
    for (const value of [npub + '\n', npub + '\n' + other]) {
      pin('--replace-all', value);
      expect(localOwner(repo)).toBeNull();
    }
    pin('--replace-all', npub);
    expect(localOwner(repo)).toBe(key);
  });

  it('applies the pinned owner’s edit once and rejects replay after a restart', async () => {
    execFileSync('git', ['init', '-q'], { cwd: repo });
    expect(localOwner(repo)).toBeNull();
    const npub = bech32.encodeFromBytes('npub', owner.publicKey);
    execFileSync('git', ['config', '--local', 'secsim.cdeOwnerNpub', npub], { cwd: repo });
    const pinned = localOwner(repo);
    expect(pinned).toBe(key);
    const signed = sign(body);
    expect(signedSave(repo, pinned, saveUrl(request())!, signed.header, body))
      .toEqual({ status: 200, body: { ok: true, file } });
    expect(read()).toBe(text);

    // Restoring the base removes any conflict that could otherwise mask a missing replay check.
    writeFileSync(join(repo, file), original);
    vi.resetModules();
    const restarted = await import('../scripts/cde-write');
    expect(restarted.signedSave(repo, pinned, url, signed.header, body)).toMatchObject({
      status: 409, body: { error: expect.stringMatching(/already used/i) },
    });
    expect(read()).toBe(original);
    expect(records()).toEqual([
      { id: signed.id, signer: key, signed_at: signed.created_at, status: 'APPLIED' },
    ]);
  });

  it('leaves the source and ledger untouched on denied or unreadable requests', () => {
    const signed = sign(body);
    const other = sign(body, schnorr.keygen());
    expect(signedSave(repo, null, url, signed.header, body).status).toBe(403);
    expect(signedSave(repo, key, url, undefined, body).status).toBe(403);
    expect(signedSave(repo, key, url, other.header, body).status).toBe(403);
    const changed = Buffer.concat([body, Buffer.from(' ')]);
    expect(signedSave(repo, key, url, signed.header, changed).status).toBe(403);
    for (const bad of [Buffer.from('{'), Buffer.from([255])]) {
      expect(signedSave(repo, key, url, sign(bad).header, bad).status).toBe(400);
    }
    expect(read()).toBe(original);
    expect(existsSync(ledger())).toBe(false);
  });

  it('preserves concurrent edits and records a rejected event as consumed', () => {
    const signed = sign(body);
    const newer = '# Edited elsewhere\n';
    writeFileSync(join(repo, file), newer);
    expect(signedSave(repo, key, url, signed.header, body)).toMatchObject({
      status: 409, body: { error: expect.stringMatching(/changed on disk/i) },
    });
    expect(read()).toBe(newer);
    expect(records()).toEqual([
      { id: signed.id, signer: key, signed_at: signed.created_at, status: 'SKIP' },
    ]);
    writeFileSync(join(repo, file), original);
    expect(signedSave(repo, key, url, signed.header, body).status).toBe(409);
    expect(read()).toBe(original);
    expect(signedSave(repo, key, url, sign(body).header, body).status).toBe(200);
    expect(read()).toBe(text);
  });
});
