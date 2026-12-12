/**
 * Every talk of the game, in offer order, and the words of the talk overlay. A talk's own words
 * live in its speaker's data file: Gigi's week 1 kick-off in gigi.data.ts, Mapsky's pitch and
 * his W2 talk in mapsky.data.ts.
 */
import { KICKOFF } from './gigi.data';
import { MONEY, PITCH } from './mapsky.data';
import type { SpeakerId, TalkDef, TalkId } from './types';

export const TALKS: Readonly<Record<TalkId, TalkDef>> = {
  kickoff: KICKOFF,
  pitch: PITCH,
  money: MONEY,
};

/** Offer order: each speaker offers their talks one after the other, in this order. */
export const TALK_ORDER: readonly TalkId[] = ['kickoff', 'pitch', 'money'];

/** Every speaker, in the order of their first talk. */
export const SPEAKERS: readonly SpeakerId[] = [
  ...new Set(TALK_ORDER.map((id) => TALKS[id].speaker)),
];

/** UI strings of the talk overlay. */
export const UI = {
  keys: [
    ['Space', 'next'],
    ['← →', 'slides'],
    ['1–3', 'choose'],
    ['B', 'Builder note'],
    ['S', 'skip'],
    ['Esc', 'leave'],
  ] as const,
  builderLabel: 'Builder note (optional)',
  confidence: { high: 'Confidence: high', medium: 'Confidence: medium' },
  source: 'Source:',
  slide: 'Slide',
  autoPick: 'Nobody answers? Someone will.',
  skipTitle: 'Skipped. The three best lines:',
  // Every talk's card names the annex: the kick-off, the pitch and the money talk.
  skipClose: 'Space · back to the annex',
} as const;
