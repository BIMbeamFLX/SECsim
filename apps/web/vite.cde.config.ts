/**
 * Vite config of the development CDE (docs/CDE.md): `pnpm cde` serves cde.html on port 5190
 * and applies changes to the working tree; `pnpm cde:build` writes a read-only copy to
 * dist/cde/ next to the game build. CDE_PUBLIC points at another asset folder (e.g. the main
 * checkout's public/ from a worktree without the git-ignored assets).
 */
import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import {
  applyChange, buildIndex, defaultOptions, isLoreFile, type CdeIndex, type Change,
} from './scripts/cde';
import { rapierWasmFile } from './scripts/rapier-wasm';

/** Marker of every CDE endpoint in a URL path. */
const API = '/__cde/';
/** How long the dev server reuses an index, milliseconds. */
const CACHE_MS = 2000;
/** A file the CDE wrote within this time triggers no page reload, milliseconds. */
const QUIET_MS = 5000;

/** Is `path` a safe repo-relative path (no '..', not absolute, forward slashes)? */
function safePath(path: string): boolean {
  return path.length > 0 && !path.split('/').includes('..') && !/^[\\/]|^[A-Za-z]:|\\/.test(path);
}

/** Send a JSON body with a status. */
function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/** The whole request body as text. */
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((done, fail) => {
    let text = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => (text += chunk));
    req.on('end', () => done(text));
    req.on('error', fail);
  });
}

/** Dev endpoints and build output of the CDE: index.json, file/<path>, change. */
function cdePlugin(): Plugin {
  let repo = '';
  let publicDir = '';
  let cache: { at: number; index: CdeIndex } | null = null;
  /** Files the CDE wrote, by absolute path with forward slashes, and when. */
  const written = new Map<string, number>();

  const index = (writable: boolean): CdeIndex =>
    buildIndex({ ...defaultOptions(), repo, publicDir, writable });

  const cachedIndex = (): CdeIndex => {
    if (!cache || Date.now() - cache.at > CACHE_MS) cache = { at: Date.now(), index: index(true) };
    return cache.index;
  };

  return {
    name: 'secsim-cde',
    enforce: 'post',
    configResolved(config) {
      repo = resolve(config.root, '../..');
      publicDir = config.publicDir || resolve(config.root, 'public');
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url ?? '/', 'http://cde').pathname;
        const at = pathname.indexOf(API);
        if (at < 0) return next();
        let rest: string;
        try {
          rest = decodeURIComponent(pathname.slice(at + API.length));
        } catch {
          return sendJson(res, 400, { error: 'Bad URL' });
        }
        void (async () => {
          try {
            if (req.method === 'GET' && rest === 'index.json') {
              return sendJson(res, 200, cachedIndex());
            }
            if (req.method === 'GET' && rest.startsWith('file/')) {
              const file = rest.slice('file/'.length);
              const listed = cachedIndex().docs.some((d) => d.path === file) || isLoreFile(file);
              const full = join(repo, file);
              if (!safePath(file) || !listed || !existsSync(full)) {
                return sendJson(res, 404, { error: `Not served: ${file}` });
              }
              res.setHeader('Content-Type', 'text/plain; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store');
              return res.end(readFileSync(full, 'utf8'));
            }
            if (req.method === 'POST' && rest === 'change') {
              let change: Change;
              try {
                change = JSON.parse(await readBody(req)) as Change;
              } catch {
                return sendJson(res, 400, { error: 'Body is not JSON' });
              }
              try {
                const file = applyChange(repo, change);
                written.set(resolve(repo, file).replace(/\\/g, '/'), Date.now());
                cache = null;
                return sendJson(res, 200, { ok: true, file });
              } catch (error) {
                return sendJson(res, 409, { error: (error as Error).message });
              }
            }
            return sendJson(res, 404, { error: `Unknown endpoint: ${req.method} ${rest}` });
          } catch (error) {
            return sendJson(res, 500, { error: (error as Error).message });
          }
        })();
      });
    },
    handleHotUpdate({ file }) {
      // The page reloads its index and game data itself (sources.ts); a reload would lose state.
      const at = written.get(file.replace(/\\/g, '/'));
      if (at !== undefined && Date.now() - at < QUIET_MS) return [];
    },
    generateBundle(_options, bundle) {
      const page = bundle['cde.html'];
      if (page && page.type === 'asset') {
        delete bundle['cde.html'];
        this.emitFile({ type: 'asset', fileName: 'index.html', source: page.source });
      }
      const built = index(false);
      this.emitFile({ type: 'asset', fileName: '__cde/index.json', source: JSON.stringify(built) });
      for (const doc of built.docs) {
        this.emitFile({
          type: 'asset',
          fileName: `__cde/file/${doc.path}`,
          source: readFileSync(join(repo, doc.path), 'utf8'),
        });
      }
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: process.env.CDE_PUBLIC ?? 'public',
  plugins: [rapierWasmFile(), cdePlugin()],
  server: { port: 5190, strictPort: false },
  build: {
    outDir: 'dist/cde',
    emptyOutDir: true,
    copyPublicDir: false,
    target: 'es2022',
    rollupOptions: { input: 'cde.html' },
  },
});
