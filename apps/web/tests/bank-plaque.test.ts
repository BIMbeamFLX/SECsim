import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { signGlyphs } from '../src/world/layers/buildings/signGlyphs';

const source = readFileSync(
  new URL('../src/world/layers/buildings/bancoDePortugal.ts', import.meta.url),
  'utf8',
);

describe('bank pavilion plaque', () => {
  it('reads BANCO DE FIAT, never the real bank name (Felix, 2026-11-30)', () => {
    expect(source).toContain("['BANCO', 'DE', 'FIAT']");
    expect(source).not.toMatch(/'PORTUGAL'/);
  });

  it('has a glyph for every letter on the plaque', () => {
    for (const char of 'BANCODEFIAT') expect(signGlyphs[char], char).toHaveLength(7);
  });
});
