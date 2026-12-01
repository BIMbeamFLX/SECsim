import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { START_GATE_ART, useStartGateArt } from '../src/cinematic/engine/gate-art';

const css = readFileSync(new URL('../src/cinematic/engine/overlay.css', import.meta.url), 'utf-8');

describe('start screen backdrop', () => {
  it('asks for the grey office at night, a native 16:9 render', () => {
    expect(art2dUrl(START_GATE_ART, '/')).toBe('/assets/art2d/ui/start-gate.webp');
    const file = ART2D[START_GATE_ART];
    expect(file.width / file.height).toBeCloseTo(16 / 9, 2);
  });

  it('keeps the black comic splash when the picture cannot load', async () => {
    const touched: string[] = [];
    const gate = {
      classList: { add: (name: string) => touched.push(name) },
      style: { setProperty: (name: string) => touched.push(name) },
    } as unknown as HTMLElement;
    // This test runtime has no Image, so the picture never loads.
    expect(await useStartGateArt(gate)).toBe(false);
    expect(touched).toEqual([]);
    expect(css).toMatch(/\.cin-gate \{[^}]*radial-gradient\(ellipse at 50% 46%, #2a2016/);
  });

  it('covers the screen without stretching, under a dark wash for the words', () => {
    const rule = css.slice(css.indexOf('.cin-gate.has-art {'));
    expect(rule.slice(0, rule.indexOf('}'))).toContain('var(--gate-art) center / cover no-repeat');
    expect(rule.indexOf('radial-gradient')).toBeLessThan(rule.indexOf('var(--gate-art)'));
  });
});
