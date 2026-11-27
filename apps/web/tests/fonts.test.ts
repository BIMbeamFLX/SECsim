import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fontFaceCss, UI_FONT_STACK, UI_FONTS, UNICODE_RANGE, within } from '../src/fonts';
import { creditSections, parseCredits } from '../src/ui/credits';

const WEB = join(import.meta.dirname, '..');
const REPO = join(WEB, '..', '..');

interface FontEntry {
  family: string;
  axes: Record<string, [number, number]>;
  outputs: { path: string }[];
}

const manifest = JSON.parse(
  readFileSync(join(REPO, 'tools/assets/fonts.json'), 'utf8'),
) as FontEntry[];

describe('UI fonts', () => {
  it('loads exactly the files the pipeline builds, with its axis ranges', () => {
    expect(UI_FONTS.map((face) => face.family)).toEqual(manifest.map((entry) => entry.family));
    for (const face of UI_FONTS) {
      const entry = manifest.find((item) => item.family === face.family);
      expect(entry).toBeDefined();
      if (!entry) continue;
      const woff2 = entry.outputs.find((out) => out.path.endsWith('.woff2'));
      expect(`apps/web/public/${face.file}`).toBe(woff2?.path);
      const wght = (entry.axes as Record<string, number[] | undefined>).wght;
      // A static face (Chakra Petch Bold) ships one weight.
      expect(face.weight).toBe(wght ? `${wght[0]} ${wght[1]}` : '700');
      const wdth = (entry.axes as Record<string, number[] | undefined>).wdth;
      expect(face.stretch).toBe(wdth ? `${wdth[0]}% ${wdth[1]}%` : '100%');
    }
  });

  it('writes swap faces below the asset base, with the Latin range', () => {
    const css = fontFaceCss('https://cdn.example/secsim');
    expect(css).toContain("url('https://cdn.example/secsim/assets/fonts/inter-latin.woff2')");
    expect(css).toContain("url('https://cdn.example/secsim/assets/fonts/chakrapetch-latin.woff2')");
    expect(css.match(/font-display:swap/g)).toHaveLength(2);
    expect(css).toContain(`unicode-range:${UNICODE_RANGE}`);
    expect(css).toContain('font-weight:700;font-stretch:100%');
  });

  it('covers umlauts, the times sign and the middle dot', () => {
    expect(UNICODE_RANGE).toContain('U+00A0-017F');
    for (const char of 'äöüß×·') {
      const code = char.codePointAt(0) ?? 0;
      expect(code >= 0xa0 && code <= 0x17f).toBe(true);
    }
  });

  it('keeps the system font as fallback in every stack', () => {
    const style = readFileSync(join(WEB, 'src/style.css'), 'utf8');
    expect(style).toMatch(/--ui-font: 'Inter', system-ui/);
    expect(style).toMatch(/--ui-font-display: 'Chakra Petch',[^;]*sans-serif;/);
    expect(UI_FONT_STACK.startsWith('Inter, system-ui')).toBe(true);
  });

  it('no overlay names the comic fonts or Trebuchet outside the intro office', () => {
    for (const file of [
      'src/style.css',
      'src/lockin/lockin.css',
      'src/ui/menu.css',
      'src/ui/howto.css',
      'src/mesh/mesh.css',
    ]) {
      const css = readFileSync(join(WEB, file), 'utf8');
      expect(css, file).not.toMatch(/Bangers|Comic Neue|Trebuchet/);
    }
  });

  it('stops waiting after the given time', async () => {
    const never = new Promise<void>(() => undefined);
    const start = Date.now();
    await within(never, 20);
    expect(Date.now() - start).toBeGreaterThanOrEqual(15);
  });

  it('shows the fonts under their own heading on the credits page', () => {
    const credits = parseCredits(
      JSON.parse(readFileSync(join(WEB, 'public/credits.json'), 'utf8')) as unknown,
    );
    expect(credits).not.toBeNull();
    if (!credits) return;
    const section = creditSections(credits).find((entry) => entry.heading === 'Fonts');
    expect(section?.lines.map((line) => line.title)).toEqual(['Inter 4.001', 'Chakra Petch 1.000 Bold']);
    expect(section?.lines.every((line) => line.license === 'SIL OFL 1.1')).toBe(true);
    expect(section?.lines.every((line) => line.titleUrl && line.licenseUrl)).toBe(true);
  });

  it('ships the licence texts', () => {
    const text = readFileSync(join(WEB, 'public/licenses/fonts.txt'), 'utf8');
    expect(text).toContain('Inter Project Authors');
    expect(text).toContain('Chakra Petch Project Authors');
    expect(text).toContain('SIL OPEN FONT LICENSE Version 1.1');
  });
});
