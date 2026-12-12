/**
 * The notice board at 06:00 in the dawn courtyard (docs/W1-DEMO-SPEC.md row 17, section 3.4):
 * the three built notices of interiors/courier.ts, unchanged, and a fourth card, Gigi's signed
 * shipping notice with the crate code. A model without the page: the room's encounter
 * (interiors/encounters.ts) draws the cards and shows what this says, and the heist's debug
 * calls use the same model, so both tell the heist through the same events (week1/events.ts):
 * "notice-checked" ({ lgtm } says who found the forgery) and "shipping-read".
 */
import { checkNotice, NOTICES } from '../../interiors/courier';
import { KEYS } from '../../lockin/rooms/w1';
import { emitW1 } from '../events';
import { DAWN, SHIPPING } from './lines.data';

/** Which card of the board: Gigi's Monday notice, the two forgeries, the shipping notice. */
export type DawnNotice = 'gigi' | 'brainorb' | 'replacement' | 'shipping';

/** One card: its heading, its words, the seal print on it. */
export interface DawnCard {
  readonly id: DawnNotice;
  readonly label: string;
  readonly text: string;
  readonly signer: string;
}

/**
 * The cards in the order they hang: the built three, then the shipping notice. Each hangs under
 * Gigi's name and picture, posted as an order of the W1 captain, so each waits for his release.
 */
export const DAWN_CARDS: readonly DawnCard[] = [
  // needs Gigi's release
  { id: 'gigi', label: 'Monday · Gigi', text: NOTICES[0].text, signer: NOTICES[0].signer },
  // needs Gigi's release
  { id: 'brainorb', label: 'New notice · Gigi', text: NOTICES[1].text, signer: NOTICES[1].signer },
  {
    id: 'replacement',
    // needs Gigi's release
    label: 'Replacement · Gigi',
    text: NOTICES[2].text,
    signer: NOTICES[2].signer,
  },
  // needs Gigi's release
  { id: 'shipping', label: SHIPPING.label, text: SHIPPING.text, signer: KEYS.captain.print },
];

/** The answer to comparing name and picture on one of the built notices. */
// needs Gigi's release
export const COMPARE_LINE = 'Both match Gigi. At 06:00 the cat is your only opponent.';

/** What notice-checked carries: true if LGTM found the forgery, not the player. */
export interface NoticeChecked {
  lgtm: boolean;
}

/** One visit at the board: each call returns the lines to show, in order. */
export interface DawnBoard {
  /** Compare the name and the picture on card i. */
  compare(i: number): string[];
  /** Check the seal on card i. */
  seal(i: number): string[];
  /** The minute at the board is up: LGTM checks the seals, unless a forgery was found. */
  wait(): string[];
  /** True once a forgery was found here, by the player or by LGTM. */
  readonly found: boolean;
}

/** A visit at the board; emit tells the heist (the module's emitter by default). */
export function createDawnBoard(
  emit: (event: string, data?: unknown) => void = emitW1,
): DawnBoard {
  let found = false;
  let compared = 0;
  let shipped = false;

  /** A forgery is found: once per visit, by the player or by LGTM. */
  function find(lgtm: boolean): boolean {
    if (found) return false;
    found = true;
    const data: NoticeChecked = { lgtm };
    emit('notice-checked', data);
    return true;
  }

  function readShipping(): void {
    if (shipped) return;
    shipped = true;
    emit('shipping-read');
  }

  function lgtm(): string[] {
    return find(true) ? [DAWN.lgtm] : [];
  }

  return {
    compare(i: number): string[] {
      const card = DAWN_CARDS[i];
      if (!card) return [];
      if (card.id === 'shipping') readShipping();
      compared += 1;
      const line = card.id === 'shipping' ? SHIPPING.compare : COMPARE_LINE;
      return compared >= DAWN.lgtmChecks ? [line, ...lgtm()] : [line];
    },
    seal(i: number): string[] {
      const card = DAWN_CARDS[i];
      if (!card) return [];
      if (card.id === 'shipping') {
        readShipping();
        return [SHIPPING.seal];
      }
      const note = NOTICES[i];
      if (card.id !== 'gigi') find(false);
      return [checkNotice(note)];
    },
    wait: lgtm,
    get found(): boolean {
      return found;
    },
  };
}
