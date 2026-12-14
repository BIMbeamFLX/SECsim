import { describe, expect, it, vi } from 'vitest';
import { createWallet } from '../src/wallet';
import { createWalletState, dayTally } from '../src/wallet/logic';

vi.mock('../src/wallet/view', () => ({
  createWalletView: () => ({
    drawStrip() {}, showStrip() {}, drawSwap() {}, dispose() {},
  }),
}));

function setup(initial: number) {
  let saved = JSON.stringify(createWalletState(initial));
  const storage = {
    getItem: () => saved,
    setItem: (_: string, value: string) => { saved = value; },
  } as unknown as Storage;
  return () => createWallet({ container: {} as HTMLElement, storage, day: () => 'thursday' });
}

describe('the FIAT LUX exchange', () => {
  it('persists both balances and the fee in Thursday’s tally', () => {
    const load = setup(200);
    const wallet = load();
    expect(wallet.exchange()).toMatchObject({ via: 'phone', sats: 100_000, eurCents: 10_000 });
    const restored = load();
    expect(restored.state).toMatchObject({ sats: 100_000, eurCents: 9704 });
    expect(dayTally(restored.state, 'thursday')).toMatchObject({ cardUses: 1, bankCutCents: 296 });
    expect(restored.arrive('sunday')).toBe(false);
    wallet.dispose();
    restored.dispose();
  });

  it('never silently substitutes a partial exchange or overlaps the phone swap', () => {
    const short = setup(102)();
    expect(short.exchange()).toBeNull();
    expect(short.state).toEqual(createWalletState(102));
    const busy = setup(200)();
    busy.openSwap();
    expect(busy.exchange()).toBeNull();
    expect(busy.state).toEqual(createWalletState(200));
    short.dispose();
    busy.dispose();
  });
});
