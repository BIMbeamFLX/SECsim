import { createHash } from 'node:crypto';
import { schnorr } from '@noble/curves/secp256k1.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyAuth } from '../scripts/cde-auth';

const key = schnorr.keygen();
const owner = Buffer.from(key.publicKey).toString('hex');
const other = 'b'.repeat(64);
const origin = 'https://editor.invalid';
const url = origin + '/internal/__cde/change';
const change = { type: 'doc', file: 'docs/X.md', base: 'abc', text: 'Café · ☕\n' } as const;

/** Stand in for the extension, using an ephemeral key only in this test. */
function sign(event: { created_at: number; kind: number; tags: string[][]; content: string }) {
  const raw = JSON.stringify([0, owner, event.created_at, event.kind, event.tags, event.content]);
  const hash = createHash('sha256').update(raw).digest();
  const sig = Buffer.from(schnorr.sign(hash, key.secretKey)).toString('hex');
  return { ...event, pubkey: owner, id: hash.toString('hex'), sig };
}

async function setup() {
  const signer = {
    getPublicKey: vi.fn(async () => owner),
    signEvent: vi.fn(async (event: Parameters<typeof sign>[0]) => sign(event)),
  };
  const server = { ownerPubkey: owner as string | undefined, writable: false, lore: [] };
  const fetch = vi.fn(async (_url: string, init: RequestInit) =>
    Response.json(init.method === 'POST' ? { ok: true } : server));
  vi.stubGlobal('window', { nostr: signer });
  vi.stubGlobal('location', { origin });
  vi.stubGlobal('document', { baseURI: origin + '/internal/index.html#/lore' });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
  vi.stubGlobal('fetch', fetch);
  const api = await import('../src/cde/api');
  const posts = () => fetch.mock.calls.filter(([, init]) => init.method === 'POST');
  return { api, signer, server, fetch, posts };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('CDE owner access', () => {
  it('ignores a legacy writable flag without prompting for a signer', async () => {
    const { api, signer, server, posts } = await setup();
    server.ownerPubkey = undefined;
    server.writable = true;
    await api.loadIndex();
    expect(api.getIndex().writable).toBe(false);
    await expect(api.connectOwner()).rejects.toThrow(/proposals only/);
    await api.submit(change);
    expect(api.pending()).toEqual([change]);
    expect(signer.getPublicKey).not.toHaveBeenCalled();
    expect(posts()).toHaveLength(0);
  });

  it('keeps proposals until the editor exports and clears them', async () => {
    const { api, signer } = await setup();
    await api.loadIndex();
    await api.submit(change);
    await expect(api.connectOwner()).rejects.toThrow(/Export.*clear/);
    expect(signer.getPublicKey).not.toHaveBeenCalled();
    expect(api.pending()).toEqual([change]);
    expect(await api.fileText(change.file)).toBe(change.text);
  });

  it('checks the extension and the fresh workspace before enabling saves', async () => {
    const { api, signer, server } = await setup();
    await api.loadIndex();
    signer.getPublicKey.mockResolvedValueOnce(other);
    await expect(api.connectOwner()).rejects.toThrow(/owner account/);
    server.ownerPubkey = other;
    await expect(api.connectOwner()).rejects.toThrow(/workspace changed/);
    expect(api.getIndex().writable).toBe(false);
  });

  it('binds each save to its exact UTF-8 body, URL and a fresh NIP-98 nonce', async () => {
    const { api, signer, fetch, posts } = await setup();
    await api.loadIndex();
    expect(signer.getPublicKey).not.toHaveBeenCalled();
    await api.connectOwner();
    expect(fetch).toHaveBeenCalledTimes(2);
    const before = Math.floor(Date.now() / 1000);
    await api.submit(change);
    await api.submit(change);
    expect(signer.getPublicKey).toHaveBeenCalledTimes(3);
    expect(posts()).toHaveLength(2);
    const nonces = new Set<string>();
    for (const [endpoint, init] of posts()) {
      const body = JSON.stringify(change);
      expect(endpoint).toBe(url);
      expect(init).toMatchObject({ method: 'POST', mode: 'same-origin', redirect: 'error', body });
      const header = new Headers(init.headers).get('Authorization')!;
      expect(header).toMatch(/^Nostr /);
      const event = JSON.parse(Buffer.from(header.slice(6), 'base64').toString('utf8'));
      expect(verifyAuth(header, url, Buffer.from(body), owner)?.id).toBe(event.id);
      expect(event).toMatchObject({ kind: 27235, content: '', pubkey: owner });
      expect(event.created_at).toBeGreaterThanOrEqual(before);
      expect(event.created_at).toBeLessThanOrEqual(Math.floor(Date.now() / 1000));
      expect(event.tags).toEqual([
        ['u', url], ['method', 'POST'],
        ['payload', createHash('sha256').update(body).digest('hex')],
        ['nonce', expect.stringMatching(/^[0-9a-f-]{36}$/)],
      ]);
      nonces.add(event.tags[3][1]);
    }
    expect(nonces.size).toBe(2);
    expect(localStorage.setItem).not.toHaveBeenCalled();
    expect(api.getIndex().writable).toBe(true);
    api.disconnectOwner();
    await api.loadIndex();
    await api.submit(change);
    expect(posts()).toHaveLength(2);
    expect(api.pending()).toEqual([change]);
  });

  it('refuses account switches and never silently queues a failed save', async () => {
    const { api, signer, posts } = await setup();
    await api.loadIndex();
    await api.connectOwner();
    signer.getPublicKey.mockResolvedValueOnce(other);
    await expect(api.submit(change)).rejects.toThrow(/owner account/);
    expect(api.getIndex().writable).toBe(false);
    expect(signer.signEvent).not.toHaveBeenCalled();
    expect(posts()).toHaveLength(0);
    expect(api.pending()).toEqual([]);
  });

  it('does not send after cancellation or disconnect during a signature', async () => {
    const { api, signer, posts } = await setup();
    await api.loadIndex();
    await api.connectOwner();
    signer.signEvent.mockRejectedValueOnce(new Error('extension detail'));
    await expect(api.submit(change)).rejects.toThrow(/Signing was cancelled/);
    signer.signEvent.mockImplementationOnce(async (event) => {
      api.disconnectOwner();
      return sign(event);
    });
    await expect(api.submit(change)).rejects.toThrow(/workspace changed/);
    expect(posts()).toHaveLength(0);
  });

  it('rejects changes to the event or a different key returned by the signer', async () => {
    const { api, signer, posts } = await setup();
    await api.loadIndex();
    await api.connectOwner();
    signer.signEvent.mockImplementationOnce(async (event) => sign({ ...event, tags: [] }));
    await expect(api.submit(change)).rejects.toThrow(/invalid request/);
    signer.signEvent.mockImplementationOnce(async (event) => ({ ...sign(event), pubkey: other }));
    await expect(api.submit(change)).rejects.toThrow(/account changed/);
    expect(api.getIndex().writable).toBe(false);
    expect(posts()).toHaveLength(0);
  });

  it('retries an unchanged edit on Ctrl+Enter after cancellation, never on blur', async () => {
    const { api, signer, posts } = await setup();
    class Element extends EventTarget {
      children: Element[] = [];
      value = '';
      textContent = '';
      readOnly = false;
      setAttribute(): void {}
      focus(): void {}
      setSelectionRange(): void {}
      replaceChildren(...children: Element[]): void { this.children = children; }
    }
    vi.stubGlobal('document', { baseURI: origin + '/', createElement: () => new Element() });
    const { editable } = await import('../src/cde/widgets');
    await api.loadIndex();
    await api.connectOwner();
    signer.signEvent.mockRejectedValueOnce(new Error('cancelled'));
    const widget = editable('src/lore.ts', { text: 'Old', ctx: '', line: 1, start: 0, end: 5 });
    widget.children[0].dispatchEvent(new Event('click'));
    const area = widget.children[0] as HTMLTextAreaElement;
    const retry = () => area.dispatchEvent(
      Object.assign(new Event('keydown'), { key: 'Enter', ctrlKey: true }),
    );
    area.value = 'Revised';
    retry();
    await vi.waitFor(() => expect(widget.children[1].textContent).toMatch(/cancelled/));
    area.dispatchEvent(new Event('blur'));
    expect(area.readOnly).toBe(false);
    expect(signer.getPublicKey).toHaveBeenCalledTimes(2);
    expect(posts()).toHaveLength(0);
    retry();
    await vi.waitFor(() => expect(widget.children[0].textContent).toBe('Revised'));
    expect(signer.signEvent).toHaveBeenCalledTimes(2);
    expect(posts()).toHaveLength(1);
  });

  it('rejects a foreign document base before asking for a signature', async () => {
    const { api, signer, posts } = await setup();
    await api.loadIndex();
    await api.connectOwner();
    vi.stubGlobal('document', { baseURI: 'https://other.invalid/' });
    await expect(api.submit(change)).rejects.toThrow(/origin/);
    expect(signer.signEvent).not.toHaveBeenCalled();
    expect(posts()).toHaveLength(0);
  });
});
