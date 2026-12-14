/**
 * Table tennis as a Pong-style rally: ball, paddles, serve order, score and Pablo's play.
 * Pure and deterministic for a seed. Table frame in metres: origin at the net, x across the
 * table (right positive, seen from the player), y along it towards Pablo; the player's end is
 * at negative y. Ball height is derived for the view only (ballHeight), the rally is flat.
 */
import { createRng, type Rng } from '../../util/random';
import { TAPE_EXIT_X, TAPE_HALF_WIDTH, TAPE_X, TAPE_Y, type TapeSlot } from './tape';

/** One of the two players. */
export type Side = 'player' | 'pablo';

/** How hard Pablo plays. */
export type Difficulty = 'chill' | 'cohort' | 'demoday';

/** All difficulties, easiest first. */
export const DIFFICULTIES: readonly Difficulty[] = ['chill', 'cohort', 'demoday'];

/** Regulation table, metres; equal to TABLE_TENNIS in world/layers/props/models. */
export const TABLE = { lengthM: 2.74, widthM: 1.525, netM: 0.1525 } as const;

/** Rules and tunables of the rally. */
export const RULES = {
  /** Distance of both paddle lines from the net, metres. */
  paddleLineM: TABLE.lengthM / 2 + 0.3,
  /** Half width of a paddle; generous, it is Pong after all. */
  paddleHalfM: 0.2,
  ballRadiusM: 0.02,
  /** How far a paddle may leave the table centre line, metres. */
  reachM: TABLE.widthM / 2 + 0.45,
  serveSpeedMps: 3,
  baseSpeedMps: 3.4,
  /** Speed factor per hit within a rally. */
  speedUpPerHit: 1.05,
  maxSpeedMps: 6.4,
  /** A ball off the paddle's very edge lands this far out, as a share of the half width. */
  aimRangeShare: 1.16,
  /** Paddle speed turned into sideways drift of the landing point, seconds. */
  spinS: 0.1,
  /** Where the ball lands, as a share of the receiver's half from the net. */
  landShare: 0.5,
  /** Paddle speed with keys, m/s; the mouse target is followed at mouseSpeedFactor times. */
  playerSpeedMps: 4.4,
  mouseSpeedFactor: 1.6,
  /** Pause after a point before the next serve, seconds. */
  pointPauseS: 1.3,
  /** Pablo serves after this wait, seconds. */
  pabloServeDelayS: 1.1,
  /** The player serves by themselves after this wait, seconds, once they touched a key. */
  autoServeS: 4,
  /** Default target score; the match must be won by two points. */
  pointsToWin: 7,
  winBy: 2,
} as const;

/** How Pablo plays at one difficulty. */
export interface AiProfile {
  /** Paddle speed, m/s. */
  maxSpeedMps: number;
  /** Delay before he reacts to a ball coming his way, seconds. */
  reactionS: number;
  /** Deviation of where he expects the ball, metres. */
  errorM: number;
  /** How far towards the side lines he aims, share of the half width. */
  aimSpread: number;
  /** Chance that his shot lands out. */
  outChance: number;
}

/** Pablo per difficulty. */
export const AI: Record<Difficulty, AiProfile> = {
  chill: { maxSpeedMps: 1.7, reactionS: 0.3, errorM: 0.18, aimSpread: 0.35, outChance: 0.12 },
  cohort: { maxSpeedMps: 2.3, reactionS: 0.2, errorM: 0.14, aimSpread: 0.5, outChance: 0.08 },
  demoday: { maxSpeedMps: 3, reactionS: 0.12, errorM: 0.09, aimSpread: 0.75, outChance: 0.05 },
};

/** Phase of a match. */
export type Phase = 'serve' | 'rally' | 'point' | 'over';

/** Why a point ended. */
export type PointReason = 'miss' | 'out';

/** A paddle on its line. */
export interface PaddleState {
  x: number;
  /** Sideways speed of the last step, m/s. */
  vx: number;
}

