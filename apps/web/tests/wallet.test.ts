import { describe, expect, it } from 'vitest';
import { STRIP_LINES, SWAP_LINES, TRUST_LINE } from '../src/wallet/lines.data';
import { walletParams } from '../src/wallet';
import {
  cardFees,
  CLOSED_FLOW,
  createWalletState,
  dayTally,
  formatEur,
  formatSats,
  hasSwapped,
  openSwap,
  parseWalletSave,
  pay,
  payByCard,
  receive,
  stepSwap,
  swap,
  swappableEur,
  walletLine,
  type WalletState,
} from '../src/wallet/logic';
import { PRICES, SWAP_TIMING } from '../src/wallet/prices.data';

/**
 * Sunday's swap and Monday's payments (docs/W1-DEMO-SPEC.md 1, "Wallet"): the kick, the
 * poncha and the taxi home. Nobody takes a taxi to the Lido: the Walk starts at the cowork.
 */
function sundayAndMonday(): WalletState {
  let wallet = swap(createWalletState(), PRICES.swap.value, 'sunday', 'kiosk').state;
  wallet = pay(wallet, 'e-scooter', PRICES.eScooter.value, 'monday').state;
  wallet = pay(wallet, 'poncha', PRICES.poncha.value, 'monday').state;
  wallet = pay(wallet, 'taxi', PRICES.taxiBay.value, 'monday').state;
  return wallet;
}

describe('prices.data', () => {
  it('gives every price a value, a unit, a source and a confidence', () => {
    for (const [id, price] of Object.entries(PRICES)) {
      expect(Number.isFinite(price.value), id).toBe(true);
      expect(price.value, id).toBeGreaterThan(0);
      expect(price.unit, id).not.toBe('');
      expect(price.source, id).not.toBe('');
      expect(['placeholder', 'proposal'], id).toContain(price.confidence);
    }
  });

  it("holds Felix's D12 numbers", () => {
    expect(PRICES.salary.value).toBe(2384);
    expect(PRICES.satsPerEur.value).toBe(1000);
    expect(PRICES.swap.value).toBe(100);
    expect(PRICES.taxiAirport.value).toBe(35000);
    expect(PRICES.taxiBay.value).toBe(5000);
  });
});

describe('wallet arithmetic', () => {
  it('starts with the last salary and no sats', () => {
    const wallet = createWalletState();
    expect(walletLine(wallet)).toBe('€ 2,384.00 · 0 sats');
  });

  it('charges 2.75 € and 0.21 € on a 100 € card use', () => {
    expect(cardFees(10000)).toEqual({ feeCents: 275, feeForFeeCents: 21, totalCents: 296 });
  });

  it('swaps 100 € into 100,000 sats with the receipt', () => {
    const { state, receipt } = swap(createWalletState(), 100, 'sunday', 'kiosk');
    expect(receipt).toEqual({
      via: 'kiosk',
      eurCents: 10000,
      fees: { feeCents: 275, feeForFeeCents: 21, totalCents: 296 },
      sats: 100000,
    });
    expect(state.sats).toBe(100000);
    expect(formatEur(state.eurCents)).toBe('€ 2,281.04');
  });

  it('ends Monday on 2,281.04 € and 91,497 sats', () => {
    const wallet = sundayAndMonday();
    expect(wallet.eurCents).toBe(228104);
    // 100,000 - 501 (kick) - 3,001 (poncha) - 5,001 (taxi home).
    expect(wallet.sats).toBe(91497);
    expect(walletLine(wallet)).toBe('€ 2,281.04 · 91,497 sats');
  });

  it('adds one sat of Lightning fee to every payment', () => {
    const { state } = pay({ eurCents: 0, sats: 1001, log: [] }, 'bica', PRICES.bica.value);
    expect(state.sats).toBe(0);
    expect(state.log.at(-1)).toMatchObject({ kind: 'sats', sats: 1000, feeSats: 1 });
  });

  it('pays by card with both fees', () => {
    const { state, outcome } = payByCard(createWalletState(), 'souvenir', 1000, 'sunday');
    expect(outcome).toBe('paid');
    // 10.00 € + 0.28 € + 0.02 €.
    expect(state.eurCents).toBe(238400 - 1000 - 28 - 2);
  });

  it('formats sats with thousands separators', () => {
    expect(formatSats(86496)).toBe('86,496 sats');
    expect(formatSats(0)).toBe('0 sats');
  });
});

