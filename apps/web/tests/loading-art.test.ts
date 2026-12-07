import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { art2dUrl } from '../src/art2d';
import { LOADING_ART, useLoadingArt } from '../src/ui/progress';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf-8');

describe('loading screen backdrop', () => {
  it('asks for the bay at dusk', () => {
    expect(art2dUrl(LOADING_ART, '/')).toBe('/assets/art2d/ui/loading.webp');
  });

  it('keeps the navy overlay when the picture cannot load', async () => {
    const touched: string[] = [];
    const overlay = {
      classList: { add: (name: string) => touched.push(name) },
      style: { setProperty: (name: string) => touched.push(name) },
    } as unknown as HTMLElement;
    // This test runtime has no Image, so the picture never loads.
    expect(await useLoadingArt(overlay)).toBe(false);
    expect(touched).toEqual([]);
    expect(css).toMatch(/#overlay \{[^}]*background: #0b1320;/);
  });

  it('covers the screen without stretching and sets the line in the lower third', () => {
    const rule = css.slice(css.indexOf('#overlay.loading-art {'));
    expect(rule).toContain('var(--loading-art) center / cover no-repeat');
    expect(rule).toContain('justify-content: flex-end;');
  });
});
