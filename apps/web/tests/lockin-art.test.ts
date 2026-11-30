import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { GENTLEMAN_BOX, greyGentleman, SHADRACH_BOX, shadrachFigure } from '../src/lockin/art';
import type { ItemId } from '../src/lockin/engine';
import { CSS_ART, FIGURE_ART, ITEM_ART, itemGlyph, setPicture } from '../src/lockin/pictures';
import { ITEM_GLYPH, itemIcon } from '../src/lockin/view';

const src = (file: string): string =>
  readFileSync(new URL(`../src/lockin/${file}`, import.meta.url), 'utf-8');

afterEach(() => {
  for (const key of [...Object.values(FIGURE_ART), ...Object.values(ITEM_ART)]) {
    if (key) setPicture(key, null);
  }
});

describe('lock-in pictures from the asset base', () => {
  it('asks for Shadrach, the gentleman, the title and the stamp', () => {
    expect(art2dUrl(FIGURE_ART.shadrach, '/')).toBe('/assets/art2d/lockin/shadrach.webp');
    expect(art2dUrl(FIGURE_ART.gentleman, '/')).toBe('/assets/art2d/lockin/grey-gentleman.webp');
    expect(art2dUrl(CSS_ART.title, '/')).toBe('/assets/art2d/lockin/title.webp');
    expect(art2dUrl(CSS_ART.stamp, '/')).toBe('/assets/art2d/ui/stamp.webp');
  });

  it('maps the items in hand to the item pictures; the real rule card keeps its glyph', () => {
    const items: [ItemId, string][] = [
      ['fob', 'fob'],
      ['slip', 'slip'],
      ['note-m', 'note'],
      ['note-d', 'note'],
      ['printed', 'printed-note'],
      ['shadrach-page', 'page'],
    ];
    for (const [item, variant] of items) {
      const key = ITEM_ART[itemGlyph(item)];
      expect(key && art2dUrl(key, '/'), item).toBe(`/assets/art2d/lockin/items/${variant}.webp`);
    }
    // The delivered card is a grey bank card; grey means the bank in this room.
    expect(ITEM_ART['real-card']).toBeNull();
    expect(itemIcon('real-card')).toContain(ITEM_GLYPH['real-card']);
  });

  it('keeps the code glyph until an item picture loads', () => {
    expect(itemIcon('note-b')).toContain(ITEM_GLYPH.note);
    expect(itemIcon('note-b')).toMatch(/^<svg class="li-icon"/);
    setPicture(ITEM_ART.note, '/n.webp');
    expect(itemIcon('note-b')).toBe(
      '<img class="li-icon" src="/n.webp" width="34" height="34" alt="">',
    );
    expect(itemIcon('fob')).toContain(ITEM_GLYPH.fob);
  });

  it('stands Shadrach on the floor in code shapes, then in his picture at its own aspect', () => {
    expect(shadrachFigure(1430, 715)).not.toContain('<image');
    setPicture(FIGURE_ART.shadrach, '/s.webp');
    const art = shadrachFigure(1430, 715);
    expect(art).toContain('href="/s.webp"');
    const pic = ART2D['lockin-shadrach'];
    expect(SHADRACH_BOX.width / SHADRACH_BOX.height).toBeCloseTo(pic.width / pic.height, 3);
    expect(art).toContain(`y="${715 - SHADRACH_BOX.feet}" width="240" height="396"`);
    // Feet on the floor: the south wall stands him below the floor line (y 700).
    const feet = Number(/shadrachFigure\(\d+, (\d+)\)/.exec(src('art.ts'))?.[1]);
    expect(feet).toBeGreaterThan(700);
  });

  it('draws the gentleman in grey shapes until his picture loads, at its own aspect', () => {
    expect(greyGentleman(1500, 510)).toContain('<circle');
    setPicture(FIGURE_ART.gentleman, '/g.webp');
    expect(greyGentleman(1500, 510)).toContain('href="/g.webp"');
    const pic = ART2D['lockin-grey-gentleman'];
    expect(GENTLEMAN_BOX.width / GENTLEMAN_BOX.height).toBeCloseTo(pic.width / pic.height, 3);
    // He stays inside the grey grade of the bank's desk.
    expect(src('art.ts')).toMatch(/const desk =[^;]*greyGentleman\(/);
    expect(src('art.ts')).toContain('<g class="li-grey">${desk}');
  });

  it('keeps the stamp frame at its aspect, tinted by a mask, and covers the title', () => {
    const css = src('lockin.css');
    const stamp = ART2D['ui-stamp'];
    expect(css).toContain(`aspect-ratio: ${stamp.width} / ${stamp.height};`);
    expect(css).toContain('mask: var(--li-stamp-art) center / contain no-repeat;');
    expect(css).toContain('var(--li-title-art) center / cover no-repeat');
  });

  it('no longer bundles the old half-length Shadrach sprite', () => {
    expect(existsSync(new URL('../src/lockin/sprites/shadrach.webp', import.meta.url))).toBe(false);
    expect(src('art.ts')).not.toContain('sprites/shadrach');
  });
});
