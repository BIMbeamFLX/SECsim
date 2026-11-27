/**
 * SWAP (arrival v3 A4, docs/ARRIVAL-V3.md 4.2), pure rules: Dona Graça's kiosk on the airport
 * forecourt. One button swaps 100 € from the grey card into sats; the bank's receipt shows its
 * fees ("Thank you for your time."), then the sats arrive. Nothing can fail: after 6 s without
 * input the swap plays by itself, and the receipt and the toast move on by time. The rules run
 * the wallet's own state machine (src/wallet/logic.ts) on a fresh wallet, so the intro shows
 * exactly what the game's wallet does at the handover.
 */
import type { Rng } from '../../util/random';
import {
  createWalletState,
  openSwap,
  type SwapFlow,
  stepSwap,
  type WalletState,
} from '../../wallet/logic';
import { SWAP_TIMING } from '../../wallet/prices.data';
import { baseState, emit, type GameStateBase, type MinigameRules } from './types';

/** The day the swap is booked on (the Sunday of the arrival, D4). */
export const SWAP_DAY = 'sunday';
/** Play window, seconds: the idle wait, the receipt and the toast, plus a little. */
export const SWAP_WINDOW_S = SWAP_TIMING.idleS + SWAP_TIMING.receiptS + SWAP_TIMING.doneS + 0.5;

/** State of SWAP. */
export interface SwapState extends GameStateBase {
  flow: SwapFlow;
  wallet: WalletState;
  /** The player pressed the button (not the idle timer). */
  byPlayer: boolean;
  doneAt: number | null;
}

/** SWAP keeps whether the sats arrived (always, at the latest by the timer). */
export interface SwapResult {
  swapped: boolean;
}

/** The rules of SWAP. */
export const SWAP_RULES: MinigameRules<SwapState, SwapResult> = {
  id: 'swap',
  windowS: SWAP_WINDOW_S,
  defaultResult: { swapped: true },

  init(_rng: Rng, reducedMotion: boolean): SwapState {
    return {
      ...baseState(reducedMotion),
      flow: openSwap('kiosk'),
      wallet: createWalletState(),
      byPlayer: false,
      doneAt: null,
    };
  },

  step(state, dt, inputs): SwapState {
    let press = false;
    for (const input of inputs) {
      if (input.kind !== 'press') continue;
      if (input.target !== 'enter' && input.target !== 'swap') continue;
      press = true;
      if (state.flow.phase === 'offer') state.byPlayer = true;
      state.inputs += 1;
      state.idleS = 0;
    }
    const before = state.flow.phase;
    const next = stepSwap(state.flow, state.wallet, { dt, press, day: SWAP_DAY });
    state.flow = next.flow;
    state.wallet = next.wallet;
    if (before !== state.flow.phase) emit(state, state.flow.phase);
    state.t += dt;
    state.idleS += dt;
    if (state.flow.phase === 'closed' && state.doneAt === null) state.doneAt = state.t;
    return state;
  },

  done(state): boolean {
    return state.doneAt !== null;
  },

  finish(state): SwapState {
    if (state.flow.phase !== 'closed') {
      const next = stepSwap(state.flow, state.wallet, { dt: 0, skip: true, day: SWAP_DAY });
      state.flow = next.flow;
      state.wallet = next.wallet;
      emit(state, 'closed');
    }
    state.doneAt ??= state.t;
    return state;
  },

  result(state): SwapResult {
    return { swapped: state.wallet.log.some((entry) => entry.kind === 'swap') };
  },

  lines(): readonly string[] {
    return [];
  },
};
