import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { art2dUrl } from '../src/art2d';
import {
  CREST_ART,
  CREST_PX,
  crestArt,
  crestUrl,
  LOG_HEADER_ART,
  LOG_HEADER_PX,
  logHeaderUrl,
  setCrest,
  setLogHeader,
  STAMP_ART,
} from '../src/quests/logbook-art';
import { ART2D } from '../src/art2d';
import { CHEAT_ICON } from '../src/ui/iconSlots';

const css = readFileSync(new URL('../src/missions/missions.css', import.meta.url), 'utf-8');

afterEach(() => {
  for (const week of Object.keys(CREST_ART)) setCrest(Number(week), null);
  setLogHeader(null);
});

const view = readFileSync(new URL('../src/quests/logbook-view.ts', import.meta.url), 'utf-8');
const cheats = readFileSync(new URL('../src/quests/cheats-view.ts', import.meta.url), 'utf-8');

describe('logbook header and parrot (batch 3)', () => {
  it('shows the header strip at half its pixels with the title as text', () => {
    expect(art2dUrl(LOG_HEADER_ART, '/')).toBe('/assets/art2d/ui/log-header.webp');
    const file = ART2D[LOG_HEADER_ART];
    expect([file.width / 2, file.height / 2]).toEqual([LOG_HEADER_PX.width, LOG_HEADER_PX.height]);
    expect(css).toContain('.logbook-title.has-art { position: relative; max-width: 358px; }');
    expect(css).toMatch(/\.logbook-header \{[^}]*width: 100%; height: auto; aspect-ratio: 716 \/ 200;/);
    // The plain title stays until the strip has loaded; it stays the first child either way.
    expect(logHeaderUrl()).toBeNull();
    setLogHeader('/h.webp');
    expect(logHeaderUrl()).toBe('/h.webp');
    expect(view).toContain("title.replaceChildren(image, el('span', 'logbook-title-text', LOGBOOK.title));");
  });

  it('marks a cheated week and the Cheats section with the parrot icon, not an emoji', () => {
    expect(CHEAT_ICON).toBe('parrot');
    expect(view).toContain('node.append(icon(CHEAT_ICON');
    expect(cheats).toContain('summary.append(icon(CHEAT_ICON');
    expect(view + cheats).not.toMatch(/\u{1F99C}/u);
  });
});

describe('logbook pictures from the asset base', () => {
  it('asks for one crest per week and the stamp frame', () => {
    for (let week = 1; week <= 6; week++) {
      expect(art2dUrl(crestArt(week)!, '/')).toBe(`/assets/art2d/ui/crests/w${week}.webp`);
    }
    expect(crestArt(0)).toBeNull();
    expect(crestArt(7)).toBeNull();
    expect(art2dUrl(STAMP_ART, '/')).toBe('/assets/art2d/ui/stamp.webp');
  });

  it('shows a crest large enough to tell its motif apart', () => {
    expect(CREST_PX).toBeGreaterThanOrEqual(32);
    const rule = /\.logbook-crest \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain(`width: ${CREST_PX}px;`);
    expect(rule).toContain(`height: ${CREST_PX}px;`);
  });

  it('gives week 6 only the blank sealed crest', () => {
    expect(Object.values(CREST_ART).filter((key) => key === 'ui-crests-w6')).toHaveLength(1);
    expect(crestArt(6)).toBe('ui-crests-w6');
  });

  it('draws no crest until its picture has loaded', () => {
    expect(crestUrl(2)).toBeNull();
    setCrest(2, '/w2.webp');
    expect(crestUrl(2)).toBe('/w2.webp');
    expect(crestUrl(3)).toBeNull();
  });

  it('masks the stamp frame at its own aspect and keeps the CSS box until then', () => {
    expect(css).toMatch(/\.logbook-stamp \{\s+padding: \.05rem \.45rem;\s+border: 1\.5px solid/);
    const art = css.slice(css.indexOf('.logbook-stamp-art .logbook-stamp {'));
    expect(art).toContain('aspect-ratio: 640 / 200;');
    expect(art).toContain('mask: var(--logbook-stamp-art) center / 100% 100% no-repeat;');
    expect(art).toContain('background-color: currentcolor;');
  });
});
