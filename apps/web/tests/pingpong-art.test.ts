import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { art2dUrl } from '../src/art2d';
import { COURTYARD_ART } from '../src/minigames/pingpong/view';

const css = readFileSync(new URL('../src/minigames/minigames.css', import.meta.url), 'utf-8');

describe('table tennis backdrop', () => {
  it('asks for the courtyard below the asset base', () => {
    expect(art2dUrl(COURTYARD_ART, '/')).toBe('/assets/art2d/minigames/pingpong-courtyard.webp');
  });

  it('bundles no courtyard picture any more and keeps a CSS wall and floor', () => {
    for (const file of ['courtyard.webp', 'courtyard.svg']) {
      const bundled = new URL(`../src/minigames/pingpong/${file}`, import.meta.url);
      expect(existsSync(bundled), file).toBe(false);
    }
    expect(css).not.toContain('courtyard.webp');
    const start = css.indexOf('.pp-root {');
    expect(css.slice(start, css.indexOf('}', start))).toContain('background: linear-gradient(');
    expect(css).toMatch(
      /\.pp-root\.pp-courtyard-art \{\s+background: #292922 var\(--pp-courtyard-art\) center \/ cover no-repeat;/,
    );
  });
});
