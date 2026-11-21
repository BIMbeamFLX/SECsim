import { defineConfig } from 'vitest/config';
import { rapierWasmFile } from './scripts/rapier-wasm';

export default defineConfig({
  base: './',
  plugins: [rapierWasmFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: { port: 5183, strictPort: false },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 30000 },
});
