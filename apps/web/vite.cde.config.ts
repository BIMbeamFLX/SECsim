/**
 * Vite config of the development CDE (docs/CDE.md): `pnpm cde` serves cde.html on port 5190
 * and accepts owner-signed changes. The separate static build lives in
 * .cde-preview/cde/ and has no write endpoint. CDE_PUBLIC points at another asset folder (e.g. the main
 * checkout's public/ from a worktree without the git-ignored assets).
 */
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import {
  buildIndex, defaultOptions, isLoreFile, normalizePath, repoFile, storyOf,
  storyServer, type CdeIndex,
} from './scripts/cde';
import { localOwner, saveUrl, signedSave } from './scripts/cde-write';
import { rapierWasmFile } from './scripts/rapier-wasm';
import { localWorld } from './scripts/local-world';

/** Marker of every CDE endpoint in a URL path. */
const API = '/__cde/';
/** How long the dev server reuses an index, milliseconds. */
const CACHE_MS = 2000;
/** A file the CDE wrote within this time triggers no page reload, milliseconds. */
const QUIET_MS = 5000;

/** Largest change body the server reads, bytes. */
const MAX_BODY = 2 << 20;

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

/** The original request bytes; null when it is larger than `limit` bytes. */
function readBody(req: IncomingMessage, limit: number): Promise<Buffer | null> {
  return new Promise((done, fail) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= limit) chunks.push(chunk);
    });
    req.on('end', () => done(size > limit ? null : Buffer.concat(chunks)));
    req.on('error', fail);
  });
}

/** Dev endpoints and build output of the CDE: index.json, story.json, file/<path>, change. */
function cdePlugin(): Plugin {
  let repo = '';
  let owner: string | null = null;
  let publicDir = '';
  let cache: { at: number; index: CdeIndex } | null = null;
  /** Files the CDE wrote, by absolute path with forward slashes, and when. */
  const written = new Map<string, number>();

  /** Absolute path of a repo media file (media.other, not public) of the index, else null. */
  const repoMedia = (built: CdeIndex, asked: string): string | null => {
    const file = normalizePath(asked);
    const listed = file !== null && file === asked
      && built.media.other.some((m) => m.where !== 'public' && m.path === file);
    return listed ? repoFile(repo, file) : null;
  };

  const index = (writable: boolean): CdeIndex =>
    buildIndex({ ...defaultOptions(), repo, publicDir, writable });

  const cachedIndex = (): CdeIndex => {
    if (!cache || Date.now() - cache.at > CACHE_MS) cache = { at: Date.now(), index: index(false) };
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
      owner = localOwner(repo);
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
              const data = cachedIndex();
              return sendJson(res, 200, owner ? { ...data, ownerPubkey: owner } : data);
            }
            if (req.method === 'GET' && rest === 'story.json') {
              return sendJson(res, 200, await storyOf(cachedIndex(), server));
            }
            if (req.method === 'GET' && rest.startsWith('file/')) {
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
            if (req.method === 'GET' && rest.startsWith('media/')) {
              const asked = rest.slice('media/'.length);
              const full = repoMedia(cachedIndex(), asked);
              if (!full) return sendJson(res, 404, { error: `Not served: ${asked}` });
              res.setHeader('Content-Type', mediaType(asked));
              res.setHeader('Cache-Control', 'no-store');
              return res.end(readFileSync(full));
            }
            if (req.method === 'POST' && rest === 'change') {
              const url = saveUrl(req);
              if (!owner || !url || !req.headers.authorization) {
                req.resume();
                return sendJson(res, 403, { error: 'Owner-signed local changes only.' });
              }
              const raw = await readBody(req, MAX_BODY);
              if (!raw) return sendJson(res, 413, { error: 'Change body over 2 MB' });
              const result = signedSave(repo, owner, url, req.headers.authorization, raw);
              if ('file' in result.body) {
                written.set(resolve(repo, result.body.file).replace(/\\/g, '/'), Date.now());
                cache = null;
              }
              return sendJson(res, result.status, result.body);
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
    async generateBundle(_options, bundle) {
      const page = bundle['cde.html'];
      if (page && page.type === 'asset') {
        delete bundle['cde.html'];
        this.emitFile({ type: 'asset', fileName: 'index.html', source: page.source });
      }
      const built = index(false);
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
