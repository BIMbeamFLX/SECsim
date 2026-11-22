/**
 * Act 4 of the intro as data (docs/INTRO.md chapter 7). The choreography of the arrival sets
 * runs on act seconds (the v1 storyboard shots 20 to 27 below); every timeline shot of the
 * chapter maps its own local time onto act time through knots (ARRIVAL_ACT), so the act timing
 * lives in this one table: a longer shot slows or holds the act, a shot that ends early (the
 * key toss) lands on the next shot's first knot, and beats fire at shot-local times derived
 * from it (the doors in s21, the antenna in s25b). Words of the act are lettered from lines.ts
 * by the shots themselves.
 */

/** One storyboard shot of the act's choreography. */
export interface ArrivalShot {
  nr: number;
  startS: number;
  durationS: number;
  place: string;
  /** True if the shot is filmed in the bay world instead of the arrival sets. */
  world: boolean;
}

/** The act's choreography in storyboard shots 20 to 27, without gaps. */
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
/** Act time at which the terminal doors start to open, and how long they take. */
export const DOORS_OPEN = { atS: 6.3, forS: 0.8 } as const;

/** Knots [shot seconds, act seconds] of one timeline shot. */
type Knots = readonly (readonly [number, number])[];

/**
 * Act time of every timeline shot of chapter 7, as knots [shot seconds, act seconds]:
 *
 * - s20 belt, s21 doors, s22 the sign while the player walks out (a little slower than v1);
 * - s23: Gigi lifts the case during the first line, pats the espresso machine during the
 *   second, then holds with the key in his hand for "Ship something.";
 * - mg5 (CATCH!): Gigi's line (act 21 to 22), the slow throw ending in the hand at the end of
 *   the hit window, a hold while a miss line is read; mg5r runs to the coast road;
 * - s25a to s25c: the three cuts of the coast road, each inside its camera's act range;
 * - s26, s26b: the crane down to the follow camera, slow over the quote and the insets, so
 *   the dissolve ends on the follow camera pose; s27 plays.
 */
export const ARRIVAL_ACT: Readonly<Record<string, Knots>> = {
  s20: [
    [0, 0],
    [5, 5],
  ],
  s21: [
    [0, 5],
    [4.5, 9],
  ],
  s22: [
    [0, 9],
    [8.5, 16],
  ],
  s23: [
    [0, 16],
    [1, 16.6],
    [3.4, 18.7],
    [4.4, 19.2],
    [6.6, 20.9],
    [10, 21],
  ],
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
  s25a: [
    [0, 27],
    [5.5, 30.45],
  ],
  s25b: [
    [0, 30.5],
    [4, 33.95],
  ],
  s25c: [
    [0, 34],
    [5, 36.95],
  ],
  s26: [
    [0, 37],
    [8, 41.2],
  ],
  s26b: [
    [0, 41.2],
    [8.5, 43],
  ],
  s27: [
    [0, 43],
    [4, 47],
  ],
};

/** The key toss shots of ARRIVAL_ACT, as section B named them. */
export const CATCH_ACT: Readonly<Record<'mg5' | 'mg5r', Knots>> = {
  mg5: ARRIVAL_ACT.mg5,
  mg5r: ARRIVAL_ACT.mg5r,
};

/** Piecewise linear value at x through knots, clamped at the ends. */
function knotsAt(knots: Knots, x: number): number {
  if (x <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i += 1) {
    const [x1, y1] = knots[i];
    const [x0, y0] = knots[i - 1];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / Math.max(x1 - x0, 1e-9);
  }
  return knots[knots.length - 1][1];
}

/** Slope of knots at x (act seconds per shot second); 0 outside them. */
function knotsRate(knots: Knots, x: number): number {
  for (let i = 1; i < knots.length; i += 1) {
    const [x1, y1] = knots[i];
    const [x0, y0] = knots[i - 1];
    if (x >= x0 && x <= x1) return (y1 - y0) / Math.max(x1 - x0, 1e-9);
  }
  return 0;
}

/** Act time of a timeline shot of chapter 7 at its local time (a shot not in the table: 0). */
export function arrivalActTime(shotId: string, localS: number): number {
  const knots = ARRIVAL_ACT[shotId];
  return knots ? knotsAt(knots, localS) : 0;
}

/** How fast the act runs in a shot at its local time: act seconds per shot second. */
export function arrivalActRate(shotId: string, localS: number): number {
  const knots = ARRIVAL_ACT[shotId];
  return knots ? knotsRate(knots, localS) : 1;
}

/** Shot-local time of a shot at which the act reaches actS, or null if the shot never does. */
export function shotTimeOfAct(shotId: string, actS: number): number | null {
  const knots = ARRIVAL_ACT[shotId];
  if (!knots) return null;
  for (let i = 1; i < knots.length; i += 1) {
    const [x0, y0] = knots[i - 1];
    const [x1, y1] = knots[i];
    if (actS >= y0 && actS <= y1 && y1 > y0) return x0 + ((actS - y0) * (x1 - x0)) / (y1 - y0);
  }
  return null;
}

/** How far the terminal doors are open at an act time, 0 shut to 1 open (smooth). */
export function doorsOpenAt(actS: number): number {
  const k = Math.min(Math.max((actS - DOORS_OPEN.atS) / DOORS_OPEN.forS, 0), 1);
  return k * k * (3 - 2 * k);
}

/** The storyboard shot at act time t, clamped to the act. */
export function shotAt(t: number): ArrivalShot {
  let current = ARRIVAL_SHOTS[0];
  for (const shot of ARRIVAL_SHOTS) if (t >= shot.startS) current = shot;
  return current;
}

/** Full-screen fades for the cuts: black into the tunnel, a white flash out of it. 0 to 1. */
export function fadeAt(t: number): { black: number; white: number } {
  const ramp = (from: number, to: number): number =>
    Math.min(Math.max((t - from) / (to - from), 0), 1);
  const black = t < ARRIVAL_WORLD_S ? ramp(36.35, 36.95) : 0;
  const white = t >= ARRIVAL_WORLD_S ? 1 - ramp(ARRIVAL_WORLD_S, ARRIVAL_WORLD_S + 0.7) : 0;
  return { black, white };
}
