import { once } from 'node:events';
import { createServer } from 'node:http';
import { createServer as createVite } from 'vite';
import { expect, it } from 'vitest';

it('serves a read-only index and rejects writes from old editors', async () => {
  const vite = await createVite({
    configFile: 'vite.cde.config.ts',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  const http = createServer(vite.middlewares);
  try {
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const address = http.address();
    if (!address || typeof address === 'string') throw Error('Missing HTTP port');
    const base = 'http://127.0.0.1:' + address.port + '/__cde/';
    const response = await fetch(base + 'index.json');
    expect(response.status).toBe(200);
    const index = await response.json();
    expect(index.writable).toBe(false);
    expect(index).not.toHaveProperty('ownerPubkey');
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const write = await fetch(base + 'change', { method, body: '{}' });
      expect(write.status).toBe(405);
      expect(write.headers.get('allow')).toBe('GET');
    }
  } finally {
    http.close();
    await vite.close();
  }
});
