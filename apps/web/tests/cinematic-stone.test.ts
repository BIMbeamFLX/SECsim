import { describe, expect, it } from 'vitest';
import { STONE_TEXT, stoneSvg } from '../src/cinematic/art/stone';
import { SEAL_BANK_READ_S } from '../src/cinematic/minigames/seal';
import { LINES } from '../src/cinematic/script/lines';
import { readS } from '../src/cinematic/script/reading';
import { lineText } from '../src/cinematic/script/text';
import { INTRO_SHOTS } from '../src/cinematic/shots';

describe('the seal stone (Felix, 2026-11-26)', () => {
  it('carries both engravings, blank or sealed', () => {
    expect(STONE_TEXT).toEqual({ number: '600 000 000 000', url: 'www.600.wtf' });
    for (const svg of [stoneSvg(null, 0), stoneSvg('secsim:intro:player:1:2')]) {
      expect(svg).toContain('>600 000 000 000<');
      expect(svg).toContain('>www.600.wtf<');
    }
  });

  it('keeps the stamp face blank until the roll, then shows the seed as a purple seal', () => {
    expect(stoneSvg(null, 0)).not.toContain('stone-glyph');
    const sealed = stoneSvg('secsim:intro:player:1:2', 0.5);
    expect(sealed).toContain('stone-glyph');
    expect(sealed).toContain('opacity="0.5"');
    expect(sealed).toContain('#7a3ee0');
    expect(stoneSvg('a')).toBe(stoneSvg('a'));
    expect(stoneSvg('a')).not.toBe(stoneSvg('b'));
  });

  it('turns every ring wording into stone wording', () => {
    for (const entry of LINES) expect(entry.text, entry.key).not.toMatch(/\bring\b|signet/i);
    // The label shows the stone; "secret key" is explained in week 1 (Felix 2026-11-26).
    expect(lineText('cabin.s14a.stone')).toBe('STONE: keep it. Never lend it.');
    expect(lineText('mg4.bank')).toMatch(/^Lend us your stone\?/);
    const keys = INTRO_SHOTS.flatMap((shot) => [
      ...(shot.text ?? []).map((cue) =>
        typeof cue === 'string' ? cue : 'key' in cue ? cue.key : '',
      ),
      ...(shot.panels ?? []).map((panel) => panel.id),
    ]);
    expect(keys).toContain('cabin.s14a.stone');
    expect(keys).toContain('stone');
    expect(keys).not.toContain('cabin.s14a.ring');
    expect(keys).not.toContain('ring');
  });

  it('keeps the timing: the bank napkin still reads within its window', () => {
    expect(readS(lineText('mg4.bank'))).toBeLessThanOrEqual(SEAL_BANK_READ_S);
  });
});
