import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { BBQ_SPEAKER_ART } from '../src/barbecue/barbecue';
import { SPEAKER_ART } from '../src/wallet/view';

describe('barbecue speaker portraits', () => {
  it("gives Zé his badge beside his lines, framed and sized like Dona Graça's", () => {
    expect(art2dUrl(BBQ_SPEAKER_ART.ze, '/')).toBe('/assets/art2d/portraits/ze.webp');
    const ze = ART2D[BBQ_SPEAKER_ART.ze];
    const graca = ART2D[SPEAKER_ART.kiosk];
    expect([ze.width, ze.height, ze.alpha]).toEqual([graca.width, graca.height, graca.alpha]);
    // Pablo has no likeness until his opt-in.
    expect(BBQ_SPEAKER_ART.pablo).toBeNull();
  });
});
