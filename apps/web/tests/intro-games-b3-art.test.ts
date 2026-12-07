import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { DECLINE_ART } from '../src/cinematic/minigames/decline-view';
import {
  TAXI_SIGN_ART,
  TAXI_SIGN_SCALE,
  TAXI_SIGN_WINDOW_PX,
  taxiSignBox,
} from '../src/taxi/talk-view';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf-8').replace(/\r\n/g, '\n');
const taxiCss = read('../src/taxi/taxi.css');
const declineCss = read('../src/cinematic/minigames/decline.css');

/** The body of a CSS rule. */
function rule(css: string, selector: string): string {
  const from = css.indexOf(`${selector} {`);
  return css.slice(from, css.indexOf('}', from));
}

describe('CONVINCE! roof sign housing', () => {
  it('asks for the unlit housing below the asset base', () => {
    expect(art2dUrl(TAXI_SIGN_ART, '/')).toBe('/assets/art2d/minigames/convince/taxi-sign.webp');
  });

  it('shows the housing at half its pixels and its own aspect, letters in its window', () => {
    const file = ART2D[TAXI_SIGN_ART];
    const box = taxiSignBox();
    expect(box['--sign-w']).toBe(`${file.width * TAXI_SIGN_SCALE}px`);
    expect(box['--sign-h']).toBe(`${file.height * TAXI_SIGN_SCALE}px`);
    const [x, y, width, height] = TAXI_SIGN_WINDOW_PX;
    expect(x + width).toBeLessThanOrEqual(file.width);
    expect(y + height).toBeLessThanOrEqual(file.height);
    expect(box['--sign-win-x']).toBe(`${x * TAXI_SIGN_SCALE}px`);
    expect(box['--sign-win-w']).toBe(`${width * TAXI_SIGN_SCALE}px`);
    const sign = rule(taxiCss, '.taxi-talk-sign.has-art');
    expect(sign).toContain('width: var(--sign-w);');
    expect(sign).toContain('height: var(--sign-h);');
    expect(rule(taxiCss, '.taxi-talk-sign.has-art .taxi-talk-letter')).toContain(
      'width: calc(var(--sign-win-w) / 4);',
    );
    // Without the picture the dark code sign stays.
    expect(rule(taxiCss, '.taxi-talk-sign')).toContain('background: #2a2a2a;');
  });
});

describe('DECLINE! desk strip', () => {
  it('asks for the grey desk edge below the asset base', () => {
    expect(art2dUrl(DECLINE_ART.desk, '/')).toBe('/assets/art2d/minigames/decline/desk.webp');
  });

  it('repeats the seamless strip at its height, never stretched, over the code grey', () => {
    const desk = rule(declineCss, '.dc-desk.has-art');
    expect(desk).toContain('var(--desk-art) 0 0 / auto 100% repeat-x, #b9b6af;');
    expect(rule(declineCss, '.dc-desk')).toContain('#b9b6af;');
  });
});
