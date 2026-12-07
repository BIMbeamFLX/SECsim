import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { pizzaTopSize } from '../src/cinematic/scenes/office/props';
import {
  OFFICE_PRINT_ART,
  PIZZA_MARGIN,
  PLATE_LAYOUT,
} from '../src/cinematic/scenes/office/screens';
import { iconSource } from '../src/ui/icons';
import { KITCHEN_SIGN_ICON } from '../src/ui/iconSlots';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf-8').replace(/\r\n/g, '\n');

/** Width over height of a picture. */
const aspect = (key: (typeof OFFICE_PRINT_ART)[keyof typeof OFFICE_PRINT_ART]): number =>
  ART2D[key].width / ART2D[key].height;

describe('grey office print (ORDERS-b4.md I1)', () => {
  it('asks for the six office print pictures below the asset base', () => {
    const urls = Object.values(OFFICE_PRINT_ART).map((key) => art2dUrl(key, '/'));
    expect(new Set(urls).size).toBe(6);
    for (const url of urls) expect(url).toMatch(/^\/assets\/art2d\/office\/.+\.webp$/);
  });

  it('paints each picture into a canvas of its own aspect, on a plane of about that aspect', () => {
    // Canvases: kitchen 512 x 320, pillar 512 x 256, switch 256 x 96, zine 512 x 720 (build.ts,
    // props.ts), the pizza lid and top square.
    expect(aspect(OFFICE_PRINT_ART.kitchen)).toBeCloseTo(512 / 320, 3);
    expect(aspect(OFFICE_PRINT_ART.pillar)).toBeCloseTo(512 / 256, 3);
    expect(aspect(OFFICE_PRINT_ART.switch)).toBeCloseTo(256 / 96, 3);
    expect(aspect(OFFICE_PRINT_ART.zine)).toBeCloseTo(512 / 720, 3);
    expect(aspect(OFFICE_PRINT_ART.lid)).toBe(1);
    expect(aspect(OFFICE_PRINT_ART.pizza)).toBe(1);
    // Planes: kitchen 0.34 x 0.21 m, pillar 0.42 x 0.21 m, switch 0.13 x 0.05 m, zine 0.15 x 0.21.
    const near = (a: number, b: number, tolerance: number): boolean =>
      Math.abs(a / b - 1) < tolerance;
    expect(near(aspect(OFFICE_PRINT_ART.kitchen), 0.34 / 0.21, 0.015)).toBe(true);
    expect(near(aspect(OFFICE_PRINT_ART.pillar), 0.42 / 0.21, 0.005)).toBe(true);
    expect(near(aspect(OFFICE_PRINT_ART.switch), 0.13 / 0.05, 0.03)).toBe(true);
    expect(near(aspect(OFFICE_PRINT_ART.zine), 0.15 / 0.21, 0.005)).toBe(true);
    const build = read('../src/cinematic/scenes/office/build.ts');
    expect(build).toContain('new PlaneGeometry(0.34, 0.21)');
    expect(build).toContain('new PlaneGeometry(0.42, 0.21)');
  });

  it('keeps the sign words between the screws and the glyph above them', () => {
    const L = PLATE_LAYOUT;
    expect(L.wordsW).toBeLessThan(0.84);
    expect(L.glyph.y + L.glyph.size / 2).toBeLessThan(L.wordsTop);
    expect(L.wordsBottom).toBeLessThan(0.92);
    expect(iconSource(KITCHEN_SIGN_ICON).lib).toBe('lucide');
  });

  it('raises the pizza top to 1024 on the high tier and crops its calm margin evenly', () => {
    expect(pizzaTopSize('high')).toBe(ART2D[OFFICE_PRINT_ART.pizza].width);
    expect(pizzaTopSize('medium')).toBe(512);
    expect(pizzaTopSize('low')).toBe(256);
    expect(PIZZA_MARGIN).toBe(0.02);
  });

  it('keeps the code drawing until each picture has loaded', () => {
    const props = read('../src/cinematic/scenes/office/props.ts');
    for (const key of ['switch', 'pizza', 'lid', 'zine']) {
      expect(props).toContain(`swapInPicture(OFFICE_PRINT_ART.${key},`);
    }
    const build = read('../src/cinematic/scenes/office/build.ts');
    expect(build).toContain('swapInPicture(OFFICE_PRINT_ART.kitchen,');
    expect(build).toContain('swapInPicture(OFFICE_PRINT_ART.pillar,');
    // The lap zine stays the plain orange box until the painted cover is in.
    const cabin = read('../src/cinematic/scenes/cabin.ts');
    expect(cabin).toMatch(/withArt2d\(OFFICE_PRINT_ART\.zine[\s\S]{0,200}faces\[2\]/);
  });
});
