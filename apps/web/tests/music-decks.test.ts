/**
 * The two decks of the music player (src/audio/theme.ts) on a fake WebAudio context and fake
 * <audio> elements: the station deck streams a soundtrack track through OP3, falls back to its
 * copy on a stream error or timeout (keeping the position), plays only the copy under
 * ?theme=local, and the winning claim picks the deck that sounds. A skip dips the track on air
 * out before the next one loads; under the menu the station pauses and resumes the same play.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SOUNDTRACK } from '../src/audio/soundtrack.data';
import { createTheme, dbToGain } from '../src/audio/theme';
import { MUSIC_FADES, MUSIC_KEYS, MUSIC_LEVELS, THEME } from '../src/audio/theme.data';

/** An AudioParam that jumps to every value it is given and records the calls. */
class FakeParam {
  value = 0;
  calls: [string, ...number[]][] = [];
  setValueAtTime(value: number, time: number): void {
    this.calls.push(['setValueAtTime', value, time]);
    this.value = value;
  }
  setTargetAtTime(value: number, time: number, constant: number): void {
    this.calls.push(['setTargetAtTime', value, time, constant]);
    this.value = value;
  }
  linearRampToValueAtTime(value: number, time: number): void {
    this.calls.push(['linearRampToValueAtTime', value, time]);
    this.value = value;
  }
  cancelScheduledValues(time: number): void {
    this.calls.push(['cancelScheduledValues', time]);
  }
}

class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  Q = new FakeParam();
  type = '';
  connect<T>(next: T): T {
    return next;
  }
}

