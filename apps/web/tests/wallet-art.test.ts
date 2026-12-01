import { describe, expect, it } from 'vitest';
import { art2dUrl } from '../src/art2d';
import { SATS_ART, SPEAKER_ART } from '../src/wallet/view';

describe('swap overlay pictures from the asset base', () => {
  it('shows Dona Graça beside her tag at the kiosk and no face for the phone', () => {
    expect(art2dUrl(SPEAKER_ART.kiosk, '/')).toBe('/assets/art2d/portraits/graca.webp');
    expect(SPEAKER_ART.phone).toBeNull();
  });

  it('puts the sats burst beside the amount', () => {
    expect(art2dUrl(SATS_ART, '/')).toBe('/assets/art2d/ui/sats-burst.webp');
  });
});
