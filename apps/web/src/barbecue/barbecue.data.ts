/**
 * Monday's barbecue at the Câmara de Lobos harbour (docs/W1-DEMO-SPEC.md rows 11 to 14; the
 * code is src/week1/monday/bbq.ts). The chef is DECIDED as a new local; name, figure and lines
 * are a PROPOSAL (STORY-BIBLE §4.18, WRITING-GUIDE "Zé Espetada": warm, dry, few words, jokes
 * about the job, never the local as the punchline). Every line of the grill in one editable
 * file; the beats around it are in objectives/week1/monday-bbq.data.ts. Lines stay at 100
 * characters or fewer.
 */
import { PRICES } from '../wallet/prices.data';

/** Who speaks at the barbecue: Zé, the player telling the story, a tourist passing by. */
export type BbqSpeaker = 'ze' | 'you' | 'tourist' | 'pablo';

export interface BbqLine {
  readonly who: BbqSpeaker;
  readonly text: string;
}

/** The name over each speaker's line (the subtitle shows it in capitals). */
export const BBQ_NAMES: Readonly<Record<BbqSpeaker, string>> = {
  ze: 'Zé',
  you: 'You',
  tourist: 'Tourist',
  pablo: 'Pablo',
};

/** Chef, PROPOSAL: José Freitas, called Zé Espetada. */
export const CHEF = {
  name: 'Zé Espetada',
  fullName: 'José Freitas',
  confidence: 'proposal',
} as const;

/** As the poncha step starts: Zé calls the player over (row 12, built lines). */
export const GRILL_BEAT: readonly BbqLine[] = [
  { who: 'ze', text: 'Smoke on the hill means food. Oldest network on the island.' },
  { who: 'ze', text: 'Poncha? Cash, sats or a story.' },
];

/** Paid in sats (row 12, built line). */
export const PONCHA_PAID: readonly BbqLine[] = [
  { who: 'ze', text: 'Laurel stick, salt, fire. Version one. Never needed an update.' },
];

/** Short of sats: the wallet trusts, and so does Zé. */
export const PONCHA_TRUSTED: readonly BbqLine[] = [
  { who: 'ze', text: 'Short? Pay me Friday. I trusted people before the banks did.' },
];

/** The free way: the shortest story on the island (row 12; the reply is the spec's). */
export const PONCHA_STORY: readonly BbqLine[] = [
  { who: 'you', text: 'Once upon a time I had a desk job. The end.' },
  { who: 'ze', text: 'That story was terrible. Drink anyway.' },
];

/** At the taxi lane as the evening starts: the cruise herd's verdict on Câmara de Lobos. */
export const EVENING_GAG: readonly BbqLine[] = [
  { who: 'tourist', text: 'Fishing village. Done. Next.' },
];

/**
 * Not played: the welcome match moved to the courtyard (W1 spec row 7). The Pablo release guard
 * (tests/pablo-release.test.ts) pins this line as one it must find; it goes when that pin does.
 */
export const PABLO_TABLE: BbqLine = {
  who: 'pablo',
  // needs Pablo's release
  text: 'Table tennis is mandatory. Even at a barbecue. First to 3.',
};

/** The prompt at the grill; {price} is the poncha's price in sats. */
export const PONCHA_PROMPT = 'E: Poncha · {price}   2: A story';

/** Within this distance of Zé the grill offers the poncha, metres (he stands behind it). */
export const PONCHA_REACH_M = 4;

/**
 * Zé's chalkboard by the grill (art: b6-mw-grill-board, three plain bands for the words). Sats
 * at PRICES.satsPerEur; the dishes are what the doodles show. Prices other than the poncha's
 * are a PROPOSAL; nothing on the board but the poncha is sold in week 1.
 */
export const GRILL_BOARD = {
  title: 'ZÉ ESPETADA',
  dishes: [
    { name: 'Espetada', sats: 14_000 },
    { name: 'Bolo do caco', sats: 3_000 },
    { name: 'Poncha', sats: PRICES.poncha.value },
  ],
  footer: ['SATS ONLY', 'stories accepted'],
} as const;
