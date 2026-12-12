import { fileURLToPath } from 'node:url';
import { build, type Plugin } from 'vite';
import { SLOTS } from '../src/table/model';

/** Bundle once for all three editions. No app, map, CDN, storage or server required to play. */
export async function tablePages(): Promise<Map<string, string>> {
  const entry = fileURLToPath(new URL('../src/table/standalone.ts', import.meta.url));
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'silent',
    build: {
      target: 'es2022', write: false, cssCodeSplit: false,
      lib: { entry, formats: ['iife'], name: 'StealTheTable', fileName: 'table' },
    },
  });
  const files = (Array.isArray(result) ? result : [result]).flatMap((r) => {
    if (!('output' in r)) throw new Error('Expected an in-memory table build');
    return r.output;
  });
  const script = files.find((f) => f.type === 'chunk');
  const style = files.find((f) => f.type === 'asset' && f.fileName.endsWith('.css'));
  if (!script || style?.type !== 'asset' || files.length !== 2) {
    throw new Error('The portable table must contain one script and one stylesheet');
  }
  const js = script.code.replace(/<\/script/gi, '<\\/script');
  const css = Buffer.from(style.source).toString('utf8');
  return new Map(SLOTS.map((slot) => [
    'table/' + slot + '.html',
    `<!doctype html>
<html lang="en" data-tape="${slot}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#071320">
<title>Steal the Table · ${slot} tape · SECsim</title>
<style>
body{background:#071320;color:#ffb554;margin:0;display:grid;justify-items:center;
height:100vh;height:100dvh;grid-template-rows:auto minmax(0,1fr);box-sizing:border-box;
padding:clamp(4px,2vmin,18px);gap:10px;font:700 13px/1.25 system-ui,sans-serif}
header{display:flex;align-items:baseline;justify-content:space-between}
header,main{width:min(100%,900px);min-width:0}
h1{font-size:clamp(18px,3vmin,30px);margin:0;letter-spacing:-.04em}
main{min-height:0}
${css}
</style>
<header><h1>Steal the Table</h1><span>SECsim / ${slot} tape</span></header>
<main></main>
<script>${js}</script>
</html>`,
  ]));
}

export function portableTable(): Plugin {
  return {
    name: 'secsim-portable-table',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0].slice(1);
        if (!path || !SLOTS.some((s) => path === 'table/' + s + '.html')) return next();
        try {
          const pages = await tablePages();
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(pages.get(path));
        } catch (error) {
          next(error);
        }
      });
    },
    async generateBundle() {
      for (const [fileName, source] of await tablePages()) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}
