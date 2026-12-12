/**
 * The playtest beta ends after week 1 (compliance F08, F18): `pnpm build:beta` builds in mode
 * `beta`, and vite.config.ts sets VITE_DEMO_END=w1 for that mode, so the end card has no Continue.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import config, { BETA_DEFINE } from '../vite.config';
import { demoEndsAfterWeek1 } from '../src/buildFlags';

const configFor = (mode: string) => config({ command: 'build', mode, isSsrBuild: false });

describe('the beta build', () => {
  it('runs vite in mode beta', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(pkg.scripts['build:beta']).toBe('vite build --mode beta');
  });

  it('ends after week 1 in mode beta, and only there', () => {
    expect(configFor('beta').define).toEqual(BETA_DEFINE);
    expect(JSON.parse(BETA_DEFINE['import.meta.env.VITE_CHEATS'])).toBe('0');
    const value = JSON.parse(BETA_DEFINE['import.meta.env.VITE_DEMO_END']) as string;
    expect(demoEndsAfterWeek1({ DEV: false, VITE_DEMO_END: value })).toBe(true);
    expect(configFor('production').define).toEqual({});
  });
});
