import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  controlGroups,
  type HintClock,
  hintsVisible,
  HINTS_RESHOW_S,
  keyHints,
  parseHints,
  reshowHints,
  toggleHints,
} from '../src/ui/controls';
import { linkParts } from '../src/ui/credits';
import { creditLine, needleDeg, statsLine } from '../src/ui/hud';
import {
  isMenuTab,
  LEGACY_QUALITY_KEY,
  MENU_TABS,
  type MenuState,
  menuReducer,
  QUALITY_KEY,
  storedQuality,
} from '../src/ui/menu';
import type { WorldData } from '../src/world/format';

describe('prompt hints', () => {
  it('splits a prompt line into key caps and texts', () => {
    expect(parseHints('E: play table tennis with Pablo   T: talk to Gigi')).toEqual([
      { key: 'E', text: 'play table tennis with Pablo' },
      { key: 'T', text: 'talk to Gigi' },
    ]);
    expect(parseHints('Space: serve')).toEqual([{ key: 'Space', text: 'serve' }]);
    expect(parseHints('W / S: throttle, brake')).toEqual([
      { key: 'W / S', text: 'throttle, brake' },
    ]);
  });

  it('leaves a sentence with a colon whole', () => {
    expect(parseHints('Gigi: hop on, the flat is down the hill')).toEqual([
      { key: null, text: 'Gigi: hop on, the flat is down the hill' },
    ]);
    expect(parseHints('Follow the orange beam')).toEqual([
      { key: null, text: 'Follow the orange beam' },
    ]);
    expect(parseHints('')).toEqual([]);
  });
});

describe('key hints', () => {
  it('stays short on screen and complete in the menu', () => {
    expect(keyHints(false).length).toBeLessThanOrEqual(5);
    expect(keyHints(true).length).toBeLessThanOrEqual(5);
    const all = controlGroups().flatMap((group) => group.hints.flatMap((hint) => hint.keys));
    for (const key of ['W', 'Shift', 'E', 'T', 'G', 'L', 'Wheel', 'Esc', 'H', 'C', 'N', 'M', 'V']) {
      expect(all).toContain(key);
    }
  });

  it('fades after its time, comes back on a new way of moving', () => {
    let clock: HintClock = { mode: 'auto', untilMs: 14000 };
    expect(hintsVisible(clock, 1000)).toBe(true);
    expect(hintsVisible(clock, 14000)).toBe(false);
    clock = reshowHints(clock, 20000);
    expect(hintsVisible(clock, 20000 + HINTS_RESHOW_S * 1000 - 1)).toBe(true);
    expect(hintsVisible(clock, 20000 + HINTS_RESHOW_S * 1000)).toBe(false);
    // A later end is never cut short.
    expect(reshowHints({ mode: 'auto', untilMs: 90000 }, 0).untilMs).toBe(90000);
  });

  it('obeys the hints key over the timer', () => {
    const faded: HintClock = { mode: 'auto', untilMs: 0 };
    const pinned = toggleHints(faded, 5000);
    expect(pinned.mode).toBe('pinned');
    expect(hintsVisible(pinned, 1e9)).toBe(true);
    const hidden = toggleHints(pinned, 6000);
    expect(hidden.mode).toBe('hidden');
    expect(hintsVisible(reshowHints(hidden, 7000), 7000)).toBe(false);
    expect(toggleHints({ mode: 'auto', untilMs: 9000 }, 1000).mode).toBe('hidden');
  });
});

describe('compass needle', () => {
  const here = { x: 10, z: 10 };
  const north = { x: 0, z: -1 };

  it('points ahead, right, left and behind relative to the view', () => {
    expect(needleDeg(here, { x: 10, z: -50 }, north)).toBeCloseTo(0);
    expect(needleDeg(here, { x: 60, z: 10 }, north)).toBeCloseTo(90);
    expect(needleDeg(here, { x: -40, z: 10 }, north)).toBeCloseTo(-90);
    expect(Math.abs(needleDeg(here, { x: 10, z: 70 }, north))).toBeCloseTo(180);
    // Looking east, a goal in the north is on the left.
    expect(needleDeg(here, { x: 10, z: -50 }, { x: 1, z: 0 })).toBeCloseTo(-90);
  });

  it('rests when standing on the goal or without a view direction', () => {
    expect(needleDeg(here, here, north)).toBe(0);
    expect(needleDeg(here, { x: 0, z: 0 }, { x: 0, z: 0 })).toBe(0);
  });
});

describe('debug readout', () => {
  it('shows FPS, altitude over the sea and speed', () => {
    expect(statsLine({ fps: 59.6, y: 12, seaLevel: 2, speed: 1.25 })).toBe(
      '60 FPS · 10.0 m · 1.3 m/s',
    );
  });
});

