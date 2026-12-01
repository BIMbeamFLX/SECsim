import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { ATLAS_ART } from '../src/cinematic/scenes/office/dressing';
import { DRESSING } from '../src/cinematic/scenes/office/layout';
import {
  OFFICE_ART,
  SCREEN_ASPECT,
  SCREEN_LAYOUT,
} from '../src/cinematic/scenes/office/screens';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf-8').replace(/\r\n/g, '\n');

/** Width over height of a picture. */
const aspect = (key: (typeof OFFICE_ART)[keyof typeof OFFICE_ART]): number =>
  ART2D[key].width / ART2D[key].height;

describe('grey office pictures (E2)', () => {
  it('asks for all fifteen office pictures below the asset base', () => {
    const urls = Object.values(OFFICE_ART).map((key) => art2dUrl(key, '/'));
    expect(new Set(urls).size).toBe(15);
    for (const url of urls) expect(url).toMatch(/^\/assets\/art2d\/office\/.+\.webp$/);
  });

  it('shows every picture at the aspect of its plane or slot, never stretched', () => {
    // Monitors: 16:10 planes like the screen pictures.
    for (const key of [OFFICE_ART.chrome, OFFICE_ART.sheet, OFFICE_ART.slides, OFFICE_ART.it,
      OFFICE_ART.suspended]) {
      expect(aspect(key)).toBeCloseTo(SCREEN_ASPECT, 3);
    }
    const build = read('../src/cinematic/scenes/office/build.ts');
    expect(build).toContain('new PlaneGeometry(0.52, 0.52 / SCREEN_ASPECT)');
    // Pillar plaque 0.4 x 0.125 m, pillar poster 0.4 x 0.533 m (props.ts).
    expect(aspect(OFFICE_ART.plaque)).toBeCloseTo(0.4 / 0.125, 2);
    expect(aspect(OFFICE_ART.poster)).toBeCloseTo(0.4 / 0.533, 2);
    // Whiteboard 1.8 x 1.1 m (build.ts), canvas 768 x 468.
    expect(aspect(OFFICE_ART.whiteboard)).toBeCloseTo(768 / 468, 2);
    expect(Math.abs(aspect(OFFICE_ART.whiteboard) / (1.8 / 1.1) - 1)).toBeLessThan(0.005);
    // Banner over the aisle, canvas 1024 x 224.
    expect(Math.abs(aspect(OFFICE_ART.banner) / (DRESSING.banner.w / DRESSING.banner.h) - 1))
      .toBeLessThan(0.01);
    // The grey city plate, 2 : 1 like its 90 x 45 m plane.
    expect(aspect(OFFICE_ART.city)).toBeCloseTo(2, 3);
    // Atlas slots are 341 x 512 (2 : 3), like the posters and the notes.
    for (const key of Object.values(ATLAS_ART)) expect(aspect(key)).toBeCloseTo(341 / 512, 2);
  });

  it('sets the words into the empty parts of the screen pictures', () => {
    const { banner, slide } = SCREEN_LAYOUT;
    expect(banner.x + banner.w).toBeLessThanOrEqual(1);
    expect(slide.x + slide.w).toBeLessThanOrEqual(1);
    expect(SCREEN_LAYOUT.titleY).toBeLessThan(79 / 640);
    expect(SCREEN_LAYOUT.padlockBottom + 0.1 + 0.13).toBeLessThan(1);
  });
});
