import { describe, expect, it } from 'vitest';
import { art2dUrl } from '../src/art2d';
import { readFileSync } from 'node:fs';
import { ART2D } from '../src/art2d';
import { BANK_SEAL_ART, SATS_ART, SPEAKER_ART } from '../src/wallet/view';

describe('swap overlay pictures from the asset base', () => {
  it('shows Dona Graça beside her tag at the kiosk and no face for the phone', () => {
    expect(art2dUrl(SPEAKER_ART.kiosk, '/')).toBe('/assets/art2d/portraits/graca.webp');
    expect(SPEAKER_ART.phone).toBeNull();
  });

  it('puts the sats burst beside the amount', () => {
    expect(art2dUrl(SATS_ART, '/')).toBe('/assets/art2d/ui/sats-burst.webp');
  });

  it('heads the receipt with the grey bank seal at half its pixels', () => {
    expect(art2dUrl(BANK_SEAL_ART, '/')).toBe('/assets/art2d/ui/bank-seal.webp');
    expect(ART2D[BANK_SEAL_ART].width).toBe(64);
    const view = readFileSync(new URL('../src/wallet/view.ts', import.meta.url), 'utf8');
    expect(view).toContain("picture(head, BANK_SEAL_ART, 'wallet-receipt-seal', 32);");
  });
});
