import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { ZINE_COVER_ART } from '../src/cinematic/scenes/office/pages';
import {
  ZINE_ART,
  ZINE_PAGE_ART,
  ZINE_PAGES,
  ZINE_SHEET_ASPECT,
} from '../src/cinematic/zine/pages';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf-8').replace(/\r\n/g, '\n');

/** The body of the first CSS rule that starts with `head`. */
const rule = (css: string, head: string): string => {
  const at = css.indexOf(head);
  expect(at).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf('}', at));
};

describe('zine pictures (ORDERS-b4.md Z)', () => {
  it('asks for one painted page per zine page and the cover, below the asset base', () => {
    const urls = ZINE_PAGES.map((id) => art2dUrl(ZINE_PAGE_ART[id], '/'));
    expect(new Set(urls).size).toBe(7);
    for (const url of urls) expect(url).toMatch(/^\/assets\/art2d\/zine\/z[0-6]\.webp$/);
    expect(art2dUrl(ZINE_COVER_ART, '/')).toBe('/assets/art2d/zine/cover.webp');
    const cover = ART2D[ZINE_COVER_ART];
    expect(cover.width / cover.height).toBeCloseTo(16 / 9, 2);
  });

  it('keeps every page and both sheets at 3:2, so a page is never stretched', () => {
    for (const id of ZINE_PAGES) {
      const file = ART2D[ZINE_PAGE_ART[id]];
      expect(file.width / file.height).toBeCloseTo(ZINE_SHEET_ASPECT, 4);
    }
    const pages = read('../src/cinematic/zine/pages.css');
    const sheet = rule(pages, '.zn-sheet {');
    expect(sheet).toContain('aspect-ratio: 3 / 2');
    expect(sheet).toContain('width: min(100cqw, 150cqh)');
    expect(sheet).toContain('var(--zn-art, none) 0 0 / 100% 100% no-repeat');
    // Grain and vignette stay code and lie over the painted page.
    expect(sheet.indexOf('radial-gradient')).toBeLessThan(sheet.indexOf('var(--zn-art'));
    expect(rule(read('../src/cinematic/zine/viewer.css'), '.zv-sheet {')).toContain(
      'aspect-ratio: 3 / 2',
    );
  });

  it('puts the drawing box on the box the pages were painted around', () => {
    // pages.css: width min(96cqw, 84cqh * 400 / 280), top 13 %, centred, on a 1536x1024 sheet.
    const W = 1536;
    const H = 1024;
    const width = Math.min(0.96 * W, ((0.84 * H) * ZINE_ART.width) / ZINE_ART.height);
    const height = (width * ZINE_ART.height) / ZINE_ART.width;
    // The guides (b4-guides/*-boxes.json): x 154, y 133, w 1229, h 860.
    expect(Math.abs((W - width) / 2 - 154)).toBeLessThan(1);
    expect(Math.abs(0.13 * H - 133)).toBeLessThan(1);
    expect(Math.abs(width - 1229)).toBeLessThan(1);
    expect(Math.abs(height - 860)).toBeLessThan(1);
    // The balloon tail points at the pumpkin (104, 150), painted centred at (473, 594).
    expect(Math.abs((W - width) / 2 + (104 * width) / ZINE_ART.width - 473)).toBeLessThan(2);
    expect(Math.abs(0.13 * H + (150 * height) / ZINE_ART.height - 594)).toBeLessThan(2);
  });

  it('drops the code drawing, staple and ostrich only once the page has painted', () => {
    const pages = read('../src/cinematic/zine/pages.css');
    const painted = pages.slice(pages.indexOf('.zn-painted .zn-art > svg'));
    expect(painted.slice(0, painted.indexOf('}'))).toMatch(
      /\.zn-painted \.zn-staple,\n\.zn-painted \.zn-ostrich \{\n {2}display: none;/,
    );
    const source = read('../src/cinematic/zine/pages.ts');
    expect(source).toMatch(/withArt2d\(ZINE_PAGE_ART\[id\][\s\S]{0,160}zn-painted/);
  });

  it('covers the panel with the painted cover under the grain, with its own staple', () => {
    const css = read('../src/cinematic/scenes/office/pages.css');
    const painted = rule(css, '.op-cover.op-painted {');
    expect(painted).toContain('var(--op-cover-art) center / cover no-repeat');
    expect(painted.indexOf('radial-gradient')).toBeLessThan(painted.indexOf('--op-cover-art'));
    expect(rule(css, '.op-painted .op-staple {')).toContain('display: none');
    // Without the picture the flat orange cover with its grain stays.
    expect(rule(css, '.op-cover {\n  display: flex')).toContain('#f7931a');
  });
});
