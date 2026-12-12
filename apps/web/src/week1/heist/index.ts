/**
 * The heist of week 1, Tuesday to Thursday (docs/W1-DEMO-SPEC.md rows 15 to 21, section 3): one
 * stop a day, short trips, no timed delivery. Tuesday the coffee at the Market Hall
 * (market.ts), Wednesday at six the notice board (dawn.ts, notices.ts), at seven the crate on
 * the mole (crate.ts); Thursday a number at the FIAT LUX branch (bank.ts). Each stop ends its
 * own step; the day cuts of the beats are the hub's ("day-cut"). The flags are the items the
 * lock-in reads on Friday.
 */
import { lineSeconds } from '../../objectives/logic';
import type { HeistDebug, Week1Context, Week1Part } from '../types';
import { type Badge, createBadge } from './badge';
import { type Bank, createBank } from './bank';
import { createCrate, type Crate } from './crate';
import { createDawn } from './dawn';
import type { DialView } from './dial';
import { createMarket } from './market';
import { createLineQueue } from './talk';
import type { HeistPiece, KeyTarget } from './world';

/** What the heist can be given instead of the page's own (tests). */
export interface HeistOptions {
  /** Where the vendor's question and the dial panel hear their keys; default the window. */
  keys?: KeyTarget | null;
  /** The dial panel; default one in the HUD container. */
  dialView?: DialView;
  /** The face beside a line; default one in the HUD container. */
  badge?: Badge;
}

/** The heist and its debug calls. */
export interface Heist extends Week1Part {
  readonly debug: HeistDebug;
  /** The crate's lock and panel, for the tests and the browser checks. */
  readonly crate: Pick<Crate, 'state'>;
  /** The bank's ticket and its wait, for the tests and the browser checks. */
  readonly bank: Pick<Bank, 'state'>;
}

/** The heist over the week's context. */
export function createHeist(ctx: Week1Context, options: HeistOptions = {}): Heist {
  // The stops' lines: one at a time, each for its reading time; a step ends after its lines.
  // The speaker's face, where a line names one, shows beside it for the same time.
  const badge = options.badge ?? createBadge(ctx.container);
  const queue = createLineQueue((speaker, text, face) => {
    ctx.say(speaker, text);
    badge.show(face ?? null, lineSeconds(text));
  });
  const market = createMarket(ctx, queue, { keys: options.keys });
  const dawn = createDawn(ctx);
  const crate = createCrate(ctx, queue, { keys: options.keys, view: options.dialView });
  const bank = createBank(ctx, queue);
  const pieces: readonly HeistPiece[] = [market, dawn, crate, bank];

  return {
    update(dt: number, interact: boolean): boolean {
      queue.update(dt);
      badge.update(dt);
      let mine = false;
      for (const piece of pieces) mine = piece.update(dt, interact && !mine) || mine;
      return mine;
    },
    prompt(): string | null {
      for (const piece of pieces) {
        const line = piece.prompt();
        if (line !== null) return line;
      }
      return null;
    },
    act: () => false,
    chip: () => null,
    debug: {
      buyCoffee: (how) => market.buy(how),
      notice: (which) => dawn.notice(which),
      dial: (code) => crate.dial(String(code)),
      bica: () => crate.bica(),
      takeNumber: () => bank.take(),
      leave: () => bank.leave(),
    },
    crate: { state: () => crate.state() },
    bank: { state: () => bank.state() },
    dispose(): void {
      for (const piece of pieces) piece.dispose();
      queue.clear();
      badge.dispose();
    },
  };
}
