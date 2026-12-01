/** Screen side of the wallet: the HUD strip and the swap overlay (offer, receipt, done). */
import './wallet.css';
import { type Art2dKey, withArt2d } from '../art2d';
import { icon } from '../ui/icons';
import { WALLET_ICONS } from '../ui/iconSlots';
import { hudSlot } from '../ui/slots';
import { SWAP_LINES } from './lines.data';
import {
  fillLine,
  formatEur,
  formatSats,
  type SwapFlow,
  type SwapVia,
  type WalletState,
} from './logic';
import { PRICES, SWAP_TIMING } from './prices.data';

/** The wallet's DOM. */
export interface WalletView {
  /** Draw the strip; it stays hidden until shown. */
  drawStrip(state: WalletState): void;
  showStrip(visible: boolean): void;
  readonly stripShown: boolean;
  /** Draw the overlay for a flow; closed hides it. onPress: the button was clicked. */
  drawSwap(flow: SwapFlow, onPress: () => void): void;
  dispose(): void;
}

const GROUPED = new Intl.NumberFormat('en-GB');

/** Portrait beside the speaker tag, by where the swap happens: the phone has no face. */
export const SPEAKER_ART = {
  kiosk: 'portraits-graca',
  phone: null,
} as const satisfies Record<SwapVia, Art2dKey | null>;

/** The Time-Savings Bank seal over the head of the swap receipt, shown at 32 px (grey). */
export const BANK_SEAL_ART = 'ui-bank-seal' satisfies Art2dKey;

/** The small burst beside "+100,000 sats". */
export const SATS_ART = 'ui-sats-burst' satisfies Art2dKey;

/** Pictures that have loaded, by asset id; a slot without one keeps its text only. */
const pictures = new Map<Art2dKey, string>();

/** A picture of `key` into `slot`, at once if it has loaded, else as soon as it does. */
function picture(slot: HTMLElement, key: Art2dKey | null, className: string, size: number): void {
  if (!key) return;
  const put = (url: string): void => {
    if (slot.querySelector(`.${className}`)) return;
    const image = document.createElement('img');
    image.className = className;
    image.src = url;
    image.alt = '';
    image.width = image.height = size;
    slot.prepend(image);
  };
  const known = pictures.get(key);
  if (known) put(known);
  else
    void withArt2d(key, (url) => {
      pictures.set(key, url);
      if (slot.isConnected) put(url);
    });
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent?.append(node);
  return node;
}

function receiptRow(parent: HTMLElement, label: string, cents: number, strong = false): void {
  const row = element('div', strong ? 'wallet-row is-total' : 'wallet-row', parent);
  element('span', '', row).textContent = label;
  element('span', 'wallet-amount', row).textContent = `${(cents / 100).toFixed(2)} €`;
}

