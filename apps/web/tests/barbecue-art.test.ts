/**
 * Monday's barbecue as data and logic (src/barbecue, docs/W1-DEMO-SPEC.md row 12): Zé's badge,
 * the price and the flag of each way to pay, his answers, the prompt at the grill and his board.
 */
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { BBQ_SPEAKER_ART, ponchaDeal, ponchaLines, ponchaPrompt } from '../src/barbecue/barbecue';
import {
  BBQ_NAMES,
  EVENING_GAG,
  GRILL_BEAT,
  GRILL_BOARD,
  PONCHA_PAID,
  PONCHA_STORY,
  PONCHA_TRUSTED,
} from '../src/barbecue/barbecue.data';
import { parseHints } from '../src/ui/controls';
import { PRICES } from '../src/wallet/prices.data';
import { SPEAKER_ART } from '../src/wallet/view';

describe('barbecue speaker portraits', () => {
  it("gives Zé his badge beside his lines, framed and sized like Dona Graça's", () => {
    expect(art2dUrl(BBQ_SPEAKER_ART.ze, '/')).toBe('/assets/art2d/portraits/ze.webp');
    const ze = ART2D[BBQ_SPEAKER_ART.ze];
    const graca = ART2D[SPEAKER_ART.kiosk];
    expect([ze.width, ze.height, ze.alpha]).toEqual([graca.width, graca.height, graca.alpha]);
    // The player tells the story without a face; Pablo has no likeness until his opt-in.
    expect(BBQ_SPEAKER_ART.you).toBeNull();
    expect(BBQ_SPEAKER_ART.pablo).toBeNull();
  });
});

describe("the poncha at Zé's grill", () => {
  it('costs 3,000 sats and leaves "poncha", or a story and leaves "poncha-story"', () => {
    expect(ponchaDeal('sats')).toEqual({ sats: PRICES.poncha.value, flag: 'poncha' });
    expect(PRICES.poncha.value).toBe(3000);
    expect(ponchaDeal('story')).toEqual({ sats: 0, flag: 'poncha-story' });
  });

  it('answers the paid poncha, the trusted one and the story, each in its own words', () => {
    expect(ponchaLines('sats', 'paid')).toBe(PONCHA_PAID);
    expect(ponchaLines('sats', 'trusted')).toBe(PONCHA_TRUSTED);
    expect(ponchaLines('story', null)).toBe(PONCHA_STORY);
    expect(PONCHA_STORY.map((line) => line.who)).toEqual(['you', 'ze']);
    expect(PONCHA_STORY.at(-1)?.text).toBe('That story was terrible. Drink anyway.');
  });

  it('offers both keys on one prompt line, as the HUD splits it into key caps', () => {
    expect(ponchaPrompt()).toBe('E: Poncha · 3,000 sats   2: A story');
    expect(parseHints(ponchaPrompt()).map((hint) => hint.key)).toEqual(['E', '2']);
  });

  it('keeps every line short and in house words, and Zé speaks first', () => {
    const lines = [
      ...GRILL_BEAT,
      ...PONCHA_PAID,
      ...PONCHA_TRUSTED,
      ...PONCHA_STORY,
      ...EVENING_GAG,
    ];
    for (const { who, text } of lines) {
      expect(BBQ_NAMES[who].length, text).toBeGreaterThan(0);
      expect(text.length, text).toBeLessThanOrEqual(100);
      expect(text, text).not.toMatch(/crypto|blockchain/i);
    }
    expect(GRILL_BEAT.map((line) => line.who)).toEqual(['ze', 'ze']);
  });

  it("writes the poncha's real price on the board, and only sats", () => {
    const poncha = GRILL_BOARD.dishes.find((dish) => dish.name === 'Poncha');
    expect(poncha?.sats).toBe(PRICES.poncha.value);
    expect(GRILL_BOARD.dishes).toHaveLength(3);
    expect(GRILL_BOARD.footer.join(' ')).toMatch(/SATS ONLY/);
  });
});
