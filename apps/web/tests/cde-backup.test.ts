import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer as createVite } from 'vite';
import { beforeEach, expect, it } from 'vitest';
import { draftBackup } from '../scripts/cde-backup';

let repo: string;
let origin: string;
let url: string;
const headers = { 'X-SECsim-Draft': '1' };
const snapshot = {
  version: 1,
  queue: [{ type: 'doc', file: 'README.md', base: 'first', text: 'Proposed' }],
  drafts: { dialogue: { text: 'Olá!' }, note: { text: 'Unsaved' } },
};

beforeEach(async () => {
  repo = mkdtempSync(join(tmpdir(), 'cde-backup-'));
  const root = join(repo, 'apps/web');
  mkdirSync(root, { recursive: true });
  const vite = await createVite({
    root, configFile: resolve('vite.cde.config.ts'),
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  const http = createServer(vite.middlewares);
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const address = http.address();
  if (!address || typeof address === 'string') throw Error('Missing HTTP port');
  origin = 'http://127.0.0.1:' + address.port;
  url = origin + '/__cde/backups';
  return async () => {
    http.close();
    await vite.close();
    rmSync(repo, { recursive: true, force: true });
  };
});

function post(body: unknown) {
  return fetch(url, {
    method: 'POST', headers: { ...headers, origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

it('persists complete local drafts without applying proposals or duplicating a save', async () => {
  const file = join(repo, 'README.md');
  writeFileSync(file, 'Published');
  expect(await (await fetch(url, { headers })).json()).toEqual([]);
  const saved = await (await post(snapshot)).json();
  expect(saved).toEqual({ id: 1, createdAt: expect.any(String), proposals: 1, drafts: 2 });
  expect(new Date(saved.createdAt).toISOString()).toBe(saved.createdAt);
  expect(await (await post(snapshot)).json()).toEqual(saved);
  expect(await (await fetch(url, { headers })).json()).toEqual([saved]);
  const restored = await fetch(url + '/1', { headers });
  expect(restored.headers.get('cache-control')).toBe('no-store');
  expect(await restored.json()).toEqual(snapshot);
  expect(existsSync(join(repo, '.cache/cde-drafts.sqlite'))).toBe(true);
  expect(readFileSync(file, 'utf8')).toBe('Published');
});

it('retains the latest 50 revisions, including deliberate reversions', async () => {
  for (let i = 1; i <= 51; ++i) {
    const saved = await post({ version: 1, queue: [], drafts: { phase: { index: i % 2 } } });
    expect((await saved.json()).id).toBe(i);
  }
  const rows = await (await fetch(url, { headers })).json();
  expect(rows).toHaveLength(50);
  expect(rows[0].id).toBe(51);
  expect(rows.at(-1).id).toBe(2);
  expect((await fetch(url + '/1', { headers })).status).toBe(404);
});

it('rejects unsupported drafts, target paths and oversized UTF-8 input before storage', async () => {
  for (const data of [
    null, { ...snapshot, version: 2 }, { ...snapshot, queue: [{ type: 'doc' }] },
    { ...snapshot, drafts: [] }, { ...snapshot, drafts: { note: null } },
    { ...snapshot, path: 'README.md' },
  ]) expect((await post(data)).status).toBe(400);
  expect((await post({ ...snapshot, drafts: { text: 'é'.repeat(1600000) } })).status).toBe(413);
  expect(existsSync(join(repo, '.cache/cde-drafts.sqlite'))).toBe(false);
});

it('requires the editor header and same origin and offers no edit or delete route', async () => {
  const other = { ...headers, origin: 'http://localhost:8000' };
  expect((await fetch(url)).status).toBe(403);
  expect((await fetch(url + '/1', { headers: other })).status).toBe(403);
  for (const h of [headers, { origin }, other]) {
    expect((await fetch(url, { method: 'POST', headers: h })).status).toBe(403);
  }
  for (const [path, method] of [
    ['', 'DELETE'], ['', 'OPTIONS'], ['/1', 'POST'], ['/file', 'POST'], ['/1', 'PATCH'],
  ]) expect((await fetch(url + path, { method, headers })).status).toBe(405);
  expect(existsSync(join(repo, '.cache/cde-drafts.sqlite'))).toBe(false);
});

it('checks the actual peer, port and protocol even when Host matches Origin', async () => {
  const read = (host: string, remoteAddress = '::1', scheme = 'https') => draftBackup(repo, {
    method: 'GET',
    headers: { host, origin: scheme + '://' + host, 'x-secsim-draft': '1' },
    socket: { remoteAddress, localPort: 5190, encrypted: true },
  } as unknown as IncomingMessage);
  expect((await read('localhost:5190')).status).toBe(200);
  expect((await read('localhost:5190', '192.0.2.1')).status).toBe(403);
  expect((await read('localhost:5190', '::1', 'http')).status).toBe(403);
  expect((await read('example.test:5190')).status).toBe(403);
  expect((await read('localhost:5400')).status).toBe(403);
});
