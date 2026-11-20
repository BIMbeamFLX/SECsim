/**
 * Act 4 of the intro as data (docs/INTRO.md shots 20 to 27): shot times, subtitles and cut
 * fades. Times are seconds from the start of the act (1:58 in the whole intro).
 */

/** Start of act 4 within the whole intro, seconds. */
export const ARRIVAL_START_S = 118;

/** One shot of act 4. */
export interface ArrivalShot {
  nr: number;
  startS: number;
  durationS: number;
  place: string;
  /** True if the shot is filmed in the bay world instead of the arrival sets. */
  world: boolean;
}

/** One subtitle line. */
export interface Subtitle {
  speaker: string;
  text: string;
  startS: number;
  endS: number;
}

/** Shots 20 to 27 in order, without gaps. */
export const ARRIVAL_SHOTS: readonly ArrivalShot[] = [
  { nr: 20, startS: 0, durationS: 5, place: 'Baggage hall', world: false },
  { nr: 21, startS: 5, durationS: 4, place: 'Terminal exit', world: false },
  { nr: 22, startS: 9, durationS: 7, place: 'Forecourt', world: false },
  { nr: 23, startS: 16, durationS: 5, place: 'Forecourt', world: false },
  { nr: 24, startS: 21, durationS: 6, place: 'Forecourt', world: false },
  { nr: 25, startS: 27, durationS: 10, place: 'Coast road', world: false },
  { nr: 26, startS: 37, durationS: 6, place: 'Funchal east edge', world: true },
  { nr: 27, startS: 43, durationS: 4, place: 'Avenida Santiago Menor', world: true },
];

/** End of the set shots: from here the bay world is on screen. */
export const ARRIVAL_WORLD_S = 37;
/** First playable frame (shot 27). */
export const ARRIVAL_PLAYABLE_S = 43;
/** End of the act and of the intro. */
export const ARRIVAL_END_S = 47;

/** Subtitle lines of the act; Gigi's lines are fiction and need his release. */
export const ARRIVAL_SUBTITLES: readonly Subtitle[] = [
  { speaker: 'GIGI', text: 'There you are. Welcome to Madeira.', startS: 10.6, endS: 14.6 },
  { speaker: 'GIGI', text: 'Essentials first. Antennas are for later.', startS: 16.6, endS: 20.6 },
  { speaker: 'GIGI', text: 'You drive. I navigate.', startS: 21.3, endS: 23.7 },
  { speaker: 'GIGI', text: "I'm a terrible navigator.", startS: 24.3, endS: 26.8 },
  { speaker: 'GIGI', text: 'Left. No. The other left.', startS: 27.6, endS: 30.3 },
  { speaker: 'GIGI', text: 'That one was for much later.', startS: 34.0, endS: 36.2 },
  {
    speaker: 'GIGI',
    text: 'Your flat is down there. Mind the trailer.',
    startS: 43.2,
    endS: 46.8,
  },
];

/** The shot at time t, clamped to the act. */
export function shotAt(t: number): ArrivalShot {
  let current = ARRIVAL_SHOTS[0];
  for (const shot of ARRIVAL_SHOTS) if (t >= shot.startS) current = shot;
  return current;
}

/** The subtitle on screen at time t, or null. */
export function subtitleAt(t: number): Subtitle | null {
  return ARRIVAL_SUBTITLES.find((line) => t >= line.startS && t < line.endS) ?? null;
}

/** Full-screen fades for the cuts: black into the tunnel, a white flash out of it. 0 to 1. */
export function fadeAt(t: number): { black: number; white: number } {
  const ramp = (from: number, to: number): number =>
    Math.min(Math.max((t - from) / (to - from), 0), 1);
  const black = t < ARRIVAL_WORLD_S ? ramp(36.35, 36.95) : 0;
  const white = t >= ARRIVAL_WORLD_S ? 1 - ramp(ARRIVAL_WORLD_S, ARRIVAL_WORLD_S + 0.7) : 0;
  return { black, white };
}
