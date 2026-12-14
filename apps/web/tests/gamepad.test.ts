import { describe, expect, it } from 'vitest';
import {
  DEAD_ZONE, LOOK_PX_PER_S, PAD_BUTTONS, ZOOM_MODIFIER_BUTTON, deadZone, focusStep, stepPad,
  type PadSnapshot,
} from '../src/player/gamepad';

const pad = (buttons: Record<number, number> = {}, axes: number[] = [0, 0, 0, 0]): PadSnapshot => ({
  buttons: Array.from({ length: 17 }, (_, i) => buttons[i] ?? 0),
  axes,
});
const codes = (keys: readonly { code: string }[]): string[] => keys.map((k) => k.code).sort();
const NONE: ReadonlySet<string> = new Set();

describe('controller mapping', () => {
  it('maps the face buttons to the keys the game already reads', () => {
    expect(PAD_BUTTONS[0]?.code).toBe('KeyE');
    expect(PAD_BUTTONS[1]?.code).toBe('Escape');
    expect(PAD_BUTTONS[2]?.code).toBe('KeyT');
    expect(PAD_BUTTONS[4]?.code).toBe('Digit1');
    expect(PAD_BUTTONS[5]?.code).toBe('Digit2');
    expect(PAD_BUTTONS[7]?.code).toBe('ShiftLeft');
  });

  it('presses a key once and releases it once', () => {
    const a = stepPad(NONE, pad({ 0: 1 }), 0.016);
    expect(codes(a.down)).toEqual(['KeyE']);
    const b = stepPad(a.held, pad({ 0: 1 }), 0.016);
    expect(b.down).toEqual([]);
    expect(b.up).toEqual([]);
    const c = stepPad(b.held, pad(), 0.016);
    expect(codes(c.up)).toEqual(['KeyE']);
  });

  it('turns the left stick into WASD with hysteresis, and into analog steering', () => {
    const a = stepPad(NONE, pad({}, [0.8, -0.9, 0, 0]), 0.016);
    expect(codes(a.down)).toEqual(['KeyD', 'KeyW']);
    expect(a.analog.moveX).toBeGreaterThan(0.7);
    expect(a.analog.moveY).toBeGreaterThan(0.8);
    // 0.45 is below the press threshold but above release: a held key stays held.
    const b = stepPad(a.held, pad({}, [0.45, -0.45, 0, 0]), 0.016);
    expect(b.up).toEqual([]);
    expect(stepPad(NONE, pad({}, [0.45, -0.45, 0, 0]), 0.016).down).toEqual([]);
    expect(codes(stepPad(b.held, pad({}, [0.1, 0, 0, 0]), 0.016).up)).toEqual(['KeyD', 'KeyW']);
  });

  it('ignores stick drift inside the dead zone', () => {
    const step = stepPad(NONE, pad({}, [DEAD_ZONE * 0.9, -DEAD_ZONE * 0.9, 0.1, -0.1]), 0.016);
    expect(step.analog).toEqual({ moveX: 0, moveY: 0, lookX: 0, lookY: 0, zoom: 0 });
    expect(step.down).toEqual([]);
    expect(deadZone(1)).toBe(1);
    expect(deadZone(-1)).toBe(-1);
  });

  it('looks with the right stick at a frame-rate independent speed', () => {
    const second = (dt: number): number => {
      let total = 0;
      for (let t = 0; t < 1 - 1e-9; t += dt) total += stepPad(NONE, pad({}, [0, 0, 1, 0]), dt).analog.lookX;
      return total;
    };
    expect(second(1 / 60)).toBeCloseTo(LOOK_PX_PER_S, 0);
    expect(second(1 / 30)).toBeCloseTo(LOOK_PX_PER_S, 0);
  });

  it('zooms in whole steps while the left trigger is held, and does not look then', () => {
    let rest = 0;
    let steps = 0;
    for (let i = 0; i < 60; i++) {
      const s = stepPad(NONE, pad({ [ZOOM_MODIFIER_BUTTON]: 1 }, [0, 0, 0.9, 1]), 1 / 60, rest);
      rest = s.zoomRest;
      steps += s.analog.zoom;
      expect(Number.isInteger(s.analog.zoom)).toBe(true);
      expect(s.analog.lookX).toBe(0);
    }
    expect(steps).toBeGreaterThanOrEqual(8);
    expect(steps).toBeLessThanOrEqual(9);
  });

  it('walks the focus through a dialog and wraps', () => {
    expect(focusStep(-1, 3, false)).toBe(0);
    expect(focusStep(-1, 3, true)).toBe(2);
    expect(focusStep(2, 3, false)).toBe(0);
    expect(focusStep(0, 3, true)).toBe(2);
    expect(focusStep(0, 0, false)).toBe(-1);
  });
});
