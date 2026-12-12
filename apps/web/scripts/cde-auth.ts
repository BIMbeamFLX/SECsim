/** Owner-signed NIP-98 writes for the self-hosted editor. The server records used event IDs. */
import { createHash } from 'node:crypto';
import { schnorr } from '@noble/curves/secp256k1.js';
import { bech32 } from '@scure/base';

const PUBKEY = /^[0-9a-f]{64}$/;
const TAGS = new Set(['u', 'method', 'payload', 'nonce']);

/** Decode one canonical public npub. Missing or invalid configuration disables writes. */
export function ownerKey(npub: string | undefined): string | null {
  if (typeof npub !== 'string' || npub.length !== 63 || !npub.startsWith('npub1')) return null;
  try {
    const { prefix, bytes } = bech32.decodeToBytes(npub);
    if (prefix !== 'npub' || bytes.length !== 32) return null;
    const hex = Buffer.from(bytes).toString('hex');
    schnorr.Point.fromHex('02' + hex).assertValidity();
    return hex;
  } catch {
    return null;
  }
}

/** Verify the owner, exact external URL and raw POST bytes before any JSON body parsing. */
export function verifyAuth(
  header: string | undefined,
  absoluteURL: string,
  body: Uint8Array,
  ownerHex: string | null,
  nowSeconds = Math.floor(Date.now() / 1000),
): { id: string; pubkey: string; created_at: number } | null {
  if (typeof ownerHex !== 'string' || !PUBKEY.test(ownerHex)) return null;
  if (typeof header !== 'string' || !header.startsWith('Nostr ')) return null;
  if (!(body instanceof Uint8Array) || !Number.isFinite(nowSeconds)) return null;
  try {
    if (!/^https?:\/\/[^\s#]+$/.test(absoluteURL)) return null;
    const url = new URL(absoluteURL);
    if (url.username || url.password) return null;

    const token = header.slice(6);
    const bytes = Buffer.from(token, 'base64');
    if (bytes.toString('base64') !== token) return null;
    const json = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    const event = JSON.parse(json) as Record<string, unknown>;
    // Only seven top-level fields, no nested objects. Count separators outside strings
    // as well, since JSON.parse silently collapses duplicate field names.
    const fields = json.replace(/"(?:[^"\\]|\\.)*"/g, '').match(/:/g);
    if (fields?.length !== 7 || Object.keys(event).length !== 7) return null;
    const { id, pubkey, created_at, kind, content, tags, sig } = event;
    if (kind !== 27235 || content !== '' || pubkey !== ownerHex) return null;
    if (typeof created_at !== 'number' || !Number.isSafeInteger(created_at)) return null;
    if (Math.abs(created_at - nowSeconds) > 60) return null;
    if (typeof sig !== 'string' || !/^[0-9a-f]{128}$/.test(sig)) return null;
    if (!Array.isArray(tags) || tags.length < 3 || tags.length > 4) return null;

    const values = new Map<string, string>();
    for (const tag of tags) {
      if (!Array.isArray(tag) || tag.length !== 2) return null;
      const [key, value] = tag;
      if (!TAGS.has(key) || values.has(key) || typeof value !== 'string' || !value.trim()) {
        return null;
      }
      values.set(key, value);
    }
    if (values.get('method') !== 'POST' || values.get('u') !== absoluteURL) return null;
    if (values.get('payload') !== createHash('sha256').update(body).digest('hex')) return null;

    // NIP-01 signs a SHA-256 digest of this exact array, including the original tag order.
    const serialized = JSON.stringify([0, pubkey, created_at, kind, tags, content]);
    const digest = createHash('sha256').update(serialized).digest();
    if (typeof id !== 'string' || digest.toString('hex') !== id) return null;
    if (!schnorr.verify(Buffer.from(sig, 'hex'), digest, Buffer.from(pubkey, 'hex'))) return null;
    return { id, pubkey, created_at };
  } catch {
    return null;
  }
}
