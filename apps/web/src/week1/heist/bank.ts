/**
 * Thursday at the FIAT LUX branch (docs/W1-DEMO-SPEC.md row 20, section 3.6): take a number,
 * ticket 9999, free; the fee is your time. The display moves a number now and then, and the wait
 * ends by itself after 20 s with the counter's lunch, or at once with "Keep the ticket and go".
 * A separate, optional exchange uses the simulated card before the player takes a ticket.
 *
 * The room (interiors/encounters.ts) runs a counter of its own while the island stands still;
 * the debug calls run one here on game time. Both tell the heist through the week's events:
 * "ticket-taken" ({ photo }: the bank showed Monday's photograph) and "bank-left" ({ waited }:
 * true when the wait ran out). With the ticket in hand and the island running again, the
 * player is out on the street and the step ends.
 */
import type { SwapReceipt } from '../../wallet/logic';
import type { Week1Context } from '../types';
import { BANK, servingLine } from './lines.data';
import type { LineQueue } from './talk';
import type { HeistPiece } from './world';

/** The story step the bank ends. */
export const BANK_STEP = 'bank-ticket';

/** Where a visit stands: at the machine, the ticket waiting, or gone (kept, or lunch). */
export type CounterPhase = 'machine' | 'waiting' | 'gone';

/** A room asks for a simulated exchange and receives the actual result synchronously. */
export type BankExchange = (outcome: SwapReceipt | 'already' | 'closed' | null) => void;

/** What "ticket-taken" carries: true if the bank showed the player's photograph. */
export interface TicketTaken {
  photo: boolean;
}

/** What "bank-left" carries: true if the wait ran out, false if the player kept it and went. */
export interface BankLeft {
  waited: boolean;
}

/** One visit at the ticket machine: no page, no clock; the caller ticks it. */
export interface BankCounter {
  readonly phase: CounterPhase;
  /** The number the display shows, from 1. */
  readonly serving: number;
  /** Seconds since the ticket was printed, at most BANK.waitS. */
  readonly waitedS: number;
  /** True once the wait ran out (the counter went to lunch). */
  readonly waited: boolean;
  /** What the display says. */
  display(): string;
  /** Print the ticket: the bank's lines; null once printed. */
  take(): string[] | null;
  /** Wait dt seconds; true when the display changed (a number, or lunch at the end). */
  tick(dt: number): boolean;
  /** Keep the ticket and go; false unless the ticket waits. */
  leave(): boolean;
}

/** What a counter tells and asks. */
export interface CounterOptions {
  /** Tells the week (the module's emitter in the room, the context's here). */
  emit?: (event: string, data?: unknown) => void;
  /** True if Monday's grey gentleman took the player's picture (flag "photo"). */
  photo?: () => boolean;
}

/** A visit at the machine of the FIAT LUX branch. */
export function createBankCounter(options: CounterOptions = {}): BankCounter {
  const emit = options.emit ?? (() => {});
  let phase: CounterPhase = 'machine';
  let waitedS = 0;
  let waited = false;

  const serving = (): number => 1 + Math.floor(waitedS / BANK.tickS);

  return {
    get phase(): CounterPhase {
      return phase;
    },
    get serving(): number {
      return serving();
    },
    get waitedS(): number {
      return waitedS;
    },
    get waited(): boolean {
      return waited;
    },
    display: () => (waited ? BANK.closed : servingLine(serving())),
    take(): string[] | null {
      if (phase !== 'machine') return null;
      phase = 'waiting';
      const photo = options.photo?.() === true;
      const data: TicketTaken = { photo };
      emit('ticket-taken', data);
      return photo ? [BANK.free, BANK.photo] : [BANK.free];
    },
    tick(dt: number): boolean {
      if (phase !== 'waiting') return false;
      const before = serving();
      waitedS = Math.min(waitedS + Math.max(dt, 0), BANK.waitS);
      // A frame's rounding never keeps anyone a frame past the 20 s.
      if (waitedS < BANK.waitS - 1e-6) return serving() !== before;
      waitedS = BANK.waitS;
      phase = 'gone';
      waited = true;
      const data: BankLeft = { waited: true };
      emit('bank-left', data);
      return true;
    },
    leave(): boolean {
      if (phase !== 'waiting') return false;
      phase = 'gone';
      const data: BankLeft = { waited: false };
      emit('bank-left', data);
      return true;
    },
  };
}

/** What the bank tells the debug API and the tests. */
export interface BankState {
  /** The debug calls' own visit; 'machine' while only the room was used. */
  phase: CounterPhase;
  serving: number;
  waitedS: number;
  /** "bank-left" as heard on this run of the step, or null. */
  left: BankLeft | null;
}

/** The bank as the heist drives it. */
export interface Bank extends HeistPiece {
  /** Take a number as the machine in the room does; false if not the step or taken. */
  take(): boolean;
  /** Keep the ticket and go; false unless a ticket from take() waits. */
  leave(): boolean;
  state(): BankState;
}

/** Thursday's stop: the flags of the ticket, and the end of the step once the player went. */
export function createBank(ctx: Week1Context, queue: LineQueue): Bank {
  const visit = (): BankCounter =>
    createBankCounter({ emit: ctx.events.emit, photo: () => ctx.flags.has('photo') });
  let counter = visit();
  let left: BankLeft | null = null;
  let done = false;

  const active = (): boolean => ctx.story.objective() === BANK_STEP;

  const offs = [
    ctx.events.on('bank-exchange', (reply) => {
      if (typeof reply !== 'function') return;
      if (!active() || done || ctx.flags.has('ticket')) return reply('closed');
      if (ctx.flags.has('bank-swap')) return reply('already');
      const receipt = ctx.wallet.exchange?.() ?? null;
      if (receipt) ctx.flags.set('bank-swap');
      reply(receipt);
    }),
    // In the room or from the debug calls: the ticket is an item for Friday's grey desk.
    ctx.events.on('ticket-taken', (data) => {
      ctx.flags.set('ticket');
      if ((data as Partial<TicketTaken> | undefined)?.photo === true) ctx.flags.set('ticket-photo');
    }),
    ctx.events.on('bank-left', (data) => {
      if (!active() || left) return;
      left = { waited: (data as Partial<BankLeft> | undefined)?.waited === true };
    }),
    ctx.story.onStart((id) => {
      if (id !== BANK_STEP) return;
      counter = visit();
      left = null;
      done = false;
    }),
  ];

  return {
    update(dt: number): boolean {
      if (!active()) return false;
      counter.tick(dt);
      if (done) return false;
      // Out on the street: the room told so, or the ticket is in hand (the room closed early,
      // or a reload) while no wait of the debug calls still runs.
      const went = left !== null || (ctx.flags.has('ticket') && counter.phase !== 'waiting');
      if (!went) return false;
      done = true;
      if (left?.waited) queue.say(BANK.speaker, BANK.lunch);
      queue.then(() => ctx.story.complete(BANK_STEP));
      return false;
    },
    prompt: () => null,
    take(): boolean {
      if (!active() || done) return false;
      const lines = counter.take();
      if (!lines) return false;
      for (const line of lines) queue.say(BANK.speaker, line);
      return true;
    },
    leave: () => active() && !done && counter.leave(),
    state: () => ({
      phase: counter.phase,
      serving: counter.serving,
      waitedS: counter.waitedS,
      left,
    }),
    dispose(): void {
      for (const off of offs) off();
    },
  };
}
