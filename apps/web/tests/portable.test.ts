import { describe, expect, it } from 'vitest';
import { botInput, RULES } from '../src/minigames/pingpong/logic';
import { createTableRound } from '../src/table/portable';

describe('portable table', () => {
  it.each(['left', 'centre', 'right'] as const)('holds the %s tape preview after one tap', (slot) => {
    const round = createTableRound(slot, true);
    const events = [];
    for (let frame = 0; frame < 300; frame++) {
      events.push(...round.step(0.01, { move: 0, targetX: null, serve: frame === 0 }));
    }
    expect(events.map((event) => event.type)).toEqual(['serve', 'hit', 'bounce', 'tape']);
    expect(round.held).toBe(true);
    expect(round.state.ball.taped).toBe(true);
    expect(round.state.ball.y).toBeLessThan(RULES.paddleLineM);
    expect(Math.sign(round.state.ball.vx)).toBe(slot === 'right' ? -1 : 1);
    const frozen = { ...round.state.ball };
    expect(round.step(1, botInput(round.state))).toEqual([]);
    expect(round.state.ball).toEqual(frozen);
  });

  it('plays to three once per match and gives the rematch a fresh opening serve', () => {
    for (let game = 0; game < 2; game++) {
      const round = createTableRound('centre', false, game);
      let kicks = 0;
      let finishes = 0;
      for (let frame = 0; frame < 12000; frame++) {
        const events = round.step(0.01, botInput(round.state));
        for (const event of events) {
          if (event.type === 'tape') kicks++;
          if (event.type === 'over') finishes++;
        }
      }
      expect(round.held).toBe(false);
      expect(kicks).toBeGreaterThanOrEqual(1);
      expect(finishes).toBe(1);
      expect(round.state.winBy).toBe(1);
      expect(round.state.score.player).toBe(3);
      expect(round.state.score.pablo).toBeLessThan(3);
    }
  });
});
