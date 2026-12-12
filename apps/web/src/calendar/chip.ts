/** The weekday in front of the HUD chip during week 1 ("Mon · Go to the cowork"). Pure. */
import { DAY_SHORT, isDay } from './days';

/**
 * The chip line with the short weekday in front while week 1 runs (no week done yet); any other
 * week, or a day that is no day of week 1, keeps the line as it is.
 */
export function chipWithDay(text: string, day: unknown, weeksDone: number): string {
  return isDay(day) && weeksDone === 0 ? `${DAY_SHORT[day]} · ${text}` : text;
}

/** Where the story stands, as the chip's day needs it (a part of the director's StoryState). */
export interface ChipStory {
  phase: string;
  /** The step after the playing beat, or null. */
  next: string | null;
  /** The day of the running step. */
  day: string;
}

/**
 * The day of the step the chip names. While a beat plays the chip already names the step after
 * it, so a night's card ("Tuesday · 08:30") and the chip under it agree on the day.
 */
export function chipDay(story: ChipStory, dayOf: (id: string) => string | undefined): string {
  const next = story.phase === 'beat' ? story.next : null;
  return (next === null ? undefined : dayOf(next)) ?? story.day;
}
