import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoom, reduce, replay, type Action } from '../src/lockin/engine';
import { createLockin } from '../src/lockin';
import { takeover } from '../src/lockin/sandwich';
import type { ViewModel } from '../src/lockin/view';

const drawn = vi.hoisted(() => [] as ViewModel[]);
vi.mock('../src/lockin/view', () => ({
  PANELS: new Set(),
  createLockinView: () => ({
    root: { querySelectorAll: () => [] },
    render: (model: ViewModel) => drawn.push(model),
    dispose() {},
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  drawn.length = 0;
});

function enter(choice = 'Enter', matchDue = true) {
  const host = new EventTarget();
  vi.stubGlobal('window', host);
  vi.stubGlobal('document', { pointerLockElement: null });
  const key = (code: string) => host.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  const award = vi.fn(() => true);
  const time = vi.fn();
  const lockin = createLockin({
    container: {} as HTMLElement, award, setTime: time, matchDue: () => matchDue,
  });
  const wall = { x: 148.5, z: 736 };
  const tick = (seconds: number) => lockin.update(seconds, wall, false, false);
  lockin.update(0.1, wall, true, false);
  if (choice) key(choice);
  tick(0.1);
  return { lockin, key, tick, award, time };
}

describe('Sandwich at the coffee machine', () => {
  it('lets the player look, then lights three lamps, brews once and exits for Pablo', () => {
    const { lockin, tick, key, award, time } = enter();
    expect(drawn.at(-1)?.shot?.sound).toBe('WHOOOSH');
    expect(lockin.debug.state().room.brewed).toBe(false);
    for (let i = 0; i < 150; i++) tick(0.1);
    expect(award).not.toHaveBeenCalled();
    for (let i = 0; i < 450; i++) tick(0.1);
    const cuts = drawn.flatMap((m) => m.shot ? [m] : []);
    expect(cuts.at(-1)?.shot?.text).toBe('It’s a agent.');
    const lit = cuts.map((m) => Object.values(m.room.solved).filter(Boolean).length);
    expect(new Set(lit)).toEqual(new Set([0, 1, 2, 3, 4]));
    expect(lockin.debug.state().room.brewed).toBe(true);
    expect(award).toHaveBeenCalledTimes(1);
    expect(time).toHaveBeenCalledWith(13);
    key('KeyE');
    expect(lockin.active).toBe(false);
  });

  it('waits for a choice and leaves the mouse alone in manual mode', () => {
    const { lockin, key, tick, award } = enter('');
    tick(80);
    expect(lockin.debug.state().mode).toBe('title');
    key('KeyS');
    tick(80);
    expect(lockin.debug.state().mode).toBe('room');
    expect(drawn.at(-1)?.shot).toBeUndefined();
    expect(award).not.toHaveBeenCalled();
    lockin.dispose();
  });

  it('pauses the clock, lets me step through one move and resumes from there', () => {
    const { lockin, key, tick, award } = enter();
    key('KeyP');
    const clock = lockin.debug.state().clock;
    tick(75);
    expect(lockin.debug.state().clock).toBe(clock);
    expect(drawn.at(-1)?.paused).toBe(true);
    key('Enter');
    tick(75);
    expect(drawn.at(-1)?.shot?.lesson).toContain('blank payment slip');
    expect(award).not.toHaveBeenCalled();
    key('KeyP');
    tick(7);
    expect(drawn.at(-1)?.shot?.lesson).toContain('Order D');
    lockin.dispose();
  });

  it('keeps a courtyard exit after dismissing the brew card and freezes the clock', () => {
    const { lockin, key, tick } = enter();
    key('Space');
    tick(0.1);
    key('Escape');
    tick(0.1);
    expect(drawn.at(-1)?.confirm).toBeNull();
    expect(drawn.at(-1)?.departure).toContain('Courtyard');
    const clock = lockin.debug.state().clock;
    tick(90);
    expect(lockin.debug.state().clock).toBe(clock);
    key('KeyE');
    expect(lockin.active).toBe(false);
  });

  it.each(['Space', 'KeyE', 'Enter', 'Escape', 'KeyR'])('requires explicit replay (%s)', (code) => {
    const { lockin, key, tick } = enter('Enter', false);
    key('Space');
    tick(0.1);
    key('KeyE');
    for (let i = 0; i < 20 && lockin.debug.state().show?.step !== 'result'; i++) key('Space');
    expect(lockin.debug.state().show?.step).toBe('result');
    key('Digit1');
    expect(lockin.debug.state().show?.step).toBe('result');
    key(code);
    expect(lockin.debug.state().shows).toBe(1);
    expect(lockin.active).toBe(code === 'KeyR');
    if (code === 'KeyR') expect(lockin.debug.state().show?.step).toBe('order');
    lockin.dispose();
  });

  it('yields the controls on S, even halfway through', () => {
    const { lockin, tick, key, award } = enter();
    tick(4);
    tick(2);
    key('KeyS');
    for (let i = 0; i < 30; i++) tick(1);
    expect(award).not.toHaveBeenCalled();
    expect(lockin.debug.state().room.solved.boxes).toBe('sandwich');
    expect(lockin.debug.state().room.solved.key).toBeNull();
    lockin.dispose();
  });

  it('skips to the brew card on Space without skipping the match', () => {
    const { lockin, tick, key, award } = enter();
    tick(4);
    key('Space');
    tick(0.1);
    expect(award).toHaveBeenCalledTimes(1);
    expect(drawn.at(-1)?.confirm?.choices[0]).toContain('13:00');
    expect(lockin.debug.state().shows).toBe(0);
    lockin.dispose();
  });

  it('uses the real locks, keeps prior progress and leaves a replayable brew', () => {
    const own: Action[] = [
      { type: 'use', item: 'fob', target: 'box-you' },
      { type: 'examine', target: 'note-b' },
      { type: 'combine', a: 'note-b', b: 'slip' },
      { type: 'clanker', puzzle: 'ledger' },
    ];
    const room = replay(own).state;
    const actions = takeover(room).flatMap((beat) => beat.actions);
    const result = replay([...own, ...actions]).state;
    expect(result.brewed).toBe(true);
    expect(result.solved).toEqual({
      boxes: 'self', key: 'sandwich', ledger: 'clanker', coins: 'sandwich',
    });
    expect(result.card).toBe('real');
    expect(result.receipt).toEqual({ against: 'captain', green: true });
  });

  it('can resume at any cut, including a closed and reopened room', () => {
    let room = createRoom();
    for (const beat of takeover(room)) {
      const remaining = takeover(room).flatMap((b) => b.actions);
      expect(remaining.reduce((s, a) => reduce(s, a).state, room).brewed).toBe(true);
      for (const action of beat.actions) room = reduce(room, action).state;
    }
    expect(room.brewed).toBe(true);
    expect(takeover(room)).toEqual([]);
  });
});
