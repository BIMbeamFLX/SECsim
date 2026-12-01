import { describe, expect, it } from 'vitest';
import { ART2D } from '../src/art2d';
import { areaAspect } from '../src/world/painted';
import { NOTICES } from '../src/interiors/courier';
import { KEYS } from '../src/lockin/rooms/w1';
import {
  DAWN_BOARD_AREA,
  DAWN_BOARD_SPOTS,
  DAWN_CARD_ART,
  DAWN_SHEET,
  paintDawnSheet,
  printIcons,
  RUDI_NOTE_ART,
  sealSvg,
  WAX_ART,
} from '../src/interiors/papers';

describe('week 1 room papers', () => {
  it('cuts the board sheet at the aspect of the paper on the board', () => {
    expect(Math.abs(areaAspect(DAWN_BOARD_AREA) / (DAWN_SHEET.widthM / DAWN_SHEET.heightM) - 1))
      .toBeLessThan(0.01);
    const [x, y, w, h] = DAWN_BOARD_SPOTS.photo;
    expect(x + w).toBeLessThanOrEqual(DAWN_BOARD_AREA[2]);
    expect(y + h).toBeLessThanOrEqual(DAWN_BOARD_AREA[3]);
  });

  it('publishes the cards, the note and one wax blot set with alpha', () => {
    expect([ART2D[DAWN_CARD_ART].width, ART2D[DAWN_CARD_ART].height]).toEqual([640, 400]);
    expect([ART2D[RUDI_NOTE_ART].width, ART2D[RUDI_NOTE_ART].height]).toEqual([640, 320]);
    for (const key of Object.values(WAX_ART)) expect(ART2D[key].alpha).toBe(true);
  });

  it('stamps the signer’s print as the seal: the copied notice shows the captain’s', () => {
    expect(NOTICES.map((n) => n.signer)).toEqual([
      KEYS.captain.print, KEYS.brainorb.print, KEYS.captain.print,
    ]);
    const svg = sealSvg(KEYS.captain.print);
    expect(svg).toContain(`aria-label="${printIcons(KEYS.captain.print).join(' ')}"`);
    expect(svg.match(/<g transform=/g)).toHaveLength(4);
    expect(svg).not.toContain('<use');
  });

  it('paints the sheet first and the captain’s picture into its frame', () => {
    const calls: { op: string; args: unknown[] }[] = [];
    const g = new Proxy({} as Record<string, unknown>, {
      get: (t, k: string) => (k in t ? t[k] : (...args: unknown[]) => calls.push({ op: k, args })),
      set: (t, k: string, v) => ((t[k] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    const sheet = {} as CanvasImageSource;
    const portrait = { width: 221, height: 480 } as unknown as CanvasImageSource;
    paintDawnSheet(g, sheet, portrait, KEYS.captain.print);
    const draws = calls.filter((c) => c.op === 'drawImage');
    expect(draws[0].args[0]).toBe(sheet);
    expect(draws[1].args[0]).toBe(portrait);
    expect(draws[1].args.slice(5)).toEqual([...DAWN_BOARD_SPOTS.photo]);
  });
});
