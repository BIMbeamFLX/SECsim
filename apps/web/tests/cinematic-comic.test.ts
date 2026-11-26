import { describe, expect, it } from 'vitest';
import {
  BAND_EDGES,
  bandColours,
  comicColour,
  DOT_MAX_R,
  dotRadius,
  inDot,
  lightness,
  PALETTES,
  toneBand,
} from '../src/cinematic/engine/comic';
import {
  introOwnsKey,
  MAX_LIVE_PANELS,
  N_SWALLOW_S,
  swallowsN,
} from '../src/cinematic/engine/director';
import { RING_NOTCHES, SENDER_SEED, sealGlyph, sealSvg } from '../src/cinematic/engine/glyph';
import {
  circleHitsBox,
  clampInside,
  orderCost,
  overlapArea,
  placeBalloon,
  placeCaption,
  sfxRotation,
} from '../src/cinematic/engine/lettering';
import {
  deviceRect,
  effectiveTransition,
  frameWidth,
  layoutPanels,
  livePanelsAt,
  pageArea,
  panelRect,
  WIDE_ASPECT,
} from '../src/cinematic/engine/page';
import { buildTimeline } from '../src/cinematic/engine/timeline';
import type { PaletteId } from '../src/cinematic/engine/types';
import { INTRO_SHOTS } from '../src/cinematic/shots';

const ORANGE_LINEAR: [number, number, number] = [0.93, 0.29, 0.01];

describe('comic pass mirrors (engine/comic.ts)', () => {
  it('quantises lightness into 3 or 4 rising bands with a position inside each', () => {
    for (const steps of [3, 4] as const) {
      let last = -1;
      for (let i = 0; i <= 100; i += 1) {
        const { band, t } = toneBand(i / 100, steps);
        expect(band).toBeGreaterThanOrEqual(last);
        expect(band).toBeLessThan(steps);
        expect(t).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThanOrEqual(1);
        last = band;
      }
      expect(toneBand(0, steps).band).toBe(0);
      expect(toneBand(1, steps).band).toBe(steps - 1);
      expect(BAND_EDGES[steps]).toHaveLength(steps - 1);
    }
  });

  it('prints bigger dots at the dark edge of a band and none at its light edge', () => {
    expect(dotRadius(0)).toBeCloseTo(DOT_MAX_R, 9);
    expect(dotRadius(1)).toBe(0);
    expect(dotRadius(0.25)).toBeGreaterThan(dotRadius(0.75));
    // Grid points of the rotated screen are inside a dot, cell centres between them are not.
    expect(inDot(0, 0, 0.3, 6)).toBe(true);
    expect(inDot(6 * Math.SQRT1_2, 6 * Math.SQRT1_2, 0.3, 6)).toBe(true);
    expect(inDot(3 * Math.SQRT2, 0, 0.3, 6)).toBe(false);
  });

  it('keeps Bitcoin orange in colour on a grey page, everything else grey', () => {
    const tone = (rgb: [number, number, number]): [number, number, number] =>
      comicColour(rgb, rgb, PALETTES.noir, 3, 0, 1, false);
    const kept = tone(ORANGE_LINEAR);
    expect(kept[0]).toBeGreaterThan(kept[1] * 1.8);
    expect(kept[1]).toBeGreaterThan(kept[2]);
    // Everything else lies on the grey wash between the palette's dark tone and its paper.
    const chroma = (c: readonly number[]): number => Math.max(...c) - Math.min(...c);
    // The paper is the most colour a grey may have (it is a warm white).
    const limit = chroma(bandColours(PALETTES.noir, 3).bands[2]) + 1e-6;
    for (const rgb of [
      [0.3, 0.5, 0.7],
      [0.2, 0.8, 0.2],
      [0.9, 0.1, 0.4],
    ] as [number, number, number][]) {
      expect(chroma(tone(rgb)), rgb.join(',')).toBeLessThanOrEqual(limit);
    }
    const plain = comicColour(ORANGE_LINEAR, ORANGE_LINEAR, PALETTES.noir, 3, 0, 0, false);
    expect(chroma(plain)).toBeLessThanOrEqual(limit);
  });

  it('maps the darkest light to the dark tone and full light to paper', () => {
    const { bands, dots } = bandColours(PALETTES.noir, 3);
    expect(bands).toHaveLength(3);
    expect(dots).toHaveLength(3);
    const black = comicColour([0, 0, 0], [0, 0, 0], PALETTES.noir, 3, 0, 0, false);
    const white = comicColour([1, 1, 1], [1, 1, 1], PALETTES.noir, 3, 0, 0, false);
    expect(lightness(...black)).toBeLessThan(lightness(...white));
    for (let i = 0; i < 3; i += 1) expect(white[i]).toBeCloseTo(bands[2][i], 6);
  });

  it('has a palette for every act with light paper over dark ink (the card is black paper)', () => {
    for (const id of Object.keys(PALETTES) as PaletteId[]) {
      const palette = PALETTES[id];
      expect(palette.grain).toBeGreaterThanOrEqual(0);
      expect(palette.tones).toHaveLength(3);
      if (id === 'card') continue;
      const { bands } = bandColours(palette, 4);
      expect(lightness(...bands[3])).toBeGreaterThan(lightness(...bands[0]));
    }
  });
});

