/**
 * Week 1's words (Felix 2026-11-26: "the words get explained, but only in week 1"). The intro
 * shows the seal stone, the biscuit tower and the 21,000,000 tin as pictures and jokes; the
 * lock-in names them once each wall is solved, in everyday words, one or two sentences each.
 * Field names and numbers beyond these stay in the Builder notebook.
 */
import type { Puzzle } from '../engine';
import type { Line } from './w1';

/** Lines added after a wall's own lines when it is solved for the first time. */
export const W1_WORDS: Readonly<Partial<Record<Puzzle, readonly Line[]>>> = {
  key: [
    {
      speaker: null,
      text: 'Word · npub: your public seal, the print anyone can check. The stone stays secret.',
    },
    {
      speaker: null,
      text: 'Word · Nostr: the same seal trick, for notes. Relays pass them on. Week 2.',
    },
  ],
  ledger: [
    {
      speaker: null,
      text: 'Word · Timechain: the shared book, every page sealed to the last. A page is a block.',
    },
  ],
  coins: [
    {
      speaker: null,
      text: 'Word · 21 million: the rule book caps bitcoin there, and every node checks it.',
    },
    {
      speaker: null,
      text: 'Word · sats: the small change. One bitcoin is 100 million sats.',
    },
  ],
};