/** Create the strip in the HUD's notice slot and the overlay over the play screen. */
export function createWalletView(container: HTMLElement): WalletView {
  const strip = element('div', 'hud-panel wallet-strip');
  strip.hidden = true;
  strip.setAttribute('aria-label', 'Wallet');
  // Each side leads with its mark: the bank card grey, the sats orange (wallet.css).
  strip.append(icon(WALLET_ICONS.euro, { size: 's', lead: true }));
  const eur = element('span', 'wallet-eur', strip);
  element('span', 'wallet-dot', strip).textContent = '·';
  strip.append(icon(WALLET_ICONS.sats, { size: 's', lead: true }));
  const sats = element('span', 'wallet-sats', strip);
  hudSlot(container, 'notice').append(strip);

  const overlay = element('div', 'hud-panel wallet-swap', container);
  overlay.hidden = true;
  let shownPhase: SwapFlow['phase'] = 'closed';
  let bar: HTMLElement | null = null;
  let lastSats: number | null = null;

  /** The speaker tag, with the speaker's portrait beside it where there is one. */
  function speaker(via: SwapVia): void {
    const who = element('div', 'wallet-swap-who', overlay);
    element('div', 'wallet-swap-speaker', who).textContent = SWAP_LINES[via].speaker;
    picture(who, SPEAKER_ART[via], 'wallet-swap-portrait', 48);
  }

  function drawOffer(flow: SwapFlow, onPress: () => void): void {
    const lines = SWAP_LINES[flow.via];
    speaker(flow.via);
    element('h3', 'wallet-swap-title', overlay).textContent = lines.title;
    element('p', 'wallet-swap-line', overlay).textContent = lines.offer;
    const button = element('button', 'wallet-swap-button', overlay);
    button.type = 'button';
    element('span', 'ui-key', button).textContent = 'E';
    button.append(fillLine(SWAP_LINES.button, { eur: PRICES.swap.value }));
    button.addEventListener('click', () => {
      button.blur();
      onPress();
    });
    const idle = element('div', 'wallet-swap-idle', overlay);
    element('span', '', idle).textContent = SWAP_LINES.idle;
    bar = element('span', 'wallet-swap-bar', element('span', 'wallet-swap-track', idle));
  }

  function drawReceipt(flow: SwapFlow): void {
    const receipt = flow.receipt;
    const paper = element('div', 'wallet-receipt', overlay);
    const head = element('div', 'wallet-receipt-head', paper);
    head.textContent = SWAP_LINES.receipt.head;
    picture(head, BANK_SEAL_ART, 'wallet-receipt-seal', 32);
    if (!receipt) {
      element('div', 'wallet-receipt-thanks', paper).textContent = SWAP_LINES.empty;
      return;
    }
    receiptRow(paper, SWAP_LINES.receipt.swap, receipt.eurCents);
    receiptRow(paper, SWAP_LINES.receipt.fee, receipt.fees.feeCents);
    receiptRow(paper, SWAP_LINES.receipt.feeForFee, receipt.fees.feeForFeeCents);
    receiptRow(paper, SWAP_LINES.receipt.total, receipt.eurCents + receipt.fees.totalCents, true);
    element('div', 'wallet-receipt-thanks', paper).textContent = SWAP_LINES.receipt.thanks;
  }

  function drawDone(flow: SwapFlow): void {
    const lines = SWAP_LINES[flow.via];
    if (flow.receipt) {
      const plus = element('div', 'wallet-swap-plus', overlay);
      element('span', '', plus).textContent = fillLine(SWAP_LINES.toastTitle, {
        sats: GROUPED.format(flow.receipt.sats),
      });
      picture(plus, SATS_ART, 'wallet-swap-burst', 36);
      element('div', 'wallet-swap-note', overlay).textContent = SWAP_LINES.toastNote;
    }
    speaker(flow.via);
    element('p', 'wallet-swap-line', overlay).textContent = flow.receipt
      ? lines.after
      : SWAP_LINES.empty;
  }

  return {
    drawStrip(state): void {
      eur.textContent = formatEur(state.eurCents);
      sats.textContent = formatSats(state.sats);
      if (lastSats !== null && state.sats !== lastSats) {
        // A short pulse when sats move, so the strip is read without a sound.
        strip.classList.remove('is-pulse');
        void strip.offsetWidth;
        strip.classList.add('is-pulse');
      }
      lastSats = state.sats;
    },
    showStrip(visible): void {
      strip.hidden = !visible;
    },
    get stripShown(): boolean {
      return !strip.hidden;
    },
    drawSwap(flow, onPress): void {
      if (flow.phase !== shownPhase) {
        shownPhase = flow.phase;
        overlay.replaceChildren();
        bar = null;
        overlay.dataset.phase = flow.phase;
        overlay.hidden = flow.phase === 'closed';
        if (flow.phase === 'offer') drawOffer(flow, onPress);
        else if (flow.phase === 'receipt') drawReceipt(flow);
        else if (flow.phase === 'done') drawDone(flow);
        if (flow.phase !== 'closed') {
          element('div', 'wallet-swap-keys', overlay).textContent =
            flow.phase === 'offer' ? SWAP_LINES.keys.offer : SWAP_LINES.keys.next;
        }
      }
      if (bar && flow.phase === 'offer') {
        const done = 1 - Math.max(0, flow.leftS) / SWAP_TIMING.idleS;
        bar.style.width = `${(Math.min(Math.max(done, 0), 1) * 100).toFixed(1)}%`;
      }
    },
    dispose(): void {
      strip.remove();
      overlay.remove();
    },
  };
}
