import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { art2dUrl } from '../src/art2d';
import { FOB_ART, fobArt, loadFobArt } from '../src/cinematic/minigames/catch-view';

const css = readFileSync(
  new URL('../src/cinematic/minigames/catch.css', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n');

describe('CATCH! key in the hand from the asset base', () => {
  it('asks for the dry and the wet hand', () => {
    expect(art2dUrl(FOB_ART.dry, '/')).toBe('/assets/art2d/catch/fob-dry.webp');
    expect(art2dUrl(FOB_ART.wet, '/')).toBe('/assets/art2d/catch/fob-wet.webp');
  });

  it('shows the wet hand after a miss and the dry hand after a catch', () => {
    const pictures = { dry: '/dry.webp', wet: '/wet.webp' } as const;
    expect(fobArt(false, pictures)).toBe('<img src="/dry.webp" alt="">');
    expect(fobArt(true, pictures)).toBe('<img src="/wet.webp" alt="">');
  });

  it('keeps the drawn watch fob, dripping after a miss, when the pictures fail', async () => {
    // This test runtime has no Image, so the pictures never load.
    expect(await loadFobArt()).toBeNull();
    expect(fobArt(false, null)).toContain('<svg');
    expect(fobArt(true, null).length).toBeGreaterThan(fobArt(false, null).length);
  });

  it('contains the picture in the round inset, never stretched', () => {
    expect(css).toMatch(/\.mc-inset-art img \{\s*object-fit: contain;/);
  });

  it('shows the key in the hand in the game: the flat CATCH! insets it after the catch', () => {
    const flat = readFileSync(new URL('../src/flat/catch.ts', import.meta.url), 'utf-8');
    expect(flat).toContain("fob.className = 'mc-inset mc-fob flat-catch-fob';");
    expect(flat).toContain('fobArt(wet, fobPictures)');
    expect(flat).toContain('showFob(!caught);');
  });
});
