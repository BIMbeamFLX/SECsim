/**
 * Friday night at the flat (docs/W1-DEMO-SPEC.md row 25): two identical messages wait in the
 * bedroom, one seal fits. While "bedside-notes" runs, "E · Read the messages" at the flat door
 * opens that room (the interiors' friday-bedroom) before the door's own entrance. The room tells
 * what the player checked through the week 1 events: "seal-checked" { i, valid } per message
 * and "notes-done". A seal that fits sets the flag "seal-valid"; both messages inspected, or
 * "notes-done", end the step and its beat "notes" plays. The lesson is optional: 30 s into the
 * step "2 · Sleep on it" ends it as well.
 */
import { STORY } from '../../objectives/data';
import type { Week1Context } from '../types';
import { FRIDAY_LINES } from './lines.data';

/** The step of the two messages. */
export const NOTES_STEP = 'bedside-notes';
/** Seconds into the step before "Sleep on it" shows, counted on the clock, the room included. */
export const SLEEP_ON_IT_S = 30;
/**
 * Reach of E at the flat door for the messages, metres: from the door out past where the cut
 * lands and a reload resumes (STORY.resumeFrontM, 4 m). The Old Town taxi rank's E reaches that
 * spot as well; game.ts gives the taxi no E while this prompt shows, so the door wins.
 */
export const DOOR_REACH_M = 4.5;
/**
 * Reach of E at the flat door for the end card, metres: the messages' reach, so the spot Stay and
 * a reload leave the player at (STORY.resumeFrontM) opens the card. The Old Town rank's E reaches
 * there too; game.ts gives the taxi no E while this prompt shows, as for the messages.
 */
export const CARD_REACH_M = DOOR_REACH_M;
/** The message whose seal fits, as the room deals them (0-based): debug seal() follows it. */
export const VALID_MESSAGE = 1;

/** The room behind the flat door on Friday night. */
const BEDROOM = { name: 'Old Town flat', ids: ['friday-bedroom'] } as const;

/**
 * The flat door itself: flatDoor() is the spot STORY.resumeFrontM in front of it, where a cut
 * lands, looking at it. Null in a world without the flat.
 */
export function flatDoorAt(ctx: Pick<Week1Context, 'flatDoor'>): { x: number; z: number } | null {
  const spot = ctx.flatDoor();
  if (!spot) return null;
  const back = STORY.resumeFrontM;
  return { x: spot.x - Math.sin(spot.yaw) * back, z: spot.z - Math.cos(spot.yaw) * back };
}

/** What the notes give Friday's part. */
export interface FridayNotes {
  /** One frame: `second` is the 2 key, latched. True if it took an input. */
  update(interact: boolean, second: boolean): boolean;
  prompt(): string | null;
  /** Debug: inspect the seal of message i, as the room does; false off the step. */
  seal(i: 0 | 1): boolean;
  /** Debug: the shortcut, without the wait; true if the step ended. */
  sleepOnIt(): boolean;
  dispose(): void;
}

/** The seal check a room reported, or null if the data is not one. */
function sealOf(data: unknown): { i: number; valid: boolean } | null {
  if (typeof data !== 'object' || data === null) return null;
  const { i, valid } = data as { i?: unknown; valid?: unknown };
  return typeof i === 'number' && typeof valid === 'boolean' ? { i, valid } : null;
}

/** The notes over the week 1 context; `now` is a steady clock in milliseconds. */
export function createFridayNotes(ctx: Week1Context, now: () => number): FridayNotes {
  let startedAt = now();
  const checked = new Set<number>();
  let offer = false;
  let sleepy = false;

  const active = (): boolean => ctx.story.objective() === NOTES_STEP;
  const finish = (): boolean => active() && ctx.story.complete(NOTES_STEP);

  const offs = [
    ctx.story.onStart((id) => {
      if (id !== NOTES_STEP) return;
      startedAt = now();
      checked.clear();
    }),
    ctx.events.on('seal-checked', (data) => {
      const seal = sealOf(data);
      if (!seal || !active()) return;
      checked.add(seal.i);
      if (seal.valid) ctx.flags.set('seal-valid');
      if (checked.has(0) && checked.has(1)) finish();
    }),
    ctx.events.on('notes-done', () => {
      finish();
    }),
  ];

  return {
    update(interact: boolean, second: boolean): boolean {
      offer = false;
      sleepy = false;
      if (!active()) return false;
      const at = flatDoorAt(ctx);
      const me = ctx.player();
      offer = at !== null && !me.riding && Math.hypot(me.x - at.x, me.z - at.z) <= DOOR_REACH_M;
      sleepy = offer && now() - startedAt >= SLEEP_ON_IT_S * 1000;
      if (!offer) return false;
      if (second && sleepy && finish()) {
        offer = false;
        sleepy = false;
        return true;
      }
      return interact && ctx.enterInterior(BEDROOM);
    },
    prompt(): string | null {
      if (!offer) return null;
      return sleepy ? `${FRIDAY_LINES.read}   ${FRIDAY_LINES.sleepOnIt}` : FRIDAY_LINES.read;
    },
    seal(i: 0 | 1): boolean {
      if (!active() || (i !== 0 && i !== 1)) return false;
      ctx.events.emit('seal-checked', { i, valid: i === VALID_MESSAGE });
      return true;
    },
    sleepOnIt: finish,
    dispose(): void {
      for (const off of offs) off();
    },
  };
}
