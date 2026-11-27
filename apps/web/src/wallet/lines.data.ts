/**
 * Every text of the wallet in one editable file (docs/ARRIVAL-V3.md, sections 4.2 and 4.3).
 * Felix refines these later. Only "sats" is a term here, and the lines explain it by doing;
 * keys and the Timechain wait for week 1.
 */

/** The swap overlay, by where it happens. */
export const SWAP_LINES = {
  kiosk: {
    speaker: 'Dona Graça',
    title: 'Sats · Stamps · SIM cards',
    offer: "Card? The bank wants its cut first. Then you're free.",
    after: 'Euros, they print. These, nobody prints. Not even me.',
  },
  phone: {
    speaker: 'Phone',
    title: 'Swap',
    offer: "Last card swap. The bank takes its cut, then it's sats from here.",
    after: 'Sats from here on. Nobody prints them.',
  },
  /** The one button; {eur} is the amount. */
  button: 'Swap € {eur}',
  /** Shown while the idle timer runs. */
  idle: 'plays by itself in a moment',
  receipt: {
    head: 'Time-Savings Bank · Branch 384',
    swap: 'Swap',
    fee: 'Abroad fee (same currency)',
    feeForFee: 'Fee for the fee',
    total: 'Total',
    thanks: 'Thank you for your time.',
  },
  /** The toast; {sats} is the amount. */
  toastTitle: '+{sats} sats',
  toastNote: "That was the bank's last fee.",
  /** Nothing left to swap. Never a dead end: the cohort tips later. */
  empty: 'Card is empty. Sats come from tips, errands and Demo Day.',
  /** Key line per phase of the overlay. */
  keys: { offer: 'E swap · Space skip', next: 'E next · Space close' },
} as const;

/** What a seller says when the price is above the balance: never stuck. */
export const TRUST_LINE = 'Pay next time. I trust the seal.';

/** The wallet strip; the euro line belongs to the grey card. */
export const STRIP_LINES = {
  eurLabel: 'card',
  satsLabel: 'sats',
} as const;
