import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PATCH_OFFSETS } from '../src/balloon/frames';
import { OPTIMISM_HONEST, occluder, visible } from '../src/balloon/shadow';

/** Game centre minus real core centre for every moved patch in layout.py. */
function layoutOffsets(): Record<string, { x: number; z: number }> {
  const all = readFileSync('../../tools/bake/collage/layout.py', 'utf8');
  const text = all.slice(all.indexOf('PATCHES:'), all.indexOf('FILL_DONORS:'));
  const out: Record<string, { x: number; z: number }> = {};
  const re =
    /PatchSpec\("(\w+)", \([^)]*\), (?:rect\((-?[\d.]+), (-?[\d.]+)\)|\((-?[\d.]+), (-?[\d.]+), (-?[\d.]+), (-?[\d.]+)\)), \((-?[\d.]+), (-?[\d.]+)\)/g;
  for (const m of text.matchAll(re)) {
    const cx = m[2] !== undefined ? Number(m[2]) : (Number(m[4]) + Number(m[6])) / 2;
    const cz = m[3] !== undefined ? Number(m[3]) : (Number(m[5]) + Number(m[7])) / 2;
    out[m[1]!] = { x: Number(m[8]) - cx, z: Number(m[9]) - cz };
  }
  return out;
}

describe('stand-in fixes for PR #4 (rehearsal only)', () => {
  it('PATCH_OFFSETS equal the layout.py patch moves', () => {
    const layout = layoutOffsets();
    expect(Object.keys(layout).length).toBe(14);
    for (const [name, want] of Object.entries(layout)) {
      expect((PATCH_OFFSETS as Record<string, unknown>)[name], name).toEqual(want);
    }
  });

  it('the earth bulge lowers a long line: a 30 m mound mid-way on 100 km blocks 160 m masts', () => {
    const cols = 101;
    const heights = new Float32Array(cols * 3);
    for (let r = 0; r < 3; r += 1) heights[r * cols + 50] = 30;
    const field = occluder(heights, cols, 3, 0, -1000, 1000);
    const a = { x: 0, z: 0, heightM: 160 };
    const b = { x: 100_000, z: 0, heightM: 160 };
    expect(visible(field, a, b, OPTIMISM_HONEST)).toBe(false);
    const flat = occluder(new Float32Array(cols * 3), cols, 3, 0, -1000, 1000);
    expect(visible(flat, a, b, OPTIMISM_HONEST)).toBe(true);
  });
});