describe('pages and panels (engine/page.ts)', () => {
  it('keeps a paper margin and fits WIDE panels to 2.39:1', () => {
    const area = pageArea(1280, 720);
    expect(area.x).toBeGreaterThan(0);
    expect(area.width).toBeLessThan(1280);
    const wide = panelRect({ id: 'w', rect: 'wide' }, 1280, 720);
    expect(wide.width / wide.height).toBeCloseTo(WIDE_ASPECT, 2);
    expect(panelRect({ id: 's', rect: 'splash' }, 1280, 720)).toEqual({
      x: 0,
      y: 0,
      width: 1280,
      height: 720,
    });
    const round = panelRect({ id: 'r', rect: [0, 0, 0.4, 0.4], shape: 'round' }, 1280, 720);
    expect(round.width).toBeCloseTo(round.height, 9);
    expect(frameWidth(720)).toBe(2);
    expect(frameWidth(1080)).toBe(3);
  });

  it('turns CSS rectangles into WebGL viewports from the bottom left', () => {
    expect(deviceRect({ x: 10, y: 20, width: 100, height: 50 }, 720, 1)).toEqual({
      x: 10,
      y: 650,
      width: 100,
      height: 50,
    });
    expect(deviceRect({ x: 10, y: 20, width: 100, height: 50 }, 720, 2).y).toBe(1300);
  });

  it('never draws more than two live panels in any frame of the intro', () => {
    const timeline = buildTimeline(INTRO_SHOTS);
    for (const shot of timeline.shots) {
      const boxes = layoutPanels(shot.panels, 1280, 720);
      for (let t = 0; t <= shot.durationS; t += 0.25) {
        expect(livePanelsAt(boxes, t), shot.id).toBeLessThanOrEqual(MAX_LIVE_PANELS);
      }
      for (const box of boxes) {
        expect(box.rect.x, shot.id).toBeGreaterThanOrEqual(0);
        expect(box.rect.y + box.rect.height, shot.id).toBeLessThanOrEqual(720 + 1e-6);
      }
    }
  });

  it('turns every moving transition into a crossfade under reduced motion', () => {
    for (const kind of ['slide', 'grow', 'break', 'turn', 'iris', 'open'] as const) {
      expect(effectiveTransition(kind, true)).toBe('crossfade');
      expect(effectiveTransition(kind, false)).toBe(kind);
    }
    expect(effectiveTransition('cut', true)).toBe('cut');
    expect(effectiveTransition(undefined, false)).toBe('cut');
  });
});

