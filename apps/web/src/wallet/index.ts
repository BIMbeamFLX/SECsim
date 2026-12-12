/**
 * The wallet in the game: the HUD strip ("€ 2,384.00 · 0 sats") and the swap overlay. The
 * game builds it, calls update() every frame and asks it before others for E while the overlay
 * is open; every hook in game.ts is marked "// wallet hook". The strip stays hidden until the
 * story shows it (arrival v3, A3) or the dev hook ?wallet=1 does; ?swap=kiosk|phone opens the
 * overlay on the first free frame.
 */
import { gameStorage } from '../util/gameStorage';
import {
  CLOSED_FLOW,
  hasSwapped,
  createWalletState,
  openSwap,
  type PayOutcome,
  parseWalletSave,
  pay,
  receive,
  stepSwap,
  swap,
  type SwapFlow,
  type SwapReceipt,
  type SwapVia,
  type WalletState,
} from './logic';
import { createWalletView } from './view';

import { PRICES } from './prices.data';

export { PRICES };
export { TRUST_LINE } from './lines.data';

const SAVE_KEY = 'secsim.wallet.v1';

/** What the wallet needs from the game. */
export interface WalletOptions {
  container: HTMLElement;
  /** The day for the tally ("sunday", "monday"); empty until the calendar exists. */
  day?(): string;
  /** True while something else owns the screen; the overlay waits. */
  blocked?(): boolean;
  /** localStorage, or null for no save (tests, private windows). */
  storage?: Storage | null;
  /** URL query string for the dev hooks. */
  search?: string;
}

/** Debug access (window.__secsim.wallet). */
export interface WalletDebugApi {
  state(): WalletState & { stripShown: boolean; swap: SwapFlow['phase'] };
  show(visible?: boolean): void;
  openSwap(via?: SwapVia): boolean;
  /** Press E on the overlay. */
  press(): void;
  skip(): void;
  pay(what: string, sats: number): PayOutcome;
  receive(what: string, sats: number): void;
  /** Back to the last salary and no sats. */
  reset(): void;
}

/** The running wallet. */
export interface Wallet {
  /** One frame; returns true while the overlay holds the input. */
  update(dt: number, interact: boolean): boolean;
  readonly active: boolean;
  readonly state: WalletState;
  showStrip(visible: boolean): void;
  openSwap(via?: SwapVia): boolean;
  /**
   * The intro's handover: the swap at Dona Graça's kiosk happened in the intro (or was
   * skipped), so book it here once if the wallet has none, and show the strip. Returns true if
   * it booked the swap now.
   */
  arrive(day: string): boolean;
  pay(what: string, sats: number): PayOutcome;
  /** Confirm one full game-rate quote without opening a second overlay over a room. */
  exchange(): SwapReceipt | null;
  readonly debug: WalletDebugApi;
  dispose(): void;
}

/** Dev hooks from the query string: ?wallet=1 shows the strip, ?swap=kiosk|phone the swap. */
export function walletParams(search: string): { strip: boolean; swap: SwapVia | null } {
  const params = new URLSearchParams(search);
  const swapParam = params.get('swap');
  const swap = swapParam === 'phone' ? 'phone' : swapParam === null ? null : 'kiosk';
  return { strip: params.get('wallet') === '1' || swap !== null, swap };
}

function defaultStorage(): Storage | null {
  return gameStorage();
}

/** Build the wallet from its save (or the last salary). */
export function createWallet(options: WalletOptions): Wallet {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const read = (): string | null => {
    try {
      return storage?.getItem(SAVE_KEY) ?? null;
    } catch {
      return null;
    }
  };
  const write = (): void => {
    try {
      storage?.setItem(SAVE_KEY, JSON.stringify(wallet));
    } catch {
      // No save in a private window: the wallet still works for this session.
    }
  };
  const hooks = walletParams(options.search ?? '');
  const view = createWalletView(options.container);
  let wallet: WalletState = parseWalletSave(read()) ?? createWalletState();
  let flow: SwapFlow = CLOSED_FLOW;
  let pendingSwap: SwapVia | null = hooks.swap;
  let press = false;
  let skip = false;
  view.drawStrip(wallet);
  // After the arrival the strip stays: a reload shows it again.
  view.showStrip(hooks.strip || hasSwapped(wallet));

  const set = (next: WalletState): void => {
    if (next === wallet) return;
    wallet = next;
    write();
    view.drawStrip(wallet);
  };
  const day = (): string => options.day?.() ?? '';
  const open = (via: SwapVia = 'kiosk'): boolean => {
    if (flow.phase !== 'closed') return false;
    flow = openSwap(via);
    view.showStrip(true);
    view.drawSwap(flow, () => {
      press = true;
    });
    return true;
  };
  const payNow = (what: string, sats: number): PayOutcome => {
    const result = pay(wallet, what, sats, day());
    set(result.state);
    return result.outcome;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (flow.phase === 'closed' || event.repeat) return;
    if (event.code === 'Space') {
      skip = true;
      event.preventDefault();
    } else if (event.code === 'KeyE') {
      // A short tap can fall between two frames of the game's input; the key itself is enough.
      press = true;
    }
  };
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyDown);

  return {
    update(dt, interact): boolean {
      if (pendingSwap && !options.blocked?.()) {
        open(pendingSwap);
        pendingSwap = null;
        // The E that opened nothing must not swap at once.
        return true;
      }
      if (flow.phase === 'closed') return false;
      const step = stepSwap(flow, wallet, { dt, press: press || interact, skip, day: day() });
      press = false;
      skip = false;
      flow = step.flow;
      set(step.wallet);
      view.drawSwap(flow, () => {
        press = true;
      });
      return true;
    },
    get active(): boolean {
      return flow.phase !== 'closed';
    },
    get state(): WalletState {
      return wallet;
    },
    showStrip: (visible) => view.showStrip(visible),
    openSwap: open,
    arrive(day: string): boolean {
      view.showStrip(true);
      if (hasSwapped(wallet)) return false;
      set(swap(wallet, PRICES.swap.value, day, 'kiosk').state);
      return true;
    },
    pay: payNow,
    exchange() {
      if (flow.phase !== 'closed') return null;
      const next = swap(wallet, PRICES.swap.value, day(), 'phone');
      // A smaller swap would differ from the amount the player just accepted.
      if (next.receipt?.eurCents !== PRICES.swap.value * 100) return null;
      set(next.state);
      return next.receipt;
    },
    debug: {
      state: () => ({ ...wallet, stripShown: view.stripShown, swap: flow.phase }),
      show: (visible = true) => view.showStrip(visible),
      openSwap: (via) => open(via === 'phone' ? 'phone' : 'kiosk'),
      press: () => {
        press = true;
      },
      skip: () => {
        skip = true;
      },
      pay: (what, sats) => payNow(String(what), Number(sats)),
      receive: (what, sats) => set(receive(wallet, String(what), Number(sats), day())),
      reset: () => set(createWalletState()),
    },
    dispose(): void {
      if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeyDown);
      view.dispose();
    },
  };
}
