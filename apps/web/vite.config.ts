import { defineConfig } from 'vitest/config';
import { rapierWasmFile } from './scripts/rapier-wasm';

export default defineConfig({
  base: './',
  plugins: [rapierWasmFile()],
  // The entry holds the game and the intro's first pages (comic engine, all intro words in
  // script/lines.ts): about 1.54 MB, 465 kB gzip. Minigames, sets and the zine viewer load
  // lazily. Raised on purpose from 1500 kB (intro v2, see ARCHITECTURE.md, Cinematic).
  // Hashed app chunks go to _app/, not assets/: assets/ is the pipeline tree (tools/assets) that
  // the asset server hosts, so a proxy can route it to the CDN and only _app/ is immutable.
  build: { target: 'es2022', chunkSizeWarningLimit: 1600, assetsDir: '_app' },
  server: { port: 5183, strictPort: false },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 30000 },
});
