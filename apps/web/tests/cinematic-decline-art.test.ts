import { describe, expect, it } from 'vitest';
import { art2dUrl } from '../src/art2d';
import {
  CLOCK_FACE_R,
  clockFace,
  DECLINE_ART,
  flowerArt,
} from '../src/cinematic/minigames/decline-view';

describe('DECLINE! art in the grey office', () => {
  it('asks for the painted clock and flower below the asset base', () => {
    expect(art2dUrl(DECLINE_ART.clock, '/')).toBe('/assets/art2d/intro/office-clock.webp');
    expect(art2dUrl(DECLINE_ART.flower, '/')).toBe('/assets/art2d/intro/hour-flower.webp');
  });

  it('draws a grey code clock until the painted face loads', () => {
    const svg = clockFace(9 * 60);
    expect(svg).not.toContain('<image');
    expect(svg).toContain(`r="${CLOCK_FACE_R}"`);
    // Grey office: no orange in the clock (CLAUDE.md, Intro v2).
    expect(svg).not.toMatch(/#f7931a/i);
  });

  it('puts the painted face under code ticks and hands, without stretching', () => {
    const url = '/assets/art2d/intro/office-clock.webp';
    const svg = clockFace(9 * 60, url);
    expect(svg).toMatch(/<image href="\/assets\/art2d\/intro\/office-clock\.webp"[^>]*xMidYMid meet/);
    expect(svg.indexOf('<image')).toBeLessThan(svg.indexOf('<path'));
    // The painted face is blank: twelve ticks, all inside the bezel.
    const ticks = [...svg.matchAll(/<path d="M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)"/g)];
    expect(ticks).toHaveLength(12);
    for (const [, x1, y1, x2, y2] of ticks) {
      for (const [x, y] of [[x1, y1], [x2, y2]]) {
        expect(Math.hypot(Number(x) - 50, Number(y) - 50)).toBeLessThanOrEqual(CLOCK_FACE_R);
      }
    }
  });

  it('escapes the face URL', () => {
    expect(clockFace(0, 'a"b&c')).toContain('href="a&quot;b&amp;c"');
  });

  it('draws a code flower until the painted one loads', () => {
    expect(flowerArt()).toMatch(/^<svg viewBox="0 0 128 160"/);
    expect(flowerArt()).toContain('#f7931a');
    expect(flowerArt('/f.webp')).toBe('<img src="/f.webp" alt="">');
  });
});
