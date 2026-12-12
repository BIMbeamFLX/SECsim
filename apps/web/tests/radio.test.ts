/**
 * WEB5 FM (src/audio/radio.ts) with a fake theme player and a tiny fake DOM: the theme opens
 * every ride and comes back after every fourth pick, an off-air moment with a DJ line names the
 * next track, the station deck streams it, the week and the night pick the playlist, U skips,
 * V switches, the menu keeps the theme, and the DJ lines follow the house rules.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createRadio,
  djLine,
  fillDjLine,
  MUSIC_OFF,
  NO_SIGNAL,
  type Radio,
  type RadioFrame,
  type RadioOptions,
  radioNight,
  radioWeek,
} from '../src/audio/radio';
import { DJ_LINES, type DjLine, RADIO, ROTATION } from '../src/audio/radio.data';
import { playlist } from '../src/audio/rotation';
import { SOUNDTRACK, type SoundtrackTrack } from '../src/audio/soundtrack.data';
import type { Claim, ThemePlayer } from '../src/audio/theme';
import { MUSIC_KEYS, MUSIC_LEVELS, THEME } from '../src/audio/theme.data';
import { readS } from '../src/cinematic/script/reading';
import { NPCS } from '../src/npc/data';
import { FLX, FLX_NAME } from '../src/npc/flx.data';

vi.mock('../src/ui/icons', () => ({ icon: () => document.createElement('i') }));
vi.mock('../src/ui/slots', () => ({ hudSlot: (container: unknown) => container }));
vi.mock('../src/ui/keycaps', () => ({
  keyCaps: (keys: readonly string[]) =>
    keys.map((key) => {
      const cap = document.createElement('kbd');
      cap.textContent = key;
      return cap;
    }),
}));

/** Just enough of an element for the station chip. */
class FakeElement {
  className = '';
  hidden = false;
  href = '';
  target = '';
  rel = '';
  removed = false;
  children: (FakeElement | string)[] = [];
  attributes: Record<string, string> = {};
  private own = '';
  constructor(readonly tag: string) {}
  get textContent(): string {
    const inner = this.children.map((item) => (typeof item === 'string' ? item : item.textContent));
    return this.own + inner.join('');
  }
  set textContent(value: string) {
    this.children = [];
    this.own = value;
  }
  append(...items: (FakeElement | string)[]): void {
    this.children.push(...items);
  }
  replaceChildren(...items: (FakeElement | string)[]): void {
    this.own = '';
    this.children = [...items];
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  remove(): void {
    this.removed = true;
  }
}

const listeners = new Map<string, Set<(event: unknown) => void>>();

function press(code: string): void {
  for (const listener of [...(listeners.get('keydown') ?? [])]) {
    listener({ code, repeat: false, ctrlKey: false, metaKey: false });
  }
}

beforeEach(() => {
  listeners.clear();
  vi.stubGlobal('document', { createElement: (tag: string) => new FakeElement(tag) });
  vi.stubGlobal('window', {
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(listener);
    },
    removeEventListener: (type: string, listener: (event: unknown) => void) => {
      listeners.get(type)?.delete(listener);
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function memory(values: Record<string, string> = {}): {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  values: Record<string, string>;
} {
  return {
    values,
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
  };
}

/** A theme player that only records what the radio asks of it. */
function fakeTheme() {
  const claims: Record<string, Claim | null> = {};
  const ended = new Set<() => void>();
  const state = {
    themeEnded: false,
    themeFailed: false,
    /** Music on in the settings (theme.ts audible); false is Music off. */
    audible: true,
    restarts: 0,
    seeks: [] as number[],
    station: {
      track: null as SoundtrackTrack | null,
      ended: false,
      failed: false,
      plays: [] as string[],
      seeks: [] as number[],
    },
  };
  const player = {
    get ended(): boolean {
      return state.themeEnded;
    },
    get failed(): boolean {
      return state.themeFailed;
    },
    get audible(): boolean {
      return state.audible;
    },
    station: {
      get track(): SoundtrackTrack | null {
        return state.station.track;
      },
      get ended(): boolean {
        return state.station.ended;
      },
      get failed(): boolean {
        return state.station.failed;
      },
      play(track: SoundtrackTrack): void {
        Object.assign(state.station, { track, ended: false, failed: false });
        state.station.plays.push(track.id);
      },
      positionS: () => 0,
      seek(seconds: number): void {
        state.station.seeks.push(seconds);
      },
    },
    claim(owner: string, claim: Claim | null): void {
      claims[owner] = claim;
    },
    restart(): void {
      state.restarts += 1;
      state.themeEnded = false;
    },
    onEnded(listener: () => void): () => void {
      ended.add(listener);
      return () => ended.delete(listener);
    },
    seek(seconds: number): void {
      state.seeks.push(seconds);
    },
    setSpeech(): void {},
    setScene(): void {},
    update(): void {},
    unlock(): void {},
  };
  return {
    player: player as unknown as ThemePlayer,
    claims,
    state,
    endTheme(): void {
      state.themeEnded = true;
      for (const listener of ended) listener();
    },
  };
}

const FOOT: RadioFrame = {
  riding: false,
  menuOpen: false,
  cinematic: false,
  speech: false,
  scene: false,
  week: 1,
  night: false,
};
const RIDE: RadioFrame = { ...FOOT, riding: true };
/** Week 6 by day: every on-air track may play, so the bag's own order shows. */
const W6: RadioFrame = { ...RIDE, week: 6 };
const W1_DAY = new Set(playlist(SOUNDTRACK, { week: 1, night: false }));
const W1_NIGHT = new Set(playlist(SOUNDTRACK, { week: 1, night: true }));

/** A radio on the scooter right after a fresh mount (no quiet after a cinematic). */
function mounted(storage = memory(), options: RadioOptions = {}, ride: RadioFrame = RIDE) {
  const theme = fakeTheme();
  const container = new FakeElement('div');
  const radio = createRadio(container as unknown as HTMLElement, theme.player, storage, {
    seed: 7,
    ...options,
  });
  radio.update(0.1, { ...ride, riding: false });
  radio.update(0.1, ride);
  const [chip] = container.children as FakeElement[];
  const [, , link, hint] = chip.children as FakeElement[];
  return { radio, theme, chip, link, hint, storage };
}

/** Step the radio for seconds of frames. */
function run(radio: Radio, seconds: number, frame: RadioFrame = RIDE): void {
  for (let t = 0; t < seconds; t += 0.1) radio.update(0.1, frame);
}

/** A pattern for text as a whole word: a held "EP" must not match inside an ordinary word. */
function wholeWord(text: string): RegExp {
  return new RegExp(`(?<!\\w)${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`);
}

/** Through the off-air moment to the next track. */
function throughOffAir(radio: Radio, frame: RadioFrame = RIDE): void {
  run(radio, RADIO.offAirS + 0.3, frame);
}

/** Let the track on the station deck end, then ride through the off air; the DJ's chip. */
function nextTrack(radio: Radio, theme: ReturnType<typeof fakeTheme>, frame = RIDE): string {
  theme.state.station.ended = true;
  radio.update(0.1, frame);
  const chip = radio.chip().text;
  throughOffAir(radio, frame);
  return chip;
}

describe('WEB5 FM', () => {
  it('opens with the theme on the theme deck, with title, artist, link and the next key', () => {
    const { radio, theme, chip, link, hint } = mounted();
    expect(theme.claims.radio).toEqual({
      level: MUSIC_LEVELS.radio,
      fadeS: expect.any(Number) as number,
      deck: 'theme',
    });
    expect(radio.track).toBe(THEME.id);
    expect(radio.chip().shown).toBe(true);
    expect(radio.chip().text).toContain(`${RADIO.station} ${THEME.title} · ${THEME.artist}`);
    expect(link.href).toBe(THEME.pageUrl);
    expect(chip.attributes.role).toBe('status');
    expect(hint.hidden).toBe(false);
    expect(hint.textContent).toBe(`${RADIO.nextKeyLabel} next track`);
    expect(theme.state.station.plays).toEqual([]);
  });

  it('goes off air after the theme, names the next track, then streams it', () => {
    const { radio, theme, link, hint } = mounted();
    theme.endTheme();
    radio.update(0.1, RIDE);
    const state = radio.debug.state();
    expect(radio.offAir).toBe(true);
    expect(theme.claims.radio).toBeNull();
    const next = SOUNDTRACK.find((track) => track.id === state.next);
    if (!next) throw new Error('no next track');
    expect(next.id).not.toBe(THEME.id);
    expect(radio.chip().text).toContain(`${RADIO.station} · off air`);
    expect(radio.chip().text).toContain(`${next.title} by Zazawowow`);
    // The line names the next track; the link stays with the one that just played.
    expect(link.href).toBe(THEME.pageUrl);
    expect(link.textContent).toBe(`Support ${THEME.title} on Wavlake`);
    expect(hint.hidden).toBe(true);
    throughOffAir(radio);
    expect(theme.state.station.plays).toEqual([next.id]);
    expect(theme.claims.radio?.deck).toBe('station');
    expect(radio.chip().text).toContain(`${next.title} · Zazawowow`);
    expect(link.href).toBe(next.pageUrl);
    expect(link.textContent).toBe(THEME.supportLabel);
    expect(radio.debug.state()).toMatchObject({ track: next.id, deck: 'station', started: 1 });
  });

  it('plays the week 1 day tracks, the theme back after every fourth, never one twice in a row', () => {
    const { radio, theme } = mounted();
    theme.endTheme();
    radio.update(0.1, RIDE);
    throughOffAir(radio);
    const chips: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      chips.push(nextTrack(radio, theme));
      expect(radio.offAir).toBe(false);
    }
    const plays = theme.state.station.plays;
    for (const id of plays) expect(W1_DAY.has(id), id).toBe(true);
    for (let i = 1; i < plays.length; i += 1) expect(plays[i]).not.toBe(plays[i - 1]);
    // The theme opened the ride on the theme deck; it comes back as the fifth play after it.
    const themes = plays.flatMap((id, i) => (id === THEME.id ? [i] : []));
    expect(themes[0]).toBe(ROTATION.themeAfter);
    for (let i = 1; i < themes.length; i += 1) {
      expect(themes[i] - themes[i - 1]).toBe(ROTATION.themeAfter + 1);
    }
    // The off air before the theme names it with the theme's own DJ line.
    const line = DJ_LINES.find((item) => item.track === THEME.id);
    if (!line) throw new Error('no theme line');
    const said = fillDjLine(line.text, SOUNDTRACK[0]);
    for (const at of themes) expect(chips[at - 1]).toContain(`${line.by}: ${said}`);
    // The ten day tracks of week 1 besides the theme, each once before any repeats.
    const picks = plays.filter((id) => id !== THEME.id);
    expect(new Set(picks.slice(0, W1_DAY.size - 1)).size).toBe(W1_DAY.size - 1);
    expect(radio.debug.state()).toMatchObject({ week: 1, night: false });
    expect(radio.debug.state().playlist).toEqual([...W1_DAY]);
  });

  it('opens every ride with the theme: later rides as a new play on the station deck', () => {
    const { radio, theme, chip } = mounted();
    theme.endTheme();
    radio.update(0.1, RIDE);
    throughOffAir(radio);
    const [first] = theme.state.station.plays;
    expect(first).not.toBe(THEME.id);
    // Off and on again: the second ride opens with the theme, from the top.
    radio.update(0.1, FOOT);
    radio.update(0.1, RIDE);
    expect(radio.track).toBe(THEME.id);
    expect(theme.state.station.plays).toEqual([first, THEME.id]);
    expect(theme.claims.radio).toMatchObject({ deck: 'station' });
    expect(radio.chip().text).toContain(`${THEME.title} · ${THEME.artist}`);
    expect(chip.hidden).toBe(false);
    // Off and on during the theme: it goes on, no second play.
    radio.update(0.1, FOOT);
    radio.update(0.1, RIDE);
    expect(theme.state.station.plays).toEqual([first, THEME.id]);
    // After the theme the rotation goes on; a ride right after it does not repeat it.
    theme.state.station.ended = true;
    radio.update(0.1, RIDE);
    expect(radio.offAir).toBe(true);
    const named = radio.debug.state().next;
    radio.update(0.1, FOOT);
    radio.update(0.1, RIDE);
    expect(radio.offAir).toBe(true);
    throughOffAir(radio);
    expect(theme.state.station.plays).toEqual([first, THEME.id, named]);
    expect(radio.debug.state().played).toEqual([THEME.id, first, THEME.id, named]);
  });

  it('puts the track the DJ named back when a new ride opens with the theme', () => {
    const { radio, theme } = mounted(memory(), {}, W6);
    press(RADIO.nextKey);
    theme.state.station.ended = true;
    radio.update(0.1, W6);
    const { next: named, rotation } = radio.debug.state();
    expect(named).toBe(rotation.bag[rotation.next - 1]);
    radio.update(0.1, { ...W6, riding: false });
    radio.update(0.1, W6);
    expect(radio.offAir).toBe(false);
    expect(radio.track).toBe(THEME.id);
    expect(radio.debug.state().rotation.bag.at(-1)).toBe(named);
  });

  it('plays only the night tracks of the week at night', () => {
    const NIGHT: RadioFrame = { ...RIDE, night: true };
    const { radio, theme } = mounted(memory(), {}, NIGHT);
    theme.endTheme();
    radio.update(0.1, NIGHT);
    throughOffAir(radio, NIGHT);
    for (let i = 0; i < 20; i += 1) nextTrack(radio, theme, NIGHT);
    const plays = theme.state.station.plays;
    for (const id of plays) expect(W1_NIGHT.has(id), id).toBe(true);
    expect(new Set(plays)).toEqual(W1_NIGHT);
    // Morning: the day set again.
    for (let i = 0; i < 10; i += 1) nextTrack(radio, theme);
    for (const id of plays.slice(-9)) expect(W1_DAY.has(id), id).toBe(true);
  });

  it('reads the week from the weeks done and the night from the lamps', () => {
    expect([0, 1, 4, 5, 6, 9].map(radioWeek)).toEqual([1, 2, 5, 6, 6, 6]);
    expect(radioWeek(Number.NaN)).toBe(1);
    // lampsOn: half the lamps burn at daylight 0.33 (sky/lighting.ts).
    expect([1, 0.6, 0.34, 0.33, 0.1, 0].map(radioNight)).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
  });

  it('skips at once with U and switches off and on with V, only while riding', () => {
    const { radio, theme, storage } = mounted();
    press(RADIO.nextKey);
    expect(theme.state.station.plays).toHaveLength(1);
    expect(radio.offAir).toBe(false);
    radio.update(0.1, RIDE);
    expect(theme.claims.radio?.deck).toBe('station');
    const [first] = theme.state.station.plays;
    expect(radio.chip().text).toContain(SOUNDTRACK.find((t) => t.id === first)?.title);
    press(RADIO.key);
    radio.update(0.1, RIDE);
    expect(radio.on).toBe(false);
    expect(theme.claims.radio).toBeNull();
    expect(radio.chip().text).toContain('Radio off');
    expect(storage.values[MUSIC_KEYS.radio]).toBe('0');
    press(RADIO.nextKey);
    expect(theme.state.station.plays).toHaveLength(1);
    press(RADIO.key);
    radio.update(0.1, RIDE);
    expect(theme.claims.radio?.deck).toBe('station');
    radio.update(0.1, FOOT);
    press(RADIO.nextKey);
    expect(theme.state.station.plays).toHaveLength(1);
    radio.update(0.1, { ...RIDE, menuOpen: true });
    press(RADIO.nextKey);
    expect(theme.state.station.plays).toHaveLength(1);
  });

  it('keeps the theme for the pause menu while a soundtrack track waits', () => {
    const { radio, theme } = mounted();
    press(RADIO.nextKey);
    theme.state.themeEnded = true;
    radio.update(0.1, { ...RIDE, menuOpen: true });
    expect(theme.claims.menu).toMatchObject({ level: MUSIC_LEVELS.menu, deck: 'theme' });
    expect(theme.state.restarts).toBe(1);
    radio.update(0.1, RIDE);
    expect(theme.claims.menu).toBeNull();
    expect(theme.claims.radio?.deck).toBe('station');
    expect(theme.state.station.plays).toHaveLength(1);
  });

  it('moves on when the opener ended under the menu, without playing the theme twice', () => {
    const { radio, theme } = mounted();
    radio.update(0.1, { ...RIDE, menuOpen: true });
    theme.endTheme();
    radio.update(0.1, { ...RIDE, menuOpen: true });
    expect(theme.state.restarts).toBe(1);
    radio.update(0.1, RIDE);
    expect(radio.offAir).toBe(true);
    throughOffAir(radio);
    expect(theme.state.station.plays).toHaveLength(1);
    expect(theme.state.station.plays[0]).not.toBe(THEME.id);
  });

  it('moves on at once when the theme already ended before the radio existed', () => {
    const theme = fakeTheme();
    theme.state.themeEnded = true;
    const container = new FakeElement('div');
    const radio = createRadio(container as unknown as HTMLElement, theme.player, memory(), {
      seed: 3,
    });
    radio.update(0.1, FOOT);
    radio.update(0.1, RIDE);
    expect(radio.offAir).toBe(true);
    expect(theme.state.restarts).toBe(0);
    throughOffAir(radio);
    expect(theme.state.station.plays).toHaveLength(1);
  });

  it('waits off air on foot, chip hidden, and loads nothing until the radio plays', () => {
    const { radio, theme } = mounted();
    theme.endTheme();
    radio.update(0.1, RIDE);
    expect(radio.chip().shown).toBe(true);
    radio.update(0.1, FOOT);
    expect(radio.chip().shown).toBe(false);
    run(radio, RADIO.offAirS * 3, FOOT);
    expect(theme.state.station.plays).toEqual([]);
    radio.update(0.1, RIDE);
    expect(radio.chip()).toMatchObject({ shown: true, text: expect.stringContaining('off air') });
    throughOffAir(radio);
    expect(theme.state.station.plays).toHaveLength(1);
  });

  it('holds still while the music is off: nothing starts or moves on, the chip says so', () => {
    const { radio, theme } = mounted();
    theme.endTheme();
    radio.update(0.1, RIDE);
    throughOffAir(radio);
    const plays = [...theme.state.station.plays];
    expect(plays).toHaveLength(1);
    // Music off, then a new ride: its opener is due, but nothing starts and no track is named.
    theme.state.audible = false;
    radio.update(0.1, FOOT);
    radio.update(0.1, RIDE);
    expect(radio.chip().text).toContain(MUSIC_OFF);
    expect(radio.chip().text).not.toContain(THEME.title);
    run(radio, RADIO.offAirS * 3);
    expect(theme.state.station.plays).toEqual(plays);
    // U draws no track; V off and on again says the music is off; the bag stays where it was.
    const bag = radio.debug.state().rotation;
    expect(radio.next()).toBeNull();
    press(RADIO.nextKey);
    press(RADIO.key);
    press(RADIO.key);
    expect(radio.on).toBe(true);
    expect(radio.chip().text).toContain(MUSIC_OFF);
    expect(theme.state.station.plays).toEqual(plays);
    expect(radio.debug.state().rotation).toEqual(bag);
    // Music on: the ride's opener starts at once.
    theme.state.audible = true;
    radio.update(0.1, RIDE);
    expect(theme.state.station.plays).toEqual([...plays, THEME.id]);
    expect(radio.chip().text).toContain(`${THEME.title} · ${THEME.artist}`);
  });

  it('names the track on air when the music comes on in the menu, once the menu closes', () => {
    const theme = fakeTheme();
    theme.state.audible = false;
    const container = new FakeElement('div');
    const radio = createRadio(container as unknown as HTMLElement, theme.player, memory(), {
      seed: 7,
    });
    radio.update(0.1, FOOT);
    radio.update(0.1, RIDE);
    expect(radio.chip().text).toContain(MUSIC_OFF);
    // The first ride's opener is the theme deck's theme: on in the menu, named after it.
    theme.state.audible = true;
    radio.update(0.1, { ...RIDE, menuOpen: true });
    expect(radio.chip().text).not.toContain(`${THEME.title} · ${THEME.artist}`);
    radio.update(0.1, RIDE);
    expect(radio.track).toBe(THEME.id);
    expect(radio.chip()).toMatchObject({
      shown: true,
      text: expect.stringContaining(`${THEME.title} · ${THEME.artist}`),
    });
    // Off again in the menu: the chip says so once the ride is back.
    theme.state.audible = false;
    run(radio, RADIO.chipS + 1, { ...RIDE, menuOpen: true });
    radio.update(0.1, RIDE);
    expect(radio.chip()).toMatchObject({ shown: true, text: expect.stringContaining(MUSIC_OFF) });
    expect(theme.state.station.plays).toEqual([]);
  });

  it('skips a dead track at once, gives up after three in a row until the next ride', () => {
    const { radio, theme } = mounted();
    press(RADIO.nextKey);
    for (let i = 0; i < RADIO.maxFailures - 1; i += 1) {
      theme.state.station.failed = true;
      radio.update(0.1, RIDE);
      // No off air and no DJ line: the next track starts in the same frame.
      expect(radio.offAir).toBe(false);
      expect(radio.chip().text).not.toContain('off air');
      expect(theme.state.station.plays).toHaveLength(i + 2);
    }
    theme.state.station.failed = true;
    radio.update(0.1, RIDE);
    run(radio, RADIO.offAirS);
    expect(theme.state.station.plays).toHaveLength(RADIO.maxFailures);
    expect(radio.chip().text).toContain(NO_SIGNAL);
    expect(theme.claims.radio).toBeNull();
    radio.update(0.1, FOOT);
    radio.update(0.1, RIDE);
    expect(theme.state.station.plays).toHaveLength(RADIO.maxFailures + 1);
  });

  it('puts a track that cannot play back into the bag, so failures do not use it up', () => {
    const storage = memory();
    const { radio, theme } = mounted(storage, {}, W6);
    press(RADIO.nextKey);
    const { bag, next } = radio.debug.state().rotation;
    expect(theme.state.station.plays).toEqual([bag[next - 1]]);
    theme.state.station.failed = true;
    radio.update(0.1, W6);
    // The track after the dead one plays; the dead one waits at the end of the bag.
    expect(theme.state.station.plays).toEqual([bag[next - 1], bag[next]]);
    const back = [...bag.slice(0, next - 1), ...bag.slice(next), bag[next - 1]];
    expect(radio.debug.state().rotation).toMatchObject({ bag: back, next });
    expect(JSON.parse(storage.values[MUSIC_KEYS.rotation])).toEqual(radio.debug.state().rotation);
  });

  it('remembers the rotation: the next session opens with the theme and goes on in the bag', () => {
    const storage = memory();
    const first = mounted(storage, { seed: 1 }, W6);
    press(RADIO.nextKey);
    press(RADIO.nextKey);
    const bag = first.radio.debug.state().rotation;
    first.radio.dispose();
    const second = mounted(storage, { seed: 2 }, W6);
    expect(second.radio.track).toBe(THEME.id);
    expect(second.radio.debug.state().rotation).toEqual(bag);
    press(RADIO.nextKey);
    expect(second.theme.state.station.plays).toEqual([bag.bag[bag.next]]);
  });

  it('skips to the end of the track on air for QA', () => {
    const { radio, theme } = mounted();
    expect(radio.debug.skipToEnd()).toBe(true);
    expect(theme.state.seeks).toEqual([THEME.durationS - 1.5]);
    press(RADIO.nextKey);
    const track = theme.state.station.track;
    expect(radio.debug.skipToEnd(2)).toBe(true);
    expect(theme.state.station.seeks).toEqual([(track?.durationS ?? 0) - 2]);
  });

  it('lets a muted FLX600 say nothing between tracks, and lets him back on air after', () => {
    let muted = true;
    const { radio, theme } = mounted(memory(), { silent: (by) => by === FLX_NAME && muted });
    /** The chip of each off air for a number of tracks in a row. */
    const offAirChips = (tracks: number): string[] => {
      const chips: string[] = [];
      for (let i = 0; i < tracks; i += 1) {
        radio.update(0.1, RIDE);
        chips.push(radio.chip().text);
        throughOffAir(radio);
        theme.state.station.ended = true;
      }
      return chips;
    };
    theme.endTheme();
    const quiet = offAirChips(DJ_LINES.length * 2);
    expect(quiet.every((text) => text.includes(`${RADIO.station} · off air`))).toBe(true);
    expect(quiet.filter((text) => text.includes(`${FLX_NAME}:`))).toEqual([]);
    muted = false;
    const loud = offAirChips(DJ_LINES.length * 2);
    expect(loud.some((text) => text.includes(`${FLX_NAME}:`))).toBe(true);
  });

  it('cleans up its listeners and the chip', () => {
    const { radio, chip } = mounted();
    radio.dispose();
    expect(chip.removed).toBe(true);
    expect(listeners.get('keydown')?.size ?? 0).toBe(0);
  });
});

describe('DJ lines', () => {
  const SPEAKERS = new Set([...NPCS.map((npc) => npc.name), FLX_NAME]);
  const HELD = (
    JSON.parse(readFileSync(join(__dirname, '../../../tools/assets/music.json'), 'utf8')) as {
      title: string;
      on_air: boolean;
    }[]
  ).filter((entry) => !entry.on_air);

  it('are said by roster characters already in the game, never by the hosts or Jin', () => {
    for (const line of DJ_LINES) {
      expect(SPEAKERS.has(line.by), line.by).toBe(true);
      // An invented line for a real nym needs the person's release (STORY-BIBLE §4).
      expect(['Gigi', 'Pablo', 'Jin']).not.toContain(line.by);
    }
  });

  it("take FLX600's lines from his own data, where his mute covers them", () => {
    const his = DJ_LINES.filter((line) => line.by === FLX_NAME);
    expect(his.map((line) => line.text)).toEqual(FLX.radio.map((line) => line.text));
    expect(his.filter((line) => line.track !== undefined)).toHaveLength(
      FLX.radio.filter((line) => 'track' in line).length,
    );
  });

  it('leave a silent speaker out: his turn and his track line go to the others', () => {
    const quiet = (by: string): boolean => by === FLX_NAME;
    // His own lines are general now; a track line of his (as Caveat Emptor had) gives way too.
    const ownTrack = SOUNDTRACK.find((track) => !DJ_LINES.some((line) => line.track === track.id));
    if (!ownTrack) throw new Error('no track without a line');
    const lines: DjLine[] = [
      ...DJ_LINES,
      { by: FLX_NAME, track: ownTrack.id, text: 'Next: {title} by {artist}.' },
    ];
    expect(djLine(ownTrack, 0, lines).by).toBe(FLX_NAME);
    for (const track of SOUNDTRACK) {
      for (let n = 0; n < lines.length * 2; n += 1) {
        const said = djLine(track, n, lines, quiet);
        expect(said.by).not.toBe(FLX_NAME);
        expect(said.text).toContain(track.title);
      }
    }
    // Nobody left to speak: the station names the track itself.
    expect(djLine(ownTrack, 0, lines, () => true)).toEqual({
      by: RADIO.station,
      text: fillDjLine(RADIO.plainLine, ownTrack),
    });
  });

  it('name the next track and its artist; a track line belongs to a track on air', () => {
    const ids = new Set(SOUNDTRACK.map((track) => track.id));
    for (const line of DJ_LINES) {
      expect(line.text).toContain('{title}');
      expect(line.text).toContain('{artist}');
      if (line.track !== undefined) expect(ids.has(line.track), line.track).toBe(true);
    }
    for (const track of SOUNDTRACK) {
      for (let n = 0; n < DJ_LINES.length; n += 1) {
        const said = djLine(track, n);
        expect(said.text).toContain(track.title);
        expect(said.text).toContain(track.artist);
      }
    }
  });

  it('use a track line for its track and take the others in turn', () => {
    const general = DJ_LINES.filter((line) => line.track === undefined);
    const own = DJ_LINES.find((line) => line.track !== undefined);
    const track = SOUNDTRACK.find((item) => item.id === own?.track);
    if (!own || !track) throw new Error('no track line');
    expect(djLine(track, 3).text).toBe(fillDjLine(own.text, track));
    const plain = SOUNDTRACK.find((item) => !DJ_LINES.some((line) => line.track === item.id));
    if (!plain) throw new Error('no plain track');
    expect(djLine(plain, 0).by).toBe(general[0].by);
    expect(djLine(plain, general.length + 1).text).toBe(fillDjLine(general[1].text, plain));
  });

  it('say "next" before the title and read within the off air, with any track on air', () => {
    const plain: DjLine = { by: RADIO.station, text: RADIO.plainLine };
    for (const line of [...DJ_LINES, plain]) {
      // The chip shows the line after a track ended: it must say the track named is the next.
      expect(line.text, line.text).toMatch(/\bnext\b[^{}]*\{title\}/i);
      const tracks = SOUNDTRACK.filter((track) => (line.track ?? track.id) === track.id);
      for (const track of tracks) {
        // WRITING-GUIDE §6.2: max(1.5, 0.4 + characters / 15) s, so at most 99 characters.
        const said = `${line.by}: ${fillDjLine(line.text, track)}`;
        expect(readS(said), said).toBeLessThanOrEqual(RADIO.offAirS);
      }
    }
  });

  it('pair only tracks of the manifest; a pair with a held track sleeps', () => {
    const assets = new Set(
      (
        JSON.parse(readFileSync(join(__dirname, '../../../tools/assets/music.json'), 'utf8')) as {
          asset: string;
        }[]
      ).map((entry) => entry.asset),
    );
    const onAir = new Set(SOUNDTRACK.map((track) => track.id));
    for (const pair of ROTATION.pairs) {
      expect(assets.has(pair.first) && assets.has(pair.then), pair.first).toBe(true);
      expect(pair.first).not.toBe(pair.then);
    }
    // Stacks or Shackles then 110: 110 is held, so the pair has nothing to play yet.
    expect(ROTATION.pairs.filter((pair) => onAir.has(pair.first) && onAir.has(pair.then))).toEqual(
      [],
    );
  });

  it('keep the house rules: Timechain words, no week 6, no violence, no held track', () => {
    for (const line of DJ_LINES) {
      expect(line.text).not.toMatch(/blockchain/i);
      expect(line.text).not.toMatch(/crypto(?!graph)/i);
      expect(line.text).not.toMatch(/submarine|balloon|rudi/i);
      expect(line.text).not.toMatch(/\b(kill|shoot|gun|stab|punch)/i);
      for (const held of HELD) expect(line.text, held.title).not.toMatch(wholeWord(held.title));
    }
  });
});
