/**
 * Monday's barbecue as logic (docs/W1-DEMO-SPEC.md row 12): what a poncha costs and leaves,
 * what Zé answers to each way of paying, the prompt at the grill and the portrait beside his
 * lines. The week 1 part (week1/monday/bbq.ts) plays it. The poncha never blocks: a short
 * balance is trusted (wallet pay()), and a story is always free.
 */
import type { Art2dKey } from '../art2d';
import type { PayOutcome } from '../wallet/logic';
import { formatSats } from '../wallet/logic';
import { PRICES } from '../wallet/prices.data';
import type { W1Flag } from '../week1/flags';
import {
  type BbqLine,
  type BbqSpeaker,
  PONCHA_PAID,
  PONCHA_PROMPT,
  PONCHA_STORY,
  PONCHA_TRUSTED,
} from './barbecue.data';

/**
 * Portrait beside a speaker's lines, like Dona Graça's on the swap (wallet/view.ts SPEAKER_ART):
 * Zé's badge (b4-ze, crew portrait framing, 160 px). The player and a passing tourist speak
 * without one; Pablo has no likeness until his opt-in. Shown once the subtitles carry a
 * portrait; today the name stands over the line.
 */
export const BBQ_SPEAKER_ART = {
  ze: 'portraits-ze',
  you: null,
  tourist: null,
  pablo: null,
} as const satisfies Record<BbqSpeaker, Art2dKey | null>;

/** How the player pays for the poncha: E pays sats, 2 tells a story. */
export type PonchaWay = 'sats' | 'story';

/** What a way of paying costs and the week 1 flag it leaves. */
export interface PonchaDeal {
  sats: number;
  flag: W1Flag;
}

/** The deal of a way of paying: 3,000 sats and "poncha", or nothing and "poncha-story". */
export function ponchaDeal(how: PonchaWay): PonchaDeal {
  return how === 'sats'
    ? { sats: PRICES.poncha.value, flag: 'poncha' }
    : { sats: 0, flag: 'poncha-story' };
}

/** Zé's answer: to the paid poncha, to a trusted one (short of sats), or the story. */
export function ponchaLines(how: PonchaWay, outcome: PayOutcome | null): readonly BbqLine[] {
  if (how === 'story') return PONCHA_STORY;
  return outcome === 'trusted' ? PONCHA_TRUSTED : PONCHA_PAID;
}

/** The prompt at the grill: "E: Poncha · 3,000 sats   2: A story". */
export function ponchaPrompt(): string {
  return PONCHA_PROMPT.replace('{price}', formatSats(PRICES.poncha.value));
}
