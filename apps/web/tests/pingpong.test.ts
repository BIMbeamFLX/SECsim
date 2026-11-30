import { describe, expect, it } from 'vitest';
import { parseSaved } from '../src/minigames';
import {
  commentKeyFor,
  createCommentator,
  LINES,
  LONG_RALLY,
  startKey,
} from '../src/minigames/pingpong/commentary';
import {
  ballHeight,
  botInput,
  createMatch,
  type Difficulty,
  DIFFICULTIES,
  isMatchPoint,
  type Match,
  type MatchEvent,
  type MatchInput,
  RULES,
  serverFor,
  type Side,
  TABLE,
  winnerOf,
} from '../src/minigames/pingpong/logic';
import { createTableProjection } from '../src/minigames/pingpong/projection';
import { asTablePose, canReachTable, distanceToTable, TABLE_REACH_M } from '../src/minigames/table';
import { createRng } from '../src/util/random';
import { TABLE_TENNIS } from '../src/world/layers/props/models';

const IDLE: MatchInput = { move: 0, targetX: null, serve: false };
const DT = 1 / 120;

/** Run a match to its end with a player policy; returns all events. */
function play(match: Match, policy: (m: Match) => MatchInput, limitS = 900): MatchEvent[] {
  const events: MatchEvent[] = [];
  for (let t = 0; t < limitS && match.state.phase !== 'over'; t += DT) {
    events.push(...match.step(DT, policy(match)));
  }
  return events;
}

