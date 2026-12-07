import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { ART_IDS, artSvg, SLIDE_ART } from '../src/talks/art';
import { type ArtId, TALKS } from '../src/talks/mapsky.data';

const css = readFileSync(new URL('../src/talks/talks.css', import.meta.url), 'utf-8').replace(
  /\r\n/g,
  '\n',
);
const view = readFileSync(new URL('../src/talks/view.ts', import.meta.url), 'utf-8');

const PITCH: readonly ArtId[] = [
  'title',
  'apps',
  'server',
  'tam',
  'data',
  'revenue',
  'pay',
  'ask',
  'crash',
  'mesh',
];

/** Every art id a talk's slides and choice answers show. */
function artsOf(id: 'pitch' | 'money'): Set<ArtId> {
  const out = new Set<ArtId>();
  const walk = (beats: readonly unknown[]): void => {
    for (const beat of beats as Record<string, unknown>[]) {
      const screen = beat.screen as { art: ArtId } | undefined;
      if (screen) out.add(screen.art);
      const choice = beat.choice as { options: { beats: unknown[] }[] } | undefined;
      if (choice) for (const option of choice.options) walk(option.beats);
    }
  };
  for (const slide of TALKS[id].slides) {
    out.add(slide.screen.art);
    walk(slide.beats);
  }
  return out;
}

/** The words an art id's SVG fallback draws. */
function svgWords(id: ArtId): string[] {
  return [...artSvg(id).matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) =>
    m[1].replace(/<[^>]+>/g, ''),
  );
}

describe("Mapsky's painted pitch slides", () => {
  it('paints every art id of the W1 pitch from the asset base, 4:3', () => {
    for (const id of artsOf('pitch')) expect(PITCH).toContain(id);
    for (const id of PITCH) {
      const picture = SLIDE_ART[id];
      expect(picture, id).toBeDefined();
      expect(art2dUrl(picture!.key, '/')).toBe(`/assets/art2d/talks/w1/${id}.webp`);
      const file = ART2D[picture!.key];
      expect(file.width * 3, id).toBe(file.height * 4);
    }
  });

  it('paints the W2 talk: its own ten pictures plus the shared server and mesh', () => {
    const money = artsOf('money');
    expect(money.has('server') && money.has('mesh')).toBe(true);
    for (const id of money) {
      const picture = SLIDE_ART[id];
      expect(picture, id).toBeDefined();
      if (id === 'server' || id === 'mesh') continue;
      expect(art2dUrl(picture!.key, '/')).toBe(`/assets/art2d/talks/w2/${id}.webp`);
      const file = ART2D[picture!.key];
      expect(file.width * 3, id).toBe(file.height * 4);
    }
  });

  it('keeps every SVG as the fallback', () => {
    for (const id of ART_IDS) expect(artSvg(id)).toMatch(/^<svg /);
  });

  it('sets the words the SVG drew in HTML over the picture', () => {
    for (const id of [...PITCH, ...artsOf('money')]) {
      const labels = SLIDE_ART[id]!.labels.map((label) => label.text).join(' · ');
      const words = svgWords(id);
      for (const word of words) expect(labels, id).toContain(word);
      if (words.length === 0) expect(labels, id).toBe('');
      for (const label of SLIDE_ART[id]!.labels) {
        expect(label.x, id).toBeGreaterThan(0);
        expect(label.x, id).toBeLessThan(100);
        expect(label.y, id).toBeGreaterThan(0);
        expect(label.y, id).toBeLessThan(100);
      }
    }
  });

  it('shows the picture without stretching and only once it has loaded', () => {
    expect(css).toMatch(/\.tk-pic img \{[^}]*width: 100%;[^}]*height: auto;[^}]*aspect-ratio: 4 \/ 3;/);
    expect(view).toContain('art.innerHTML = artSvg(id);');
    expect(view).toContain('void withArt2d(picture.key,');
    // A late picture never lands on a slide that has moved on.
    expect(view).toContain('shownArt === id');
  });
});
