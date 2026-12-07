import { describe, expect, it } from 'vitest';
import { ART2D } from '../src/art2d';
import { areaAspect, centredArea, plateCanvas } from '../src/world/painted';
import { paintRankSign, TAXI_RANK_CANVAS } from '../src/taxi/model';
import { paintPlate, SCOOTER_PLATE_AREA, SCOOTER_PLATE_ART } from '../src/vehicles/logo';
import { DOOR_PLAQUE, DOOR_PLAQUE_AREA, paintDoorPlaque } from '../src/interiors/doors';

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

describe('street plates: taxi rank, scooter plate, door plaque', () => {
  it('letters TAXI right of the painted car on the rank plate', () => {
    expect(TAXI_RANK_CANVAS.width / TAXI_RANK_CANVAS.height).toBe(0.8 / 0.4);
    const { g, calls } = recorder();
    paintRankSign(g, image);
    expect(calls[0].op).toBe('drawImage');
    const taxi = calls.find((c) => c.op === 'fillText')!;
    expect(taxi.args[0]).toBe('TAXI');
    expect(taxi.args[1] as number).toBeGreaterThan(TAXI_RANK_CANVAS.width / 2);
    const plain = recorder();
    paintRankSign(plain.g, null);
    expect(plain.calls.some((c) => c.op === 'drawImage')).toBe(false);
  });

  it('cuts the scooter plate from its transparent picture at the plate aspect', () => {
    const [, , w, h] = SCOOTER_PLATE_AREA;
    expect(w / h).toBeCloseTo(0.2 / 0.13, 1);
    expect(ART2D[SCOOTER_PLATE_ART].alpha).toBe(true);
    const { g, calls } = recorder();
    paintPlate(g, 512, 333, '21M', image);
    const draw = calls.find((c) => c.op === 'drawImage')!;
    expect(draw.args.slice(1, 5)).toEqual([...SCOOTER_PLATE_AREA]);
    expect(texts(calls)).toEqual(['21M']);
  });

  it('gives the door plaque the aspect of its tile and of its mesh', () => {
    expect(DOOR_PLAQUE_AREA).toEqual(centredArea('world-door-plaque', 784, 256));
    const aspect = DOOR_PLAQUE.widthM / DOOR_PLAQUE.heightM;
    expect(Math.abs(areaAspect(DOOR_PLAQUE_AREA) / aspect - 1)).toBeLessThan(0.01);
    expect(Math.abs(DOOR_PLAQUE.width / DOOR_PLAQUE.height / aspect - 1)).toBeLessThan(0.01);
    const { g, calls } = recorder();
    paintDoorPlaque(g, 'Old Town flat', image);
    expect(calls[0].op).toBe('drawImage');
    expect(texts(calls)).toEqual(['Old Town flat']);
  });

  it('sizes plate canvases from the plate, long side first', () => {
    expect(plateCanvas(1.54, 0.25)).toEqual([512, 83]);
    expect(plateCanvas(0.25, 0.5, 256)).toEqual([128, 256]);
  });
});
