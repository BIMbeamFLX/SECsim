import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import {
  FIELD_GUIDE_ART,
  FIELD_GUIDE_HANDS,
  fieldArtMarkup,
  HANDS_CARD,
  HANDS_CARD_ZONE_PX,
  HANDS_VIEW,
  handsMarkup,
  SWITCH_PLATE_PX,
  switchLabel,
} from '../src/cinematic/scenes/office/pages';

describe('field guide pictures (s09b)', () => {
  it('asks for the four objects and the hands below the asset base', () => {
    expect(FIELD_GUIDE_ART.map((key) => art2dUrl(key, '/'))).toEqual([
      '/assets/art2d/intro/fieldguide/calendar.webp',
      '/assets/art2d/intro/fieldguide/pizza.webp',
      '/assets/art2d/intro/fieldguide/postcard.webp',
      '/assets/art2d/intro/fieldguide/switch.webp',
    ]);
    expect(art2dUrl(FIELD_GUIDE_HANDS, '/')).toBe('/assets/art2d/intro/fieldguide/hands.webp');
  });

  it('shows each object square in its square cell, never stretched', () => {
    for (const key of FIELD_GUIDE_ART) expect(ART2D[key].width).toBe(ART2D[key].height);
    expect(fieldArtMarkup(0, '/a.webp')).toBe(
      '<image href="/a.webp" x="0" y="0" width="100" height="100"/>',
    );
    expect(fieldArtMarkup(2, null)).toContain('<rect');
  });

  it('lays the hands over the strip at their own aspect, the code card in their empty zone', () => {
    const file = ART2D[FIELD_GUIDE_HANDS];
    expect(HANDS_VIEW.width / HANDS_VIEW.height).toBeCloseTo(file.width / file.height, 6);
    const scale = file.width / HANDS_VIEW.width;
    const [zx, zy, zw, zh] = HANDS_CARD_ZONE_PX;
    expect(HANDS_CARD.x * scale).toBeGreaterThanOrEqual(zx - 1);
    expect(HANDS_CARD.y * scale).toBeGreaterThanOrEqual(zy - 1);
    expect((HANDS_CARD.x + HANDS_CARD.width) * scale).toBeLessThanOrEqual(zx + zw + 1);
    expect((HANDS_CARD.y + HANDS_CARD.height) * scale).toBeLessThanOrEqual(zy + zh + 1);
    expect(handsMarkup('/h.webp')).toContain('width="200" height="60"');
    expect(handsMarkup(null)).toContain('<path');
  });

  it("sets the switch's word on the painted plate, and on the code plate without it", () => {
    expect(switchLabel(false)).toEqual({ x: 50, y: 89, size: 9 });
    const label = switchLabel(true);
    const scale = 100 / ART2D[FIELD_GUIDE_ART[3]].width;
    const [x, y, width, height] = SWITCH_PLATE_PX;
    expect(label.x).toBeCloseTo((x + width / 2) * scale, 0);
    expect(label.y).toBeGreaterThan(y * scale + label.size * 0.6);
    expect(label.y).toBeLessThan((y + height) * scale);
  });
});
