import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import {
  CUP_ART,
  CUP_SETTLE_S,
  cupAt,
  loadCupArt,
} from '../src/cinematic/minigames/catch-view';

const css = readFileSync(
  new URL('../src/cinematic/minigames/catch.css', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n');

const PICTURES = { calm: '/calm.webp', splash: '/splash.webp' } as const;

describe('CATCH! espresso cup from the asset base', () => {
  it('asks for the calm and the splashing cup (the -v2 espresso with the orange fob)', () => {
    expect(art2dUrl(CUP_ART.calm, '/')).toBe('/assets/art2d/catch/cup-calm.webp');
    expect(art2dUrl(CUP_ART.splash, '/')).toBe('/assets/art2d/catch/cup-splash.webp');
  });

  it('splashes first, then settles on the calm cup with the key until the inset closes', () => {
    expect(CUP_SETTLE_S).toBe(0.6);
    const splash = '<img src="/splash.webp" alt="">';
    const calm = '<img src="/calm.webp" alt="">';
    for (const since of [0, 0.04, 0.3, 0.59]) expect(cupAt(since, PICTURES, false)).toBe(splash);
    for (const since of [0.6, 1, 5]) expect(cupAt(since, PICTURES, false)).toBe(calm);
    // Reduced motion: no splash, the settled cup at once.
    expect(cupAt(0, PICTURES, true)).toBe(calm);
  });

  it('draws the cup in code without pictures, with drops only while it splashes', () => {
    expect(cupAt(0, null, false)).toMatch(/^<svg viewBox="0 0 100 100"/);
    expect(cupAt(0, null, false)).not.toContain('<path d="M40 30q');
    expect(cupAt(1, null, false)).toContain('<path d="M40 30q');
    expect(cupAt(1, null, true)).not.toContain('<path d="M40 30q');
  });

  it('keeps the code cup when the pictures cannot load (no Image here)', async () => {
    await expect(loadCupArt()).resolves.toBeNull();
  });

  it('shows the square picture in the square inset without stretching', () => {
    for (const key of Object.values(CUP_ART)) {
      expect(ART2D[key].width).toBe(ART2D[key].height);
    }
    expect(css).toMatch(/\.mc-inset \{[^}]*aspect-ratio: 1;/);
    expect(css).toMatch(/\.mc-inset-art img \{\n  object-fit: contain;\n\}/);
  });

  it('shows the cup in the game: the flat CATCH! draws it after a miss', () => {
    const flat = readFileSync(new URL('../src/flat/catch.ts', import.meta.url), 'utf-8');
    expect(flat).toContain("cup.className = 'mc-inset mc-cup';");
    expect(flat).toContain('cupAt(state.t - (state.missAt ?? 0), cupPictures, reduced)');
  });
});