describe('lettering placement (engine/lettering.ts)', () => {
  it('keeps the reading order of a speaker: a later balloon reads after the earlier one', () => {
    const panel = { x: 0, y: 0, width: 1200, height: 600 };
    const size = { width: 220, height: 60 };
    const anchor = { x: 600, y: 400 };
    const first = placeBalloon(size, anchor, 40, panel, [], []);
    const second = placeBalloon(size, anchor, 40, panel, [], [first.box], 18, 8, undefined, [
      first.box,
    ]);
    expect(orderCost(second.box, [first.box])).toBe(0);
    expect(overlapArea(first.box, second.box)).toBe(0);
    const third = placeBalloon(size, anchor, 40, panel, [], [first.box, second.box], 18, 8,
      undefined, [first.box, second.box]);
    expect(overlapArea(third.box, first.box) + overlapArea(third.box, second.box)).toBe(0);
    expect(orderCost(third.box, [first.box, second.box])).toBe(0);
  });

  const panel = { x: 0, y: 0, width: 800, height: 400 };
  const size = { width: 200, height: 60 };

  it('takes the first free slot beside the speaker and keeps faces free', () => {
    const anchor = { x: 400, y: 250 };
    const first = placeBalloon(size, anchor, 30, panel, [], []);
    expect(first.slot).toBe('above-left');
    expect(first.cost).toBe(0);
    const face = { x: 300, y: 160, r: 40 };
    const second = placeBalloon(size, anchor, 30, panel, [face], []);
    expect(second.slot).not.toBe('above-left');
    expect(circleHitsBox(face, second.box)).toBe(false);
    const third = placeBalloon(size, anchor, 30, panel, [], [first.box]);
    expect(overlapArea(third.box, first.box)).toBe(0);
  });

  it('stays inside its panel near the edge', () => {
    const placed = placeBalloon(size, { x: 790, y: 10 }, 20, panel, [], []);
    expect(placed.box.x).toBeGreaterThanOrEqual(0);
    expect(placed.box.x + placed.box.width).toBeLessThanOrEqual(800);
    expect(placed.box.y).toBeGreaterThanOrEqual(0);
    expect(clampInside({ x: -50, y: 900, width: 10, height: 10 }, panel, 5)).toMatchObject({
      x: 5,
      y: 385,
    });
  });

  it('stacks captions of one place instead of covering them', () => {
    const a = placeCaption(size, panel, 'top-left', []);
    const b = placeCaption(size, panel, 'top-left', [a]);
    expect(overlapArea(a, b)).toBe(0);
    expect(b.y).toBeGreaterThan(a.y);
    const bottom = placeCaption(size, panel, 'bottom', []);
    expect(bottom.y + bottom.height).toBeLessThanOrEqual(400);
  });

  it('turns sound words a little, the same way every time', () => {
    for (const key of ['office.s01.sfx.1', 'office.s03.sfx.pop', 'x']) {
      const deg = sfxRotation(key);
      expect(Math.abs(deg)).toBeLessThanOrEqual(8);
      expect(sfxRotation(key)).toBe(deg);
    }
  });
});

describe('seal glyphs (engine/glyph.ts)', () => {
  it('draws the same seal from the same seed, mirrored, never empty', () => {
    const a = sealGlyph(SENDER_SEED);
    const b = sealGlyph(SENDER_SEED);
    expect(a).toEqual(b);
    expect(a.ring).toHaveLength(RING_NOTCHES);
    for (const row of a.cells) expect(row).toEqual([...row].reverse());
    expect(a.cells[2][2]).toBe(true);
    expect(sealGlyph('another throwaway seed')).not.toEqual(a);
    expect(sealSvg(a)).toContain('<svg');
  });
});

describe('the N key after the handover', () => {
  it('is swallowed for one second, then the game gets it again', () => {
    expect(swallowsN(null)).toBe(false);
    expect(swallowsN(0)).toBe(true);
    expect(swallowsN(N_SWALLOW_S - 0.01)).toBe(true);
    expect(swallowsN(N_SWALLOW_S)).toBe(false);
  });

  it('keeps the intro keys from the game while the intro runs; arrows only on zine pages', () => {
    // N moves the game clock in the HUD; while the world loads that threw (jury finding).
    for (const code of ['KeyN', 'Escape', 'Space', 'Enter', 'NumpadEnter']) {
      expect(introOwnsKey(code, false)).toBe(true);
      expect(introOwnsKey(code, true)).toBe(true);
    }
    expect(introOwnsKey('ArrowRight', true)).toBe(true);
    expect(introOwnsKey('ArrowLeft', true)).toBe(true);
    expect(introOwnsKey('ArrowRight', false)).toBe(false);
    for (const code of ['KeyW', 'KeyA', 'KeyE', 'KeyH', 'ShiftLeft']) {
      expect(introOwnsKey(code, false)).toBe(false);
    }
  });
});
