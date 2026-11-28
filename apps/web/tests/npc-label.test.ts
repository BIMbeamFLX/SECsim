import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTextSprite } from '../src/npc/label';

const style = { lineHeightM: 0.085, color: '#fff', background: '#222', maxChars: 24 };

function labelEnvironment() {
  const context = {
    measureText: (text: string) => ({ width: text.length * 22 }),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
    save: vi.fn(),
    clip: vi.fn(),
    drawImage: vi.fn(),
    restore: vi.fn(),
  };
  const canvas = { width: 0, height: 0, getContext: () => context };
  const images: Portrait[] = [];
  class Portrait {
    src = '';
    naturalWidth = 200;
    naturalHeight = 160;
    onload: (() => void) | null = null;
    constructor() {
      images.push(this);
    }
  }
  vi.stubGlobal('document', { createElement: () => canvas });
  vi.stubGlobal('Image', Portrait);
  return { context, images };
}

afterEach(() => vi.unstubAllGlobals());

describe('participant name tag', () => {
  it('keeps the name legible while loading and draws a centre crop in the same sprite', () => {
    const { context, images } = labelEnvironment();
    const tag = createTextSprite('Jin', style, '/jin.webp');
    const material = tag.sprite.material;
    const width = tag.sprite.scale.x,
      height = tag.sprite.scale.y;
    expect(images[0].src).toBe('/jin.webp');
    expect(context.drawImage).not.toHaveBeenCalled();
    tag.setText('Jin');
    images[0].onload!();
    expect(context.drawImage).toHaveBeenCalledWith(
      images[0],
      20,
      0,
      160,
      160,
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
    );
    expect(context.fillText).toHaveBeenLastCalledWith(
      'Jin',
      expect.any(Number),
      expect.any(Number),
    );
    expect(tag.sprite.material).toBe(material);
    expect(tag.sprite.scale.x).toBeGreaterThan(width);
    expect(tag.sprite.scale.y).toBe(height);
    tag.dispose();
  });

  it('uses text alone for an unmapped participant and disconnects an outstanding request on exit', () => {
    const { context, images } = labelEnvironment();
    const text = createTextSprite('Farmer', style);
    expect(images).toHaveLength(0);
    text.dispose();
    const late = createTextSprite('Gigi', style, '/gigi.webp');
    late.dispose();
    expect(images[0].onload).toBeNull();
    expect(context.drawImage).not.toHaveBeenCalled();
  });
});