describe('menu', () => {
  const closed: MenuState = { open: false, tab: 'controls' };

  it('keeps Map first with Messages beside it and Credits last', () => {
    expect(MENU_TABS.map((tab) => tab.id)).toEqual([
      'map', 'messages', 'missions', 'controls', 'games', 'settings', 'credits',
    ]);
    expect(MENU_TABS.find((tab) => tab.id === 'messages')?.label).toBe('Messages');
    expect(isMenuTab('messages')).toBe(true);
    expect(isMenuTab('credits')).toBe(true);
    expect(isMenuTab('cheats')).toBe(false);
  });

  it('calls the app of the weeks the Logbook; its id stays', () => {
    expect(MENU_TABS.find((tab) => tab.id === 'missions')?.label).toBe('Logbook');
  });

  it('leaves the map on the phone without a name', () => {
    expect(MENU_TABS.find((tab) => tab.id === 'map')?.label).toBe('Map');
    const hints = controlGroups().flatMap((group) => group.hints.map((hint) => hint.label));
    expect(hints).toContain('Open or close the map in the world');
  });

  it('keeps "wepeace" out of the phone UI: it is the app Mapsky pitches', () => {
    const named = (dir: string): string[] =>
      readdirSync(dir, { recursive: true, encoding: 'utf8' })
        .filter((name) => /\.(ts|css)$/.test(name))
        .filter((name) => /wepeace/i.test(readFileSync(join(dir, name), 'utf8')));
    expect(named('src/ui')).toEqual([]);
    expect(named('src/missions')).toEqual([]);
    expect(named('src/quests')).toEqual([]);
    expect(named('src/talks').length).toBeGreaterThan(0);
  });

  it('takes out the phone on its home screen and closes any app with Esc', () => {
    const open = menuReducer(closed, { type: 'toggle' });
    expect(open).toEqual({ open: true, tab: 'home' });
    const settings = menuReducer(open, { type: 'show', tab: 'settings' });
    const shut = menuReducer(settings, { type: 'toggle' });
    expect(shut).toEqual({ open: false, tab: 'settings' });
    expect(menuReducer(shut, { type: 'toggle' })).toEqual({ open: true, tab: 'home' });
    expect(menuReducer(settings, { type: 'close' }).open).toBe(false);
  });

  it('keeps the credits key: C opens Credits, C again closes', () => {
    const credits = menuReducer(closed, { type: 'credits' });
    expect(credits).toEqual({ open: true, tab: 'credits' });
    expect(menuReducer(credits, { type: 'credits' }).open).toBe(false);
    const fromSettings = menuReducer({ open: true, tab: 'settings' }, { type: 'credits' });
    expect(fromSettings).toEqual({ open: true, tab: 'credits' });
  });

  it('reads the remembered quality tier and ignores junk', () => {
    const read =
      (value: string | null) =>
      (key: string): string | null =>
        key === QUALITY_KEY ? value : null;
    expect(storedQuality(read('high'))).toBe('high');
    expect(storedQuality(read('ultra'))).toBeNull();
    expect(storedQuality(read(null))).toBeNull();
    expect(storedQuality(read('auto'))).toBeNull();
  });

  it('keeps a deliberate tier from before Auto, hands the old default to Auto', () => {
    const read =
      (stored: Record<string, string>) =>
      (key: string): string | null =>
        stored[key] ?? null;
    expect(storedQuality(read({ [LEGACY_QUALITY_KEY]: 'high' }))).toBe('high');
    expect(storedQuality(read({ [LEGACY_QUALITY_KEY]: 'low' }))).toBe('low');
    expect(storedQuality(read({ [LEGACY_QUALITY_KEY]: 'medium' }))).toBeNull();
    // A choice made since wins, Auto included.
    expect(storedQuality(read({ [LEGACY_QUALITY_KEY]: 'high', [QUALITY_KEY]: 'auto' }))).toBeNull();
    expect(storedQuality(read({ [LEGACY_QUALITY_KEY]: 'high', [QUALITY_KEY]: 'low' }))).toBe('low');
  });
});

describe('attribution', () => {
  const data = {
    meta: {
      sources: [
        {
          name: 'OpenStreetMap',
          license: 'ODbL 1.0',
          attribution: '© OpenStreetMap contributors',
          url: 'https://www.openstreetmap.org/copyright',
        },
        {
          name: 'Terrain Tiles',
          license: 'mixed open sources',
          attribution: 'Terrain data courtesy of the USGS. Full list: https://example.org/a.md',
          url: 'https://example.org',
        },
      ],
    },
  } as unknown as WorldData;

  it('keeps every source in the full line, OpenStreetMap first', () => {
    const line = creditLine(data);
    expect(line.startsWith('© OpenStreetMap contributors · ')).toBe(true);
    expect(line).toContain('courtesy of the USGS');
    expect(line).toContain('(mixed open sources)');
  });

  it('turns addresses into links and keeps the text around them', () => {
    const parts = linkParts('Full list: https://example.org/a.md (mixed, see document).');
    expect(parts).toEqual([
      { text: 'Full list: ', url: null },
      { text: 'https://example.org/a.md', url: 'https://example.org/a.md' },
      { text: ' (mixed, see document).', url: null },
    ]);
    expect(linkParts('See https://example.org.')).toEqual([
      { text: 'See ', url: null },
      { text: 'https://example.org', url: 'https://example.org' },
      { text: '.', url: null },
    ]);
    expect(linkParts('no address')).toEqual([{ text: 'no address', url: null }]);
  });
});
