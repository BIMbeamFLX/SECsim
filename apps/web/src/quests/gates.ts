/**
 * Week gates, pure: a side game opens in its week of the quest log (gates.data.ts) or later. A
 * save that already holds progress of the game keeps it open, so an update never takes away
 * what a player has; only fresh progress waits for the week.
 */
import { GATE_WEEK } from './gates.data';

/** A side game behind a week gate. */
export type GatedGame = keyof typeof GATE_WEEK;

/** True if the game is open in this week of the log, or for a save that already played it. */
export function gameOpen(game: GatedGame, week: number, progress: boolean): boolean {
  return progress || week >= GATE_WEEK[game];
}

/** The week a game opens in while it is still shut for this save, else null (Games tab). */
export function opensInWeek(game: GatedGame, week: number, progress: boolean): number | null {
  return gameOpen(game, week, progress) ? null : GATE_WEEK[game];
}

/**
 * True while First Light is held: before the lock-in (free time comes first) and, without
 * progress in the save, before its week. Held, it shows no card, chip, keys or Bay channel.
 */
export function firstLightHeld(lockinPassed: boolean, week: number, progress: boolean): boolean {
  return !lockinPassed || !gameOpen('firstLight', week, progress);
}

// Director.passed describes completed steps. An interaction must also open on its own step.
export function annexOpen(current: string | undefined, built: boolean): boolean {
  return current === 'lock-in' || (built && current !== 'play-match');
}

export function courtOpen(current: string | undefined, played: boolean, busy: boolean): boolean {
  return !busy && (current === 'play-match' || played);
}

/** Text of the goal chip that leads to the bench in its week. */
export const BENCH_CHIP = 'Bench Day · hacker corner';

/**
 * The goal chip of Bench Day in its own week, until the player has sat at the bench once (or
 * the save already played it): the bench announces itself, so the chip points there too and the
 * two never disagree (repair round 1). Null in every other week and once visited.
 */
export function benchChip(
  week: number,
  visited: boolean,
  spot: { x: number; z: number },
  at: { x: number; z: number },
): { text: string; distanceM: number; x: number; z: number } | null {
  if (visited || week !== GATE_WEEK.benchDay) return null;
  return { text: BENCH_CHIP, distanceM: Math.hypot(at.x - spot.x, at.z - spot.z), ...spot };
}
