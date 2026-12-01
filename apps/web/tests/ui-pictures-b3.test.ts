import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { TALK_STICKER_ART } from '../src/taxi/talk-view';
import { TAXI_RIDE_ART } from '../src/taxi/view';

const SRC = join(import.meta.dirname, '..', 'src');
const read = (path: string): string => readFileSync(join(SRC, path), 'utf8');

describe('batch-3 pictures in the HUD, the phone and the cards (ORDERS-b3.md B)', () => {
  it("heads the taxi picker with Senhor Tó's taxi at 320x180, 16:9, only once loaded", () => {
    expect(art2dUrl(TAXI_RIDE_ART, '/')).toBe('/assets/art2d/ui/taxi-ride.webp');
    const file = ART2D[TAXI_RIDE_ART];
    expect([file.width / 2, file.height / 2]).toEqual([320, 180]);
    const view = read('taxi/view.ts');
    expect(view).toContain('void withArt2d(TAXI_RIDE_ART,');
    expect(view).toContain('if (ride) picker.append(taxiRidePicture(ride));');
    expect(read('taxi/taxi.css')).toMatch(
      /\.taxi-ride \{[^}]*width: 100%;[^}]*max-width: 320px;[^}]*height: auto;[^}]*aspect-ratio: 16 \/ 9;/,
    );
  });

  it("puts the nephew's sticker on the CONVINCE! shortcut at half its pixels", () => {
    expect(art2dUrl(TALK_STICKER_ART, '/')).toBe('/assets/art2d/minigames/convince/sticker.webp');
    expect(ART2D[TALK_STICKER_ART].width).toBe(64);
    expect(read('taxi/talk-view.ts')).toContain('void withArt2d(TALK_STICKER_ART,');
    expect(read('taxi/taxi.css')).toMatch(/\.taxi-talk-sticker-art \{[^}]*width: 32px;[^}]*height: 32px;/);
  });
});