/** The ball between two hits. */
export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where the last hit happened (y). */
  fromY: number;
  /** Where the ball lands on the receiver's half (y). */
  landY: number;
  /** True once the ball touched the table after the last hit. */
  landed: boolean;
  /** A bounce on the orange strip puts a kick on the rest of this flight. */
  taped?: boolean;
}

/** Complete match state; read it, never write it. */
export interface MatchState {
  phase: Phase;
  difficulty: Difficulty;
  pointsToWin: number;
  winBy?: number;
  tape?: TapeSlot;
  score: Record<Side, number>;
  server: Side;
  ball: BallState;
  player: PaddleState;
  pablo: PaddleState;
  /** Hits in the current rally, serve included. */
  rally: number;
  longestRally: number;
  /** Seconds spent in the current phase. */
  phaseS: number;
  /** True until the player's first input: the first serve of a match waits for it. */
  waiting: boolean;
  winner: Side | null;
  lastPoint: { winner: Side; reason: PointReason } | null;
}

/** Something worth a sound or a comment. */
export type MatchEvent =
  | { type: 'serve'; by: Side }
  | { type: 'hit'; by: Side; speedMps: number }
  | { type: 'bounce'; on: Side }
  | { type: 'tape'; slot: TapeSlot }
  | { type: 'point'; winner: Side; reason: PointReason; rally: number }
  | { type: 'deuce' }
  | { type: 'matchPoint'; side: Side }
  | { type: 'over'; winner: Side };

/** Player input for one step. */
export interface MatchInput {
  /** Key axis, -1 left to 1 right. */
  move: number;
  /** Mouse target on the paddle line, table x; null without a mouse. */
  targetX: number | null;
  /** Serve now (when it is the player's serve). */
  serve: boolean;
}

/** Options of createMatch. */
export interface MatchOptions {
  difficulty: Difficulty;
  /** Target score, default RULES.pointsToWin. */
  pointsToWin?: number;
  /** Required lead. Set to one for a short game with no deuce. */
  winBy?: number;
  /** The opening player serve finds the strip. Later shots need to land on it. */
  tape?: TapeSlot;
  /** Seed name of Pablo's randomness; default "pingpong". */
  seed?: string;
  /** Who serves first; default the player. */
  firstServer?: Side;
  /** Pablo's play instead of the difficulty's profile, e.g. the story's welcome match. */
  profile?: AiProfile;
}

/** A running match. */
export interface Match {
  readonly state: MatchState;
  /** Advance by dt seconds; returns what happened. */
  step(dt: number, input: MatchInput): MatchEvent[];
  /** End the match at once with this winner (debug and tests). */
  finish(winner: Side): MatchEvent[];
}

/** The other side. */
export function other(side: Side): Side {
  return side === 'player' ? 'pablo' : 'player';
}

