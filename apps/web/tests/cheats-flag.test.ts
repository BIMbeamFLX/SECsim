/**
 * The Cheats gate (src/buildFlags.ts, compliance F14): Settings > Cheats only in a dev build or
 * with VITE_CHEATS=1, so a beta build never opens later weeks or week 6 early.
 */
import { describe, expect, it } from 'vitest';
import { cheatsEnabled } from '../src/buildFlags';
import { cheatsSection } from '../src/quests/cheats-view';
import { EMPTY_LOG } from '../src/quests/log';
import { logbookModel } from '../src/quests/logbook';
import { LOGBOOK } from '../src/quests/logbook.data';
import { migrate } from '../src/quests/migrate';
import { QUESTS } from '../src/quests/quests.data';

/** A quest store and a phone host that fail the test if the section ever reaches them. */
const store = {
  state: EMPTY_LOG,
  cheatFinishQuest: () => {
    throw new Error('no cheat may run');
  },
  cheatJumpToWeek: () => {
    throw new Error('no cheat may run');
  },
};
const host = {
  play: () => undefined,
  visit: () => undefined,
  cards: () => undefined,
};

describe('the cheats build flag', () => {
  it('opens in a dev build', () => {
    expect(cheatsEnabled({ DEV: true })).toBe(true);
    expect(cheatsEnabled({ DEV: true, VITE_CHEATS: '0' })).toBe(true);
  });

  it('opens in a production build only with VITE_CHEATS=1', () => {
    expect(cheatsEnabled({ DEV: false, VITE_CHEATS: '1' })).toBe(true);
    for (const value of [undefined, '', '0', 'true', 'yes']) {
      expect(cheatsEnabled({ DEV: false, VITE_CHEATS: value }), String(value)).toBe(false);
    }
    expect(cheatsEnabled({})).toBe(false);
  });

  it('draws no Cheats section when the build has none', () => {
    expect(cheatsSection(store, host, false)).toBeNull();
  });

  it('points the logbook at Settings > Cheats only when the build has them', () => {
    // Friday of week 1 in a world without the annex: the Demo Day row carries the note.
    const friday = migrate('free-time', 1);
    if (!friday) throw new Error('no log for free-time');
    const off = logbookModel(friday, false, QUESTS, false).chain[0].note;
    const on = logbookModel(friday, false, QUESTS, true).chain[0].note;
    expect(off).toBe(LOGBOOK.noVenueNoCheats);
    expect(off).not.toMatch(/cheat/i);
    expect(on).toBe(LOGBOOK.noVenue);
  });

  it('reads the env of the running build by default (tests run as a dev build)', () => {
    const env = import.meta.env;
    expect(cheatsEnabled()).toBe(env.DEV === true || env.VITE_CHEATS === '1');
  });
});
