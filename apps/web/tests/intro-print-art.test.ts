import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { INSET_ART } from '../src/cinematic/art/insets';
import { paintSeatNote, SEAT_NOTE, SEAT_NOTE_ART } from '../src/cinematic/scenes/arrival/kiosk';
import { INTRO_SHOTS } from '../src/cinematic/shots';

const css = readFileSync(new URL('../src/cinematic/art/insets.css', import.meta.url), 'utf-8');

/** Aspect of a panel rect on the 16:9 page. */
function panelAspect(shot: string, id: string): number {
  const panel = INTRO_SHOTS.find((s) => s.id === shot)?.panels?.find((p) => p.id === id);
  const rect = panel?.rect as readonly number[];
  return (rect[2] * 16) / (rect[3] * 9);
}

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

describe('intro print seen large', () => {
  it('asks for the safety card and the seat note below the asset base', () => {
    expect(art2dUrl(INSET_ART.safety, '/')).toBe('/assets/art2d/intro/safety-card.webp');
    expect(art2dUrl(INSET_ART.seatNote, '/')).toBe('/assets/art2d/intro/seat-note.webp');
    expect(SEAT_NOTE_ART).toBe(INSET_ART.seatNote);
  });

  it("fits the safety card's pictogram into the left 34 % of its panel without stretching", () => {
    const file = ART2D[INSET_ART.safety];
    const box = panelAspect('s11p', 'safety') * 0.34;
    expect(Math.abs(box / (file.width / file.height) - 1)).toBeLessThan(0.03);
    expect(css).toMatch(/\.ai-safety \.ai-art \{\s*left: 0;\s*width: 34%;/);
  });

  it('contains the seat note in its panel at about its own aspect', () => {
    const file = ART2D[INSET_ART.seatNote];
    const ratio = panelAspect('s24', 'note') / (file.width / file.height);
    expect(Math.abs(ratio - 1)).toBeLessThan(0.03);
    const rule = css.slice(css.indexOf('.ai-seatnote-art .ai-paper {'));
    expect(rule.slice(0, rule.indexOf('}'))).toContain('center / contain no-repeat');
  });

  it('lays the 3D seat note at the picture aspect, handwriting strokes on top', () => {
    const file = ART2D[SEAT_NOTE_ART];
    expect(SEAT_NOTE.widthM / SEAT_NOTE.depthM).toBeCloseTo(file.width / file.height, 6);
    expect(SEAT_NOTE.widthPx / SEAT_NOTE.heightPx).toBeCloseTo(file.width / file.height, 1);
    const image = {} as CanvasImageSource;
    const painted = recorder();
    paintSeatNote(painted.g, image);
    expect(painted.calls[0]).toEqual({
      op: 'drawImage',
      args: [image, 0, 0, SEAT_NOTE.widthPx, SEAT_NOTE.heightPx],
    });
    expect(painted.calls.filter((c) => c.op === 'stroke')).toHaveLength(5);
    const plain = recorder();
    paintSeatNote(plain.g, null);
    expect(plain.calls[0].op).toBe('fillRect');
    expect(plain.calls.some((c) => c.op === 'arc')).toBe(true);
  });
});
