import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import {
  CUP_ART,
  CUP_SPLASH_AT,
  cupArt,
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

  it('switches from the calm to the splashing picture halfway through the splash', () => {
    expect(CUP_SPLASH_AT).toBe(0.5);
    expect(cupArt(0, PICTURES)).toBe('<img src="/calm.webp" alt="">');
    expect(cupArt(0.25, PICTURES)).toBe('<img src="/calm.webp" alt="">');
    expect(cupArt(0.5, PICTURES)).toBe('<img src="/splash.webp" alt="">');
    expect(cupArt(1, PICTURES)).toBe('<img src="/splash.webp" alt="">');
  });

  it('draws the cup in code without pictures, with drops only while it splashes', () => {
    expect(cupArt(0, null)).toMatch(/^<svg viewBox="0 0 100 100"/);
    expect(cupArt(0, null)).not.toContain('<path d="M40 30q');
    expect(cupArt(1, null)).toContain('<path d="M40 30q');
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
    expect(flat).toContain('cupArt(splash / 4, cupPictures)');
  });
});
