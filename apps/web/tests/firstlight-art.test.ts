import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { STICKER_ART, STICKER_PX } from '../src/mesh/hud';
import { SIGN_GLYPHS, signGlyph, signTone } from '../src/mesh/view';
import { iconDocument } from '../src/ui/iconCanvas';
import { SIGN_GLYPH_ICONS } from '../src/ui/iconSlots';

const read = (path: string): string =>
  readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf-8');

describe('First Light pictures (ORDERS-b3.md D2)', () => {
  it('shows the three sticker badges, square and never larger than painted', () => {
    for (const kind of ['under', 'par', 'over'] as const) {
      expect(art2dUrl(STICKER_ART[kind], '/')).toBe(`/assets/art2d/mesh/stickers/${kind}.webp`);
      const file = ART2D[STICKER_ART[kind]];
      expect(file.width).toBe(file.height);
      expect(STICKER_PX.stamp).toBeLessThanOrEqual(file.width);
    }
    const hud = read('mesh/hud.ts');
    expect(hud).toContain('stickerPicture(badge, model.sticker.kind, STICKER_PX.card);');
    expect(hud).toContain('if (kind) stickerPicture(stampNode, kind, STICKER_PX.stamp);');
    expect(read('mesh/index.ts')).toContain('hud.stamp(shown.name, shown.note, shown.kind);');
  });

  it('draws every sign glyph from its slot icon in the sign ink', () => {
    expect(SIGN_GLYPHS).toHaveLength(6);
    for (const kind of ['hill', 'roof', 'far', 'low', 'flipped', 'note'] as const) {
      const glyph = signGlyph(kind);
      expect(glyph.icon).toBe(SIGN_GLYPH_ICONS[kind]);
      expect(iconDocument(glyph.icon, glyph.paint)).toContain(`color="${signTone(kind)}"`);
    }
    expect(signTone('note')).toBe('#f7931a');
    expect(signTone('roof')).toBe('#c2272d');
    // The code drawing stays the fallback until the icons decode.
    expect(read('mesh/view.ts')).toContain('if (lastSigns.length > 0) setSigns(lastSigns);');
  });
});
