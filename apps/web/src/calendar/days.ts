/**
 * The calendar of week 1, Sunday arrival to Friday night: day ids in order, their names, the
 * morning after each sleep step and the evening a heist day cuts to. The story's objectives
 * carry their day (src/objectives/week1/*.data.ts); the story save persists it, so no key here.
 * Clock times are story times, not measured values. Lines stay under 100 characters.
 */

/** A day of week 1. */
export type Day = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday';

/** The days in order. */
export const DAYS: readonly Day[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
];

/** Day names for cards and captions. */
export const DAY_NAME: Readonly<Record<Day, string>> = {
  sunday: 'Sunday',
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
};

/** Short day names for the HUD chip ("Mon · ..."). */
export const DAY_SHORT: Readonly<Record<Day, string>> = {
  sunday: 'Sun',
  monday: 'Mon',
  tuesday: 'Tue',
  wednesday: 'Wed',
  thursday: 'Thu',
  friday: 'Fri',
};

/** True for a day id of week 1. */
export function isDay(value: unknown): value is Day {
  return typeof value === 'string' && (DAYS as readonly string[]).includes(value);
}

/** A clock time "08:30" as sky hours (8.5); NaN for anything else. */
export function hoursOf(clock: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
  if (!match) return Number.NaN;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours + minutes / 60 : Number.NaN;
}

/** The morning after a sleep step: the day, its clock, the sky hour and the card's line. */
export interface Wake {
  day: Day;
  clock: string;
  hours: number;
  line: string;
}

const wake = (day: Day, clock: string, line: string): Wake => ({
  day,
  clock,
  hours: hoursOf(clock),
  line,
});

/** The morning after each night; Friday has no sleep step, the end card closes the night. */
export const WAKES: Readonly<Record<Exclude<Day, 'friday'>, Wake>> = {
  sunday: wake('monday', '08:30', 'Kick-off at nine. The annex.'),
  monday: wake('tuesday', '08:30', "Franchovy's slip: Market Hall. Coffee."),
  tuesday: wake('wednesday', '06:00', "BrainOrb's notice: table tennis at six. Mandatory."),
  wednesday: wake('thursday', '08:30', "Franchovy's slip: the bank. Take a number."),
  thursday: wake('friday', '08:30', 'Demo Day. Lock in first.'),
};

/** The morning after a night of this day, or null (Friday, or no day of week 1). */
export function wakeAfter(day: unknown): Wake | null {
  return isDay(day) && day !== 'friday' ? WAKES[day] : null;
}

/** Evening of a heist day: the day cut skips the afternoon to this hour, with this caption. */
export const EVENING: { readonly hours: 19.5; caption(day: Day): string } = {
  hours: 19.5,
  caption: (day) => `${DAY_NAME[day]} · workshops till seven`,
};