describe('never stuck', () => {
  it('lets a price above the balance go, and keeps the balance', () => {
    const empty = createWalletState();
    const { state, outcome } = pay(empty, 'taxi', PRICES.taxiAirport.value, 'monday');
    expect(outcome).toBe('trusted');
    expect(state.sats).toBe(0);
    expect(state.log.at(-1)).toMatchObject({ kind: 'trusted', what: 'taxi' });
    expect(TRUST_LINE.length).toBeLessThanOrEqual(100);
  });

  it('trusts the price plus fee exactly one sat short', () => {
    expect(pay({ eurCents: 0, sats: 5000, log: [] }, 'taxi', 5000).outcome).toBe('trusted');
    expect(pay({ eurCents: 0, sats: 5001, log: [] }, 'taxi', 5000).outcome).toBe('paid');
  });

  it('swaps less from a short card instead of failing', () => {
    const short: WalletState = { eurCents: 5000, sats: 0, log: [] };
    expect(swappableEur(short)).toBe(48);
    const { state, receipt } = swap(short, 100);
    expect(receipt?.eurCents).toBe(4800);
    expect(state.eurCents).toBeGreaterThanOrEqual(0);
  });

  it('returns no receipt and the same state on an empty card', () => {
    const empty: WalletState = { eurCents: 0, sats: 12, log: [] };
    const result = swap(empty, 100);
    expect(result.receipt).toBeNull();
    expect(result.state).toBe(empty);
  });

  it('trusts a card payment the card cannot carry', () => {
    const { state, outcome } = payByCard({ eurCents: 100, sats: 0, log: [] }, 'x', 10000);
    expect(outcome).toBe('trusted');
    expect(state.eurCents).toBe(100);
  });

  it('never goes below zero over many random payments', () => {
    let wallet = sundayAndMonday();
    let seed = 7;
    for (let i = 0; i < 500; i += 1) {
      seed = (seed * 48271) % 2147483647;
      wallet = pay(wallet, 'thing', seed % 40000).state;
      if (i % 50 === 0) wallet = receive(wallet, 'tip', 2100);
      expect(wallet.sats).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('day tally', () => {
  it('lists Monday in sats and keeps the bank cut at 2.96 €', () => {
    const wallet = sundayAndMonday();
    const sunday = dayTally(wallet, 'sunday');
    expect(sunday).toMatchObject({ cardUses: 1, bankCutCents: 296, paidInSats: [] });
    const monday = dayTally(wallet, 'monday');
    expect(monday.paidInSats).toEqual(['e-scooter', 'poncha', 'taxi']);
    expect(monday.cardUses).toBe(0);
    expect(monday.bankCutCents).toBe(296);
    expect(monday.satsSpent).toBe(8503);
  });

  it('counts income', () => {
    const wallet = receive(createWalletState(), 'Demo Day zap', 2100, 'friday');
    expect(dayTally(wallet, 'friday').satsReceived).toBe(2100);
  });
});

describe('save', () => {
  it('reads back what it wrote', () => {
    const wallet = sundayAndMonday();
    expect(parseWalletSave(JSON.stringify(wallet))).toEqual(wallet);
  });

  it('drops a broken save', () => {
    expect(parseWalletSave(null)).toBeNull();
    expect(parseWalletSave('{')).toBeNull();
    expect(parseWalletSave('{"eurCents":-1,"sats":0,"log":[]}')).toBeNull();
    expect(parseWalletSave('{"eurCents":1.5,"sats":0,"log":[]}')).toBeNull();
  });
});

describe('swap overlay flow', () => {
  it('plays by itself after the idle time, then shows receipt and done, then closes', () => {
    let flow = openSwap('kiosk');
    let wallet = createWalletState();
    ({ flow, wallet } = stepSwap(flow, wallet, { dt: SWAP_TIMING.idleS - 0.1 }));
    expect(flow.phase).toBe('offer');
    expect(wallet.sats).toBe(0);
    ({ flow, wallet } = stepSwap(flow, wallet, { dt: 0.2, day: 'sunday' }));
    expect(flow.phase).toBe('receipt');
    expect(wallet.sats).toBe(100000);
    ({ flow, wallet } = stepSwap(flow, wallet, { dt: SWAP_TIMING.receiptS }));
    expect(flow.phase).toBe('done');
    ({ flow, wallet } = stepSwap(flow, wallet, { dt: SWAP_TIMING.doneS }));
    expect(flow).toEqual(CLOSED_FLOW);
    expect(wallet.log).toHaveLength(1);
  });

  it('swaps on E at once', () => {
    const { flow, wallet } = stepSwap(openSwap('phone'), createWalletState(), {
      dt: 0,
      press: true,
    });
    expect(flow.phase).toBe('receipt');
    expect(flow.receipt?.via).toBe('phone');
    expect(wallet.sats).toBe(100000);
  });

  it('still swaps when the offer is skipped, and closes', () => {
    const { flow, wallet } = stepSwap(openSwap(), createWalletState(), { dt: 0, skip: true });
    expect(flow.phase).toBe('closed');
    expect(wallet.sats).toBe(100000);
  });

  it('does nothing while closed', () => {
    const wallet = createWalletState();
    expect(stepSwap(CLOSED_FLOW, wallet, { dt: 10, press: true }).wallet).toBe(wallet);
  });

  it('closes on an empty card without a dead end', () => {
    let flow = openSwap();
    let wallet: WalletState = { eurCents: 0, sats: 0, log: [] };
    ({ flow, wallet } = stepSwap(flow, wallet, { dt: 0, press: true }));
    expect(flow.phase).toBe('receipt');
    expect(flow.receipt).toBeNull();
    for (let i = 0; i < 3; i += 1) ({ flow, wallet } = stepSwap(flow, wallet, { dt: 10 }));
    expect(flow.phase).toBe('closed');
  });
});

describe('dev hooks and lines', () => {
  it('reads ?wallet=1 and ?swap=', () => {
    expect(walletParams('')).toEqual({ strip: false, swap: null });
    expect(walletParams('?wallet=1')).toEqual({ strip: true, swap: null });
    expect(walletParams('?swap=1')).toEqual({ strip: true, swap: 'kiosk' });
    expect(walletParams('?swap=phone')).toEqual({ strip: true, swap: 'phone' });
  });

  it('keeps every line short and free of banned words', () => {
    const texts: string[] = [];
    const walk = (value: unknown): void => {
      if (typeof value === 'string') texts.push(value);
      else if (value && typeof value === 'object') Object.values(value).forEach(walk);
    };
    walk(SWAP_LINES);
    walk(STRIP_LINES);
    texts.push(TRUST_LINE);
    for (const text of texts) {
      expect(text.length, text).toBeLessThanOrEqual(100);
      expect(text, text).not.toMatch(/crypto|blockchain/i);
    }
  });
});

describe('the arrival swap', () => {
  it('knows when the wallet already holds a swap (the intro books it once)', () => {
    const fresh = createWalletState();
    expect(hasSwapped(fresh)).toBe(false);
    const after = swap(fresh, PRICES.swap.value, 'sunday', 'kiosk').state;
    expect(hasSwapped(after)).toBe(true);
    expect(after.sats).toBe(100_000);
    expect(after.eurCents).toBe(228_104);
  });
});
