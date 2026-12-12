/**
 * Subtitles of a table tennis match. Pablo is a placeholder host without likeness to the real
 * person (no opt-in yet); his lines are fiction, never quotes. The narrator never makes him the
 * joke (tone rule, Felix 2026-12-10): its gags land on the ball, the table, a seagull, physics or
 * the player. Pure, no DOM.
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
    { speaker: P, text: 'Cohort rules: first to 7, win by 2, no refunds, no token.' },
    { speaker: P, text: 'Normal mode. Like a normal week here: nothing is normal.' },
  ],
  startDemoday: [
    { speaker: P, text: 'Demo Day mode. I practised this more than my pitch.' },
    { speaker: P, text: "Hard mode. I trained on the pirate ship. The table moved. I didn't." },
    { speaker: P, text: 'Hyperfocused on this since breakfast. Which breakfast? Yes.' },
  ],
  youScore: [
    { speaker: N, text: 'Point to you. Physics merged your pull request without review.' },
    { speaker: P, text: 'I meant to do that. It was a stress test.' },
    { speaker: P, text: 'Works on my machine.' },
    { speaker: N, text: 'Clean winner. No middleman, no fee, no return.' },
    { speaker: P, text: 'The sun was in my eyes. Indoors. At the cowork.' },
    {
      speaker: P,
      text: "Nice. I'd explain why I missed, but it's a 20-minute talk with diagrams.",
    },
  ],
  pabloOut: [
    { speaker: N, text: 'Out! That ball tried to leave the network.' },
    { speaker: P, text: 'That was a feature, not a bug.' },
    { speaker: N, text: 'The ball sails off the table. Somewhere a seagull files a complaint.' },
    { speaker: N, text: 'Out! That ball booked a room with a sea view.' },
  ],
  pabloScores: [
    { speaker: P, text: 'Proof of work. Mostly my work.' },
    { speaker: N, text: 'You swung at where the ball was one block ago.' },
    { speaker: N, text: 'You were thinking about relays. The ball could tell.' },
    { speaker: P, text: 'Point to me. Banco Lentíssimo would take three working days for that.' },
    { speaker: P, text: "That one goes in the ship's log. In ink. Forever." },
    { speaker: P, text: "Ask me about spin later. Or don't. Please do." },
  ],
  youOut: [
    { speaker: N, text: 'Out. Too much spin, not enough consensus.' },
    { speaker: P, text: 'Bold shot. Wrong table.' },
    { speaker: N, text: "Out. That ball just joined a presale. It won't be back." },
  ],
  longRally: [
    { speaker: N, text: 'A rally of {n}! The whole cowork just entered hyperfocus.' },
    { speaker: N, text: '{n} hits. That rally deserves its own block in the Timechain.' },
    { speaker: P, text: '{n} in a row. My arm is now a distributed system.' },
    { speaker: N, text: "{n} hits! BrainOrb's agents all predicted it. Afterwards." },
  ],
  deuce: [
    { speaker: N, text: 'Deuce. Consensus has not been reached.' },
    { speaker: P, text: 'Tied. This is now a governance discussion.' },
    { speaker: N, text: 'Deuce. Both brains at 100 %. Nobody has eaten since noon.' },
  ],
  yourMatchPoint: [
    { speaker: N, text: 'Match point for you. A seagull lands on the net post for the best seat.' },
    { speaker: P, text: 'Match point? I was just warming up the ball.' },
  ],
  pabloMatchPoint: [
    { speaker: P, text: 'Match point. Breathe. It is only your whole reputation.' },
    // needs Pablo's release
    { speaker: N, text: 'Match point Pablo. The cowork goes quiet. Somebody drops a cable.' },
  ],
  youWin: [
    { speaker: P, text: 'You win! Fine. Take this radio. It talks without the internet.' },
    {
      speaker: P,
      text: 'Well played. Pirate radio, the legal kind: it hands your note from radio to radio.',
    },
  ],
  youLose: [
    { speaker: P, text: 'I win. Rematch is free, no account needed.' },
    { speaker: P, text: "Good game. Space for a rematch, I'll pretend I'm tired." },
  ],
  quit: [
    { speaker: P, text: 'Leaving already? I will write it down as a draw. In pencil.' },
    { speaker: P, text: 'Running away from table tennis is still cardio. Respect.' },
    { speaker: P, text: 'Abandoning ship? Fine. The table remembers. The table always remembers.' },
  ],
  rewardAgain: [
    {
      speaker: P,
      text: "Another win. I'm out of radios. High five or a nod? Both are peer to peer.",
    },
    { speaker: P, text: "Another win? I'm out of radios. Have a doubloon. It's a bottle cap." },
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
