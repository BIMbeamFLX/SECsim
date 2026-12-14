import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** Use the bundled world on fresh checkouts. Keep explicit game options and other routes intact. */
export function fixtureUrl(request: string): string | null {
  const path = request.split('?', 1)[0];
  if (path !== '/' && path !== '/index.html') return null;
  const params = new URL(request, 'http://localhost').searchParams;
  if (params.has('world')) return null;
  params.set('world', 'fixture');
  if (!params.has('theme')) params.set('theme', 'local');
  if (!params.has('intro')) params.set('intro', '0');
  return `${path}?${params}`;
}

/** Only the Vite development servers choose a default world. Production builds stay unchanged. */
export function localWorld(): Plugin {
  return {
    name: 'secsim-local-world',
    apply: 'serve',
    configureServer({ config, middlewares }) {
      const { publicDir, env } = config;
      if (!publicDir || env.VITE_ASSET_BASE?.trim() ||
          existsSync(join(publicDir, 'world/meta.json')) ||
          !existsSync(join(publicDir, 'world-fixture/meta.json'))) return;
      config.logger.info('SECsim is using the bundled test world. See docs/DEVELOPMENT.md for Funchal.');
      middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const location = fixtureUrl(req.url ?? '');
        if (!location) return next();
        res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
        res.end();
      });
    },
  };
}
