/**
 * When E may offer each talk (ARCHITECTURE.md, Talks; CLAUDE.md "Week 1 demo and Gigi's kick-off"):
 * Gigi's kick-off only during its story step, Mapsky's pitch and his money talk from week 2.
 * Pure: game.ts passes what it reads from the story and the quest log. A held talk is only kept
 * off the E offer; ?talk=<id> and the debug API still open it, and both exist only in a build
 * with cheats (debug.ts, compliance F14).
 */
import type { TalkId } from './types';

/** The story step in which Gigi gives the kick-off (the week 1 chain, Monday 09:00). */
export const KICKOFF_STEP = 'hear-kickoff';

/** Week 1 is done once the quest log counts one week: Mapsky's talks wait until then. */
const MAPSKY_FROM_WEEKS_DONE = 1;

/** What the gates read from the game. */
export interface TalkGateFacts {
  /** Id of the active story objective; null during a beat, while idle and after the chain. */
  objective: string | null;
  /** Weeks finished from week 1 without a gap (the quest log's weeksDone). */
  weeksDone: number;
}

/** True if E may offer this talk now. */
export function talkAllowed(id: TalkId, facts: TalkGateFacts): boolean {
  switch (id) {
    case 'kickoff':
      return facts.objective === KICKOFF_STEP;
    case 'pitch':
      return facts.weeksDone >= MAPSKY_FROM_WEEKS_DONE;
    case 'money':
      // The money talk also waits for the pitch: a speaker offers his talks in order.
      return facts.weeksDone >= MAPSKY_FROM_WEEKS_DONE;
  }
}