/** Direction a hit by this side travels in y. */
function direction(side: Side): number {
  return side === 'player' ? 1 : -1;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Who serves after the given score: two serves each, one each from deuce on. */
export function serverFor(
  score: Readonly<Record<Side, number>>,
  pointsToWin: number,
  first: Side = 'player',
): Side {
  const played = score.player + score.pablo;
  const deuce = Math.min(score.player, score.pablo) >= pointsToWin - 1;
  const turn = deuce ? played : Math.floor(played / 2);
  return turn % 2 === 0 ? first : other(first);
}

/** The winner of a score, or null while the match goes on. */
export function winnerOf(
  score: Readonly<Record<Side, number>>,
  pointsToWin: number,
  winBy: number = RULES.winBy,
): Side | null {
  for (const side of ['player', 'pablo'] as const) {
    if (score[side] >= pointsToWin && score[side] - score[other(side)] >= winBy) return side;
  }
  return null;
}

/** True if this side wins the match with the next point. */
export function isMatchPoint(
  score: Readonly<Record<Side, number>>,
  side: Side,
  pointsToWin: number,
  winBy: number = RULES.winBy,
): boolean {
  const next = { ...score, [side]: score[side] + 1 };
  return winnerOf(next, pointsToWin, winBy) === side;
}

/** Height of the ball over the table for the view, metres: arc to the bounce, then up. */
export function ballHeight(ball: Readonly<BallState>): number {
  const towards = Math.sign(ball.vy) || 1;
  if (!ball.landed) {
    const span = ball.landY - ball.fromY;
    const t = span === 0 ? 1 : clamp((ball.y - ball.fromY) / span, 0, 1);
    return 0.2 * (1 - t) + 0.34 * 4 * t * (1 - t);
  }
  const line = towards * RULES.paddleLineM;
  const span = line - ball.landY;
  const t = span === 0 ? 1 : clamp((ball.y - ball.landY) / span, 0, 1.5);
  const hop = ball.taped && t < 1 ? 0.15 * Math.sin(t * Math.PI) : 0;
  return 0.3 * Math.sin((Math.min(t, 1) * Math.PI) / 2) + Math.max(t - 1, 0) * 0.2 + hop;
}

/** A simple perfect-ish player for tests and autoplay: follows the ball, hits off-centre. */
export function botInput(state: Readonly<MatchState>, aim = 0.4): MatchInput {
  const { ball } = state;
  if (state.phase === 'serve') return { move: 0, targetX: 0, serve: true };
  if (ball.vy >= 0) return { move: 0, targetX: 0, serve: false };
  const lineY = -RULES.paddleLineM;
  const t = (lineY - ball.y) / ball.vy;
  const arrive = ball.x + ball.vx * Math.max(t, 0);
  const side = state.pablo.x > 0 ? -1 : 1;
  return { move: 0, targetX: arrive - side * aim * RULES.paddleHalfM, serve: false };
}

/** Start a match: the first server holds the ball. */
export function createMatch(options: MatchOptions): Match {
  const rng: Rng = createRng(options.seed ?? 'pingpong');
  const ai = options.profile ?? AI[options.difficulty];
  const first = options.firstServer ?? 'player';
  const pointsToWin = Math.max(1, Math.round(options.pointsToWin ?? RULES.pointsToWin));
  const winBy = Math.max(1, Math.round(options.winBy ?? RULES.winBy));
  let guidedServe = options.tape;
  const halfW = TABLE.widthM / 2;
  const state: MatchState = {
    phase: 'serve',
    difficulty: options.difficulty,
    pointsToWin,
    winBy,
    tape: options.tape,
    score: { player: 0, pablo: 0 },
    server: first,
    ball: { x: 0, y: 0, vx: 0, vy: 0, fromY: 0, landY: 0, landed: false },
    player: { x: 0, vx: 0 },
    pablo: { x: 0, vx: 0 },
    rally: 0,
    longestRally: 0,
    phaseS: 0,
    waiting: true,
    winner: null,
    lastPoint: null,
  };
  /** Pablo's read of the incoming ball: aim error and reaction, drawn once per ball. */
  let pabloError = 0;
  let pabloWaitS = 0;
  /** Mouse target of the first step; a mouse that rests there is no input yet. */
  let restTargetX: number | null | undefined;

  /** True if the player touched a key, clicked or moved the mouse in this step. */
  function touched(input: MatchInput): boolean {
    if (restTargetX === undefined) restTargetX = input.targetX;
    const mouseMoved = input.targetX !== null && input.targetX !== restTargetX;
    return input.serve || input.move !== 0 || mouseMoved;
  }

  function paddleOf(side: Side): PaddleState {
    return side === 'player' ? state.player : state.pablo;
  }

  function holdBall(): void {
    const by = state.server;
    const ball = state.ball;
    ball.x = paddleOf(by).x;
    ball.y = -direction(by) * RULES.paddleLineM;
    ball.vx = 0;
    ball.vy = 0;
    ball.landed = false;
    ball.taped = false;
  }

  /** Where Pablo wants his shot to land, table x. */
  function pabloAim(): number {
    if (rng.chance(ai.outChance)) return (rng.chance(0.5) ? 1 : -1) * halfW * 1.15;
    const centred = Math.abs(state.player.x) < 0.1;
    const away = centred ? (rng.chance(0.5) ? 1 : -1) : -Math.sign(state.player.x);
    return clamp(away * ai.aimSpread * halfW + rng.gauss(0, 0.08), -halfW * 0.95, halfW * 0.95);
  }

  /** Send the ball off a paddle towards a landing point. */
  function hit(by: Side, landX: number): MatchEvent {
    const ball = state.ball;
    const dir = direction(by);
    const speed =
      state.rally === 0
        ? RULES.serveSpeedMps
        : Math.min(RULES.baseSpeedMps * RULES.speedUpPerHit ** state.rally, RULES.maxSpeedMps);
    state.rally += 1;
    state.longestRally = Math.max(state.longestRally, state.rally);
    ball.y = -dir * RULES.paddleLineM;
    ball.fromY = ball.y;
    ball.landY = state.tape && by === 'player'
      ? (TAPE_Y - 0.5) * TABLE.lengthM
      : dir * (TABLE.lengthM / 2) * RULES.landShare;
    ball.vy = dir * speed;
    ball.vx = (landX - ball.x) / ((ball.landY - ball.y) / ball.vy);
    ball.landed = false;
    ball.taped = false;
    if (by === 'player') {
      pabloError = rng.gauss(0, ai.errorM);
      pabloWaitS = ai.reactionS;
    }
    return { type: 'hit', by, speedMps: speed };
  }

  /** Landing point of a player hit: paddle offset plus a little drift from paddle speed. */
  function playerAim(): number {
    const offset = clamp((state.ball.x - state.player.x) / RULES.paddleHalfM, -1, 1);
    return offset * halfW * RULES.aimRangeShare + state.player.vx * RULES.spinS;
  }

  function score(winner: Side, reason: PointReason, events: MatchEvent[]): void {
    state.score[winner] += 1;
    state.lastPoint = { winner, reason };
    events.push({ type: 'point', winner, reason, rally: state.rally });
    state.phase = 'point';
    state.phaseS = 0;
    if (winnerOf(state.score, pointsToWin, winBy) !== null) return;
    const { player, pablo } = state.score;
    if (winBy > 1 && player === pablo && player >= pointsToWin - 1) events.push({ type: 'deuce' });
    for (const side of ['player', 'pablo'] as const) {
      if (isMatchPoint(state.score, side, pointsToWin, winBy)) events.push({ type: 'matchPoint', side });
    }
  }

  function movePaddles(dt: number, input: MatchInput): void {
    const player = state.player;
    const before = player.x;
    if (input.move !== 0) {
      player.x += clamp(input.move, -1, 1) * RULES.playerSpeedMps * dt;
    } else if (input.targetX !== null && Number.isFinite(input.targetX)) {
      const reach = RULES.playerSpeedMps * RULES.mouseSpeedFactor * dt;
      player.x += clamp(input.targetX - player.x, -reach, reach);
    }
    player.x = clamp(player.x, -RULES.reachM, RULES.reachM);
    player.vx = dt > 0 ? (player.x - before) / dt : 0;

    const pablo = state.pablo;
    const ball = state.ball;
    let target = 0;
    let speed = ai.maxSpeedMps * 0.5;
    if (state.phase === 'rally' && ball.vy > 0) {
      pabloWaitS -= dt;
      if (pabloWaitS <= 0) {
        const t = (RULES.paddleLineM - ball.y) / ball.vy;
        target = ball.x + ball.vx * Math.max(t, 0) + pabloError;
        speed = ai.maxSpeedMps;
      } else {
        target = pablo.x;
      }
    } else if (state.phase === 'serve' && state.server === 'pablo') {
      target = pablo.x;
    }
    const pabloBefore = pablo.x;
    const step = speed * dt;
    pablo.x = clamp(pablo.x + clamp(target - pablo.x, -step, step), -RULES.reachM, RULES.reachM);
    pablo.vx = dt > 0 ? (pablo.x - pabloBefore) / dt : 0;
  }

  function stepRally(dt: number, events: MatchEvent[]): void {
    const ball = state.ball;
    const dir = Math.sign(ball.vy);
    const hitter: Side = dir > 0 ? 'player' : 'pablo';
    const receiver = other(hitter);
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (!ball.landed && dir * (ball.y - ball.landY) >= 0) {
      ball.landed = true;
      const afterBounceS = (ball.y - ball.landY) / ball.vy;
      const landX = ball.x - ball.vx * afterBounceS;
      if (Math.abs(landX) > halfW + RULES.ballRadiusM) {
        score(receiver, 'out', events);
        return;
      }
      events.push({ type: 'bounce', on: receiver });
      const slot = state.tape;
      if (slot && receiver === 'pablo' && Math.abs(landX / halfW - TAPE_X[slot]) <= TAPE_HALF_WIDTH) {
        // Change direction at contact and replay only the fraction of this step after it.
        const remainingS = (RULES.paddleLineM - ball.landY) / ball.vy;
        ball.taped = true;
        ball.vx = (TAPE_EXIT_X[slot] * halfW - landX) / remainingS;
        ball.x = landX + ball.vx * afterBounceS;
        events.push({ type: 'tape', slot });
      }
    }
    if (ball.landed && dir * ball.y >= RULES.paddleLineM) {
      const paddle = paddleOf(receiver);
      const t = (ball.y - dir * RULES.paddleLineM) / ball.vy;
      const crossX = ball.x - ball.vx * t;
      if (Math.abs(crossX - paddle.x) <= RULES.paddleHalfM + RULES.ballRadiusM) {
        ball.x = crossX;
        events.push(hit(receiver, receiver === 'player' ? playerAim() : pabloAim()));
      } else {
        score(hitter, 'miss', events);
      }
    }
  }

  function step(dt: number, input: MatchInput): MatchEvent[] {
    const events: MatchEvent[] = [];
    if (!(dt > 0) || state.phase === 'over') return events;
    state.phaseS += dt;
    movePaddles(dt, input);
    switch (state.phase) {
      case 'serve': {
        holdBall();
        if (state.waiting) {
          // Rehearse the paddle freely while reading the tape cue. Only a deliberate serve
          // launches the first guided ball. Free matches keep the usual movement trigger.
          const practice = guidedServe && state.server === 'player';
          if (practice ? !input.serve : !touched(input)) break;
          state.waiting = false;
          // The serve clocks start at the first input, so nobody is served at while reading.
          if (!input.serve) state.phaseS = 0;
        }
        const wait = state.server === 'pablo' ? RULES.pabloServeDelayS : RULES.autoServeS;
        // A quick tap on the tape cue survives the first 150 ms of the serve wind-up.
        const requested = input.serve || guidedServe !== undefined;
        const now = state.server === 'player' && requested && state.phaseS > 0.15;
        if (now || state.phaseS >= wait) {
          state.phase = 'rally';
          state.phaseS = 0;
          state.rally = 0;
          let land = state.server === 'player' ? playerAim() : pabloAim();
          if (guidedServe && state.server === 'player') {
            land = TAPE_X[guidedServe] * halfW;
            guidedServe = undefined;
          }
          events.push({ type: 'serve', by: state.server }, hit(state.server, land));
        }
        break;
      }
      case 'rally':
        stepRally(dt, events);
        break;
      case 'point':
        if (state.phaseS >= RULES.pointPauseS) {
          const winner = winnerOf(state.score, pointsToWin, winBy);
          if (winner) {
            state.phase = 'over';
            state.winner = winner;
            events.push({ type: 'over', winner });
          } else {
            state.phase = 'serve';
            state.phaseS = 0;
            state.server = serverFor(state.score, pointsToWin, first);
            holdBall();
          }
        }
        break;
      default:
        break;
    }
    return events;
  }

  holdBall();
  return {
    state,
    step,
    finish(winner: Side): MatchEvent[] {
      if (state.phase === 'over') return [];
      const rival = state.score[other(winner)];
      state.score[winner] = Math.max(state.score[winner], pointsToWin, rival + winBy);
      state.phase = 'over';
      state.winner = winner;
      return [{ type: 'over', winner }];
    },
  };
}
