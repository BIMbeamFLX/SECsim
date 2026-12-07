import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { art2dUrl } from '../src/art2d';
import { MARK_ART, MARK_GLYPH, setMark } from '../src/cinematic/minigames/marks';

const source = (file: string): string =>
  readFileSync(new URL(`../src/cinematic/minigames/${file}`, import.meta.url), 'utf-8');

describe('inked tick and cross of the intro minigames', () => {
  it('asks for the inked marks below the asset base', () => {
    expect(art2dUrl(MARK_ART.tick, '/')).toBe('/assets/art2d/intro/tick.webp');
    expect(art2dUrl(MARK_ART.cross, '/')).toBe('/assets/art2d/intro/cross.webp');
  });

  it('keeps the font glyph as the fallback inside the mark', () => {
    const node = { dataset: {} as DOMStringMap, textContent: '' } as HTMLElement;
    setMark(node, 'tick');
    expect(node.dataset.mark).toBe('tick');
    expect(node.textContent).toBe(MARK_GLYPH.tick);
    setMark(node, 'cross');
    expect(node.textContent).toBe('✕');
    setMark(node, null);
    expect(node.dataset.mark).toBe('');
    expect(node.textContent).toBe('');
  });

  it('sets no bare glyph in DECLINE! or SEAL!: every mark goes through marks.ts', () => {
    for (const file of ['decline-view.ts', 'seal-view.ts']) {
      expect(source(file), file).not.toMatch(/[✔✕]/);
    }
  });
});
