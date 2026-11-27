/**
 * The sleep card (docs/ARRIVAL-V3.md B6 and 4.5): the screen goes dark, the day card counts the
 * day in sats and card uses, then "Monday · 15:45". The story's sleep beat opens it and its
 * "wake" step (or Space) closes it.
 */
import './flat.css';
import { SLEEP_TIMING, WAKE } from './lines.data';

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

  function wake(): void {
    woke = true;
    card.replaceChildren(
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
