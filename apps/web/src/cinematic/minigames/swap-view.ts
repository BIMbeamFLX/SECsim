/**
 * SWAP view: the game's own wallet strip and swap overlay (src/wallet/view.ts) drawn over the
 * forecourt, so the intro and the game show the same receipt in the same HUD styling.
 */
import './swap.css';
import type { SfxName } from '../engine/types';
import { createWalletView } from '../../wallet/view';
import { SWAP_RULES, type SwapResult, type SwapState } from './swap';
import { el, targetBoxes } from './draw';
import type { GameView, MinigameDef, MinigameInput } from './types';

/** Build the SWAP view. */
export function createSwapView(
  send: (input: MinigameInput) => void,
  reducedMotion: boolean,
): GameView<SwapState> {
  const root = el('div', 'mg-view mg-swap');
  root.classList.toggle('mg-reduced', reducedMotion);
  const wallet = createWalletView(root);
  const press = (): void => send({ kind: 'press', target: 'swap' });
  return {
    element(panelId: string): HTMLElement | null {
      return panelId === 'main' ? root : null;
    },
    draw(state, _frame, role): void {
      const play = role === 'play';
      wallet.showStrip(play);
      wallet.drawStrip(state.wallet);
      wallet.drawSwap(play ? state.flow : { ...state.flow, phase: 'closed' }, press);
      root.querySelector('.wallet-swap-button')?.setAttribute('data-target', 'swap');
    },
    targets() {
      return targetBoxes(root);
    },
    dispose(): void {
      wallet.dispose();
      root.remove();
    },
  };
}

/** SWAP as the frame runs it. */
export const SWAP_GAME: MinigameDef<SwapState, SwapResult> = {
  rules: SWAP_RULES,
  createView: createSwapView,
  apply: (results) => results,
  sound(event): SfxName | null {
    switch (event.kind) {
      case 'receipt':
        return 'printer';
      case 'done':
        return 'kling';
      default:
        return null;
    }
  },
};
