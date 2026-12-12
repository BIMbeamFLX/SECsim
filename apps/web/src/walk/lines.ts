/**
 * The Walk's lines one after another (W1-DEMO-SPEC row 10). The game has one subtitle box, and a
 * new line overwrites the one it shows, so the ride's lines wait their turn here: each stays as
 * long as the story shows a line (objectives/logic.ts lineSeconds), plus a breath. A leash line
 * goes first: the player who strays needs it now, not after the banter. A turn call goes before
 * the banter that waits (a bend does not wait for small talk), and a call whose bend lies far
 * behind the player when its turn comes is dropped. Pure, no DOM.
 */
import { lineSeconds } from '../objectives/logic';
import {
  LEASH,
  TURN_CALLS,
  WALK_BANTER,
  type WalkLine,
  type WalkSpeaker,
} from './walk.data';

/** Pause between two lines, seconds. */
export const LINE_GAP_S = 0.3;
/** A bell is a short cue. Leave room for the tour guide as the riders pass. */
export const BELL_CAPTION_S = 0.85;

/** Lines waiting for the box, and the seconds until the next may show. */
export interface LineQueue {
  waiting: WalkLine[];
  busyS: number;
}

/** An empty queue; the first line shows at once. */
export function createLineQueue(): LineQueue {
  return { waiting: [], busyS: 0 };
}

/** True for a line of the leash, which jumps the queue. */
function isLeash(line: WalkLine): boolean {
  return line.who === LEASH.by && (LEASH.lines as readonly string[]).includes(line.text);
}

/** A turn call shows only while its bend lies at most this far behind the player, metres. */
export const CALL_STALE_M = 40;

const BANTER_TEXTS: ReadonlySet<string> = new Set(WALK_BANTER.flat().map((line) => line.text));

/** The spot of a turn call, metres along, or null for any other line. */
function callAt(line: WalkLine): number | null {
  if (line.who !== 'shadrach') return null;
  return TURN_CALLS.find((call) => call.text === line.text)?.atM ?? null;
}

/**
 * Queue lines in their order; leash lines go before everything that waits, turn calls before
 * the first banter line that waits.
 */
export function queueLines(q: LineQueue, lines: readonly WalkLine[]): void {
  for (const line of lines) {
    if (isLeash(line)) {
      q.waiting.unshift(line);
      continue;
    }
    const banter = callAt(line) === null
      ? -1
      : q.waiting.findIndex((waiting) => BANTER_TEXTS.has(waiting.text));
    if (banter >= 0) q.waiting.splice(banter, 0, line);
    else q.waiting.push(line);
  }
}

/**
 * Advance the queue; returns the line to show now, or null. With the player's progress, a turn
 * call more than CALL_STALE_M behind it is dropped instead of shown.
 */
export function nextLine(q: LineQueue, dt: number, playerM = -Infinity): WalkLine | null {
  q.busyS = Math.max(q.busyS - dt, 0);
  if (q.busyS > 0) return null;
  let line = q.waiting.shift() ?? null;
  while (line && (callAt(line) ?? Infinity) < playerM - CALL_STALE_M) {
    line = q.waiting.shift() ?? null;
  }
  if (line) q.busyS = line.who === 'sound' ? BELL_CAPTION_S : lineSeconds(line.text) + LINE_GAP_S;
  return line;
}

/** Show a line at once, over the one the box shows (the bell); the queue waits for it. */
export function sayNow(q: LineQueue, line: WalkLine): void {
  q.waiting.unshift(line);
  q.busyS = 0;
}

/** Drop what waits; the box finishes the line it shows. */
export function clearLines(q: LineQueue): void {
  q.waiting.length = 0;
}

/** The name the subtitle box shows for a speaker, as the beats write it ("SHADRACH"). */
export function speakerName(who: WalkSpeaker): string {
  // A sound word stands alone, as a beat's stage direction does.
  return who === 'sound' ? '' : who.toUpperCase();
}
