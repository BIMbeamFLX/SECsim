/**
 * Subtitles of a table tennis match. Pablo is a placeholder host without likeness to the real
 * person (no opt-in yet); his lines are fiction, never quotes. Pure, no DOM.
 */
import type { Rng } from '../../util/random';
import type { Difficulty, MatchEvent, MatchState } from './logic';

/** One subtitle: who speaks (null = narrator) and what. */
export interface Line {
  speaker: string | null;
  text: string;
}

/** Name the host speaks under. */
export const HOST = 'Pablo';

/** Moments that get a comment. */
export type CommentKey =
  | 'startChill'
  | 'startCohort'
  | 'startDemoday'
  | 'youScore'
  | 'pabloOut'
  | 'pabloScores'
  | 'youOut'
  | 'longRally'
  | 'deuce'
  | 'yourMatchPoint'
  | 'pabloMatchPoint'
  | 'youWin'
  | 'youLose'
  | 'quit'
  | 'rewardAgain';

/** Rally length from which the point gets the long rally comment instead. */
export const LONG_RALLY = 8;

const P = HOST;
const N = null;

/** All lines; "{n}" is replaced by the rally length. */
export const LINES: Record<CommentKey, readonly Line[]> = {
  startChill: [
    { speaker: P, text: 'Chill mode. I play left-handed and keep my coffee in the right.' },
    { speaker: P, text: 'Easy mode. I will only use half of my brain. The sleepy half.' },
  ],
  startCohort: [
    { speaker: P, text: 'Cohort rules: first to 7, win by 2, no refunds.' },
    { speaker: P, text: 'Normal mode. Like a normal week here: nothing is normal.' },
  ],
  startDemoday: [
    { speaker: P, text: 'Demo Day mode. I practised this more than my pitch.' },
    { speaker: P, text: 'Hard mode. I trained on the roof terrace. In the wind. At night.' },
  ],
  youScore: [
    { speaker: N, text: 'Point to you. Pablo files a bug report against physics.' },
    { speaker: P, text: 'I meant to do that. It was a stress test.' },
    { speaker: P, text: 'Works on my machine.' },
    { speaker: N, text: 'Clean winner. Low latency, zero trust required.' },
    { speaker: P, text: 'The sun was in my eyes. Indoors. At the cowork.' },
  ],
  pabloOut: [
    { speaker: N, text: 'Out! That ball tried to leave the network.' },
    { speaker: P, text: 'That was a feature, not a bug.' },
    { speaker: N, text: "Pablo's shot leaves the table. And possibly the island." },
  ],
  pabloScores: [
    { speaker: P, text: 'Proof of work. Mostly my work.' },
    { speaker: N, text: 'You swung at where the ball was one block ago.' },
    { speaker: N, text: 'The ball has left the chat.' },
    { speaker: P, text: 'Everyone misses the first one. Ask anyone who sold in 2011.' },
    { speaker: P, text: 'Point to me. I will put it in my weekly update.' },
  ],
  youOut: [
    { speaker: N, text: 'Out. Too much spin, not enough consensus.' },
    { speaker: P, text: 'Bold shot. Wrong table.' },
    { speaker: N, text: 'That ball is now on its own sidechain.' },
  ],
  longRally: [
    { speaker: N, text: 'A rally of {n}! Somebody sketch this for the Demo Day slides.' },
    { speaker: N, text: '{n} hits. That rally deserves its own block in the timechain.' },
    { speaker: P, text: '{n} in a row. My arm is now a distributed system.' },
  ],
  deuce: [
    { speaker: N, text: 'Deuce. Consensus has not been reached.' },
    { speaker: P, text: 'Tied. This is now a governance discussion.' },
  ],
  yourMatchPoint: [
    { speaker: N, text: 'Match point for you. Pablo starts stretching, very seriously.' },
    { speaker: P, text: 'Match point? I was just warming up the ball.' },
  ],
  pabloMatchPoint: [
    { speaker: P, text: 'Match point. Breathe. It is only your whole reputation.' },
    { speaker: N, text: 'Match point Pablo. The cowork goes quiet. Somebody drops a cable.' },
  ],
  youWin: [
    { speaker: P, text: 'You win! Fine. Take this radio. It talks without the internet.' },
    { speaker: P, text: 'Well played. You get the radio, I get the excuse: jet lag.' },
  ],
  youLose: [
    { speaker: P, text: 'I win. Rematch is free, no account needed.' },
    { speaker: P, text: "Good game. Space for a rematch, I'll pretend I'm tired." },
  ],
  quit: [
    { speaker: P, text: 'Leaving already? I will write it down as a draw. In pencil.' },
    { speaker: P, text: 'Running away from table tennis is still cardio. Respect.' },
  ],
  rewardAgain: [
    { speaker: P, text: 'Another win. I am out of radios. Here is a high five instead.' },
  ],
};

/** Start line key for a difficulty. */
export function startKey(difficulty: Difficulty): CommentKey {
  if (difficulty === 'chill') return 'startChill';
  return difficulty === 'cohort' ? 'startCohort' : 'startDemoday';
}

/** Which comment a match event earns, if any. */
export function commentKeyFor(event: MatchEvent, state: Readonly<MatchState>): CommentKey | null {
  switch (event.type) {
    case 'point':
      if (state.winner === null && event.rally >= LONG_RALLY) return 'longRally';
      if (event.winner === 'player') return event.reason === 'out' ? 'pabloOut' : 'youScore';
      return event.reason === 'out' ? 'youOut' : 'pabloScores';
    case 'deuce':
      return 'deuce';
    case 'matchPoint':
      return event.side === 'player' ? 'yourMatchPoint' : 'pabloMatchPoint';
    case 'over':
      return event.winner === 'player' ? 'youWin' : 'youLose';
    default:
      return null;
  }
}

/** Picks lines without repeating the last one of a pool. */
export interface Commentator {
  say(key: CommentKey, rally?: number): Line;
}

/** Create a commentator drawing from rng. */
export function createCommentator(rng: Rng): Commentator {
  const last = new Map<CommentKey, number>();
  return {
    say(key: CommentKey, rally = 0): Line {
      const pool = LINES[key];
      let index = rng.int(pool.length);
      if (pool.length > 1 && index === last.get(key)) index = (index + 1) % pool.length;
      last.set(key, index);
      const line = pool[index];
      return { speaker: line.speaker, text: line.text.replace('{n}', String(rally)) };
    },
  };
}
