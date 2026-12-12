/**
 * Quote slots of the intro (INTRO.md section 9.2), all in one place with their source. Felix
 * released quotes from Michael Ende's Momo (2026-11-21); their wording is only ever copied from
 * a cited source and checked against it (each note says how far), at most two sentences, and
 * shown as our own translation. Eric Hughes's manifesto is quoted verbatim in English from its
 * primary source. Every filled slot shows its credit wherever its line shows. An empty slot
 * shows our own words, which never carry an author's name. The reading "printed money is a grey
 * habit" is ours, never Ende's opinion.
 */

/** Ids of every quote slot. */
export type QuoteSlotId =
  | 'quote.momo.q1'
  | 'quote.momo.q2'
  | 'quote.momo.q3'
  | 'quote.momo.q4'
  | 'quote.momo.q5'
  | 'quote.momo.q13'
  | 'quote.manifesto.motto'
  | 'quote.manifesto.opening';

/** Compare the cited wording as UTF-8 without quotes or a trailing newline. */
type SourceText =
  | { readonly ownTranslation: false; readonly originalLanguage: 'en'; readonly original: string }
  | {
    readonly ownTranslation: true;
    readonly originalLanguage: 'de';
    readonly originalSha256: string;
    readonly originalSentences: 1 | 2;
  };

/** The displayed English wording and its source record. */
export type QuoteSource = SourceText & {
  readonly en: string;
  readonly author: string;
  readonly work: string;
  readonly year: number;
  readonly part: string;
  readonly chapter: string;
  readonly edition: string;
  readonly page: string;
  readonly sourceUrl: string;
  /** Day the wording was checked against sourceUrl, ISO date. */
  readonly checkedOn: string;
  /** The small source line shown under the quote. */
  readonly credit: string;
};

/** One slot: filled with a checked quote, or still waiting for its wording. */
export interface QuoteSlot {
  readonly id: QuoteSlotId;
  /** filled: shown; slot: waits for its wording; optional and alternative: not planned yet. */
  readonly status: 'filled' | 'slot' | 'optional' | 'alternative';
  /** Shot and place where the quote goes. */
  readonly where: string;
  /** Where the wording must be copied from before the slot can be filled. */
  readonly copyFrom: string;
  /**
   * Our own words shown while the slot is empty; null when the line that names the slot in
   * lines.ts carries the fallback.
   */
  readonly fallback: string | null;
  readonly quote: QuoteSource | null;
  /** Context for Felix. */
  readonly note: string;
}

