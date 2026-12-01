import { describe, expect, it } from 'vitest';
import { ART2D } from '../src/art2d';
import { areaAspect } from '../src/world/painted';
import {
  CITY_PLATES,
  NOTICE_LINES,
  NOTICE_PAPERS,
  noticeArea,
  paintAtm,
  paintFascia,
  paintMemorial,
  paintNotice,
  paintZarco,
} from '../src/world/layers/props/cityArt';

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
const first = (calls: { op: string }[], op: string) => calls.findIndex((c) => c.op === op);

describe('city story plates', () => {
  it('keeps the aspect of each used area on its plate', () => {
    for (const [name, plate] of Object.entries(CITY_PLATES)) {
      const file = ART2D[plate.key];
      expect(plate.area[0] + plate.area[2]).toBeLessThanOrEqual(file.width);
      expect(plate.area[1] + plate.area[3]).toBeLessThanOrEqual(file.height);
      const ratio = plate.widthM / plate.heightM / areaAspect(plate.area);
      // The order stretches the bank fascia 9 % wider; nothing else stretches.
      if (name.startsWith('fascia')) expect(ratio).toBeCloseTo(1.09, 2);
      else expect(Math.abs(ratio - 1)).toBeLessThan(0.015);
    }
  });

  it('cuts each notice from its cell at the aspect of its paper', () => {
    for (const [i, { cell, paper }] of NOTICE_PAPERS.entries()) {
      expect(Math.abs(cell[2] / cell[3] / (paper[2] / paper[3]) - 1)).toBeLessThan(0.015);
      expect(noticeArea(1, i)[1]).toBe(256);
    }
    expect(NOTICE_LINES[0][1].map((l) => l[0])).toContain('Mandatory.');
  });

  it('paints the picture first and the words over it', () => {
    for (const paint of [
      (g: CanvasRenderingContext2D) => paintZarco(g, 512, 83, 'JOÃO GONÇALVES ZARCO', image),
      (g: CanvasRenderingContext2D) => paintFascia(g, 512, 59, 'FIAT LUX', '#184428', image),
      (g: CanvasRenderingContext2D) => paintFascia(g, 512, 59, 'FIAT LUX', null, image),
      (g: CanvasRenderingContext2D) => paintAtm(g, 460, 256, true, image),
      (g: CanvasRenderingContext2D) => paintMemorial(g, 256, 256, image),
      (g: CanvasRenderingContext2D) => paintNotice(g, 640, 512, 0, 1, image),
    ]) {
      const { g, calls } = recorder();
      paint(g);
      expect(first(calls, 'drawImage')).toBe(0);
      expect(first(calls, 'fillText')).toBeGreaterThan(0);
    }
  });

  it('keeps the MULTIBANCO plate as code and writes the bank name on the ATM screen', () => {
    const { g, calls } = recorder();
    paintAtm(g, 460, 256, false, image);
    expect(texts(calls)).toEqual(['FIAT LUX']);
    expect(calls[0].args.slice(1, 5)).toEqual([...CITY_PLATES.atmIdle.area]);
  });

  it('sets the memorial lines where the strike bars of the plinth cross them', () => {
    const { g, calls } = recorder();
    paintMemorial(g, 256, 256, image);
    expect(texts(calls)).toEqual(expect.arrayContaining(['€2 MILLION', '€4 MILLION']));
  });
});
