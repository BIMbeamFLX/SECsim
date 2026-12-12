import { defineConfig } from 'vitest/config';
import { portableTable } from './scripts/table-export';
import { rapierWasmFile } from './scripts/rapier-wasm';
import { localWorld } from './scripts/local-world';

/**
 * The playtest beta (`pnpm build:beta`, mode `beta`) ends after week 1: VITE_DEMO_END=w1
 * (src/buildFlags.ts) is set here, so no build step can forget it.
 */
export const BETA_DEFINE = {
  'import.meta.env.VITE_DEMO_END': JSON.stringify('w1'),
  'import.meta.env.VITE_CHEATS': JSON.stringify('0'),
} as const;

export default defineConfig(({ mode }) => ({
  base: './',
  define: mode === 'beta' ? BETA_DEFINE : {},
  plugins: [
    rapierWasmFile(),
    localWorld(),
    portableTable(),
    mode === 'beta' && {
      name: 'secsim-week-one-audio',
      enforce: 'pre',
      // A static ?url import emits the audio even when its slide is unreachable.
      load(id) {
        if (id.endsWith('/talks/wepeace-pitch.ogg?url')) return 'export default undefined';
      },
    },
  ],
  // The entry holds the game and the intro's first pages (comic engine, all intro words in
  // script/lines.ts): about 1.54 MB, 465 kB gzip. Minigames, sets and the zine viewer load
  // lazily. Raised on purpose from 1500 kB (intro v2, see ARCHITECTURE.md, Cinematic).
  // Hashed app chunks go to _app/, not assets/: assets/ is the pipeline tree (tools/assets) that
  // the asset server hosts, so a proxy can route it to the CDN and only _app/ is immutable.
  build: { target: 'es2022', chunkSizeWarningLimit: 1600, assetsDir: '_app' },
  server: {
    fs: {
      deny: [
        '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml',
        '**/.git/**', '**/.cache/**', '**/private-archive/**',
      ],
    },
    host: '127.0.0.1', port: 5183, strictPort: false },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 120000 },
}));
