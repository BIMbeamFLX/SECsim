import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import {
  COURTYARD_ART,
  PADDLE_ART,
  PADDLE_HEAD,
  paddleSpriteBox,
} from '../src/minigames/pingpong/view';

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

describe('table tennis paddles', () => {
  it('asks for the near (red, from behind) and the far (black) paddle', () => {
    expect(art2dUrl(PADDLE_ART.near, '/')).toBe('/assets/art2d/minigames/paddles/near.webp');
    expect(art2dUrl(PADDLE_ART.far, '/')).toBe('/assets/art2d/minigames/paddles/far.webp');
    for (const key of Object.values(PADDLE_ART)) {
      expect([ART2D[key].width, ART2D[key].height]).toEqual([PADDLE_HEAD.size, PADDLE_HEAD.size]);
    }
  });

  it('puts the painted head where the code head was, as wide, without stretching', () => {
    const box = paddleSpriteBox(400, 300, 72);
    expect(box.w).toBeCloseTo(box.h, 9);
    const scale = box.w / PADDLE_HEAD.size;
    expect(PADDLE_HEAD.width * scale).toBeCloseTo(72, 9);
    expect(box.x + PADDLE_HEAD.x * scale).toBeCloseTo(400, 9);
    expect(box.y + PADDLE_HEAD.y * scale).toBeCloseTo(300, 9);
    // The head sits in the upper part of the picture, the handle below it.
    expect(PADDLE_HEAD.y).toBeLessThan(PADDLE_HEAD.size / 2);
  });
});
