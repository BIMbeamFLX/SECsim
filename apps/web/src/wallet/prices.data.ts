/**
 * THE one data file of the game's money: every price and rate, each with its unit, where it
 * comes from and how far it can be trusted. Code reads `value` only. All of it is fiction: a
 * fixed game rate, never a live price, no chart (docs/ARRIVAL-V3.md, section 4.3).
 *
 * DECIDED placeholders come from Felix's arrival v3 answers (CLAUDE.md, 2026-11-27, D12);
 * PROPOSAL rows are Claude's and wait for his word.
 */

/** How far a value can be trusted. */
export type PriceConfidence = 'placeholder' | 'proposal';

/** One price or rate with its provenance. */
export interface Price {
  value: number;
  unit: string;
  /** Where the value comes from, in one line; never shown. */
  source: string;
  confidence: PriceConfidence;
}

const D12 = 'Felix 2026-11-27, arrival v3 answers (D12)';

/** Every number of the wallet. */
export const PRICES = {
  /** The last salary on the grey Time-Savings Bank card; 384 is the BUILT branch number. */
  salary: { value: 2384, unit: 'EUR', source: D12, confidence: 'placeholder' },
  /** Fixed game rate. */
  satsPerEur: { value: 1000, unit: 'sats/EUR', source: D12, confidence: 'placeholder' },
  /** What the kiosk swaps in one go. */
  swap: { value: 100, unit: 'EUR', source: D12, confidence: 'placeholder' },
  /** "Abroad fee (same currency)": share of every card amount. 2.75 EUR on 100 EUR. */
  cardFeeRate: {
    value: 0.0275,
    unit: 'share of amount',
    source: 'ARRIVAL-V3 4.2 receipt (2.75 EUR on 100 EUR); satire, not a real tariff',
    confidence: 'proposal',
  },
  /** "Fee for the fee": share of the abroad fee, rounded to the cent. 0.21 EUR on 2.75 EUR. */
  feeForFeeRate: {
    value: 0.075,
    unit: 'share of fee',
    source: 'ARRIVAL-V3 4.2 receipt (0.21 EUR on 2.75 EUR); satire',
    confidence: 'proposal',
  },
  /** Lightning fee, shown on every payment. */
  lightningFee: { value: 1, unit: 'sats', source: 'ARRIVAL-V3 4.3', confidence: 'proposal' },
  /** Taxi to or from the airport (fast travel later, not on day 1). */
  taxiAirport: { value: 35000, unit: 'sats', source: D12, confidence: 'placeholder' },
  /** Any taxi ride in the bay; Câmara de Lobos counts as one. */
  taxiBay: { value: 5000, unit: 'sats', source: D12, confidence: 'placeholder' },
  /** Unlocking a rental e-scooter for the Monday Walk. */
  eScooter: { value: 500, unit: 'sats', source: 'ARRIVAL-V3 4.3 [F]', confidence: 'proposal' },
  poncha: { value: 3000, unit: 'sats', source: 'ARRIVAL-V3 4.3', confidence: 'proposal' },
  bica: { value: 1000, unit: 'sats', source: 'ARRIVAL-V3 4.3', confidence: 'proposal' },
  nata: { value: 1500, unit: 'sats', source: 'ARRIVAL-V3 4.3', confidence: 'proposal' },
  /** One kilo of coffee for Friday's demo, at the Market Hall on Tuesday (the heist). */
  coffeeBag: {
    value: 10000,
    unit: 'sats',
    source: 'W1-DEMO-SPEC row 15 (P4 proposal)',
    confidence: 'proposal',
  },
  /** Optional Tuesday add-on for the flat's after-hours story, paid with the coffee. */
  ofen: { value: 1000, unit: 'sats', source: 'Week 1 fictional market', confidence: 'proposal' },
  /** The B-word jar: one sat per slip (docs/GAME-DESIGN.md, section 8). */
  bWordJar: { value: 1, unit: 'sats', source: 'GAME-DESIGN 8, BUILT gag', confidence: 'proposal' },
} as const satisfies Record<string, Price>;

/** Name of a price in PRICES. */
export type PriceId = keyof typeof PRICES;

/** Seconds of the swap overlay: idle before it plays by itself, receipt, toast. */
export const SWAP_TIMING = {
  idleS: 6,
  receiptS: 3.5,
  doneS: 3.5,
} as const;
