import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { COLLECT_ART, COLLECT_PX } from '../src/collectibles/shelf';
import { COLLECTIBLES } from '../src/collectibles/data';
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

  it('paints the two week 1 collectibles on the card (44 px) and the shelf chip (26 px)', () => {
    expect(art2dUrl(COLLECT_ART.meshtastic, '/')).toBe('/assets/art2d/ui/collect/radio.webp');
    expect(art2dUrl(COLLECT_ART['bitcoin-node'], '/')).toBe('/assets/art2d/ui/collect/node.webp');
    const ids = new Set(COLLECTIBLES.map((item) => item.id));
    for (const [id, key] of Object.entries(COLLECT_ART)) {
      expect(ids.has(id), id).toBe(true);
      // Square pictures at a square size: never stretched.
      expect(ART2D[key].width).toBe(ART2D[key].height);
    }
    expect(COLLECT_PX).toEqual({ card: 44, chip: 26 });
    // The stroke icon stays the fallback.
    expect(read('collectibles/shelf.ts')).toContain('if (!url) return icon(item.icon, { size });');
  });
});
