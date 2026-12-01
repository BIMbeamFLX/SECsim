import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import {
  KIOSK_BOARD,
  KIOSK_BOARD_ART,
  KIOSK_BOARD_TEXT_W,
  kioskBoardFont,
  paintKioskBoard,
} from '../src/cinematic/scenes/arrival/kiosk';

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

describe("Dona Graça's kiosk board", () => {
  it('asks for the painted board below the asset base, at the board aspect', () => {
    expect(art2dUrl(KIOSK_BOARD_ART, '/')).toBe('/assets/art2d/world/kiosk-board.webp');
    const file = ART2D[KIOSK_BOARD_ART];
    expect([KIOSK_BOARD.widthPx, KIOSK_BOARD.heightPx]).toEqual([file.width, file.height]);
    // The texture is not stretched on the roof board.
    expect(KIOSK_BOARD.widthM / KIOSK_BOARD.heightM).toBeCloseTo(file.width / file.height, 6);
    expect(KIOSK_BOARD.heightM).toBeCloseTo(0.36, 2);
  });

  it('paints the text over the painted board, clear of its icons', () => {
    const { g, calls } = recorder();
    const image = {} as CanvasImageSource;
    paintKioskBoard(g, 'SATS · STAMPS · SIM CARDS', image);
    expect(calls[0]).toEqual({
      op: 'drawImage',
      args: [image, 0, 0, KIOSK_BOARD.widthPx, KIOSK_BOARD.heightPx],
    });
    const text = calls.find((call) => call.op === 'fillText');
    expect(text?.args[0]).toBe('SATS · STAMPS · SIM CARDS');
    expect(text?.args[3]).toBeLessThanOrEqual(KIOSK_BOARD.widthPx * KIOSK_BOARD_TEXT_W);
    expect(calls.findIndex((call) => call.op === 'fillText')).toBeGreaterThan(0);
  });

  it('letters the board in the game display face, Chakra Petch', () => {
    const { g } = recorder();
    paintKioskBoard(g, 'SATS', null);
    expect(g.font).toBe(kioskBoardFont(Math.round(KIOSK_BOARD.heightPx * 0.42)));
    expect(g.font).toMatch(/^700 \d+px "Chakra Petch", /);
  });

  it('keeps a dark board with the text while the painting loads or when it fails', () => {
    const { g, calls } = recorder();
    paintKioskBoard(g, 'SATS', null);
    expect(calls.map((call) => call.op)).toEqual(['fillRect', 'fillText']);
  });
});
