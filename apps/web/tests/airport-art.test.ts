import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import {
  AIRPORT_ART,
  BANK_FIELD_Y,
  BELT_BOX_PX,
  paintArrivals,
  paintBankAd,
  paintBelt,
  paintTourBand,
  paintWelcome,
  TOUR_CANVAS,
  TOUR_PICTOGRAM_W,
  WELCOME_BAND_H,
} from '../src/cinematic/scenes/arrival/airport-art';

/** A 2D context that records what is painted. */
function recorder() {
  const calls: { op: string; args: unknown[] }[] = [];
  const state: Record<string, unknown> = {};
  const g = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      if (key === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
      return (...args: unknown[]) => calls.push({ op: key, args: [...args, target.fillStyle] });
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  });
  return { g: g as unknown as CanvasRenderingContext2D, calls };
}

const image = {} as CanvasImageSource;

describe('airport pictures (E1)', () => {
  it('asks for the five textures below the asset base', () => {
    expect(Object.values(AIRPORT_ART).map((key) => art2dUrl(key, '/'))).toEqual([
      '/assets/art2d/airport/arrivals.webp',
      '/assets/art2d/airport/belt.webp',
      '/assets/art2d/airport/welcome.webp',
      '/assets/art2d/airport/bank-lightbox.webp',
      '/assets/art2d/airport/tour-band.webp',
    ]);
  });

  it('keeps each plane at its picture aspect (metres from forecourt.ts and kiosk.ts)', () => {
    const planes: [keyof typeof AIRPORT_ART, number, number][] = [
      ['arrivals', 4.6, 0.8625],
      ['belt', 1.6, 0.5],
      ['welcome', 6, 3],
      ['bank', 1.6, 2.4],
    ];
    for (const [slot, w, h] of planes) {
      const file = ART2D[AIRPORT_ART[slot]];
      expect(w / h).toBeCloseTo(file.width / file.height, 2);
    }
    // The tour band canvas has the bus band's 14 : 1 (4.2 x 0.3 m).
    expect(TOUR_CANVAS.width / TOUR_CANVAS.height).toBeCloseTo(4.2 / 0.3, 0);
  });

  it('draws each picture first, then the words in its empty field', () => {
    const arrivals = recorder();
    paintArrivals('Arrivals')(arrivals.g, image);
    expect(arrivals.calls[0].op).toBe('drawImage');
    const word = arrivals.calls.find((c) => c.op === 'fillText');
    expect(word?.args[0]).toBe('Arrivals');
    expect(word?.args[1]).toBeGreaterThan(212);
    const belt = recorder();
    paintBelt('3', 'Baggage')(belt.g, image);
    const [bx, , bw] = BELT_BOX_PX;
    const three = belt.calls.find((c) => c.op === 'fillText' && c.args[0] === '3');
    expect(three?.args[1]).toBe(bx + bw / 2);
    const welcome = recorder();
    paintWelcome('Welcome to Madeira')(welcome.g, image);
    const headline = welcome.calls.find((c) => c.op === 'fillText');
    expect(headline?.args[2]).toBeLessThan(WELCOME_BAND_H);
    const bank = recorder();
    paintBankAd('Time-Savings Bank', 'We saved you a seat.')(bank.g, image);
    const lines = bank.calls.filter((c) => c.op === 'fillText');
    for (const line of lines) expect(line.args[2]).toBeGreaterThan(BANK_FIELD_Y);
  });

  it('keeps the bank grey: no orange with or without its picture', () => {
    for (const picture of [image, null]) {
      const bank = recorder();
      paintBankAd('Time-Savings Bank', 'We saved you a seat.')(bank.g, picture);
      for (const call of bank.calls) expect(String(call.args.at(-1))).not.toMatch(/f7931a/i);
    }
  });

  it('stretches only the plain band of the tour bus, never its camera pictogram', () => {
    const band = recorder();
    paintTourBand('ALL OF MADEIRA · 4 H')(band.g, image);
    const [icon, rest] = band.calls.filter((c) => c.op === 'drawImage');
    const file = ART2D[AIRPORT_ART.tour];
    // Pictogram: source and target the same size (scaled only to the canvas height).
    expect(icon.args.slice(1, 9)).toEqual([0, 0, TOUR_PICTOGRAM_W, file.height, 0, 0,
      TOUR_PICTOGRAM_W, TOUR_CANVAS.height]);
    expect(rest.args.slice(5, 9)).toEqual([TOUR_PICTOGRAM_W, 0,
      TOUR_CANVAS.width - TOUR_PICTOGRAM_W, TOUR_CANVAS.height]);
  });

  it('keeps the code look while a picture loads or fails', () => {
    for (const paint of [paintArrivals('A'), paintBelt('3', 'B'), paintWelcome('W'),
      paintBankAd('N', 'L'), paintTourBand('T')]) {
      const plain = recorder();
      paint(plain.g, null);
      expect(plain.calls.some((c) => c.op === 'drawImage')).toBe(false);
      expect(plain.calls.some((c) => c.op === 'fillText')).toBe(true);
    }
  });
});
