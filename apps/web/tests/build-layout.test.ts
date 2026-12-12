import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import config from '../vite.config';

/**
 * Hashed app chunks and the hosted pipeline tree must not share a folder (asset audit P8):
 * `assets/` belongs to the asset server, `_app/` to the build, and only `_app/` is immutable.
 */
describe('build layout', () => {
  it('writes app chunks to _app/, apart from the assets/ pipeline tree', () => {
    for (const mode of ['production', 'beta']) {
      const built = config({ command: 'build', mode, isSsrBuild: false });
      expect(built.build?.assetsDir, mode).toBe('_app');
    }
  });

  it('gives the year-long immutable cache only to _app/', () => {
    const url = new URL('../scripts/serve-private.mjs', import.meta.url);
    const source = readFileSync(url, 'utf8').replace(/\r\n/g, '\n');
    expect(source).toContain("const APP_DIR = join(root, '_app') + sep;");
    expect(source).toMatch(/const hashed = found\.full\.startsWith\(APP_DIR\) &&/);
    expect(source).not.toContain('`${sep}assets${sep}`');
  });
});
