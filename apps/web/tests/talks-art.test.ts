import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { ART_IDS, artSvg, SLIDE_ART, slideArt } from '../src/talks/art';
import { TALK_ORDER, TALKS } from '../src/talks/talks.data';
import type { ArtId, TalkId } from '../src/talks/types';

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
function artsOf(id: TalkId): Set<ArtId> {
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
      const picture = slideArt('pitch', id);
      expect(picture, id).not.toBeNull();
      expect(art2dUrl(picture!.key, '/')).toBe(`/assets/art2d/talks/w1/${id}.webp`);
      const file = ART2D[picture!.key];
      expect(file.width * 3, id).toBe(file.height * 4);
    }
  });

  it('paints the W2 talk: its own ten pictures plus the shared server and mesh', () => {
    const money = artsOf('money');
    expect(money.has('server') && money.has('mesh')).toBe(true);
    for (const id of money) {
      const picture = slideArt('money', id);
      expect(picture, id).not.toBeNull();
      if (id === 'server' || id === 'mesh') {
        expect(picture, id).toBe(slideArt('pitch', id));
        continue;
      }
      expect(art2dUrl(picture!.key, '/')).toBe(`/assets/art2d/talks/w2/${id}.webp`);
      const file = ART2D[picture!.key];
      expect(file.width * 3, id).toBe(file.height * 4);
    }
  });

  it('keys pictures per talk: each talk paints only the art its slides show', () => {
    for (const talk of TALK_ORDER) {
      const shown = artsOf(talk);
      for (const id of Object.keys(SLIDE_ART[talk] ?? {}) as ArtId[]) {
        expect(shown.has(id), `${talk}:${id}`).toBe(true);
      }
    }
    // The pitch's own pictures stay its own: the W2 talk shows no pitch-only art.
    expect(slideArt('money', 'title')).toBeNull();
  });

  it('keeps every SVG as the fallback', () => {
    for (const id of ART_IDS) expect(artSvg(id)).toMatch(/^<svg /);
  });

  it('sets the words the SVG drew in HTML over the picture', () => {
    for (const talk of TALK_ORDER) {
      for (const id of artsOf(talk)) {
        const picture = slideArt(talk, id);
        if (!picture) continue;
        const labels = picture.labels.map((label) => label.text).join(' · ');
        const words = svgWords(id);
        for (const word of words) expect(labels, id).toContain(word);
        if (words.length === 0) expect(labels, id).toBe('');
        for (const label of picture.labels) {
          expect(label.x, id).toBeGreaterThan(0);
          expect(label.x, id).toBeLessThan(100);
          expect(label.y, id).toBeGreaterThan(0);
          expect(label.y, id).toBeLessThan(100);
        }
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

  it("asks for the slide picture in the preload's CORS mode, so the loaded copy is reused", () => {
    const preload = readFileSync(new URL('../src/art2d.ts', import.meta.url), 'utf-8');
    const loader = preload.slice(preload.indexOf('export function loadArt2d'));
    const mode = /image\.crossOrigin = '([^']+)';/.exec(loader)?.[1];
    expect(mode).toBe('anonymous');
    const body = view.slice(view.indexOf('export function slidePicture'));
    const set = body.indexOf(`image.crossOrigin = '${mode}';`);
    expect(set).toBeGreaterThan(0);
    expect(set).toBeLessThan(body.indexOf('image.src = url;'));
  });
});

describe("Gigi's kick-off sketches", () => {
  const kickoff = [...artsOf('kickoff')];

  it('paints every kick-off slide with its batch-10 picture from the asset base, 4:3', () => {
    expect(kickoff.length).toBe(TALKS.kickoff.slides.length);
    expect(Object.keys(SLIDE_ART.kickoff ?? {}).sort()).toEqual([...kickoff].sort());
    for (const id of kickoff) {
      const picture = slideArt('kickoff', id);
      expect(picture, id).not.toBeNull();
      const name = id.slice('kickoff-'.length);
      expect(picture!.key, id).toBe(`talks-kickoff-${name}`);
      expect(art2dUrl(picture!.key, '/')).toBe(`/assets/art2d/talks/kickoff/${name}.webp`);
      const file = ART2D[picture!.key];
      expect([file.width, file.height, file.alpha], id).toEqual([512, 384, true]);
    }
  });

  it('sets numbers only in the two blank fields, the same words the fallback sketches write', () => {
    const labelled = Object.fromEntries(
      kickoff.map((id) => [id, slideArt('kickoff', id)!.labels.map((label) => label.text)]),
    );
    for (const id of kickoff) expect(labelled[id], id).toEqual(svgWords(id));
    expect(labelled['kickoff-rule']).toEqual(['21 000 000']);
    expect(labelled['kickoff-rice']).toEqual(['18 quintillion']);
    // Measured fields: the counter window of the rule and the empty top-left quarter of the rice.
    const [rule] = slideArt('kickoff', 'kickoff-rule')!.labels;
    expect(rule.x).toBeGreaterThan(22.7);
    expect(rule.x).toBeLessThan(77);
    expect(rule.y).toBeGreaterThan(26);
    expect(rule.y).toBeLessThan(43.5);
    const [rice] = slideArt('kickoff', 'kickoff-rice')!.labels;
    expect(rice.align).toBe('start');
    expect(rice.x).toBeLessThan(50);
    expect(rice.y).toBeLessThan(50);
    // 'field' type ran to x 60 %; 'big' from x 4 ends near x 48 % (measured in the browser).
    expect(rice.size).toBe('big');
    expect(kickoff.filter((id) => labelled[id].length > 0).sort()).toEqual([
      'kickoff-rice',
      'kickoff-rule',
    ]);
  });

  it('keeps a small notebook sketch as the fallback of every kick-off slide', () => {
    for (const id of kickoff) {
      const markup = artSvg(id);
      // Ruled paper under ink.
      expect(markup, id).toContain('<rect width="200" height="150" fill="#f4ecd9"');
      expect(markup, id).not.toMatch(/<image|href=/);
      expect(markup.length, id).toBeLessThan(4000);
    }
  });

  it('keeps its art ids to itself, so its pictures can join under their own keys', () => {
    for (const id of kickoff) expect(id, id).toMatch(/^kickoff-/);
    for (const talk of TALK_ORDER.filter((id) => id !== 'kickoff')) {
      for (const id of artsOf(talk)) expect(id.startsWith('kickoff-'), `${talk}:${id}`).toBe(false);
    }
  });

  it('puts the orange in a hand: each sketch has an orange thing and a fist holding it', () => {
    for (const id of kickoff) {
      const markup = artSvg(id);
      expect(markup, id).toContain('#f7931a');
      // The fist: a paper-filled grip over the lower end of what it holds.
      expect(markup, id).toMatch(/width="18" height="15" rx="6" fill="#f4ecd9"/);
    }
  });
});
