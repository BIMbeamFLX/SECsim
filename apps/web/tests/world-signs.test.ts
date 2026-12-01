import { describe, expect, it } from 'vitest';
import { ART2D } from '../src/art2d';
import { areaAspect } from '../src/world/painted';
import {
  paintSignAtlas,
  SIGN_ART,
  type SignName,
  signRegion,
} from '../src/world/layers/landmarks/signs';
import { FLAG, FLAG_CANVAS, paintFlag } from '../src/world/layers/harbour/flag';

/** A 2D context that records what is painted. */
function recorder() {
  const calls: { op: string; args: unknown[] }[] = [];
  const g = new Proxy({} as Record<string, unknown>, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => calls.push({ op: key, args });
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  });
  return { g: g as unknown as CanvasRenderingContext2D, calls };
}

const image = { width: 1, height: 1 } as unknown as CanvasImageSource;
const texts = (calls: { op: string; args: unknown[] }[]) =>
  calls.filter((c) => c.op === 'fillText').map((c) => c.args[0]);

/** The decals of the atlas in metres (cowork.ts, barreirinha.ts). */
const SIGN_METRES: Partial<Record<SignName, number>> = {
  sec: 8.2 / 2.3,
  secWide: 4.1 / 0.75,
  talks: 11.4 / 0.7,
  poncha: 0.64 / Math.hypot(0.88, 0.22 * 0.88),
  pingPong: 3.2 / 1.76,
};

describe('landmark sign atlas pictures', () => {
  it('keeps every used area inside its picture', () => {
    for (const { key, area } of Object.values(SIGN_ART)) {
      const file = ART2D[key];
      expect(area[0]).toBeGreaterThanOrEqual(0);
      expect(area[1]).toBeGreaterThanOrEqual(0);
      expect(area[0] + area[2]).toBeLessThanOrEqual(file.width);
      expect(area[1] + area[3]).toBeLessThanOrEqual(file.height);
    }
  });

  it('gives every cell the aspect of its decal, and the picture the aspect of its cell', () => {
    for (const [name, aspect] of Object.entries(SIGN_METRES) as [SignName, number][]) {
      const r = signRegion(name);
      expect(r.w / r.h / aspect).toBeCloseTo(1, 1);
      expect(Math.abs(r.w / r.h / aspect - 1)).toBeLessThan(0.012);
    }
    for (const name of ['sec', 'secWide', 'pingPong'] as const) {
      const r = signRegion(name);
      expect(Math.abs(areaAspect(SIGN_ART[name].area) / (r.w / r.h) - 1)).toBeLessThan(0.012);
    }
  });

  it('paints the plain atlas until the pictures load, with every word', () => {
    const { g, calls } = recorder();
    paintSignAtlas(g, {});
    expect(calls.some((c) => c.op === 'drawImage')).toBe(false);
    expect(texts(calls)).toEqual(expect.arrayContaining(['SEC', 'COWORK', 'PONCHA', 'NO KYC',
      'BARREIRINHA   BAR CAFÉ', 'TALKS  ·  DEMO DAY  ·  FRIDAY BBQ', 'PING', 'PONG']));
  });

  it('paints the pictures first and the words on top', () => {
    const { g, calls } = recorder();
    const all = Object.fromEntries(Object.keys(SIGN_ART).map((k) => [k, image]));
    paintSignAtlas(g, all);
    const draws = calls.filter((c) => c.op === 'drawImage');
    // Five cells once, the seamless banner tiled at its own scale.
    expect(draws.length).toBeGreaterThanOrEqual(7);
    expect(texts(calls)).toEqual(expect.arrayContaining(['SEC', 'COWORK', 'PONCHA', 'today',
      'NO KYC', 'BARREIRINHA   BAR CAFÉ', 'PING PONG', 'SEC  /  COWORK']));
    const rooftop = draws[0].args;
    expect(rooftop.slice(1, 5)).toEqual([...SIGN_ART.sec.area]);
  });

  it('never stretches the poncha chalkboard', () => {
    const { g, calls } = recorder();
    paintSignAtlas(g, { poncha: image });
    const [, , , sw, sh, , , dw, dh] = calls.find((c) => c.op === 'drawImage')!.args as number[];
    expect(dw / dh).toBeCloseTo(sw / sh, 6);
  });
});

describe('ship flag cloth', () => {
  it('shows the flag cloth at the flag aspect, logo on top', () => {
    expect(FLAG_CANVAS.width / FLAG_CANVAS.height).toBeCloseTo(
      ART2D['world-flag-cloth'].width / ART2D['world-flag-cloth'].height, 6);
    expect(Math.abs(FLAG.widthM / FLAG.heightM / 1.6 - 1)).toBeLessThan(0.01);
    const { g, calls } = recorder();
    paintFlag(g, image);
    expect(calls[0]).toEqual({ op: 'drawImage', args: [image, 0, 0, 512, 320] });
    const plain = recorder();
    paintFlag(plain.g, null);
    expect(plain.calls[0].op).toBe('fillRect');
  });

});
