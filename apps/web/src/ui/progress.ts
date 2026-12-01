/** Loading progress in the start overlay: a status line and a bar over the bay at dusk. */
import { type Art2dKey, cssUrl, withArt2d } from '../art2d';

/** The loading backdrop: Funchal bay at dusk from the water, darker in its lower third. */
export const LOADING_ART = 'ui-loading' satisfies Art2dKey;

/**
 * Lay the backdrop under the overlay once it has loaded (style.css `#overlay.loading-art`);
 * until then, and when it fails, the overlay keeps its plain navy.
 */
export function useLoadingArt(overlay: HTMLElement): Promise<boolean> {
  return withArt2d(LOADING_ART, (url) => {
    overlay.style.setProperty('--loading-art', cssUrl(url));
    overlay.classList.add('loading-art');
  });
}

/** Callback for a loading step: its label and the share of all loading work done, 0..1. */
export type LoadProgress = (label: string, share: number) => void;

/** Status line of the overlay for a step; 100 % only once all work is done, never rounded up. */
export function loadingText(label: string, share: number): string {
  const percent = Math.floor(Math.min(Math.max(share, 0), 1) * 100 + 1e-9);
  return `Loading world ... ${label} (${percent} %)`;
}

/** Share of the whole loading work for a step that spans [from, to] and is done to `done`. */
export function stepShare(from: number, to: number, done: number): number {
  const clamped = Math.min(Math.max(done, 0), 1);
  return from + (to - from) * clamped;
}

/** Show loading steps in the overlay element; it keeps its own text node and bar. */
export function createLoadingProgress(overlay: HTMLElement): LoadProgress {
  const line = document.createElement('div');
  const bar = document.createElement('progress');
  bar.max = 1;
  bar.value = 0;
  bar.style.width = 'min(320px, 80vw)';
  overlay.replaceChildren(line, bar);
  line.textContent = loadingText('starting', 0);
  return (label, share) => {
    line.textContent = loadingText(label, share);
    bar.value = Math.min(Math.max(share, 0), 1);
  };
}

/**
 * Resolve after the browser had the chance to paint, so the overlay shows the new step.
 * Never waits longer than maxWaitMs: hidden tabs do not run animation frames.
 */
export function yieldToPaint(maxWaitMs = 50): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, maxWaitMs);
    requestAnimationFrame(() => {
      clearTimeout(timer);
      setTimeout(resolve, 0);
    });
  });
}
