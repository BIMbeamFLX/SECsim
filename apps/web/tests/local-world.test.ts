import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureUrl, localWorld } from '../scripts/local-world';

describe('local development world', () => {
  it('keeps explicit options, duplicate flags and the requested entry page', () => {
    const url = fixtureUrl('/index.html?theme=stream&intro=1&flag=a&flag=b');
    expect(url).toBe('/index.html?theme=stream&intro=1&flag=a&flag=b&world=fixture');
    for (const path of ['/?world=fixture', '/?world=main', '/cde.html', '/__cde/index.json']) {
      expect(fixtureUrl(path)).toBeNull();
    }
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['fresh checkout', false, '', 302],
    ['installed island', true, '', 200],
    ['external asset server', false, 'http://127.0.0.1:8080/', 200],
  ] as const)('selects the right world for a %s', async (_, installed, assetBase, status) => {
    vi.stubEnv('VITE_ASSET_BASE', assetBase);
    const root = mkdtempSync(join(tmpdir(), 'SECsim dev '));
    writeFileSync(join(root, 'index.html'), '<title>SECsim</title>');
    for (const dir of installed ? ['world-fixture', 'world'] : ['world-fixture']) {
      mkdirSync(join(root, 'public', dir), { recursive: true });
      writeFileSync(join(root, 'public', dir, 'meta.json'), '{}');
    }
    const server = await createServer({
      root, configFile: false, plugins: [localWorld()], logLevel: 'silent',
      server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true },
    });
    try {
      await server.listen();
      const address = server.httpServer?.address();
      if (!address || typeof address === 'string') throw Error('Expected a local HTTP server');
      const origin = `http://127.0.0.1:${address.port}`;
      const response = await fetch(origin, { redirect: 'manual' });
      expect(response.status).toBe(status);
      if (status === 302) {
        expect(response.headers.get('location')).toBe('/?world=fixture&theme=local&intro=0');
        expect((await fetch(origin)).status).toBe(200);
      }
    } finally {
      await server.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
});
