/**
 * HUD shelf of the collected tech stack: a small row bottom left, a card per item with its
 * everyday explanation and the official link, and a card that pops up when something new
 * is found.
 */
import './collectibles.css';
import { type Art2dKey, withArt2d } from '../art2d';
import { icon } from '../ui/icons';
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

/**
 * Painted pictures of the items earned in week 1 (`b3-collect`), by collectible id. An item
 * without one, or while it loads, or when it fails, shows its stroke icon.
 */
export const COLLECT_ART: Readonly<Record<string, Art2dKey>> = {
  meshtastic: 'ui-collect-radio',
  'bitcoin-node': 'ui-collect-node',
};

/** Shown size of a picture in CSS pixels: on the card and on the shelf chip. */
export const COLLECT_PX = { card: 44, chip: 26 } as const;

/** The mark of an item: its loaded picture at `px`, else its icon. */
export function collectMark(
  item: Pick<CollectibleDef, 'id' | 'icon'>,
  url: string | null,
  px: number,
  size: 'l' | 'xl',
): Element {
  if (!url) return icon(item.icon, { size });
  const image = document.createElement('img');
  image.className = 'cl-art';
  image.src = url;
  image.alt = '';
  image.width = image.height = px;
  image.draggable = false;
  return image;
}

/** Seconds the card of a new item stays open by itself. */
const FRESH_CARD_S = 12;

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
  /** The card's "found" line; a quest log can name a handed-out reward neutrally. */
  foundAt: (item: CollectibleDef) => string = (item) => item.foundAt,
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
  /** Item pictures that have loaded, by collectible id. */
  const pictures = new Map<string, string>();
  let shownCard: { id: string; fresh: boolean } | null = null;

  function fillCard(item: CollectibleDef, fresh: boolean): void {
    card.replaceChildren();
    // [F] Felix decides: brain joke on the banner (was 'New in your tech stack!').
    if (fresh) {
      const banner = element('div', 'cl-card-new', card);
      banner.append(icon('spark', { size: 's', lead: true }), 'New special interest unlocked!');
    }
    const head = element('div', 'cl-card-head', card);
    element('span', 'cl-icon', head).append(
      collectMark(item, pictures.get(item.id) ?? null, COLLECT_PX.card, 'xl'),
    );
    element('strong', 'cl-card-name', head).textContent = item.name;
    element('p', 'cl-card-blurb', card).textContent = item.blurb;
    const link = element('a', 'cl-card-link', card);
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.append(item.linkLabel, icon('link', { size: 's', trail: true }));
    const found = element('p', 'cl-card-found', card);
    found.append(icon('found', { size: 's', lead: true }), foundAt(item));
    const close = element('button', 'cl-card-close', card);
    close.type = 'button';
    close.append(icon('close', { size: 's', lead: true }), 'Close');
    close.addEventListener('click', () => showCard(null));
  }

  function showCard(id: string | null, fresh = false): void {
    window.clearTimeout(closeTimer);
    const item = id ? collectible(id) : null;
    if (!item) {
      card.hidden = true;
      shownCard = null;
      return;
    }
    shownCard = { id: item.id, fresh };
    fillCard(item, fresh);
    card.hidden = false;
    if (fresh) closeTimer = window.setTimeout(() => showCard(null), FRESH_CARD_S * 1000);
  }

  function render(): void {
    const owned = store.list();
    shelf.hidden = held || owned.length === 0;
    shelf.replaceChildren();
    const title = element('span', 'cl-shelf-title', shelf);
    title.append(icon('stack', { size: 's', lead: true }), 'Tech stack');
    for (const id of owned) {
      const item = collectible(id);
      if (!item) continue;
      const button = element('button', 'cl-chip', shelf);
      button.type = 'button';
      button.title = item.name;
      button.setAttribute('aria-label', item.name);
      button.append(collectMark(item, pictures.get(item.id) ?? null, COLLECT_PX.chip, 'l'));
      button.addEventListener('click', () => showCard(card.hidden ? id : null));
    }
  }
  render();
  for (const [id, key] of Object.entries(COLLECT_ART)) {
    void withArt2d(key, (url) => {
      pictures.set(id, url);
      render();
      const item = shownCard && !card.hidden ? collectible(shownCard.id) : null;
      if (item?.id === id) fillCard(item, shownCard!.fresh);
    });
  }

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
