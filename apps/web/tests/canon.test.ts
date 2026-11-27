/**
 * Canon from Felix's design answers (2026-11-27, CLAUDE.md): the ship's name, the house
 * spellings "web5" and "NGU", and the cohort's logo on flag and signs.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hull } from '../src/mesh/boats';
import { SHIP_PLAQUE } from '../src/world/layers/harbour/ship';
import { drawSovengLogo, SOVENG_LOGO } from '../src/world/soveng-logo';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|css|html)$/.test(name) ? [path] : [];
  });
}

describe('canon', () => {
  it('names the ship Zarco\'s Drift', () => {
    expect(SHIP_PLAQUE).toContain("ZARCO'S DRIFT");
    expect(hull('pirate-ship')?.name).toBe("Zarco's Drift");
  });

  it('writes web5 and NGU, never the old spellings', () => {
    const bad = /\bweb 5\b|number go up|jolly router/i;
    const hits = sources(join(__dirname, '../src')).filter((path) =>
      bad.test(readFileSync(path, 'utf8')));
    expect(hits).toEqual([]);
  });
});

describe('logo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the brandmark proportions', () => {
    expect(SOVENG_LOGO.height / SOVENG_LOGO.width).toBeCloseTo(1.1585, 3);
  });

  it('fills the ship and both wave bars in one colour, inside the given height', () => {
    class FakePath {
      constructor(readonly d: string) {}
    }
    vi.stubGlobal('Path2D', FakePath);
    const fills: string[] = [];
    const rects: number[][] = [];
    let scale = 0;
    const g = {
      fillStyle: '',
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: (s: number) => { scale = s; },
      fill: (path: FakePath) => fills.push(path.d),
      fillRect: (...r: number[]) => rects.push(r),
    } as unknown as CanvasRenderingContext2D;
    drawSovengLogo(g, 100, 100, 200, '#f7931a');
    expect(fills).toHaveLength(2);
    expect(fills.every((d) => d.startsWith('M') && d.endsWith('Z'))).toBe(true);
    expect(rects).toHaveLength(2);
    expect(scale * SOVENG_LOGO.height).toBeCloseTo(200, 6);
    expect(g.fillStyle).toBe('#f7931a');
  });

  it('draws nothing without Path2D', () => {
    vi.stubGlobal('Path2D', undefined);
    const g = { save: vi.fn() } as unknown as CanvasRenderingContext2D;
    drawSovengLogo(g, 0, 0, 10, '#000');
    expect(g.save).not.toHaveBeenCalled();
  });
});
