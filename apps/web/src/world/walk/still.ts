/**
 * The rabbit hole (ORDERS-b6 `b6-mw-tunnel`): a full-screen still inside the seaside tunnel
 * during the cut to the barbecue, laid as the loading screen lays its picture (ui/progress.ts).
 * The cut's black (taxi/view.ts `.taxi-black`, the week 1 hub's own) does the work: the still
 * lies just over it, under the caption, and takes its opacity every frame, so it fades in and
 * out with the cut and Space skips both. Parts do not update during a cut, so the still watches
 * the black on animation frames of its own. A picture not loaded when the cut starts stays out:
 * the black alone covers the switch, as before.
 */
import { type Art2dKey, art2dUrl, cssUrl, loadArt2d } from '../../art2d';

/** The picture, and how long it may stay whatever the black does, seconds. */
export const TUNNEL_STILL: { readonly key: Art2dKey; readonly maxS: number } = {
  key: 'ui-rabbit-hole',
  maxS: 12,
};

/** One frame: the still's opacity for the black's, and whether the cut is over. */
export function followBlack(
  black: number,
  seen: boolean,
): { opacity: number; seen: boolean; over: boolean } {
  const now = seen || black >= 0.999;
  return { opacity: Math.min(Math.max(black, 0), 1), seen: now, over: now && black <= 0.001 };
}

/** The still over the cut. */
export interface TunnelStill {
  /** Start loading the picture (once). */
  preload(): void;
  /** Lay the still over the cut that starts now; false without the picture or the black. */
  show(): boolean;
  hide(): void;
}

/**
 * The still in the HUD container. The week 1 hub makes its cut's view before its parts, so the
 * hub's black is the last `.taxi-black` in the container when a part makes this.
 */
export function createTunnelStill(container: HTMLElement): TunnelStill {
  const blacks =
    typeof container.querySelectorAll === 'function'
      ? container.querySelectorAll<HTMLElement>('.taxi-black')
      : null;
  const black = blacks && blacks.length > 0 ? blacks[blacks.length - 1] : null;
  let image: HTMLImageElement | null = null;
  let node: HTMLElement | null = null;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function hide(): void {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (timer) clearTimeout(timer);
    timer = null;
    node?.remove();
    node = null;
  }

  return {
    preload(): void {
      void loadArt2d(TUNNEL_STILL.key).then((loaded) => {
        image = loaded;
      });
    },
    show(): boolean {
      if (!black || !image || typeof document === 'undefined') return false;
      hide();
      const still = document.createElement('div');
      still.className = 'walk-tunnel-still';
      still.style.cssText =
        'position:absolute;inset:0;background:#000 center / cover no-repeat;' +
        'opacity:0;pointer-events:none';
      still.style.backgroundImage = cssUrl(art2dUrl(TUNNEL_STILL.key));
      black.after(still);
      node = still;
      let seen = false;
      const tick = (): void => {
        const step = followBlack(Number(black.style.opacity) || 0, seen);
        seen = step.seen;
        still.style.opacity = String(step.opacity);
        if (step.over) {
          hide();
          return;
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      // Hidden tabs run no frames: the still goes after maxS all the same.
      timer = setTimeout(hide, TUNNEL_STILL.maxS * 1000);
      return true;
    },
    hide,
  };
}
