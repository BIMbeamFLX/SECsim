import { describe, expect, it } from 'vitest';
import { createWalk, finishTunnel, HERD_TIMEOUT_S, startRide, stepWalk } from '../src/walk/walk';
import { ROUTE_LENGTH_M } from '../src/walk/walk.data';

describe('Monday Walk', () => {
  it('opens with GM and the white rabbit', () => {
    const s = createWalk();
    const lines = startRide(s);
    expect(lines[0]?.text).toBe('GM.');
    expect(lines.some((l) => l.text.includes('white rabbit'))).toBe(true);
    expect(s.phase).toBe('ride');
  });

  it('always reaches the tunnel, the herd opens by itself', () => {
    const s = createWalk();
    startRide(s);
    let entered = false;
    for (let t = 0; t < 2000 && !entered; t++) {
      entered = stepWalk(s, { alongM: t, offsetM: 0, dt: HERD_TIMEOUT_S / 10 }).enterTunnel;
    }
    expect(entered).toBe(true);
    finishTunnel(s);
    expect(s.phase).toBe('done');
  });

  it('plays a leash line once when the player turns back', () => {
    const s = createWalk();
    startRide(s);
    stepWalk(s, { alongM: 200, offsetM: 0, dt: 0.1 });
    const back = stepWalk(s, { alongM: 150, offsetM: 0, dt: 0.1 });
    expect(back.lines.some((l) => l.who === 'rabbit')).toBe(true);
    const again = stepWalk(s, { alongM: 140, offsetM: 0, dt: 0.1 });
    expect(again.lines.some((l) => l.who === 'rabbit')).toBe(false);
    expect(again.rabbitAtM).toBeLessThanOrEqual(ROUTE_LENGTH_M);
  });
});