class FakeContext {
  currentTime = 0;
  destination = new FakeNode();
  createGain(): FakeNode {
    const node = new FakeNode();
    node.gain.value = 1;
    gains.push(node);
    return node;
  }
  createBiquadFilter(): FakeNode {
    return new FakeNode();
  }
  createMediaElementSource(): FakeNode {
    return new FakeNode();
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
  close(): Promise<void> {
    return Promise.resolve();
  }
}

/** An <audio> element that records what it is told and fires the events a test asks for. */
class FakeAudio {
  /** Every URL the element was given to load, in order: each one is a request. */
  sources: string[] = [];
  private url = '';
  get src(): string {
    return this.url;
  }
  set src(value: string) {
    this.url = value;
    if (value) this.sources.push(value);
  }
  currentTime = 0;
  paused = true;
  ended = false;
  readyState = 0;
  crossOrigin = '';
  preload = '';
  error: { code: number } | null = null;
  loads = 0;
  private handlers = new Map<string, { fn: () => void; once: boolean }[]>();
  constructor(private readonly playable: (type: string) => boolean) {}
  canPlayType(type: string): string {
    return this.playable(type) ? 'probably' : '';
  }
  load(): void {
    this.loads += 1;
    this.ended = false;
    this.readyState = 0;
  }
  play(): Promise<void> {
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
  removeAttribute(): void {
    this.url = '';
  }
  addEventListener(type: string, fn: () => void, options?: { once?: boolean }): void {
    const list = this.handlers.get(type) ?? [];
    list.push({ fn, once: options?.once === true });
    this.handlers.set(type, list);
  }
  fire(type: string): void {
    const list = this.handlers.get(type) ?? [];
    this.handlers.set(
      type,
      list.filter((item) => !item.once),
    );
    for (const item of list) item.fn();
  }
}

let elements: FakeAudio[] = [];
/** Every gain node in order of creation: the last one is the level of the deck wired last. */
let gains: FakeNode[] = [];
let playable: (type: string) => boolean = () => true;

beforeEach(() => {
  elements = [];
  gains = [];
  playable = () => true;
  vi.stubGlobal('window', { AudioContext: FakeContext });
  vi.stubGlobal('document', {
    createElement: () => {
      const element = new FakeAudio((type) => playable(type));
      elements.push(element);
      return element;
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const TRACK = SOUNDTRACK[3];
const BASE = 'https://assets.example.invalid/game/';

/** A player unlocked like the game does it: the theme deck exists, the station not yet. */
function unlocked(source: 'stream' | 'local' = 'stream') {
  const player = createTheme({ assetBaseUrl: BASE, storage: null, source });
  player.unlock();
  const [themeElement] = elements;
  return { player, themeElement };
}

describe('station deck', () => {
  it('streams a soundtrack track through OP3 at the copy level, as a new play', () => {
    const { player } = unlocked();
    player.station.play(TRACK);
    const station = elements.at(-1);
    if (!station) throw new Error('no station element');
    expect(station.src).toBe(TRACK.streamUrl);
    expect(station.src.startsWith('https://op3.dev/e,pg=')).toBe(true);
    expect(station.crossOrigin).toBe('anonymous');
    station.fire('canplay');
    station.fire('playing');
    expect(player.debug().station).toMatchObject({
      status: 'ready',
      source: 'stream',
      track: TRACK.id,
      plays: { stream: 1, fallback: 0 },
    });
    player.station.play(SOUNDTRACK[4]);
    expect(station.src).toBe(SOUNDTRACK[4].streamUrl);
    expect(station.loads).toBe(2);
  });

  it('falls back to the copy on a stream error and keeps the position', () => {
    const { player } = unlocked();
    player.station.play(TRACK);
    const station = elements.at(-1);
    if (!station) throw new Error('no station element');
    station.fire('canplay');
    station.fire('playing');
    station.currentTime = 42;
    station.error = { code: 2 };
    station.fire('error');
    expect(station.src).toBe(`${BASE}${TRACK.fallback[0].path}`);
    station.fire('loadedmetadata');
    expect(station.currentTime).toBe(42);
    station.fire('playing');
    expect(player.debug().station).toMatchObject({
      source: 'fallback',
      error: 'media error 2',
      plays: { stream: 1, fallback: 0 },
    });
  });

  it('falls back to the copy when the stream does not start in time', () => {
    vi.useFakeTimers();
    const { player } = unlocked();
    player.station.play(TRACK);
    const station = elements.at(-1);
    if (!station) throw new Error('no station element');
    vi.advanceTimersByTime(THEME.streamTimeoutS * 1000 + 10);
    expect(station.src).toBe(`${BASE}${TRACK.fallback[0].path}`);
    expect(player.debug().station.error).toBe('stream timeout');
    station.fire('playing');
    expect(player.debug().station.plays).toEqual({ stream: 0, fallback: 1 });
  });

  it('plays only the copies under ?theme=local, the theme deck too', () => {
    const { player, themeElement } = unlocked('local');
    expect(themeElement.src).toBe(`${BASE}${THEME.fallback[0].path}`);
    player.station.play(TRACK);
    expect(elements.at(-1)?.src).toBe(`${BASE}${TRACK.fallback[0].path}`);
  });

  it('dips the track on air out before a skip loads the next one, then fades it in', () => {
    vi.useFakeTimers();
    const { player } = unlocked();
    player.station.play(TRACK);
    const station = elements.at(-1);
    const level = gains.at(-1)?.gain;
    if (!station || !level) throw new Error('no station deck');
    player.claim('radio', {
      level: MUSIC_LEVELS.radio,
      fadeS: MUSIC_FADES.radioIn,
      deck: 'station',
    });
    station.fire('canplay');
    station.fire('playing');
    expect(station.paused).toBe(false);
    player.station.play(SOUNDTRACK[4]);
    // The old track sounds on and ramps down; nothing loads yet.
    expect(level.calls.at(-1)).toEqual(['linearRampToValueAtTime', 0.0001, MUSIC_FADES.skipDip]);
    expect(station.src).toBe(TRACK.streamUrl);
    expect(player.station.track?.id).toBe(TRACK.id);
    // A second skip inside the dip only changes the track that loads: one new stream play.
    player.station.play(SOUNDTRACK[5]);
    // The old track may end inside the dip; the deck holds the next one, so it is not ended.
    station.ended = true;
    expect(player.station.ended).toBe(false);
    vi.advanceTimersByTime(MUSIC_FADES.skipDip * 1000 - 10);
    expect(station.loads).toBe(1);
    vi.advanceTimersByTime(20);
    expect(station.loads).toBe(2);
    expect(station.src).toBe(SOUNDTRACK[5].streamUrl);
    expect(player.station.track?.id).toBe(SOUNDTRACK[5].id);
    expect(level.calls.at(-1)).toEqual([
      'setTargetAtTime',
      MUSIC_LEVELS.radio,
      0,
      MUSIC_FADES.radioIn / 3,
    ]);
    // A track still loading does not sound yet: the next one loads at once, without a dip.
    player.station.play(SOUNDTRACK[6]);
    expect(station.loads).toBe(3);
    // Nor does one without a claim.
    station.fire('canplay');
    player.claim('radio', null);
    player.station.play(TRACK);
    expect(station.loads).toBe(4);
    player.dispose();
  });

  it('fails when neither the stream nor a copy can play', () => {
    const { player } = unlocked();
    playable = () => false;
    player.station.play(TRACK);
    const station = elements.at(-1);
    if (!station) throw new Error('no station element');
    station.error = { code: 4 };
    station.fire('error');
    expect(player.station.failed).toBe(true);
    expect(player.debug().station.status).toBe('failed');
  });
});

describe('music off', () => {
  /** Storage with Music switched off in the settings. */
  const musicOff = {
    getItem: (key: string): string | null => (key === MUSIC_KEYS.on ? '0' : null),
    setItem: (): void => undefined,
  };

  it('loads nothing while Music is off, then each deck once when it is on again', () => {
    const player = createTheme({ assetBaseUrl: BASE, storage: musicOff, source: 'stream' });
    player.unlock();
    const [themeElement] = elements;
    expect(player.audible).toBe(false);
    // The theme waits but stays available: the intro plays no placeholder beat instead.
    expect(player.available).toBe(true);
    expect(player.debug().status).toBe('waiting');
    // A ride start and a skip, the radio and the menu claim, the menu restarting the theme.
    player.station.play(TRACK);
    player.station.play(SOUNDTRACK[4]);
    player.claim('radio', { level: MUSIC_LEVELS.radio, deck: 'station' });
    player.claim('menu', { level: MUSIC_LEVELS.menu, deck: 'theme' });
    player.restart();
    player.seek(30);
    const station = elements.at(-1);
    if (!station || station === themeElement) throw new Error('no station element');
    // No element got a URL: no request through OP3, so no play nobody hears is counted.
    for (const element of elements) expect(element.sources).toEqual([]);
    expect(player.station.ended).toBe(false);
    expect(player.station.failed).toBe(false);
    expect(player.debug().station).toMatchObject({ status: 'waiting', track: SOUNDTRACK[4].id });
    // Music on: the theme and the station's last track load, one request each.
    player.setSettings({ on: true, volume: MUSIC_LEVELS.volume });
    expect(themeElement.sources).toEqual([THEME.streamUrl]);
    expect(station.sources).toEqual([SOUNDTRACK[4].streamUrl]);
    expect(player.debug().station.status).toBe('loading');
  });

  it('counts volume 0 as off and drops a loaded track skipped meanwhile', () => {
    const { player, themeElement } = unlocked();
    player.station.play(TRACK);
    const station = elements.at(-1);
    if (!station) throw new Error('no station element');
    station.fire('canplay');
    player.setSettings({ on: true, volume: 0 });
    expect(player.audible).toBe(false);
    player.station.play(SOUNDTRACK[4]);
    // The old track left the element: it cannot end, fail or play on later.
    expect(station.sources).toEqual([TRACK.streamUrl]);
    expect(station.src).toBe('');
    expect(player.station.ended).toBe(false);
    player.setSettings({ on: true, volume: 0.5 });
    expect(station.sources).toEqual([TRACK.streamUrl, SOUNDTRACK[4].streamUrl]);
    // The theme kept its one play: turning the music down and up again reloads nothing.
    expect(themeElement.sources).toEqual([THEME.streamUrl]);
  });

  it('loads no copy under ?theme=local either', () => {
    const player = createTheme({ assetBaseUrl: BASE, storage: musicOff, source: 'local' });
    player.unlock();
    player.station.play(TRACK);
    for (const element of elements) expect(element.sources).toEqual([]);
    player.setSettings({ on: true, volume: MUSIC_LEVELS.volume });
    expect(elements[0].sources).toEqual([`${BASE}${THEME.fallback[0].path}`]);
    expect(elements.at(-1)?.sources).toEqual([`${BASE}${TRACK.fallback[0].path}`]);
  });
});

describe('claims pick the deck', () => {
  it('the radio sounds on its deck, the menu takes the theme and the station waits', () => {
    let clock = 0;
    vi.stubGlobal('performance', { now: () => clock });
    const { player, themeElement } = unlocked();
    player.station.play(TRACK);
    const station = elements.at(-1);
    if (!station) throw new Error('no station element');
    player.claim('radio', { level: MUSIC_LEVELS.radio, deck: 'station' });
    station.fire('canplay');
    station.fire('playing');
    expect(player.debug().station.level).toBe(MUSIC_LEVELS.radio);
    expect(player.debug().level).toBe(0);
    expect(station.paused).toBe(false);
    expect(player.debug().station.gain).toBeCloseTo(
      MUSIC_LEVELS.volume * MUSIC_LEVELS.radio * dbToGain(TRACK.streamGainDb),
      6,
    );
    player.claim('menu', { level: MUSIC_LEVELS.menu, deck: 'theme' });
    expect(player.debug().owner).toBe('menu');
    expect(player.debug().level).toBe(MUSIC_LEVELS.menu);
    expect(player.debug().station.level).toBe(0);
    expect(themeElement.paused).toBe(false);
    // Silent past pauseAfterS, the station pauses under the menu.
    clock += MUSIC_FADES.pauseAfterS * 1000 + 100;
    player.update();
    expect(station.paused).toBe(true);
    player.claim('menu', null);
    expect(player.debug().station.level).toBe(MUSIC_LEVELS.radio);
    expect(player.debug().level).toBe(0);
    // It resumes the same play: no reload, so no second stream play for the counter.
    expect(station.paused).toBe(false);
    expect(station.loads).toBe(1);
    expect(station.src).toBe(TRACK.streamUrl);
    station.fire('playing');
    expect(player.debug().station.plays).toEqual({ stream: 1, fallback: 0 });
  });

  it('a claim without a deck plays the theme, as before', () => {
    const { player, themeElement } = unlocked();
    player.claim('radio', { level: MUSIC_LEVELS.radio });
    expect(player.debug().level).toBe(MUSIC_LEVELS.radio);
    expect(themeElement.paused).toBe(false);
    expect(player.debug().station.status).toBe('idle');
  });
});