/** Every quote slot of the intro. */
export const QUOTES: Readonly<Record<QuoteSlotId, QuoteSlot>> = {
  'quote.momo.q1': {
    id: 'quote.momo.q1',
    status: 'filled',
    where: 's26, big caption over the bay',
    copyFrom: 'Part II, The Grey Gentlemen, ch. 6, Thienemann 1973, p. 57, de.wikiquote',
    fallback: 'Your time is yours.',
    quote: {
      en: 'For time is life. And life dwells in the heart.',
      originalSha256: '8d75934040a1f7dad5cc8b74e9de7c3726e9741973e1684d27d5608def03d326',
      originalSentences: 2,
      originalLanguage: 'de',
      ownTranslation: true,
      author: 'Michael Ende',
      work: 'Momo',
      year: 1973,
      part: 'Part II, The Grey Gentlemen',
      chapter: 'Chapter 6',
      edition: 'K. Thienemann Verlag, Stuttgart 1973, ISBN 3-522-11940-1',
      page: '57',
      sourceUrl: 'https://de.wikiquote.org/wiki/Michael_Ende',
      checkedOn: '2026-11-22',
      credit: 'Michael Ende, Momo (1973) · own translation',
    },
    note:
      'Answers the riddle of c00. Seinsche (mythos-magazin.de) uses a different opening ' +
      'conjunction. Recheck the first word against a printed copy.',
  },
  'quote.momo.q2': {
    id: 'quote.momo.q2',
    status: 'slot',
    where: 'c00, replaces the three riddle captions and their credit',
    copyFrom:
      'Part II, ch. 6, first paragraph, sentence 1 (the everyday mystery, answered: time); ' +
      'de.wikiquote, and the Thienemann teaching material PDF p. 15 (worksheet A6)',
    fallback: null,
    quote: null,
    note:
      'The opening riddle remains in place. The candidate is the first sentence of Part II, ' +
      'ch. 6, Thienemann, Stuttgart 1973, ISBN 3-522-11940-1, p. 57, as for q1. The source ' +
      'entry at de.wikiquote cites the 1986 printing. SHA-256 of the German sentence in UTF-8 ' +
      'is b25007650e7d0d7ceb8e85bd1692d571b2b91467b4a1884f7899fc317ef70394. ' +
      'Our translation is "There is a great and yet quite ordinary secret." The credit reads ' +
      '"Michael Ende, Momo (1973) · own translation". ' +
      'The German original agrees across de.wikiquote, the Thienemann teaching material ' +
      '(thienemann.de, p. 15), the Thienemann press kit (presseportal.de, p. 6) and the Bern ' +
      'theatre and filmernst school packs (checked 2026-12-10). Filled, it keeps the card at ' +
      '7 s, and the riddle gives way: s13 "Twenty-one million. Ever." loses its setup.',
  },
  'quote.momo.q3': {
    id: 'quote.momo.q3',
    status: 'filled',
    where: 's02, the motivational poster of the Time-Savings Bank on the second pillar',
    copyFrom: "Fusi's shop sign, part II, first edition p. 69, de.wikiquote",
    fallback: null,
    quote: {
      en: 'Saved time is double time!',
      originalSha256: '71606d3eb53bfcc3542973943faada126e1548922f9f1ee83360f5ee68e088fc',
      originalSentences: 1,
      originalLanguage: 'de',
      ownTranslation: true,
      author: 'Michael Ende',
      work: 'Momo',
      year: 1973,
      part: 'Part II, The Grey Gentlemen',
      chapter: 'Chapter 6 (Mr Fusi hangs the sign in his shop)',
      edition: 'K. Thienemann Verlag, Stuttgart 1973, ISBN 3-522-11940-1',
      page: '69',
      sourceUrl: 'https://de.wikiquote.org/wiki/Michael_Ende',
      checkedOn: '2026-11-22',
      credit: 'Michael Ende, Momo (1973) · own translation',
    },
    note:
      'The sign Mr Fusi hangs in his shop after the agent of the Time-Savings Bank visited him. ' +
      'Here the bank hangs it on Floor 4; the poster draws its source line in the fine print. ' +
      'Fallback is office.s02.poster in lines.ts. Recheck the wording against a printed copy.',
  },
  'quote.momo.q4': {
    id: 'quote.momo.q4',
    status: 'filled',
    where: "s05, a quote box pointing at the seated Grey Gentleman's ledger",
    copyFrom:
      "The agent's speech to Mr Fusi, part II, ch. 6, first edition p. 68 (de.wikiquote), " +
      'sentences 3 and 4 of the quoted passage',
    fallback: null,
    quote: {
      en: 'Your yes is enough for us. It cannot be taken back.',
      originalSha256: '2d810f165582d3d0a1915cdd472298643d949e094a33fc2c3967cd3acfde0a4e',
      originalSentences: 2,
      originalLanguage: 'de',
      ownTranslation: true,
      author: 'Michael Ende',
      work: 'Momo',
      year: 1973,
      part: 'Part II, The Grey Gentlemen',
      chapter: 'Chapter 6 (agent no. XYQ/384/b)',
      edition: 'K. Thienemann Verlag, Stuttgart 1973, ISBN 3-522-11940-1',
      page: '68',
      sourceUrl: 'https://de.wikiquote.org/wiki/Michael_Ende',
      checkedOn: '2026-11-22',
      credit: 'Michael Ende, Momo (1973) · own translation',
    },
    note:
      'The Grey Gentlemen never speak. The narrator quotes the ledger. The word for consent ' +
      'means accepting an invitation, which DECLINE! teaches players to refuse. Wikiquote uses ' +
      'a lowercase possessive. Recheck the formal capitalisation in print. Agent 384/b is ' +
      'the source of Branch 384 and the hat bands.',
  },
  'quote.momo.q5': {
    id: 'quote.momo.q5',
    status: 'optional',
    where: 'optional, under the mg1r result',
    copyFrom:
      'End of ch. 6 (saving more, having less); Thienemann 2005 p. 78, cited by Seinsche ' +
      '(mythos-magazin.de); check in print',
    fallback: null,
    quote: null,
    note: 'Not shown while empty.',
  },
  'quote.momo.q13': {
    id: 'quote.momo.q13',
    status: 'alternative',
    where: 'alternative to q1 in s26',
    copyFrom:
      'Last sentence before the epilogue, ch. 21; school edition 2013 p. 298; Thienemann ' +
      'teaching material PDF p. 6',
    fallback: null,
    quote: null,
    note: 'Only if Felix prefers it to q1.',
  },
  'quote.manifesto.motto': {
    id: 'quote.manifesto.motto',
    status: 'filled',
    where: 'zine page Z1, the orange stamp',
    copyFrom:
      'The three-word motto in "A Cypherpunk\'s Manifesto", 9 March 1993, paragraph 9, ' +
      'sentence 1, activism.net/cypherpunk/manifesto.html',
    fallback: null,
    quote: {
      en: 'Cypherpunks write code.',
      original: 'Cypherpunks write code.',
      originalLanguage: 'en',
      ownTranslation: false,
      author: 'Eric Hughes',
      work: "A Cypherpunk's Manifesto",
      year: 1993,
      part: 'The whole essay (one part)',
      chapter: 'Paragraph 9, sentence 1',
      edition: 'Posted 9 March 1993; the web copy at activism.net',
      page: 'web page, no page numbers',
      sourceUrl: 'https://www.activism.net/cypherpunk/manifesto.html',
      checkedOn: '2026-12-10',
      credit: "Eric Hughes, A Cypherpunk's Manifesto (1993)",
    },
    note: 'Replaces our stamp zine.z1.stamp ("They don\'t ask. They write code.").',
  },
  'quote.manifesto.opening': {
    id: 'quote.manifesto.opening',
    status: 'filled',
    where: 'zine page Z2, replaces "1993: a manifesto. Private isn\'t secret."',
    copyFrom:
      'Second sentence of "A Cypherpunk\'s Manifesto", 9 March 1993 (paragraph 1, sentence 2), ' +
      'activism.net/cypherpunk/manifesto.html',
    fallback: null,
    quote: {
      en: 'Privacy is not secrecy.',
      original: 'Privacy is not secrecy.',
      originalLanguage: 'en',
      ownTranslation: false,
      author: 'Eric Hughes',
      work: "A Cypherpunk's Manifesto",
      year: 1993,
      part: 'The whole essay (one part)',
      chapter: 'Paragraph 1, sentence 2',
      edition: 'Posted 9 March 1993; the web copy at activism.net',
      page: 'web page, no page numbers',
      sourceUrl: 'https://www.activism.net/cypherpunk/manifesto.html',
      checkedOn: '2026-12-10',
      credit: "Eric Hughes, A Cypherpunk's Manifesto (1993)",
    },
    note: 'The slot keeps its old id; it holds the second sentence, the one our page paraphrased.',
  },
};

/** True if the key names a quote slot. */
export function isQuoteSlot(key: string): key is QuoteSlotId {
  return Object.hasOwn(QUOTES, key);
}

/** True once the slot carries a checked quote. */
export function isFilled(id: QuoteSlotId): boolean {
  const slot = QUOTES[id];
  return slot.status === 'filled' && slot.quote !== null;
}

/** Text a slot shows: the filled quote, else its own fallback (null: the line's fallback). */
export function quoteText(id: QuoteSlotId): string | null {
  const slot = QUOTES[id];
  return isFilled(id) && slot.quote ? slot.quote.en : slot.fallback;
}

/** Source line of a filled slot, else null (fallbacks carry no source). */
export function quoteCredit(id: QuoteSlotId): string | null {
  const slot = QUOTES[id];
  return isFilled(id) && slot.quote ? slot.quote.credit : null;
}

/** Number of sentences in a quote, counted at ., ! and ? followed by a space or the end. */
export function sentenceCount(text: string): number {
  return (text.trim().match(/[.!?](?=\s|$)/g) ?? []).length;
}
