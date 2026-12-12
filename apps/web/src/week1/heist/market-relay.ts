/** A single message at the stall. No mesh mission state, unlock or inventory item. */
import { RELAY } from './market-relay.data';
import './market-relay.css';

export interface MarketRelay {
  readonly prompt: string;
  /** True when the receipt has had its reading time. */
  update(dt: number, interact: boolean): boolean;
  dispose(): void;
}

const AUTO_SEND_S = 4;
const HOP_S = 0.5;
const RECEIPT_S = 2.4;

export function createMarketRelay(container: HTMLElement, boxed: boolean): MarketRelay | null {
  const page = container?.ownerDocument;
  if (!page) return null;
  if (page.pointerLockElement) page.exitPointerLock();

  function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '') {
    const node = page.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }

  const panel = add(container, 'section');
  panel.className = 'hud-panel market-relay';
  panel.dataset.phase = 'ready';
  panel.setAttribute('aria-label', RELAY.title);
  add(panel, 'h3', RELAY.title);
  add(panel, 'strong', boxed ? RELAY.boxed : RELAY.nephew);
  const route = add(panel, 'div');
  route.className = 'market-relay-route';
  add(route, 'span', 'Stall');
  const first = add(route, 'i');
  add(route, 'span', 'You');
  const second = add(route, 'i');
  add(route, 'span', boxed ? 'Flat' : 'Nephew');

  const receipt = add(panel, 'output');
  receipt.hidden = true;
  const status = add(panel, 'p', RELAY.hint);
  status.setAttribute('role', 'status');
  const button = add(panel, 'button');
  button.className = 'market-relay-send';
  button.type = 'button';
  add(button, 'kbd', 'E').className = 'ui-key';
  add(button, 'span', RELAY.send);

  // Use the game clock so opening the menu also pauses the relay.
  let waiting = AUTO_SEND_S;
  let elapsed = 0;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  function drawHop(link: HTMLElement, progress: number) {
    const t = reduced?.matches ? Number(progress >= 1) : Math.min(progress, 1);
    link.style.setProperty('--hop', String(t));
  }
  function send(): void {
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'Relaying…';
    panel.dataset.phase = 'relaying';
    status.textContent = 'Stall → You';
    first.className = 'live';
  }
  button.addEventListener('click', send);

  return {
    get prompt() {
      return button.disabled ? button.textContent! : 'E · ' + RELAY.send;
    },
    update(dt, interact) {
      const step = Math.max(0, dt);
      if (!button.disabled) {
        waiting -= step;
        if (interact || waiting <= 0) send();
        return false;
      }
      const before = elapsed;
      elapsed += step;
      if (before < HOP_S) drawHop(first, elapsed / HOP_S);
      if (elapsed >= HOP_S && before < 2 * HOP_S) drawHop(second, elapsed / HOP_S - 1);
      if (elapsed >= HOP_S && !second.className) {
        second.className = 'live';
        status.textContent = boxed ? 'You → Flat' : 'You → Nephew';
      }
      if (elapsed >= 2 * HOP_S && panel.dataset.phase !== 'delivered') {
        panel.dataset.phase = 'delivered';
        receipt.hidden = false;
        receipt.textContent = RELAY.stamp;
        status.textContent = boxed ? RELAY.flatReply : RELAY.nephewReply;
        button.textContent = RELAY.delivered;
      }
      return elapsed >= 2 * HOP_S + RECEIPT_S;
    },
    dispose() {
      button.removeEventListener('click', send);
      panel.remove();
    },
  };
}
