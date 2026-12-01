import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { ART2D, type Art2dKey } from '../src/art2d';
import {
  BENCH_ART, BENCH_ART_SCALE, type BenchArtName, CLAIM_ART, resetBenchArt, setBenchArt,
} from '../src/bench/art';
import { createBench } from '../src/bench/logic';
import { scene, type ViewModel } from '../src/bench/view';
import { BENCH_CHIP_ICON, HOWTO_ICONS } from '../src/ui/iconSlots';
import { ICON_DATA } from '../src/ui/icons.data';

// A Windows checkout with core.autocrlf has CRLF line ends; the checks below expect LF.
const css = readFileSync(new URL('../src/bench/bench.css', import.meta.url), 'utf-8').replace(/\r\n/g, '\n');

/** A fake URL per picture, so an <image> tells which picture it shows. */
const fake = (key: Art2dKey): string => `/art/${key}.webp`;

function paintAll(): void {
  for (const [name, key] of Object.entries(BENCH_ART)) setBenchArt(name as BenchArtName, fake(key));
}

function model(patch: Partial<ViewModel['state']> = {}, smokeAgeS = 9): ViewModel {
  return {
    state: { ...createBench(), ...patch },
    lines: [],
    hints: [],
    notebook: false,
    smokeAgeS,
    timeS: 0,
    cardRow: 'fips868',
    peel: null,
    feed: [],
  };
}

/** Every <image> of the markup: its picture key and its box. */
function images(svg: string): { key: string; w: number; h: number }[] {
  return [...svg.matchAll(/<image href="\/art\/([^"]+)\.webp" x="[^"]+" y="[^"]+" width="([^"]+)" height="([^"]+)"/g)]
    .map((m) => ({ key: m[1], w: Number(m[2]), h: Number(m[3]) }));
}

afterEach(() => resetBenchArt());

describe('Bench Day pictures', () => {
  it('publishes one set at twice the 760x300 scene, boards and stickers alike', () => {
    expect([ART2D[BENCH_ART.scene].width, ART2D[BENCH_ART.scene].height])
      .toEqual([760 * BENCH_ART_SCALE, 300 * BENCH_ART_SCALE]);
    expect(ART2D[BENCH_ART.boardFips]).toMatchObject({ width: 256, height: 168, alpha: true });
    expect(ART2D[BENCH_ART.boardFast]).toMatchObject({ width: 256, height: 168, alpha: true });
    for (const key of Object.values(CLAIM_ART)) {
      expect(ART2D[key]).toMatchObject({ width: 240, height: 72, alpha: true });
    }
  });

  it('keeps the code drawing while no picture has loaded', () => {
    const svg = scene(model({ step: 'handshake' }, 0.5));
    expect(svg).not.toContain('<image');
    expect(svg).not.toContain('has-art');
    expect(svg).toContain('<rect x="20" y="34" width="720" height="262"');
    expect(svg).toContain('<circle cx="44" cy="-26" r="5"');
  });

  it('lays the bench under the props as the background, without the code table', () => {
    paintAll();
    const svg = scene(model({ step: 'handshake' }));
    expect(svg).toMatch(/^<svg class="bn-scene has-art" style="background-image:url\(&quot;\/art\/bench-scene\.webp&quot;\)"/);
    expect(svg).not.toContain('<rect x="20" y="34"');
    expect(svg).not.toContain('fill="#9fd3ef"');
  });

  it('never stretches a prop: every image keeps its picture’s aspect', () => {
    paintAll();
    const shown = [
      ...images(scene(model({ step: 'handshake', antennaL: true, antennaR: true }, 0.8))),
      ...images(scene(model({ step: 'hundred', gateRuns: 2 }))),
    ];
    const keys = new Set(shown.map((i) => i.key));
    for (const key of ['bench-board-green', 'bench-board-blue', 'bench-antenna', 'bench-hand',
      'bench-crate', 'bench-laptop', 'bench-smoke', 'bench-poster', 'bench-sticky']) {
      expect(keys.has(key)).toBe(true);
    }
    for (const { key, w, h } of shown) {
      const file = ART2D[key as Art2dKey];
      expect(Math.abs((w / h) / (file.width / file.height) - 1)).toBeLessThan(1e-9);
      // Shown at most at the pixels of the master (the scene is 760 units at 2x): no upscaling.
      expect(w).toBeLessThanOrEqual(file.width);
    }
  });

  it('draws the boards at half size with the LED and the chip word on the painted spots', () => {
    paintAll();
    const svg = scene(model({ step: 'ping' }));
    expect(images(svg).filter((i) => i.key === 'bench-board-green'))
      .toEqual([{ key: 'bench-board-green', w: 128, h: 84 }, { key: 'bench-board-green', w: 128, h: 84 }]);
    expect(svg).toContain('<circle cx="41" cy="-23" r="4" fill="#7dff8a" class="bn-led"/>');
    expect(svg).toContain('class="bn-chiptext">FIPS</text>');
  });

  it('keeps the crate’s words readable and the laptop’s line on its lid', () => {
    paintAll();
    const svg = scene(model({ step: 'antenna' }));
    expect(svg).toContain('class="bn-note">toddler!</text>');
    expect(svg).toContain('class="bn-mini is-ink">spare inside</text>');
    expect(svg).toContain('class="bn-term is-lid">bench</text>');
  });

  it('wears the claim stickers as a 9-slice with 36 px round ends, the off state in CSS', () => {
    for (const claim of Object.keys(CLAIM_ART)) {
      expect(css).toContain(
        `.bn-root.has-claim-${claim} .bn-stk.is-${claim}.is-on {\n  background: none;\n  border-image: var(--bn-claim-${claim}) 0 36 fill / 0 16px stretch;`,
      );
    }
    // 32 px high: the 72 px ends scale by 32 / 72, so 36 px of picture are 16 px wide.
    expect(css).toMatch(/\.bn-stk\.is-on \{\s+display: inline-flex;\s+align-items: center;\s+box-sizing: border-box;\s+height: 32px;/);
    expect((36 * 32) / 72).toBe(16);
    expect(css).toMatch(/\.bn-stk \{\s+padding: 5px 12px;\s+border: 2px solid #1a1e24;\s+border-radius: 14px;\s+background: #fff;/);
  });

  it('shows the circuit-board glyph on the chip and the how-to card', () => {
    expect(BENCH_CHIP_ICON).toBe('bench');
    expect(HOWTO_ICONS.bench).toBe('bench');
    expect(ICON_DATA.bench).toMatchObject({ lib: 'lucide', src: 'circuit-board' });
  });
});
