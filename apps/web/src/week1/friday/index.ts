/**
 * Friday of week 1 (docs/W1-DEMO-SPEC.md rows 24 to 26; the lock-in and the show of rows 22
 * and 23 live in src/lockin): the courtyard barbecue (bbq.ts), then the two messages at the
 * bedside (notes.ts), then the end card of the week (endcard/), whose Continue starts week 2.
 */
import type { FridayDebug, Week1Context, Week1Part } from '../types';
import { createFridayBbq } from './bbq';
import { createEndCard, type EndCardOptions } from './endcard';
import { createKeyLatch, type KeyTarget } from './keys';
import { createFridayNotes } from './notes';

/** What Friday's part can take besides the context; the game passes nothing. */
export interface FridayOptions {
  /** Where the 2 key and the end card's keys are heard; default the window, none without one. */
  keys?: KeyTarget | null;
  /** A steady clock, milliseconds; default performance.now. */
  now?: () => number;
  /** The end card's view, wallet and build flag (tests); default as in the game. */
  endCard?: Pick<EndCardOptions, 'view' | 'wallet' | 'beta'>;
}

/** Friday's part of the week 1 hub. */
export function createFriday(
  ctx: Week1Context,
  options: FridayOptions = {},
): Week1Part & { readonly debug: FridayDebug } {
  const now = options.now ?? (() => performance.now());
  const keys =
    options.keys === undefined ? (typeof window === 'undefined' ? null : window) : options.keys;
  const second = createKeyLatch('Digit2', keys, now);
  const bbq = createFridayBbq(ctx);
  const notes = createFridayNotes(ctx, now);
  const endCard = createEndCard(ctx, { ...options.endCard, keys, now });
  return {
    update(dt: number, interact: boolean): boolean {
      // Every frame, so a press made while the island stood still never counts.
      const two = second.take();
      const mine = bbq.update(interact, two);
      const noted = notes.update(interact && !mine, two && !mine);
      return endCard.update(dt, interact && !mine && !noted) || noted || mine;
    },
    prompt: () => bbq.prompt() ?? notes.prompt() ?? endCard.prompt(),
    act: (action) => bbq.act(action),
    chip: () => null,
    debug: {
      bbq: (choice) => bbq.choose(choice),
      seal: (i) => notes.seal(i),
      sleepOnIt: () => notes.sleepOnIt(),
      endCard: () => endCard.state(),
      continue: () => endCard.advance(),
      stay: () => endCard.stay(),
    },
    dispose(): void {
      second.dispose();
      bbq.dispose();
      notes.dispose();
      endCard.dispose();
    },
  };
}
