/**
 * Act 4 of the intro as data (docs/INTRO.md shots 20 to 27): shot times, subtitles and cut
 * fades. Times are seconds from the start of the act; the set takes the act's start from the
 * timeline (its first shot, s20), so a longer chapter 1 moves it. Texts come from lines.ts.
 */
import { lineText } from '../../script/text';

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
  { speaker: 'GIGI', text: lineText('arrival.s22.welcome'), startS: 10.6, endS: 14.6 },
  { speaker: 'GIGI', text: lineText('arrival.s23.essentials'), startS: 16.6, endS: 20.6 },
  { speaker: 'GIGI', text: lineText('mg5.pre'), startS: 21.3, endS: 23.7 },
  { speaker: 'GIGI', text: lineText('arrival.s24.navigator'), startS: 24.3, endS: 26.8 },
  { speaker: 'GIGI', text: lineText('arrival.s25a.left'), startS: 27.6, endS: 30.3 },
  { speaker: 'GIGI', text: lineText('arrival.s25c.later'), startS: 34.0, endS: 36.3 },
  { speaker: 'GIGI', text: lineText('arrival.s27.flat'), startS: 43.2, endS: 46.8 },
];

/**
 * Act time of the key toss as knots [shot seconds, act seconds]: CATCH! (mg5) runs Gigi's line
 * (act 21 to 22), then the slow-motion throw (act 22 to 24, the key in the hand at the end of
 * the hit window), then holds while a miss line is read; its result (mg5r) runs to the coast
 * road (act 27). Play shots may end early: the jump lands on the result's first knot.
 */
export const CATCH_ACT: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  mg5: [
    [0, 21],
    [2.2, 22],
    [5.4, 24],
    [8, 24.3],
  ],
  mg5r: [
    [0, 24.3],
    [5, 27],
  ],
};

/** Piecewise linear value at x through knots, clamped at the ends. */
function knotsAt(knots: readonly (readonly [number, number])[], x: number): number {
  if (x <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i += 1) {
    const [x1, y1] = knots[i];
    const [x0, y0] = knots[i - 1];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / Math.max(x1 - x0, 1e-9);
  }
  return knots[knots.length - 1][1];
}

/**
 * Act time of a timeline shot of the arrival set: v1 shots run from their storyboard shot's
 * start (sinceNrS: seconds since the first shot with that number began); the key toss shots
 * follow CATCH_ACT by their own local time.
 */
export function arrivalActTime(
  shotId: string,
  nr: number,
  localS: number,
  sinceNrS: number,
): number {
  const knots = CATCH_ACT[shotId];
  if (knots) return knotsAt(knots, localS);
  const start = ARRIVAL_SHOTS.find((shot) => shot.nr === nr)?.startS ?? 0;
  return start + sinceNrS;
}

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
