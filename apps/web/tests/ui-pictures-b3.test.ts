import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { DAYS } from '../src/calendar/days';
import { COLLECT_ART, COLLECT_PX } from '../src/collectibles/shelf';
import { COLLECTIBLES } from '../src/collectibles/data';
import { DAY_CARD_ART } from '../src/flat/sleep';
import { TALK_STICKER_ART } from '../src/taxi/talk-view';
import { iconDocument, iconImage, loadIconImage } from '../src/ui/iconCanvas';
import { MAP_MARK_ICONS } from '../src/ui/iconSlots';
import { MAP_FRAME_ART, MAP_MARKS, mapCaption } from '../src/ui/phone-map';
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

  it('frames the phone map without a name and clips the map under the edge line', () => {
    expect(art2dUrl(MAP_FRAME_ART, '/')).toBe('/assets/art2d/ui/map-frame.webp');
    expect(ART2D[MAP_FRAME_ART].width).toBe(ART2D[MAP_FRAME_ART].height);
    const css = read('ui/menu.css');
    expect(css).toContain('background: var(--map-frame) center / 100% 100% no-repeat;');
    expect(css).toContain('.phone-map-frame.has-frame canvas { clip-path: inset(4.6%);');
  });

  it('names the player mark in the map caption as drawn', () => {
    expect(mapCaption(true, 'Barreirinha')).toBe('↑ North · Orange cross: you · Barreirinha');
    expect(mapCaption(false, undefined)).toBe('↑ North · Orange dot: you · My location');
    expect(read('ui/phone-map.ts')).not.toContain('Orange dot: you · ${');
  });

  it('draws the map marks from their slots in the map colours', () => {
    expect(MAP_MARKS.place.icon).toBe(MAP_MARK_ICONS.place);
    expect(MAP_MARKS.you.icon).toBe(MAP_MARK_ICONS.you);
    expect(MAP_MARKS.compass.icon).toBe(MAP_MARK_ICONS.compass);
    const pin = iconDocument(MAP_MARKS.place.icon, MAP_MARKS.place.paint);
    expect(pin).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" color="#272620" /);
    expect(pin).toContain('fill="#f4ecdb"');
    expect(pin).not.toContain('class=');
    const rose = iconDocument(MAP_MARKS.compass.icon, MAP_MARKS.compass.paint);
    expect(rose).toContain('viewBox="0 0 256 256" fill="currentColor"');
    expect(rose).not.toMatch(/<text/);
    // Without image support the canvas keeps its own drawing.
    expect(iconImage('you', MAP_MARKS.you.paint)).toBeNull();
    return loadIconImage('you', MAP_MARKS.you.paint).then((image) => expect(image).toBeNull());
  });

  it('heads the day card with the flat at night and each wake card with its morning', () => {
    // Every day of week 1 has its picture: Sunday and Monday (b3), Tuesday to Friday (b6).
    for (const day of DAYS) {
      const key = DAY_CARD_ART[day];
      expect(key).toBe(`ui-day-card-${day}`);
      expect(art2dUrl(key, '/')).toBe(`/assets/art2d/ui/day-card/${day}.webp`);
      expect(ART2D[key].width).toBe(ART2D[key].height * 3);
    }
    expect(read('flat/flat.css')).toMatch(
      /\.flat-sleep-art \{[^}]*width: 100%;[^}]*max-width: 420px;[^}]*height: auto;[^}]*aspect-ratio: 3 \/ 1;/,
    );
    const view = read('flat/sleep.ts');
    expect(view).toContain('...header(NIGHT_ART),');
    expect(view).toContain("const NIGHT_ART: Art2dKey = 'ui-day-card-sunday';");
    expect(view).toContain('const key = DAY_CARD_ART[morning.day];');
  });
});
