import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { PHONE_ART } from '../src/ui/menu';

const css = readFileSync(new URL('../src/ui/menu.css', import.meta.url), 'utf-8');

describe('SicherPhone pictures from the asset base', () => {
  it('asks for the bezel and the launcher wallpaper', () => {
    expect(art2dUrl(PHONE_ART.frame, '/')).toBe('/assets/art2d/ui/phone-frame.webp');
    expect(art2dUrl(PHONE_ART.wallpaper, '/')).toBe('/assets/art2d/ui/phone-wallpaper.webp');
  });

  it('draws the bezel only on the SicherPhone at phone width, outside the panel', () => {
    const block = css.slice(css.indexOf('@media (width > 560px) and (height >= 600px)'));
    expect(block).toContain(
      '.menu-panel.phone-frame-art[data-phone="sicher"]:not(:has(.exp-visit, .interior-stage))',
    );
    const rule =
      /border-image: var\(--phone-frame\) ([\d. ]+) \/ ([\d.px ]+) \/ ([\d.px ]+) stretch/.exec(
        block,
      );
    expect(rule).not.toBeNull();
    const numbers = (text: string): number[] => text.trim().split(/\s+/).map(parseFloat);
    const [slices, widths, outsets] = [numbers(rule![1]), numbers(rule![2]), numbers(rule![3])];
    // Every slice is drawn at one scale, so the corners and the camera keep their aspect.
    widths.forEach((width, i) => expect(width / slices[i]).toBeCloseTo(0.64, 6));
    // At that scale the 820 px master is the 410 px panel plus both side outsets.
    expect(ART2D['ui-phone-frame'].width * 0.64).toBeCloseTo(410 + 2 * outsets[1], 0);
  });

  it('keeps the CSS case and the ledger paper until the pictures load', () => {
    expect(css).toContain('border: 4px solid #a47b58; border-radius: 30px;');
    expect(css).toMatch(
      /\.menu-panel:has\(\.menu-tabs:not\(\[hidden\]\)\) \.menu-body \{\s+background:\s+linear-gradient\(90deg/,
    );
    expect(css).toMatch(
      /\.menu-panel\.phone-wallpaper-art\[data-phone="sicher"\][^{]*\{[^}]*var\(--phone-wallpaper\) center \/ cover no-repeat/,
    );
  });
});
