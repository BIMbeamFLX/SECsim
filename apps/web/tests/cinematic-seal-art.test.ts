import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { INK_PAD_ART, SEAL_INK } from '../src/cinematic/art/stone';
import {
  dieArt,
  padArt,
  pictureOr,
  SEAL_ART,
  SEAL_DIE_ART,
  SEAL_ROUTE_ART,
  SEAL_SIGNS,
} from '../src/cinematic/minigames/seal-view';

const css = readFileSync(
  new URL('../src/cinematic/minigames/seal.css', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n');

/** The body of the first rule with exactly this selector (not the end of a selector group). */
function rule(selector: string): string {
  let start = css.indexOf(`\n${selector} {`);
  while (start > 0 && css[start - 1] === ',') start = css.indexOf(`\n${selector} {`, start + 1);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('}', start));
}

/** A percentage declared in a rule body. */
function percent(body: string, name: string): number[] {
  const value = new RegExp(`\n  ${name}: ([^;]+);`).exec(body)?.[1] ?? '';
  return value.split(/\s+/).map((part) => Number.parseFloat(part));
}

describe('SEAL! art from the asset base', () => {
  it('stamps purple: the gm napkin is a Nostr note (Felix 2026-11-30)', () => {
    expect(SEAL_SIGNS).toBe('nostr');
    expect(SEAL_INK).toEqual({ nostr: '#7a3ee0', bitcoin: '#f7931a' });
    expect(INK_PAD_ART).toEqual({ nostr: 'seal-ink-pad-purple', bitcoin: 'seal-ink-pad-orange' });
    expect(art2dUrl(SEAL_ART.pad, '/')).toBe('/assets/art2d/seal/ink-pad-purple.webp');
  });

  it('asks for the tray and its own trolley picture', () => {
    expect(art2dUrl(SEAL_ART.tray, '/')).toBe('/assets/art2d/intro/cabin-tray.webp');
    expect(art2dUrl(SEAL_ART.trolley, '/')).toBe('/assets/art2d/intro/trolley.webp');
  });

  it('keeps the bank trolley grey: no orange on a bank item', () => {
    // The lone trolley is painted grey (b1-trolley-v2), so only the aisle cut needs a grade.
    const rule = /\.sl-trolley-art \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).not.toContain('filter');
    expect(rule).toContain('background: center / cover no-repeat;');
    // The trolley hugs the panel's right edge; its tag must end with it, not past the panel.
    const tag = /\.sl-bank-tag \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(tag).toContain('right: 0;');
    expect(tag).not.toMatch(/left:/);
  });

  it('draws a purple pad in code until the painting loads', () => {
    expect(padArt(null)).toMatch(/^<svg viewBox="0 0 256 128"/);
    expect(padArt(null)).toContain(SEAL_INK.nostr);
    expect(padArt('/p.webp')).toBe('<img src="/p.webp" alt="">');
  });

  it('asks for the batch-2 pictures: die faces, hand, pen, napkins and the three cabins', () => {
    expect(SEAL_DIE_ART.map((key) => art2dUrl(key, '/'))).toEqual(
      [1, 2, 3, 4, 5, 6].map((pips) => `/assets/art2d/seal/die-${pips}.webp`),
    );
    expect(art2dUrl(SEAL_ART.hand, '/')).toBe('/assets/art2d/seal/hand.webp');
    expect(art2dUrl(SEAL_ART.pen, '/')).toBe('/assets/art2d/seal/pen.webp');
    expect(art2dUrl(SEAL_ART.napkin, '/')).toBe('/assets/art2d/seal/napkin.webp');
    expect(art2dUrl(SEAL_ART.bankNapkin, '/')).toBe('/assets/art2d/seal/bank-napkin.webp');
    expect(Object.values(SEAL_ROUTE_ART).map((key) => art2dUrl(key, '/'))).toEqual(
      ['aisle', 'middle', 'window'].map((seat) => `/assets/art2d/seal/routes/${seat}.webp`),
    );
  });

  it('keeps every slot at its picture aspect: no stretching', () => {
    const ratio = (key: keyof typeof ART2D): number => ART2D[key].width / ART2D[key].height;
    expect(ratio('seal-die-1')).toBe(1);
    expect(rule('.sl-die')).toContain('aspect-ratio: 1;');
    expect(ratio(SEAL_ART.hand)).toBe(120 / 80);
    expect(rule('.sl-hand')).toContain('aspect-ratio: 120 / 80;');
    expect(ratio(SEAL_ART.pen)).toBe(2);
    expect(rule('.sl-pen')).toContain('aspect-ratio: 2;');
    expect(ratio(SEAL_ART.bankNapkin)).toBe(720 / 300);
    expect(rule('.sl-bank.sl-bank-art')).toContain('aspect-ratio: 720 / 300;');
    expect(rule('.sl-bank.sl-bank-art')).toContain('center / contain no-repeat;');
    expect(ratio(SEAL_ART.napkin)).toBe(1);
    const napkin = rule(':is(.sl-napkin, .sl-copy).sl-napkin-art');
    expect(napkin).toContain('aspect-ratio: 1;');
    expect(napkin).toContain('center / contain no-repeat;');
    // The cabins fill the route panels, which have their aspect (832 : 532).
    expect(rule('.sl-route')).toContain('center / cover no-repeat;');
  });

  it('shows the die in code until all six faces are painted', () => {
    expect(dieArt(4, null)).toMatch(/^<svg viewBox="0 0 100 100"/);
    expect(dieArt(4, null).match(/<circle/g)).toHaveLength(5);
    const faces = SEAL_DIE_ART.map((key) => art2dUrl(key, '/'));
    expect(dieArt(0, faces)).toBe('<img src="/assets/art2d/seal/die-1.webp" alt="">');
    expect(dieArt(8, faces)).toBe('<img src="/assets/art2d/seal/die-3.webp" alt="">');
    expect(pictureOr(null, '<svg/>')).toBe('<svg/>');
    expect(pictureOr('/a"b.webp', '<svg/>')).toBe('<img src="/a&quot;b.webp" alt="">');
  });

  it('mirrors the painted hand so its fingers reach right like the code hand', () => {
    expect(rule('.sl-hand img')).toContain('transform: scaleX(-1);');
  });

  it('lets the painted cabins replace the CSS seats and door', () => {
    expect(rule('.sl-painted .sl-seats,\n.sl-painted .sl-door')).toContain('display: none;');
  });

  it('cuts the grey trolley out of the painted aisle exactly over the painted trolley', () => {
    const box = rule('.sl-painted .sl-trolley');
    const [left] = percent(box, 'left');
    const [top] = percent(box, 'top');
    const [width] = percent(box, 'width');
    const [height] = percent(box, 'height');
    const cut = rule('.sl-painted .sl-trolley-art');
    const [sizeX, sizeY] = percent(cut, 'background-size');
    const [posX, posY] = percent(cut, 'background-position');
    // The aisle spans the panel: 100 % of the panel is size % of the box, and a position p
    // puts the picture's left edge at (box - picture) * p, which must be -left.
    expect(sizeX).toBeCloseTo((100 / width) * 100, 1);
    expect(sizeY).toBeCloseTo((100 / height) * 100, 1);
    expect(posX).toBeCloseTo((left / (100 - width)) * 100, 1);
    expect(posY).toBeCloseTo((top / (100 - height)) * 100, 1);
    // The cut of the painted aisle is graded grey; the bank's snacks show no warm colour.
    expect(cut).toContain('filter: grayscale(1)');
  });
});
