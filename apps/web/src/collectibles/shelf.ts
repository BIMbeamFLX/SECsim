/**
 * HUD shelf of the collected tech stack: a small row bottom left, a card per item with its
 * everyday explanation and the official link, and a card that pops up when something new
 * is found.
 */
import './collectibles.css';
import { type CollectibleDef, collectible } from './data';
import { type CollectionStore, createCollectionStore } from './store';

/** The shelf in the HUD. */
export interface CollectibleShelf {
  /** Give an item; true if it is new (then the card pops up). */
  award(id: string): boolean;
  owned(): string[];
  /** Open the card of an owned item; null closes it. */
  showCard(id: string | null, fresh?: boolean): void;
  /**
   * Hold the shelf while a full-screen overlay (the lock-in) is open: row and card hide, a
   * new item's card waits and pops up once the hold ends.
   */
  setHeld(held: boolean): void;
  dispose(): void;
}

/** Seconds the card of a new item stays open by itself. */
const FRESH_CARD_S = 12;

/** Inline radio icon, drawn in the current text colour. */
const RADIO_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
  '<path d="M15 2v6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
  '<rect x="7" y="8" width="10" height="14" rx="2.2" fill="none" stroke="currentColor" ' +
  'stroke-width="1.8"/><rect x="9.2" y="10.4" width="5.6" height="4" rx="0.8" ' +
  'fill="currentColor" opacity="0.55"/><circle cx="12" cy="18.2" r="1.5" fill="currentColor"/>' +
  '</svg>';

/** Inline node icon: a small box with a status light and a page stack. */
const NODE_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
  '<rect x="3" y="6" width="18" height="12" rx="2" fill="none" stroke="currentColor" ' +
  'stroke-width="1.8"/><circle cx="7" cy="12" r="1.6" fill="currentColor"/>' +
  '<path d="M11 10h7M11 14h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
  '</svg>';

/** Icon per collectible; the radio is the fallback. */
const ICONS: Record<string, string> = { meshtastic: RADIO_ICON, 'bitcoin-node': NODE_ICON };

/** The icon of a collectible. */
function iconOf(id: string): string {
  return ICONS[id] ?? RADIO_ICON;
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

/** Create the shelf inside the HUD container. */
export function createCollectibleShelf(
  container: HTMLElement,
  store: CollectionStore = createCollectionStore(),
): CollectibleShelf {
  const shelf = element('div', 'cl-shelf', container);
  shelf.setAttribute('aria-label', 'Your tech stack');
  const card = element('div', 'cl-card', container);
  card.setAttribute('role', 'dialog');
  card.hidden = true;
  let closeTimer = 0;
  let held = false;
  /** A new item awarded during the hold; its card pops up when the hold ends. */
  let deferred: string | null = null;

  function fillCard(item: CollectibleDef, fresh: boolean): void {
    card.replaceChildren();
    // [F] Felix decides: brain joke on the banner (was 'New in your tech stack!').
    if (fresh) element('div', 'cl-card-new', card).textContent = 'New special interest unlocked!';
    const head = element('div', 'cl-card-head', card);
    const icon = element('span', 'cl-icon', head);
    icon.innerHTML = iconOf(item.id);
    element('strong', 'cl-card-name', head).textContent = item.name;
    element('p', 'cl-card-blurb', card).textContent = item.blurb;
    const link = element('a', 'cl-card-link', card);
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = item.linkLabel;
    element('p', 'cl-card-found', card).textContent = item.foundAt;
    const close = element('button', 'cl-card-close', card);
    close.type = 'button';
    close.textContent = 'Close';
    close.addEventListener('click', () => showCard(null));
  }

  function showCard(id: string | null, fresh = false): void {
    window.clearTimeout(closeTimer);
    const item = id ? collectible(id) : null;
    if (!item) {
      card.hidden = true;
      return;
    }
    fillCard(item, fresh);
    card.hidden = false;
    if (fresh) closeTimer = window.setTimeout(() => showCard(null), FRESH_CARD_S * 1000);
  }

  function render(): void {
    const owned = store.list();
    shelf.hidden = held || owned.length === 0;
    shelf.replaceChildren();
    element('span', 'cl-shelf-title', shelf).textContent = 'Tech stack';
    for (const id of owned) {
      const item = collectible(id);
      if (!item) continue;
      const button = element('button', 'cl-chip', shelf);
      button.type = 'button';
      button.title = item.name;
      button.setAttribute('aria-label', item.name);
      button.innerHTML = iconOf(id);
      button.addEventListener('click', () => showCard(card.hidden ? id : null));
    }
  }
  render();

  return {
    award(id: string): boolean {
      const fresh = store.add(id);
      if (!fresh) return false;
      render();
      if (held) deferred = id;
      else showCard(id, true);
      return true;
    },
    owned: () => store.list(),
    showCard,
    setHeld(next: boolean): void {
      if (next === held) return;
      held = next;
      if (held) showCard(null);
      render();
      if (!held && deferred) {
        const id = deferred;
        deferred = null;
        showCard(id, true);
      }
    },
    dispose(): void {
      window.clearTimeout(closeTimer);
      shelf.remove();
      card.remove();
    },
  };
}
