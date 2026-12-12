// Serve a built SECsim (apps/web/dist) for a playtest link, open or behind HTTP Basic Auth.
// Usage: node scripts/serve-private.mjs [dist] [port] [host]
// Defaults: dist = ./dist, port = 8080, host = 127.0.0.1. Without SECSIM_PASS it serves without a
// login. With SECSIM_USER / SECSIM_PASS (at least 12 characters) it asks for a login; put TLS in
// front of it (for example `tailscale serve`) then, since Basic Auth sends the password in clear.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { createGzip } from 'node:zlib';

const root = resolve(process.argv[2] ?? 'dist');
const port = Number(process.argv[3] ?? 8080);
const host = process.argv[4] ?? '127.0.0.1';
const user = process.env.SECSIM_USER ?? 'cohort';
const pass = process.env.SECSIM_PASS ?? '';
if (pass && pass.length < 12) {
  console.error('SECSIM_PASS must have at least 12 characters, or leave it unset for no login.');
  process.exit(1);
}
const open = !pass;
const expected = Buffer.from(`Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ktx2': 'image/ktx2',
  '.hdr': 'image/vnd.radiance',
  '.exr': 'image/x-exr',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.u8': 'application/octet-stream',
  '.u16': 'application/octet-stream',
};
/** Vite's build.assetsDir (vite.config.ts): hashed app chunks, the only immutable files. */
const APP_DIR = join(root, '_app') + sep;
const COMPRESS = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.wasm', '.gltf', '.u8', '.u16']);

/** True when the request carries the right Basic Auth header (constant-time compare). */
function authorised(header) {
  const got = Buffer.from(header ?? '');
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** Map a URL path to a file inside root, or null if it escapes root or does not exist. */
function fileFor(urlPath) {
  let path = decodeURIComponent(urlPath.split('?')[0]);
  if (path.endsWith('/')) path += 'index.html';
  const full = normalize(join(root, path));
  if (full !== root && !full.startsWith(root + sep)) return null;
  try {
    const st = statSync(full);
    return st.isFile() ? { full, st } : null;
  } catch {
    return null;
  }
}

const server = createServer((req, res) => {
  if (!open && !authorised(req.headers.authorization)) {
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="SECsim private preview", charset="UTF-8"' });
    res.end('Private preview.\n');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }
  const found = fileFor(req.url ?? '/') ?? fileFor('/index.html');
  if (!found) {
    res.writeHead(404);
    res.end('Not found.\n');
    return;
  }
  const ext = extname(found.full).toLowerCase();
  // Only Vite's hashed chunks: pipeline files below assets/ keep their names across versions.
  const hashed = found.full.startsWith(APP_DIR) && /[-.][A-Za-z0-9_-]{8}\.[a-z0-9]+$/.test(found.full);
  const headers = {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : hashed ? 'private, max-age=31536000, immutable' : 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
  };
  const gzip = COMPRESS.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  if (gzip) {
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
  } else {
    headers['Content-Length'] = found.st.size;
  }
  // Browsers seek within an MP4, including when the player skips a chapter.
  let range;
  if (ext === '.mp4') {
    headers['Accept-Ranges'] = 'bytes';
    const bytes = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    if (bytes) {
      const size = found.st.size;
      const start = Number(bytes[1]);
      const end = Math.min(size - 1, bytes[2] ? Number(bytes[2]) : Infinity);
      if (start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` });
        res.end();
        return;
      }
      range = { start, end };
      headers['Content-Length'] = end - start + 1;
      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    }
  }
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = createReadStream(found.full, range);
  res.on('close', () => stream.destroy());
  (gzip ? stream.pipe(createGzip({ level: 6 })) : stream).pipe(res);
});

// Only local playtest launchers opt into port selection. A hosted preview must
// fail on a busy port so a reverse proxy cannot quietly point to a different server.
const localPlay = process.argv.includes('--local-play') && host === '127.0.0.1' && port === 5378;
let current = port;
server.on('error', error => {
  if (localPlay && error.code === 'EADDRINUSE' && current < port + 10) {
    console.log(`Port ${current} is in use. Trying ${current + 1}.`);
    server.listen(++current, host);
    return;
  }
  console.error(error.message);
  process.exitCode = 1;
});
server.once('listening', () => {
  const login = open ? 'no login' : `login as "${user}"`;
  const origin = `http://${host}:${server.address().port}`;
  console.log(`SECsim preview (${login}), serving ${root}`);
  if (localPlay && !fileFor('/world/meta.json') && fileFor('/world-fixture/meta.json')) {
    console.log(`Small test world  ${origin}/?world=fixture&theme=local&intro=0`);
    console.log(`With an external island server  ${origin}/?theme=local`);
  } else {
    console.log(`${origin}/?theme=local`);
  }
  if (localPlay) console.log('Keep this window open. Press Ctrl+C to stop.');
});
server.listen(current, host);
