import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ART2D, art2dUrl, cssUrl, loadArt2d, resetArt2dLoads, withArt2d } from '../src/art2d';

interface Row {
  asset: string;
  order: string;
  path: string;
  width: number;
  height: number;
  alpha: boolean;
}

const MANIFEST = new URL('../../../tools/assets/art2d.json', import.meta.url);
const rows = JSON.parse(readFileSync(MANIFEST, 'utf-8')) as Row[];

/** A stand-in for the DOM Image that loads or fails on demand. */
function fakeImage(outcome: 'load' | 'error') {
  return class {
    decoding = '';
    crossOrigin: string | null = null;
    /** crossOrigin as it was when src was set; a later value does not change the request. */
    crossOriginAtSrc: string | null = null;
    naturalWidth = 0;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_url: string) {
      this.crossOriginAtSrc = this.crossOrigin;
      queueMicrotask(() => {
        if (outcome === 'load') {
          this.naturalWidth = 4;
          this.onload?.();
        } else this.onerror?.();
      });
    }
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetArt2dLoads();
});

describe('2D art', () => {
  it('lists exactly the rows of the pipeline manifest', () => {
    expect(Object.keys(ART2D).sort()).toEqual(rows.map((row) => row.asset).sort());
    for (const row of rows) {
      const file = ART2D[row.asset as keyof typeof ART2D];
      expect(file).toEqual({
        path: row.path,
        width: row.width,
        height: row.height,
        alpha: row.alpha,
      });
    }
    // Tó's portrait is still out for a redo; Zé's sheet is reference only.
    expect(rows.some((row) => /to-portrait|b3-ze/.test(row.order))).toBe(false);
  });

  it('builds URLs below assets/ of the asset base', () => {
    expect(art2dUrl('intro-office-clock', 'https://cdn.example.org/secsim/')).toBe(
      'https://cdn.example.org/secsim/assets/art2d/intro/office-clock.webp',
    );
    expect(art2dUrl('ui-stamp', './')).toBe('./assets/art2d/ui/stamp.webp');
    expect(cssUrl('./a "b".webp')).toBe('url("./a \\"b\\".webp")');
  });

  it('resolves null without image support, so the slot keeps its look', async () => {
    vi.stubGlobal('Image', undefined);
    const apply = vi.fn();
    expect(await loadArt2d('ui-sats-burst', './')).toBeNull();
    expect(await withArt2d('ui-sats-burst', apply, './')).toBe(false);
    expect(apply).not.toHaveBeenCalled();
  });

  it('never applies a picture that fails to load', async () => {
    vi.stubGlobal('Image', fakeImage('error'));
    const apply = vi.fn();
    expect(await withArt2d('lockin-items-fob', apply, './')).toBe(false);
    expect(apply).not.toHaveBeenCalled();
  });

  it('applies a loaded picture once and shares one load per URL', async () => {
    vi.stubGlobal('Image', fakeImage('load'));
    const apply = vi.fn();
    const first = loadArt2d('portraits-builder', './');
    expect(loadArt2d('portraits-builder', './')).toBe(first);
    expect(await withArt2d('portraits-builder', apply, './')).toBe(true);
    expect(apply).toHaveBeenCalledWith('./assets/art2d/portraits/builder.webp', await first);
  });

  it('asks for CORS before src, so a CDN picture never taints a canvas', async () => {
    vi.stubGlobal('Image', fakeImage('load'));
    const image = (await loadArt2d('ui-stamp', 'https://cdn.example.org/secsim/')) as unknown as {
      crossOriginAtSrc: string | null;
    };
    expect(image.crossOriginAtSrc).toBe('anonymous');
  });
});