describe('table tennis rules', () => {
  it('uses the table of the props layer', () => {
    expect(TABLE.lengthM).toBe(TABLE_TENNIS.lengthM);
    expect(TABLE.widthM).toBe(TABLE_TENNIS.widthM);
    expect(TABLE.netM).toBe(TABLE_TENNIS.netM);
  });

  it('needs the target score and a lead of two', () => {
    expect(winnerOf({ player: 7, pablo: 3 }, 7)).toBe('player');
    expect(winnerOf({ player: 7, pablo: 6 }, 7)).toBeNull();
    expect(winnerOf({ player: 8, pablo: 10 }, 7)).toBe('pablo');
    expect(winnerOf({ player: 4, pablo: 0 }, 5)).toBeNull();
    expect(isMatchPoint({ player: 6, pablo: 2 }, 'player', 7)).toBe(true);
    expect(isMatchPoint({ player: 6, pablo: 6 }, 'player', 7)).toBe(false);
    expect(isMatchPoint({ player: 7, pablo: 6 }, 'player', 7)).toBe(true);
  });

  it('changes serve every two points and every point from deuce', () => {
    const order = [0, 1, 2, 3, 4].map((n) => serverFor({ player: n, pablo: 0 }, 7));
    expect(order).toEqual(['player', 'player', 'pablo', 'pablo', 'player']);
    expect(serverFor({ player: 6, pablo: 6 }, 7)).toBe('player');
    expect(serverFor({ player: 7, pablo: 6 }, 7)).toBe('pablo');
    expect(serverFor({ player: 7, pablo: 7 }, 7)).toBe('player');
    expect(serverFor({ player: 0, pablo: 0 }, 7, 'pablo')).toBe('pablo');
  });

  it('lets the player serve with Space and serves by itself after a wait', () => {
    const match = createMatch({ difficulty: 'cohort' });
    match.step(0.2, IDLE);
    expect(match.state.phase).toBe('serve');
    const events = match.step(DT, { ...IDLE, serve: true });
    expect(events.map((e) => e.type)).toEqual(['serve', 'hit']);
    expect(match.state.ball.vy).toBeGreaterThan(0);
    const lazy = createMatch({ difficulty: 'cohort' });
    lazy.step(DT, { ...IDLE, move: 1 });
    for (let t = 0; t < RULES.autoServeS - 0.05; t += DT) lazy.step(DT, IDLE);
    expect(lazy.state.phase).toBe('serve');
    for (let t = 0; t < 0.1; t += DT) lazy.step(DT, IDLE);
    expect(lazy.state.phase).toBe('rally');
  });

  it('holds the first serve of a match until the player touches something', () => {
    for (const firstServer of ['player', 'pablo'] as const) {
      const match = createMatch({ difficulty: 'cohort', firstServer });
      // Reading the card: no key, no click, a mouse that rests where it was.
      const resting: MatchInput = { ...IDLE, targetX: firstServer === 'player' ? null : 0.3 };
      expect(play(match, () => resting, 60)).toEqual([]);
      expect(match.state).toMatchObject({ phase: 'serve', waiting: true });
      expect(match.state.score).toEqual({ player: 0, pablo: 0 });
      // The first input starts the serve clocks; it does not serve by itself.
      const wake: MatchInput =
        firstServer === 'player' ? { ...IDLE, move: -1 } : { ...IDLE, targetX: 0.31 };
      expect(match.step(DT, wake)).toEqual([]);
      expect(match.state.waiting).toBe(false);
      const wait = firstServer === 'player' ? RULES.autoServeS : RULES.pabloServeDelayS;
      const events: MatchEvent[] = [];
      for (let t = 0; t < wait - 0.05; t += DT) events.push(...match.step(DT, resting));
      expect(events).toEqual([]);
      for (let t = 0; t < 0.1; t += DT) events.push(...match.step(DT, resting));
      expect(events[0]).toEqual({ type: 'serve', by: firstServer });
    }
  });

  it('waits only once: later serves come by themselves', () => {
    const match = createMatch({ difficulty: 'chill', firstServer: 'pablo' });
    match.step(DT, { ...IDLE, serve: true });
    const events = play(match, () => IDLE, 20);
    expect(events.filter((e) => e.type === 'serve').length).toBeGreaterThan(1);
    expect(match.state.waiting).toBe(false);
  });

  it('gives Pablo the point when the player does not move', () => {
    const match = createMatch({ difficulty: 'chill', firstServer: 'pablo' });
    match.step(DT, { ...IDLE, serve: true });
    const events = play(match, () => IDLE, 20);
    const point = events.find((e) => e.type === 'point');
    expect(point).toBeDefined();
    if (point?.type === 'point') expect(point.winner).toBe('pablo');
  });

  it('sends a ball off the paddle edge out', () => {
    const match = createMatch({ difficulty: 'cohort', firstServer: 'pablo' });
    match.step(DT, { ...IDLE, serve: true });
    const edge = (m: Match): MatchInput => {
      const { ball } = m.state;
      if (ball.vy >= 0) return { ...IDLE, targetX: 0 };
      const arrive = ball.x + ball.vx * ((-RULES.paddleLineM - ball.y) / ball.vy);
      return { ...IDLE, targetX: arrive - 0.98 * RULES.paddleHalfM };
    };
    const events: MatchEvent[] = [];
    for (let t = 0; t < 10 && !events.some((e) => e.type === 'point'); t += DT) {
      events.push(...match.step(DT, edge(match)));
    }
    expect(events.some((e) => e.type === 'hit' && e.by === 'player')).toBe(true);
    const point = events.find((e) => e.type === 'point');
    expect(point).toMatchObject({ winner: 'pablo', reason: 'out' });
  });

  it('speeds up during a rally, capped', () => {
    const match = createMatch({ difficulty: 'demoday', seed: 'speed' });
    const speeds: number[] = [];
    for (let t = 0; t < 120 && match.state.score.pablo + match.state.score.player === 0; t += DT) {
      for (const e of match.step(DT, botInput(match.state))) {
        if (e.type === 'hit') speeds.push(e.speedMps);
      }
    }
    expect(speeds.length).toBeGreaterThan(2);
    expect(speeds[0]).toBe(RULES.serveSpeedMps);
    for (let i = 2; i < speeds.length; i += 1) {
      expect(speeds[i]).toBeGreaterThanOrEqual(speeds[i - 1]);
    }
    expect(Math.max(...speeds)).toBeLessThanOrEqual(RULES.maxSpeedMps);
  });

  it('ends every match with a winner by two and is deterministic per seed', () => {
    for (const difficulty of DIFFICULTIES) {
      const a = createMatch({ difficulty, seed: 'det' });
      const b = createMatch({ difficulty, seed: 'det' });
      const ea = play(a, (m) => botInput(m.state, 0.55));
      const eb = play(b, (m) => botInput(m.state, 0.55));
      expect(a.state.phase).toBe('over');
      expect(ea).toEqual(eb);
      const { player, pablo } = a.state.score;
      expect(Math.max(player, pablo)).toBeGreaterThanOrEqual(RULES.pointsToWin);
      expect(Math.abs(player - pablo)).toBeGreaterThanOrEqual(2);
      expect(ea.filter((e) => e.type === 'over')).toHaveLength(1);
    }
  });

  it('is winnable and the three levels are ordered', () => {
    /** A human-like player on the keys: 0.2 s reaction and an aim error per ball. */
    const human = (errorM: number, seed: string): ((m: Match) => MatchInput) => {
      const rng = createRng(seed);
      let error = 0;
      let waitS = 0;
      let lastVy = 0;
      return (m) => {
        const { ball, phase } = m.state;
        if (ball.vy < 0 && lastVy >= 0) {
          error = rng.gauss(0, errorM);
          waitS = 0.2;
        }
        lastVy = ball.vy;
        const input: MatchInput = { ...IDLE, serve: phase === 'serve' };
        if (phase !== 'rally' || ball.vy >= 0 || (waitS -= DT) > 0) return input;
        const arrive = ball.x + ball.vx * ((-RULES.paddleLineM - ball.y) / ball.vy) + error;
        const aim = arrive - (m.state.pablo.x > 0 ? -1 : 1) * 0.4 * RULES.paddleHalfM;
        const gap = aim - m.state.player.x;
        return { ...input, move: Math.abs(gap) > 0.03 ? Math.sign(gap) : 0 };
      };
    };
    const share: Record<Difficulty, number> = { chill: 0, cohort: 0, demoday: 0 };
    const wins: Record<Difficulty, number> = { chill: 0, cohort: 0, demoday: 0 };
    for (const difficulty of DIFFICULTIES) {
      let won = 0;
      let lost = 0;
      for (let i = 0; i < 12; i += 1) {
        const match = createMatch({ difficulty, seed: `balance:${i}` });
        play(match, human(0.08, `human:${i}`));
        if (match.state.winner === 'player') wins[difficulty] += 1;
        won += match.state.score.player;
        lost += match.state.score.pablo;
      }
      share[difficulty] = won / (won + lost);
    }
    expect(wins.chill).toBeGreaterThanOrEqual(11);
    expect(wins.cohort).toBeGreaterThanOrEqual(6);
    expect(wins.demoday).toBeLessThan(wins.cohort);
    expect(share.chill).toBeGreaterThan(share.cohort);
    expect(share.cohort).toBeGreaterThan(share.demoday);
    // A sharp player still takes Demo Day sometimes.
    let sharp = 0;
    for (let i = 0; i < 12; i += 1) {
      const match = createMatch({ difficulty: 'demoday', seed: `sharp:${i}` });
      play(match, human(0, `sharp:${i}`));
      if (match.state.winner === 'player') sharp += 1;
    }
    expect(sharp).toBeGreaterThanOrEqual(1);
  });

  it('finish() ends a match with a valid score', () => {
    const match = createMatch({ difficulty: 'cohort', pointsToWin: 5 });
    expect(match.finish('player')).toEqual([{ type: 'over', winner: 'player' }]);
    expect(winnerOf(match.state.score, 5)).toBe('player');
    expect(match.finish('pablo')).toEqual([]);
  });

  it('keeps the ball arc above the table and low at the bounce', () => {
    const from = -RULES.paddleLineM;
    const ball = { x: 0, y: from, vx: 0, vy: 3, fromY: from, landY: 0.685, landed: false };
    for (let y = ball.fromY; y < ball.landY; y += 0.05) {
      expect(ballHeight({ ...ball, y })).toBeGreaterThanOrEqual(0);
    }
    expect(ballHeight({ ...ball, y: ball.landY })).toBeCloseTo(0, 6);
    expect(ballHeight({ ...ball, y: 0 })).toBeGreaterThan(TABLE.netM);
  });
});

