/**
 * The sleep card (docs/ARRIVAL-V3.md B6 and 4.5): the screen goes dark, the day card counts the
 * day in sats and card uses, then the next morning ("Monday · 08:30", calendar/days.ts WAKES).
 * The story's sleep beat opens it and its "wake" step (or Space) closes it.
 */
import './flat.css';
import { ART2D, type Art2dKey, withArt2d } from '../art2d';
import { DAY_NAME, type Day, type Wake, WAKES, wakeAfter } from '../calendar/days';
import { SLEEP_TIMING } from './lines.data';

/**
 * Header pictures (840x280, shown 420x140) by day, one window of the flat: Sunday's is the Old
 * Town flat at night and heads every day card; each other day's heads the wake card of its
 * morning (b3-day-card, b6-dc-week1).
 */
export const DAY_CARD_ART: Readonly<Record<Day, Art2dKey>> = {
  sunday: 'ui-day-card-sunday',
  monday: 'ui-day-card-monday',
  tuesday: 'ui-day-card-tuesday',
  wednesday: 'ui-day-card-wednesday',
  thursday: 'ui-day-card-thursday',
  friday: 'ui-day-card-friday',
};

/** The night picture over every day card. */
const NIGHT_ART: Art2dKey = 'ui-day-card-sunday';

/** The morning after a night of `day`; Monday's when the day has none. */
export function morningAfter(day: string): Wake {
  return wakeAfter(day) ?? WAKES.sunday;
}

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
  /** The day card of `day`'s evening, then the wake card of the morning after it. */
  show(card: { title: string; rows: readonly string[] }, day: string): void;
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
  let morning: Wake = WAKES.sunday;
  /** Loaded header pictures; a card without its picture keeps its plain text. */
  const headers = new Map<Art2dKey, string>();
  const header = (key: Art2dKey): HTMLImageElement[] => {
    const url = headers.get(key);
    return url ? [dayCardPicture(key, url)] : [];
  };
  const shownKey = (): Art2dKey => (woke ? DAY_CARD_ART[morning.day] : NIGHT_ART);
  for (const key of new Set([NIGHT_ART, ...Object.values(DAY_CARD_ART)])) {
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
    const key = DAY_CARD_ART[morning.day];
    card.replaceChildren(
      ...header(key),
      line('flat-sleep-day', `${DAY_NAME[morning.day]} · ${morning.clock}`),
      line('flat-sleep-row', morning.line),
    );
  }

  return {
    get open(): boolean {
      return !root.hidden;
    },
    get shownS(): number {
      return shownS;
    },
    show(dayCard, day): void {
      woke = false;
      morning = morningAfter(day);
      shownS = 0;
      card.replaceChildren(
        ...header(NIGHT_ART),
        line('flat-sleep-day', dayCard.title),
        ...dayCard.rows.map((row) => line('flat-sleep-row', row)),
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
