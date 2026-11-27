/**
 * The wallet without rendering: euros on the grey card, sats in the phone, swap, pay, card
 * fees and the day tally. Euros are whole cents, sats whole sats. Every step returns a new
 * state; nothing here can leave the player stuck (docs/ARRIVAL-V3.md, section 4.3).
 */
import { PRICES, SWAP_TIMING } from './prices.data';

/** Where a swap happens: Dona Graça's kiosk or the phone (anywhere, later). */
export type SwapVia = 'kiosk' | 'phone';

/** One line of the wallet's history. */
export type WalletEntry =
  | {
      kind: 'swap';
      day: string;
      via: SwapVia;
      eurCents: number;
      feeCents: number;
      sats: number;
    }
  | { kind: 'card'; day: string; what: string; eurCents: number; feeCents: number }
  | { kind: 'sats'; day: string; what: string; sats: number; feeSats: number }
  | { kind: 'trusted'; day: string; what: string; sats: number }
  | { kind: 'income'; day: string; what: string; sats: number };

/** Balances and history. */
export interface WalletState {
  eurCents: number;
  sats: number;
  log: readonly WalletEntry[];
}

/** The card's two fees on an amount, in cents. */
export interface CardFees {
  feeCents: number;
  feeForFeeCents: number;
  totalCents: number;
}

/** What the bank's receipt shows after a swap. */
export interface SwapReceipt {
  via: SwapVia;
  eurCents: number;
  fees: CardFees;
  sats: number;
}

/** How a payment in sats ended: paid, or the seller trusted the seal (never stuck). */
export type PayOutcome = 'paid' | 'trusted';

/** True once the wallet holds a swap (the arrival's, at the latest). */
export function hasSwapped(state: WalletState): boolean {
  return state.log.some((entry) => entry.kind === 'swap');
}

/** A fresh wallet: the last salary on the card, no sats. */
export function createWalletState(salaryEur: number = PRICES.salary.value): WalletState {
  return { eurCents: Math.round(salaryEur * 100), sats: 0, log: [] };
}

/** The card's fees on an amount: the abroad fee, then the fee for the fee. */
export function cardFees(eurCents: number): CardFees {
  const amount = Math.max(0, Math.round(eurCents));
  const feeCents = Math.round(amount * PRICES.cardFeeRate.value);
  const feeForFeeCents = Math.round(feeCents * PRICES.feeForFeeRate.value);
  return { feeCents, feeForFeeCents, totalCents: feeCents + feeForFeeCents };
}

/** The largest whole-euro amount (at most wantEur) the card can swap with its fees. */
export function swappableEur(state: WalletState, wantEur: number = PRICES.swap.value): number {
  let eur = Math.max(0, Math.floor(wantEur));
  while (eur > 0 && eur * 100 + cardFees(eur * 100).totalCents > state.eurCents) eur -= 1;
  return eur;
}

/**
 * Swap euros into sats at the game rate. Takes what the card can still carry, so a short card
 * swaps less instead of failing; an empty card returns a null receipt and the same state.
 */
export function swap(
  state: WalletState,
  wantEur: number = PRICES.swap.value,
  day = '',
  via: SwapVia = 'kiosk',
): { state: WalletState; receipt: SwapReceipt | null } {
  const eur = swappableEur(state, wantEur);
  if (eur <= 0) return { state, receipt: null };
  const eurCents = eur * 100;
  const fees = cardFees(eurCents);
  const sats = eur * PRICES.satsPerEur.value;
  const entry: WalletEntry = { kind: 'swap', day, via, eurCents, feeCents: fees.totalCents, sats };
  return {
    state: {
      eurCents: state.eurCents - eurCents - fees.totalCents,
      sats: state.sats + sats,
      log: [...state.log, entry],
    },
    receipt: { via, eurCents, fees, sats },
  };
}

/**
 * Pay a price in sats plus the Lightning fee. Above the balance the seller lets it go ("Pay
 * next time"): the balance never blocks progress.
 */
export function pay(
  state: WalletState,
  what: string,
  sats: number,
  day = '',
): { state: WalletState; outcome: PayOutcome } {
  const price = Math.max(0, Math.round(sats));
  const feeSats = PRICES.lightningFee.value;
  if (price + feeSats > state.sats) {
    const entry: WalletEntry = { kind: 'trusted', day, what, sats: price };
    return { state: { ...state, log: [...state.log, entry] }, outcome: 'trusted' };
  }
  const entry: WalletEntry = { kind: 'sats', day, what, sats: price, feeSats };
  return {
    state: { ...state, sats: state.sats - price - feeSats, log: [...state.log, entry] },
    outcome: 'paid',
  };
}

/** Pay in euros by card, with both fees. A short card is trusted too. */
export function payByCard(
  state: WalletState,
  what: string,
  eurCents: number,
  day = '',
): { state: WalletState; outcome: PayOutcome } {
  const amount = Math.max(0, Math.round(eurCents));
  const fees = cardFees(amount);
  if (amount + fees.totalCents > state.eurCents) {
    const sats = Math.round((amount / 100) * PRICES.satsPerEur.value);
    const entry: WalletEntry = { kind: 'trusted', day, what, sats };
    return { state: { ...state, log: [...state.log, entry] }, outcome: 'trusted' };
  }
  const entry: WalletEntry = { kind: 'card', day, what, eurCents: amount, feeCents: fees.totalCents };
  return {
    state: {
      ...state,
      eurCents: state.eurCents - amount - fees.totalCents,
      log: [...state.log, entry],
    },
    outcome: 'paid',
  };
}