describe('table tennis view and table', () => {
  it('projects both paddle lines on screen and inverts the paddle line', () => {
    for (const [w, h] of [
      [1920, 1080],
      [390, 844],
    ]) {
      const p = createTableProjection(w, h);
      const near = p.toScreen(0, -RULES.paddleLineM, 0.18);
      const far = p.toScreen(0, RULES.paddleLineM, 0.18);
      expect(near.y).toBeLessThan(h);
      expect(far.y).toBeGreaterThan(0);
      expect(near.y).toBeGreaterThan(far.y);
      if (h > w) {
        expect((near.y + far.y) / 2).toBeLessThan(.6 * h);
        expect(p.toScreen(TABLE.widthM / 2, -TABLE.lengthM / 2).x - w / 2).toBeGreaterThan(.20 * w);
      }
      const edge = p.toScreen(RULES.reachM, -RULES.paddleLineM);
      expect(edge.x).toBeLessThan(w);
      const x = 0.37;
      expect(p.tableX(p.toScreen(x, -RULES.paddleLineM).x, -RULES.paddleLineM)).toBeCloseTo(x, 9);
    }
  });

  it('measures the reach to a turned table', () => {
    const table = { x: 10, y: 5, z: -4, rot: Math.PI / 2 };
    expect(distanceToTable(table, 10, -4)).toBe(0);
    // Turned a quarter: the long side runs along z.
    expect(distanceToTable(table, 10, -4 + TABLE.lengthM / 2 + 1)).toBeCloseTo(1, 9);
    expect(distanceToTable(table, 10 + TABLE.widthM / 2 + 0.5, -4)).toBeCloseTo(0.5, 9);
    expect(canReachTable(table, 10 + TABLE.widthM / 2 + TABLE_REACH_M - 0.01, -4)).toBe(true);
    expect(canReachTable(table, 10 + TABLE.widthM / 2 + TABLE_REACH_M + 0.01, -4)).toBe(false);
    expect(canReachTable(null, 0, 0)).toBe(false);
    expect(asTablePose({ x: 1, y: 2, z: 3, rot: 0 })).toEqual({ x: 1, y: 2, z: 3, rot: 0 });
    expect(asTablePose({ x: 1, y: 2, z: 3 })).toBeNull();
    expect(asTablePose(null)).toBeNull();
  });

  it('reads the saved difficulty and record defensively', () => {
    expect(parseSaved(null)).toEqual({ difficulty: 'chill', wins: 0, losses: 0 });
    expect(parseSaved('not json')).toEqual({ difficulty: 'chill', wins: 0, losses: 0 });
    expect(parseSaved('{"difficulty":"demoday","wins":3.7,"losses":-2}')).toEqual({
      difficulty: 'demoday',
      wins: 3,
      losses: 0,
    });
    expect(parseSaved('{"difficulty":"godmode"}').difficulty).toBe('chill');
  });
});

