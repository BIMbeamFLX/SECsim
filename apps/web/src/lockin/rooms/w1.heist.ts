/**
 * What the week 1 heist brought to Friday's lock-in (docs/W1-DEMO-SPEC.md 3.2): one line per
 * item on the room's first open, for what was fetched or for its stand-in. Nothing locks: a
 * missing item has a stand-in, so the room plays the same either way. English, at most 90
 * characters, like every line of the room (rooms/w1.ts).
 */
import type { Line } from './w1';

/** What the heist brought, read from the week 1 flags (game.ts passes LockinOptions.heist). */
export interface HeistHaul {
  /** The market coffee: in the cargo box, by the vendor's nephew, or not fetched. */
  coffee: 'box' | 'nephew' | null;
  /** The crate's adapters from the harbour. */
  adapters: boolean;
  /** Ticket 9999 from the bank. */
  ticket: boolean;
}

const room = (text: string): Line => ({ speaker: null, text });
const shadrach = (text: string): Line => ({ speaker: 'SHADRACH', text });
const franchovy = (text: string): Line => ({ speaker: 'FRANCHOVY', text });

/** The line of each item: fetched (the coffee by its way) or the stand-in. */
export const HEIST_LINES = {
  coffee: {
    box: franchovy('The market coffee is in the machine. It rode in your cargo box.'),
    nephew: franchovy('The nephew brought the coffee. Fresh. He wants a demo too.'),
    missing: franchovy('No market coffee? I brewed my own. Do not ask what from.'),
  },
  adapters: {
    fetched: shadrach('Your crate adapters are on the bench. Every plug fits.'),
    missing: shadrach('No adapters? Take mine. I keep spares. Of everything.'),
  },
  ticket: {
    fetched: room('Ticket 9999 is pinned to the grey desk. Nobody will ever call it.'),
    missing: room('The grey desk drawer stays shut. No ticket, no queue.'),
  },
} as const satisfies Record<string, Record<string, Line>>;

/** One line per item, in the order coffee, adapters, ticket: fetched, or its stand-in. */
export function heistLines(haul: HeistHaul): Line[] {
  return [
    haul.coffee === null ? HEIST_LINES.coffee.missing : HEIST_LINES.coffee[haul.coffee],
    haul.adapters ? HEIST_LINES.adapters.fetched : HEIST_LINES.adapters.missing,
    haul.ticket ? HEIST_LINES.ticket.fetched : HEIST_LINES.ticket.missing,
  ];
}