/** Sats that come in: a tip, an errand, a Demo Day zap. */
export function receive(state: WalletState, what: string, sats: number, day = ''): WalletState {
  const amount = Math.max(0, Math.round(sats));
  if (amount === 0) return state;
  const entry: WalletEntry = { kind: 'income', day, what, sats: amount };
  return { ...state, sats: state.sats + amount, log: [...state.log, entry] };
}

/** One day on the day card. */
export interface DayTally {
  /** What was paid in sats that day, in order ("taxi", "taxi", "poncha"). */
  paidInSats: string[];
  /** Card uses that day: swaps and card payments. */
  cardUses: number;
  /** The bank's cut so far, all days up to and including this one, in cents. */
  bankCutCents: number;
  satsSpent: number;
  satsReceived: number;
}

/** The tally of one day; the bank's cut counts every day up to it. */
export function dayTally(state: WalletState, day: string): DayTally {
  const tally: DayTally = {
    paidInSats: [],
    cardUses: 0,
    bankCutCents: 0,
    satsSpent: 0,
    satsReceived: 0,
  };
  const last = state.log.reduce((at, entry, i) => (entry.day === day ? i : at), -1);
  state.log.forEach((entry, i) => {
    if ((entry.kind === 'swap' || entry.kind === 'card') && i <= last) {
      tally.bankCutCents += entry.feeCents;
    }
    if (entry.day !== day) return;
    if (entry.kind === 'swap' || entry.kind === 'card') tally.cardUses += 1;
    else if (entry.kind === 'sats') {
      tally.paidInSats.push(entry.what);
      tally.satsSpent += entry.sats + entry.feeSats;
    } else if (entry.kind === 'income') tally.satsReceived += entry.sats;
  });
  return tally;
}

const GROUPED = new Intl.NumberFormat('en-GB');
const CENTS = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "€ 2,384.00". */
export function formatEur(cents: number): string {
  return `€ ${CENTS.format(cents / 100)}`;
}

/** "86,496 sats". */
export function formatSats(sats: number): string {
  return `${GROUPED.format(sats)} sats`;
}

/** The wallet strip in one line: "€ 2,384.00 · 0 sats". */
export function walletLine(state: Pick<WalletState, 'eurCents' | 'sats'>): string {
  return `${formatEur(state.eurCents)} · ${formatSats(state.sats)}`;
}

/** Fill {name} slots of a line. */
export function fillLine(line: string, values: Record<string, string | number>): string {
  return line.replace(/\{(\w+)\}/g, (all, key: string) =>
    key in values ? String(values[key]) : all,
  );
}

/** Read a saved wallet; null when missing or broken (then the game starts a fresh one). */
export function parseWalletSave(text: string | null): WalletState | null {
  if (!text) return null;
  try {
    const data = JSON.parse(text) as Partial<WalletState>;
    const whole = (value: unknown): value is number =>
      typeof value === 'number' && Number.isInteger(value) && value >= 0;
    if (!whole(data.eurCents) || !whole(data.sats) || !Array.isArray(data.log)) return null;
    const log = data.log.filter(
      (entry): entry is WalletEntry =>
        typeof entry === 'object' && entry !== null && typeof entry.kind === 'string',
    );
    return { eurCents: data.eurCents, sats: data.sats, log };
  } catch {
    return null;
  }
}

/** Phase of the swap overlay. */
export type SwapPhase = 'closed' | 'offer' | 'receipt' | 'done';

/** The swap overlay as a small state machine: offer, receipt, done, closed. */
export interface SwapFlow {
  readonly phase: SwapPhase;
  readonly via: SwapVia;
  /** Seconds left before the phase moves on by itself. */
  readonly leftS: number;
  readonly receipt: SwapReceipt | null;
}

/** A closed flow. */
export const CLOSED_FLOW: SwapFlow = { phase: 'closed', via: 'kiosk', leftS: 0, receipt: null };

/** Open the overlay on its one button. */
export function openSwap(via: SwapVia = 'kiosk'): SwapFlow {
  return { phase: 'offer', via, leftS: SWAP_TIMING.idleS, receipt: null };
}

/**
 * One step of the swap overlay. `press` is E (or a click), `skip` Space. On the offer, a press
 * or the idle timer swaps; the receipt and the done card move on by time or by a press; skip
 * swaps at once if needed and closes. Returns the new flow and wallet.
 */
export function stepSwap(
  flow: SwapFlow,
  wallet: WalletState,
  input: { dt: number; press?: boolean; skip?: boolean; day?: string },
): { flow: SwapFlow; wallet: WalletState } {
  if (flow.phase === 'closed') return { flow, wallet };
  const doSwap = (): { flow: SwapFlow; wallet: WalletState } => {
    const result = swap(wallet, PRICES.swap.value, input.day ?? '', flow.via);
    return {
      flow: { ...flow, phase: 'receipt', leftS: SWAP_TIMING.receiptS, receipt: result.receipt },
      wallet: result.state,
    };
  };
  if (input.skip) {
    const swapped = flow.phase === 'offer' ? doSwap() : { flow, wallet };
    return { flow: CLOSED_FLOW, wallet: swapped.wallet };
  }
  const leftS = flow.leftS - Math.max(0, input.dt);
  const moveOn = input.press === true || leftS <= 0;
  if (!moveOn) return { flow: { ...flow, leftS }, wallet };
  if (flow.phase === 'offer') return doSwap();
  if (flow.phase === 'receipt') {
    return { flow: { ...flow, phase: 'done', leftS: SWAP_TIMING.doneS }, wallet };
  }
  return { flow: CLOSED_FLOW, wallet };
}