describe('table tennis commentary', () => {
  const all = Object.values(LINES).flat();

  it('has real, short, English lines in the house style', () => {
    for (const line of all) {
      expect(line.text.trim().length).toBeGreaterThan(5);
      expect(line.text.startsWith('[')).toBe(false);
      expect(line.text.length).toBeLessThanOrEqual(90);
      expect(line.text).not.toMatch(/blockchain|crypto|NIP-?\d|BOLT\s?\d|placeholder/i);
      expect(line.text).not.toMatch(/[äöüß]/i);
      expect(line.speaker === null || line.speaker === 'Pablo').toBe(true);
    }
    for (const difficulty of DIFFICULTIES) {
      expect(LINES[startKey(difficulty)].length).toBeGreaterThan(0);
    }
  });

  it('maps events to comments and never repeats a line twice in a row', () => {
    const match = createMatch({ difficulty: 'cohort' });
    const s = match.state;
    const point = (winner: Side, reason: 'miss' | 'out', rally = 2): MatchEvent => ({
      type: 'point',
      winner,
      reason,
      rally,
    });
    expect(commentKeyFor(point('player', 'miss'), s)).toBe('youScore');
    expect(commentKeyFor(point('player', 'out'), s)).toBe('pabloOut');
    expect(commentKeyFor(point('pablo', 'miss'), s)).toBe('pabloScores');
    expect(commentKeyFor(point('pablo', 'out'), s)).toBe('youOut');
    expect(commentKeyFor(point('pablo', 'miss', LONG_RALLY), s)).toBe('longRally');
    expect(commentKeyFor({ type: 'deuce' }, s)).toBe('deuce');
    expect(commentKeyFor({ type: 'over', winner: 'player' }, s)).toBe('youWin');
    expect(commentKeyFor({ type: 'hit', by: 'player', speedMps: 3 }, s)).toBeNull();
    const commentator = createCommentator(createRng('lines'));
    let last = '';
    for (let i = 0; i < 40; i += 1) {
      const line = commentator.say('youScore');
      expect(line.text).not.toBe(last);
      last = line.text;
    }
    expect(commentator.say('longRally', 12).text).toContain('12');
  });
});
