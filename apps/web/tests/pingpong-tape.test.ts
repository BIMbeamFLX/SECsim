import { describe, expect, it } from 'vitest';
import {
  AI,
  ballHeight,
  createMatch,
  type MatchEvent,
  RULES,
  TABLE,
} from '../src/minigames/pingpong/logic';
import {
  TAPE_EXIT_X,
  TAPE_HALF_WIDTH,
  TAPE_X,
  TAPE_Y,
} from '../src/minigames/pingpong/tape';

const idle = { move: 0, targetX: null, serve: false };
const halfW = TABLE.widthM / 2;
const still = { ...AI.chill, maxSpeedMps: 0, errorM: 0, outChance: 0 };

describe('orange table tape', () => {
  it('accepts an immediate tap on the practice cue', () => {
    const match = createMatch({ difficulty: 'chill', tape: 'centre' });
    match.step(0.01, { ...idle, serve: true });
    expect(match.state.waiting).toBe(false);
    match.step(0.15, idle);
    expect(match.state.phase).toBe('rally');
  });

  it('lets players practise moving until they explicitly serve the first taped ball', () => {
    const match = createMatch({ difficulty: 'chill', tape: 'centre' });
    for (let i = 0; i < 100; i++) {
      match.step(0.1, { ...idle, move: 1, targetX: i / 100 });
    }
    expect(match.state.waiting).toBe(true);
    expect(match.state.player.x).toBeGreaterThan(0);
    match.step(0.1, { ...idle, serve: true });
    expect(match.state.phase).toBe('rally');
  });

  it.each(['left', 'centre', 'right'] as const)('guides the first serve onto %s', (tape) => {
    const match = createMatch({ difficulty: 'chill', tape });
    match.step(0.2, { ...idle, move: 1, serve: true });
    const { ball } = match.state;
    const incoming = ball.vx;
    const untilBounce = (ball.landY - ball.y) / ball.vy;
    expect(ball.landY / TABLE.lengthM + 0.5).toBeCloseTo(TAPE_Y);
    expect((ball.x + incoming * untilBounce) / halfW).toBeCloseTo(TAPE_X[tape]);
    expect(Math.abs(TAPE_X[tape]) + TAPE_HALF_WIDTH).toBeLessThanOrEqual(1);

    // A frame straddling the impact must follow both legs of the shot.
    expect(match.step(untilBounce + 0.012, idle)).toEqual([
      { type: 'bounce', on: 'pablo' },
      { type: 'tape', slot: tape },
    ]);
    expect(ball.taped).toBe(true);
    expect(ball.vx).not.toBeCloseTo(incoming);
    expect(ball.x - 0.012 * ball.vx).toBeCloseTo(TAPE_X[tape] * halfW);
    const timeLeft = (RULES.paddleLineM - ball.y) / ball.vy;
    expect((ball.x + ball.vx * timeLeft) / halfW).toBeCloseTo(TAPE_EXIT_X[tape]);
    expect(match.step(timeLeft / 2, idle)).toEqual([]);
    expect(ballHeight(ball)).toBeGreaterThan(ballHeight({ ...ball, taped: false }));
  });

  it.each([[0.2, true], [1, false]] as const)('uses actual aim on the next serve (move %s)', (move, hit) => {
    const match = createMatch({ difficulty: 'chill', tape: 'centre', profile: still });
    match.step(0.2, { ...idle, serve: true });
    match.step(1.2, idle);
    match.step(RULES.pointPauseS, idle);
    expect(match.state.ball.taped).toBe(false);
    match.step(0.2, { ...idle, serve: true, move });
    const events = match.step(0.8, idle);
    expect(events.some((e) => e.type === 'tape')).toBe(hit);
    expect(match.state.ball.taped).toBe(hit);
  });

  it('leaves a regular serve and return untouched without tape', () => {
    const match = createMatch({ difficulty: 'chill', profile: still });
    match.step(0.2, { ...idle, serve: true });
    expect(match.step(0.8, idle)).toEqual([{ type: 'bounce', on: 'pablo' }]);
    expect(match.state.ball.vx).toBe(0);
    match.step(0.4, idle);
    expect(match.step(0.7, idle)).toEqual([{ type: 'bounce', on: 'player' }]);
  });

  it('allows a first-to-three game to finish at 3–2 without changing the story rule', () => {
    const match = createMatch({
      difficulty: 'chill', profile: still, tape: 'centre', pointsToWin: 3, winBy: 1,
    });
    const events: MatchEvent[] = [];
    // Both players win on serve. Stand out of the way on the opponent's serves.
    for (let i = 0; i < 1200 && match.state.phase !== 'over'; i++) {
      const targetX = match.state.server === 'player' ? 0 : RULES.reachM;
      events.push(...match.step(1 / 60, { ...idle, serve: true, targetX }));
    }
    expect(match.state.score).toEqual({ player: 3, pablo: 2 });
    expect(match.state.winner).toBe('player');
    expect(events.some((e) => e.type === 'deuce')).toBe(false);
    expect(events.filter((e) => e.type === 'matchPoint').slice(-2)).toEqual([
      { type: 'matchPoint', side: 'player' },
      { type: 'matchPoint', side: 'pablo' },
    ]);
    expect(RULES.winBy).toBe(2);
  });
});
