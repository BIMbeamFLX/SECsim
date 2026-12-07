import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import {
  BEDROOM_ART,
  BEDROOM_CELLS,
  TAG_ANTENNA,
  TAG_BAT,
  TAG_CABLES,
  TAG_WORD,
} from '../src/cinematic/scenes/packing/atlas';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf-8').replace(/\r\n/g, '\n');

describe('bedroom print (ORDERS-b4.md I2)', () => {
  it('asks for the nine bedroom pictures below the asset base', () => {
    const urls = Object.values(BEDROOM_ART).map((key) => art2dUrl(key, '/'));
    expect(new Set(urls).size).toBe(9);
    for (const url of urls) expect(url).toMatch(/^\/assets\/art2d\/bedroom\/.+\.webp$/);
  });

  it('draws each picture into a cell of its own aspect, downscaled', () => {
    for (const [name, cell] of Object.entries(BEDROOM_CELLS)) {
      const file = ART2D[BEDROOM_ART[name as keyof typeof BEDROOM_CELLS]];
      expect(Math.abs(file.width / file.height / (cell.w / cell.h) - 1)).toBeLessThan(0.005);
      expect(file.width).toBeGreaterThanOrEqual(cell.w);
    }
  });

  it('sets the tag words right of the painted hole, the long tag cut evenly for its cell', () => {
    const short = ART2D[BEDROOM_ART.tagShort];
    const long = ART2D[BEDROOM_ART.tagLong];
    expect(short.width / short.height).toBeCloseTo(TAG_CABLES.w / TAG_CABLES.h, 3);
    expect(long.width / long.height).toBeCloseTo(TAG_BAT.w / TAG_BAT.h, 3);
    // TAG_ANTENNA is 196 of 200 parts: 2 % of the picture, 1 % from each end.
    const cut = (long.width - (long.height * TAG_ANTENNA.w) / TAG_ANTENNA.h) / 2;
    expect(cut / long.width).toBeLessThan(0.011);
    for (const [from, to] of Object.values(TAG_WORD)) {
      expect(from).toBeGreaterThan(0.12);
      expect(to).toBeLessThan(0.97);
      expect(to - from).toBeGreaterThan(0.6);
    }
  });

  it('keeps the code drawing until the pictures load, then the words over them', () => {
    const atlas = read('../src/cinematic/scenes/packing/atlas.ts');
    expect(atlas).toMatch(/paintOutside\(g\);\n {2}paintPictures\(g, pictures\);\n {2}paintTags/);
    const scene = read('../src/cinematic/scenes/packing.ts');
    expect(scene).toMatch(
      /loadBedroomPictures\(\)\.then\(\(pictures\) => \{[\s\S]{0,300}paintAtlas\(g, px, pictures\)/,
    );
  });
});
