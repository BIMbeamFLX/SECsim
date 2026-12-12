/**
 * A second key beside E for Friday's side offers ("2 · Poncha", "2 · Sleep on it"). The game
 * hands its parts only E, so the part listens itself: a press counts once, in the next frame,
 * and only while the frames run. A press while the menu or a how-to card stops the island (no
 * frame takes it) is dropped, and the overlays that use the number keys (the lock-in, the
 * talks, the taxi) stop them on the way down, before a listener on the window hears them. A key
 * that anything before it already used (its default prevented) is not this part's either.
 */

/** Where keys are heard: the window in the game, a stand-in in tests. */
export type KeyTarget = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

/** Longest gap between two frames that still counts as the island running, milliseconds. */
export const LIVE_GAP_MS = 500;

/** One key, latched between two frames. */
export interface KeyLatch {
  /** Once per frame: true if the key went down since the last frame and the frames ran. */
  take(): boolean;
  dispose(): void;
}

/** Listen for `code` (e.g. "Digit2") on `keys`; `now` is a steady clock in milliseconds. */
export function createKeyLatch(
  code: string,
  keys: KeyTarget | null,
  now: () => number,
): KeyLatch {
  let pressed = false;
  let lastTake = -Infinity;
  const onKey = (event: Event): void => {
    const key = event as KeyboardEvent;
    if (key.code !== code || key.repeat || key.defaultPrevented) return;
    if (key.ctrlKey || key.metaKey || key.altKey) return;
    pressed = true;
  };
  keys?.addEventListener('keydown', onKey);
  return {
    take(): boolean {
      const at = now();
      const live = at - lastTake <= LIVE_GAP_MS;
      lastTake = at;
      const hit = pressed && live;
      pressed = false;
      return hit;
    },
    dispose(): void {
      keys?.removeEventListener('keydown', onKey);
    },
  };
}
