import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import {
  BASINS,
  pour,
  SPRING,
  TERRACES_ART,
  terracesSvg,
  waterScale,
} from '../src/minigames/levada';

it('cannot draw from a dry terrace and splits three measures without creating water', () => {
  expect(pour(SPRING, 1)).toBe(SPRING);
  const watered = pour(pour(pour(SPRING, 0), 0), 1);
  expect(watered).toEqual([1, 1, 1]);
  expect(SPRING).toEqual([3, 0, 0]);
});

describe('painted terraces', () => {
  it('asks for the terraces below the asset base, in the shape of the code plate', () => {
    expect(art2dUrl(TERRACES_ART, '/')).toBe('/assets/art2d/minigames/levada-terraces.webp');
    const { width, height } = ART2D[TERRACES_ART];
    const plateUrl = new URL('../src/missions/plates/levada.svg', import.meta.url);
    const plate = readFileSync(plateUrl, 'utf-8');
    const box = /viewBox="0 0 (\d+) (\d+)"/.exec(plate)!;
    expect(width * Number(box[2])).toBe(height * Number(box[1]));
  });

  it('puts one water shape on each basin, downhill, inside the picture', () => {
    const { width, height } = ART2D[TERRACES_ART];
    expect(BASINS).toHaveLength(SPRING.length);
    let front = 0;
    let right = 0;
    for (const basin of BASINS) {
      for (const [x, y] of basin) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(height);
      }
      const lowest = Math.max(...basin.map(([, y]) => y));
      const leftmost = Math.min(...basin.map(([x]) => x));
      expect(lowest).toBeGreaterThan(front);
      expect(leftmost).toBeGreaterThan(right);
      front = lowest;
      right = Math.max(...basin.map(([x]) => x));
    }
    const svg = terracesSvg('/a.webp?x=1&y="2"');
    expect(svg.match(/data-water/g)).toHaveLength(3);
    expect(svg).toContain(`viewBox="0 0 ${width} ${height}"`);
    const href = '/a.webp?x=1&amp;y=&quot;2&quot;';
    expect(svg).toContain(`<image href="${href}" width="${width}" height="${height}"/>`);
  });

  it('fills a basin by its measures, a third each', () => {
    expect(waterScale(0)).toBe('scaleY(0)');
    expect(waterScale(1)).toBe(`scaleY(${1 / 3})`);
    expect(waterScale(3)).toBe('scaleY(1)');
    expect(waterScale(5)).toBe('scaleY(1)');
  });
});
