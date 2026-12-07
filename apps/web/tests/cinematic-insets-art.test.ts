import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { INSET_ART } from '../src/cinematic/art/insets';
import { INTRO_SHOTS } from '../src/cinematic/shots';

describe('painted insets from the asset base', () => {
  it('asks for the bank brochure at the aspect of its seat-pocket panel', () => {
    expect(art2dUrl(INSET_ART.brochure, '/')).toBe('/assets/art2d/intro/bank-brochure.webp');
    const panel = INTRO_SHOTS.find((shot) => shot.id === 's11p')?.panels?.find(
      (p) => p.id === 'brochure',
    );
    const rect = panel?.rect as readonly number[];
    const file = ART2D[INSET_ART.brochure];
    // A 16:9 page: the panel's aspect within 2 % of the painting's, so cover crops almost nothing.
    const aspect = (rect[2] * 16) / (rect[3] * 9);
    expect(Math.abs(aspect / (file.width / file.height) - 1)).toBeLessThan(0.02);
  });
});
