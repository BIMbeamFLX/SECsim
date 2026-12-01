import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { FIN_MARK, FIN_MARK_ART } from '../src/cinematic/assets/airliner';
import {
  ATLAS_CELLS,
  BELT_GLYPH,
  POCKET_ART,
  POCKET_BANDS,
  SIGN_GLYPH,
  SIGN_GLYPHS,
} from '../src/cinematic/scenes/cabin/atlas';
import { HAT_PRINT_ART } from '../src/cinematic/scenes/cabin/hat';
import { iconSource } from '../src/ui/icons';
import { CABIN_SIGN_ICONS } from '../src/ui/iconSlots';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf-8').replace(/\r\n/g, '\n');

describe('cabin print (ORDERS-b4.md I3 and the cabin sign glyphs)', () => {
  it('asks for the pocket print, the hat print and the tail mark below the asset base', () => {
    expect(art2dUrl(POCKET_ART.card, '/')).toBe('/assets/art2d/cabin/pocket/card.webp');
    expect(art2dUrl(POCKET_ART.magazine, '/')).toBe('/assets/art2d/cabin/pocket/magazine.webp');
    expect(art2dUrl(HAT_PRINT_ART, '/')).toBe('/assets/art2d/cabin/hat-print.webp');
    expect(art2dUrl(FIN_MARK_ART, '/')).toBe('/assets/art2d/cabin/fin-mark.webp');
    expect(ART2D[FIN_MARK_ART].alpha).toBe(true);
  });

  it('draws the pocket print at twice its cells, the words in its empty bands', () => {
    for (const name of ['card', 'magazine'] as const) {
      const [, , w, h] = ATLAS_CELLS[name];
      const file = ART2D[POCKET_ART[name]];
      expect(file.width).toBe(w * 2);
      expect(file.height).toBe(h * 2);
    }
    // Only the top 45 % peeks out of the pocket (shell.ts peekUv): both bands lie inside it.
    expect(read('../src/cinematic/scenes/cabin/shell.ts')).toContain('subUv(name, 0, 0.55, 1, 1)');
    for (const band of Object.values(POCKET_BANDS)) expect(band).toBeLessThan(0.45);
  });

  it('draws all four cabin signs from one family, Phosphor duotone', () => {
    const names = SIGN_GLYPHS.map(([name]) => name);
    expect(new Set(names)).toEqual(new Set(Object.values(CABIN_SIGN_ICONS)));
    for (const name of names) {
      expect(iconSource(name).lib).toBe('phosphor');
      expect(name).toMatch(/^cabin-/);
    }
    // EXIT and WC glyphs in the words' white, the belt strip in its warm light.
    expect(SIGN_GLYPH.colour).toBe('#f4fff6');
    expect(BELT_GLYPH.colour).toBe('#ffd9a0');
  });

  it('paints the hat print at twice its old canvas, toner grain still code', () => {
    const file = ART2D[HAT_PRINT_ART];
    expect(file.width / file.height).toBe(2);
    const hat = read('../src/cinematic/scenes/cabin/hat.ts');
    expect(hat).toMatch(/g\.drawImage\(image, 0, 0, PRINT\.w, PRINT\.h\);\n\s+tonerGrain\(g\);/);
  });

  it('puts the tail mark on the code disc, its 4 % margin outside', () => {
    const file = ART2D[FIN_MARK_ART];
    expect(file.width).toBe(file.height);
    expect(FIN_MARK.margin).toBe(0.04);
    expect(FIN_MARK.u + FIN_MARK.radius / (1 - 2 * FIN_MARK.margin)).toBeLessThan(1);
  });

  it('keeps the code atlas until the pictures and glyphs are in', () => {
    const atlas = read('../src/cinematic/scenes/cabin/atlas.ts');
    expect(atlas).toMatch(/drawAtlas\(g, \{\}\);/);
    expect(atlas).toContain('if (!card && !magazine && glyphs.every((item) => !item)) return;');
  });
});
