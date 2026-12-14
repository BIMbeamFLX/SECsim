/**
 * Read-only project data for both editors. Only the local dev server stores draft snapshots.
 */
import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import {
  buildIndex, defaultOptions, isLoreFile, normalizePath, repoFile, storyOf,
  storyServer, type CdeIndex,
} from './scripts/cde';
import { draftBackup } from './scripts/cde-backup';
import { rapierWasmFile } from './scripts/rapier-wasm';
import { localWorld } from './scripts/local-world';

/** Marker of every CDE endpoint in a URL path. */
const API = '/__cde/';
/** How long the dev server reuses an index, milliseconds. */
const CACHE_MS = 2000;
const MEDIA_TYPES: Record<string, string> = {
  ogg: 'audio/ogg', opus: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4',
  webm: 'video/webm', mp4: 'video/mp4', mov: 'video/quicktime',
};

/** Content type of a media file by its extension. */
function mediaType(path: string): string {
  return MEDIA_TYPES[path.slice(path.lastIndexOf('.') + 1).toLowerCase()]
    ?? 'application/octet-stream';
}

/** Send a JSON body with a status. */
function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function cdePlugin(): Plugin {
  let repo = '';
  let publicDir = '';
  let cache: { at: number; index: CdeIndex } | null = null;
  /** Absolute path of a repo media file (media.other, not public) of the index, else null. */
  const repoMedia = (built: CdeIndex, asked: string): string | null => {
    const file = normalizePath(asked);
    const listed = file !== null && file === asked
      && built.media.other.some((m) => m.where !== 'public' && m.path === file);
    return listed ? repoFile(repo, file) : null;
  };

  const index = (): CdeIndex =>
    buildIndex({ ...defaultOptions(), repo, publicDir });

  const cachedIndex = (): CdeIndex => {
    if (!cache || Date.now() - cache.at > CACHE_MS) cache = { at: Date.now(), index: index() };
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
        const backup = /^\/__cde\/backups(?:\/([1-9]\d*))?$/.exec(pathname);
        if (backup && (req.method === 'GET' || (!backup[1] && req.method === 'POST'))) {
          return void draftBackup(repo, req, backup[1]).then(
            ({ status, body }) => sendJson(res, status, body),
            () => sendJson(res, 500, { error: 'Local draft storage is unavailable.' }),
          );
        }
        if (req.method !== 'GET') {
          res.setHeader('Allow', 'GET');
          return sendJson(res, 405, { error: 'Read-only. Export a proposal for a GitHub PR.' });
        }
        let rest: string;
        try {
          rest = decodeURIComponent(pathname.slice(at + API.length));
        } catch {
          return sendJson(res, 400, { error: 'Bad URL' });
        }
        void (async () => {
          try {
            if (rest === 'index.json') {
              return sendJson(res, 200, cachedIndex());
            }
            if (rest === 'story.json') {
              return sendJson(res, 200, await storyOf(cachedIndex(), server));
            }
            if (rest.startsWith('file/')) {
              const asked = rest.slice('file/'.length);
              const file = normalizePath(asked);
              const listed = file !== null && file === asked
                && (cachedIndex().docs.some((d) => d.path === file) || isLoreFile(file));
              const full = listed ? repoFile(repo, file) : null;
              if (!full) return sendJson(res, 404, { error: `Not served: ${asked}` });
              res.setHeader('Content-Type', 'text/plain; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store');
              return res.end(readFileSync(full, 'utf8'));
            }
            if (rest.startsWith('media/')) {
              const asked = rest.slice('media/'.length);
              const full = repoMedia(cachedIndex(), asked);
              if (!full) return sendJson(res, 404, { error: `Not served: ${asked}` });
              res.setHeader('Content-Type', mediaType(asked));
              res.setHeader('Cache-Control', 'no-store');
              return res.end(readFileSync(full));
            }
            return sendJson(res, 404, { error: `Unknown endpoint: ${req.method} ${rest}` });
          } catch (error) {
            return sendJson(res, 500, { error: (error as Error).message });
          }
        })();
      });
    },
    async generateBundle(_options, bundle) {
      const page = bundle['cde.html'];
      if (page && page.type === 'asset') {
        delete bundle['cde.html'];
        this.emitFile({ type: 'asset', fileName: 'index.html', source: page.source });
      }
      const built = index();
      const json = JSON.stringify(built);
      this.emitFile({ type: 'asset', fileName: '__cde/index.json', source: json });
      const loader = await storyServer(resolve(repo, 'apps/web'));
      try {
        const story = JSON.stringify(await storyOf(built, loader));
        this.emitFile({ type: 'asset', fileName: '__cde/story.json', source: story });
      } finally {
        await loader.close();
      }
      for (const doc of built.docs) {
        this.emitFile({
          type: 'asset',
          fileName: `__cde/file/${doc.path}`,
          source: readFileSync(join(repo, doc.path), 'utf8'),
        });
      }
      for (const m of built.media.other) {
        const full = repoMedia(built, m.path);
        if (!full) continue;
        this.emitFile({
          type: 'asset', fileName: `__cde/media/${m.path}`, source: readFileSync(full),
        });
      }
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: process.env.CDE_PUBLIC ?? 'public',
  plugins: [rapierWasmFile(), localWorld(), cdePlugin()],
  server: {
    // Only the editor's own origin can use the CDE. Route preflights to the method guard.
    cors: false,
    fs: {
      deny: [
        '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml',
        '**/.git/**', '**/.cache/**', '**/private-archive/**',
      ],
    },
    host: '127.0.0.1', port: 5190, strictPort: true },
  build: {
    outDir: '../../.cde-preview/cde',
    emptyOutDir: true,
    copyPublicDir: false,
    target: 'es2022',
    rollupOptions: { input: 'cde.html' },
  },
});
