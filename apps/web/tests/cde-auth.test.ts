import { createHash, randomUUID } from 'node:crypto';
import { schnorr } from '@noble/curves/secp256k1.js';
import { bech32 } from '@scure/base';
import { describe, expect, it } from 'vitest';
import { ownerKey, verifyAuth } from '../scripts/cde-auth';

const owner = schnorr.keygen();
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const pubkey = hex(owner.publicKey);
const npub = bech32.encodeFromBytes('npub', owner.publicKey);
const now = 1_800_000_000;
const url = 'https://example.org/cde/write?scene=4&line=2';
const body = Buffer.from('{"title":"Café"}\n');
const payload = createHash('sha256').update(body).digest('hex');
const tags = [['u', url], ['method', 'POST'], ['payload', payload]];

type Changes = { kind?: number; created_at?: number; tags?: unknown; content?: string };

/** Sign even the intentionally malformed cases with fresh in-memory test keys. */
function sign(changes: Changes = {}, keys = owner) {
  const event = {
    pubkey: hex(keys.publicKey), created_at: now, kind: 27235, tags, content: '', ...changes,
  };
  const json = JSON.stringify([
    0, event.pubkey, event.created_at, event.kind, event.tags, event.content,
  ]);
  const digest = createHash('sha256').update(json).digest();
  return { ...event, id: hex(digest), sig: hex(schnorr.sign(digest, keys.secretKey)) };
}

const header = (json: string) => 'Nostr ' + Buffer.from(json).toString('base64');
const encode = (event: unknown) => header(JSON.stringify(event));
const check = (event: unknown) => verifyAuth(encode(event), url, body, pubkey, now);

describe('CDE owner configuration', () => {
  it('accepts one checksummed npub for a valid x-only point', () => {
    expect(ownerKey(npub)).toBe(pubkey);
    const corrupt = npub.slice(0, -1) + (npub.endsWith('q') ? 'p' : 'q');
    for (const value of [
      undefined, '', pubkey, corrupt, npub + ',' + npub, npub + ' ', npub.toUpperCase(),
      bech32.encodeFromBytes('nsec', owner.secretKey),
      bech32.encodeFromBytes('npub', new Uint8Array(31)),
      bech32.encodeFromBytes('npub', new Uint8Array(32).fill(255)),
    ]) expect(ownerKey(value)).toBeNull();
  });
});

describe('owner-only NIP-98 POST', () => {
  it('returns only the verified identity and signed timestamp, including both time limits', () => {
    for (const created_at of [now - 60, now, now + 60]) {
      const event = sign({ created_at });
      expect(check(event)).toEqual({ id: event.id, pubkey, created_at });
    }
    const nonce = ['nonce', randomUUID()];
    const event = sign({ tags: [nonce, ...tags.slice().reverse()] });
    const auth = header(JSON.stringify(event, null, 2));
    expect(verifyAuth(auth, url, new Uint8Array(body), ownerKey(npub), now)?.id).toBe(event.id);
    const fresh = sign({ created_at: Math.floor(Date.now() / 1000) });
    expect(verifyAuth(encode(fresh), url, body, pubkey)?.id).toBe(fresh.id);
  });

  it('requires the configured signer, the matching event id and a valid signature', () => {
    const event = sign();
    expect(verifyAuth(encode(event), url, body, null, now)).toBeNull();
    expect(check(sign({}, schnorr.keygen()))).toBeNull();
    expect(check({ ...event, id: '0'.repeat(64) })).toBeNull();
    expect(check({ ...event, sig: sign({ created_at: now + 1 }).sig })).toBeNull();
    expect(check({ ...event, sig: event.sig + '00' })).toBeNull();
    expect(check({ ...event, verified: true })).toBeNull();
  });

  it('binds the full URL and raw bytes, even for an empty POST', () => {
    const auth = encode(sign());
    expect(verifyAuth(auth, url.split('?')[0], body, pubkey, now)).toBeNull();
    expect(verifyAuth(auth, url, body.subarray(0, -1), pubkey, now)).toBeNull();
    const empty = createHash('sha256').digest('hex');
    const event = sign({ tags: [tags[0], tags[1], ['payload', empty]] });
    expect(verifyAuth(encode(event), url, Buffer.alloc(0), pubkey, now)?.id).toBe(event.id);
    const relative = sign({ tags: [['u', '/write'], tags[1], tags[2]] });
    expect(verifyAuth(encode(relative), '/write', body, pubkey, now)).toBeNull();
  });

  it('rejects wrong, stale or ambiguous signed events', () => {
    for (const change of [
      { kind: 1 }, { content: 'x' }, { created_at: now + .5 },
      { created_at: now - 61 }, { created_at: now + 61 },
    ]) expect(check(sign(change))).toBeNull();

    for (const tag of tags) {
      expect(check(sign({ tags: [...tags, tag] }))).toBeNull();
      expect(check(sign({ tags: tags.filter((other) => other !== tag) }))).toBeNull();
    }
    for (const invalid of [
      null, {}, [tags[0], ['method', 'GET'], tags[2]], [tags[0], ['method', 'post'], tags[2]],
      [tags[0], tags[1], ['payload', payload.toUpperCase()]],
      [tags[0], tags[1], ['payload', payload, 'extra']],
      ...[['nonce'], ['nonce', ''], ['nonce', 1], ['p', pubkey], 'nonce', null]
        .map((extra) => [...tags, extra]),
    ]) expect(check(sign({ tags: invalid }))).toBeNull();
  });

  it('fails closed on bad credentials, duplicate JSON fields and malformed UTF-8', () => {
    const event = sign();
    const json = JSON.stringify(event);
    const auth = header(json);
    for (const bad of [
      undefined, '', 'Nostr ', 'Bearer ' + auth.slice(6), auth + '!', auth + '\n',
      header('{'), header('null'), 'Nostr /w==', header('{"kind":1,' + json.slice(1)),
    ]) expect(verifyAuth(bad, url, body, pubkey, now)).toBeNull();
  });
});
