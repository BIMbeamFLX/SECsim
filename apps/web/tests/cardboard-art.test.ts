import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, type Art2dKey, art2dUrl } from '../src/art2d';
import { SIGN_INSET_ART } from '../src/cinematic/art/insets';
import { LABEL_ART } from '../src/cinematic/assets/trailer';
import { SEAL_SIGN_ART } from '../src/cinematic/scenes/arrival/extras';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf-8').replace(/\r\n/g, '\n');

/** Width over height of a picture. */
const aspect = (key: keyof typeof ART2D): number => ART2D[key].width / ART2D[key].height;

describe('airport cardboard (ORDERS-b4.md I4, shot s22)', () => {
  it('asks for the four cardboard pictures below the asset base', () => {
    const keys: Art2dKey[] = [SEAL_SIGN_ART, SIGN_INSET_ART, LABEL_ART.crate, LABEL_ART.espresso];
    const urls = keys.map((key) => art2dUrl(key, '/'));
    expect(new Set(urls).size).toBe(4);
    for (const url of urls) expect(url).toMatch(/^\/assets\/art2d\/airport\/cardboard\/.+\.webp$/);
  });

  it('draws each label into a canvas of its own aspect, at half its pixels', () => {
    // The easel sign: canvas 384 x 276 on a 0.5 x 0.36 m plane (extras.ts).
    expect(ART2D[SEAL_SIGN_ART].width).toBe(384 * 2);
    expect(ART2D[SEAL_SIGN_ART].height).toBe(276 * 2);
    expect(Math.abs(aspect(SEAL_SIGN_ART) / (0.5 / 0.36) - 1)).toBeLessThan(0.002);
    // The trailer labels: 512 x 160 (FOR LATER) and 640 x 128 on a 0.5 x 0.1 m plate (ESPRESSO).
    expect(aspect(LABEL_ART.crate)).toBeCloseTo(512 / 160, 3);
    expect(aspect(LABEL_ART.espresso)).toBeCloseTo(640 / 128, 3);
    expect(aspect(LABEL_ART.espresso)).toBeCloseTo(0.5 / 0.1, 3);
    const trailer = read('../src/cinematic/assets/trailer.ts');
    expect(trailer).toContain("512, 160, '#1d1d1f',\n      LABEL_ART.crate);");
    expect(trailer).toContain("640, 128, '#b3261e',\n      LABEL_ART.espresso);");
  });

  it('covers the s22 panel unstretched and keeps the seal code, in the player purple', () => {
    // The panel is 0.2 x 0.37 of a 16:9 screen (shots.ts s22 'sign').
    const panel = (0.2 * 16) / (0.37 * 9);
    expect(Math.abs(aspect(SIGN_INSET_ART) / panel - 1)).toBeLessThan(0.01);
    const css = read('../src/cinematic/art/insets.css');
    const rule = css.slice(css.indexOf('.ai-sign.ai-sign-art {'));
    expect(rule.slice(0, rule.indexOf('}'))).toContain(
      'var(--ai-sign-art) center / cover no-repeat',
    );
    const insets = read('../src/cinematic/art/insets.ts');
    expect(insets).toMatch(/drawing\('ai-seal', root, sealSvg\(sealGlyph\(seed\), PURPLE\)\);/);
    const extras = read('../src/cinematic/scenes/arrival/extras.ts');
    expect(extras).toMatch(/paintSeal\(g, sealGlyph\(drawn\), SEAL_PURPLE/);
  });
});
