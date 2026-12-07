/**
 * The sleep card (docs/ARRIVAL-V3.md B6 and 4.5): the screen goes dark, the day card counts the
 * day in sats and card uses, then "Monday · 15:45". The story's sleep beat opens it and its
 * "wake" step (or Space) closes it.
 */
import './flat.css';
import { ART2D, type Art2dKey, withArt2d } from '../art2d';
import { SLEEP_TIMING, WAKE } from './lines.data';

/**
 * Header pictures (`b3-day-card`, 840x280, shown 420x140): the Old Town flat at night over the
 * day card, afternoon light through green shutters over the wake card.
 */
export const DAY_CARD_ART = {
  sunday: 'ui-day-card-sunday',
  monday: 'ui-day-card-monday',
} as const satisfies Record<string, Art2dKey>;

/** The header picture of a card, at half its master size; CSS keeps it 3:1. */
export function dayCardPicture(key: Art2dKey, url: string): HTMLImageElement {
  const image = document.createElement('img');
  image.className = 'flat-sleep-art';
  image.src = url;
  image.alt = '';
  image.width = ART2D[key].width / 2;
  image.height = ART2D[key].height / 2;
  image.draggable = false;
  return image;
}

/** The sleep card. */
export interface SleepCard {
  readonly open: boolean;
  /** Seconds since show(); NaN while closed. */
  readonly shownS: number;
  show(day: { title: string; rows: readonly string[] }): void;
  update(dt: number): void;
  hide(): void;
  dispose(): void;
}

function line(className: string, text: string): HTMLElement {
  const node = document.createElement('div');
  node.className = className;
  node.textContent = text;
  return node;
}

/** Build the sleep card over the whole screen. */
export function createSleepCard(container: HTMLElement): SleepCard {
  const root = document.createElement('div');
  root.className = 'flat-sleep';
  root.hidden = true;
  const card = document.createElement('div');
  card.className = 'hud-panel flat-sleep-card';
  root.append(card);
  container.append(root);
  let shownS = Number.NaN;
  let woke = false;
  /** Loaded header pictures; a card without its picture keeps its plain text. */
  const headers = new Map<Art2dKey, string>();
  const header = (key: Art2dKey): HTMLImageElement[] => {
    const url = headers.get(key);
    return url ? [dayCardPicture(key, url)] : [];
  };
  const shownKey = (): Art2dKey => (woke ? DAY_CARD_ART.monday : DAY_CARD_ART.sunday);
  for (const key of Object.values(DAY_CARD_ART)) {
    void withArt2d(key, (url) => {
      headers.set(key, url);
      // A card that is already up gets its picture at once.
      if (!root.hidden && shownKey() === key && !card.querySelector('.flat-sleep-art')) {
        card.prepend(dayCardPicture(key, url));
      }
    });
  }

  function wake(): void {
    woke = true;
    card.replaceChildren(
      ...header(DAY_CARD_ART.monday),
      line('flat-sleep-day', `${WAKE.title} · ${WAKE.clock}`),
      line('flat-sleep-row', WAKE.line),
    );
  }

  return {
    get open(): boolean {
      return !root.hidden;
    },
    get shownS(): number {
      return shownS;
    },
    show(day): void {
      woke = false;
      shownS = 0;
      card.replaceChildren(
        ...header(DAY_CARD_ART.sunday),
        line('flat-sleep-day', day.title),
        ...day.rows.map((row) => line('flat-sleep-row', row)),
      );
      root.hidden = false;
      root.style.opacity = '0';
    },
    update(dt: number): void {
      if (root.hidden) return;
      shownS += dt;
      root.style.opacity = Math.min(shownS / SLEEP_TIMING.fadeS, 1).toFixed(2);
      if (!woke && shownS >= SLEEP_TIMING.fadeS + SLEEP_TIMING.dayCardS) wake();
    },
    hide(): void {
      root.hidden = true;
      shownS = Number.NaN;
    },
    dispose(): void {
      root.remove();
    },
  };
}
