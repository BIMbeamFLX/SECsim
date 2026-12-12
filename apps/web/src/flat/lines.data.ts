/**
 * Every text of the evenings at the flat that is not a beat line (those live in
 * src/objectives/week1): the CATCH! hint and the day card (docs/ARRIVAL-V3.md B2, B6 and 4.5).
 * The mornings after each night live in src/calendar/days.ts (WAKES). Felix refines these
 * later; each line stays under 100 characters. Only "sats" is a term here; keys and the
 * Timechain wait for week 1.
 */
import { DAY_NAME, WAKES } from '../calendar/days';


/** CATCH! at the flat door: the guided first run says what to do before the fob flies. */
export const CATCH_LINES = {
  /** Shown before and during the throw. */
  how: 'Franchovy throws. Catch when the ring glows.',
  /** Key caps next to it. */
  keys: 'E or click',
} as const;

/** The day card at bedtime; {slots} are filled from the wallet's day tally. */
export const DAY_CARD = {
  /** Day names by story day. */
  days: DAY_NAME as Readonly<Record<string, string>>,
  card: 'Paid by card: {cards}',
  cut: "The bank's cut: {cut}",
  sats: 'Paid in sats: {sats}',
  /** How many card uses, in words. */
  times: ['never', 'once', 'twice'] as readonly string[],
  manyTimes: '{n} times',
  nothing: 'nothing yet',
} as const;

/** The wake-up card after Sunday's day card (B6): Monday morning. */
export const WAKE = WAKES.sunday;

/** Seconds of the sleep card: fade in, day card, wake card; the beat ends it with "wake". */
export const SLEEP_TIMING = {
  fadeS: 0.6,
  dayCardS: 3.6,
} as const;
