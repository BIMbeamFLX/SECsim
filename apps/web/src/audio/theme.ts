/**
 * The music player: <audio> elements streamed from Wavlake feeding WebAudio for fades, a
 * low-pass and ducking. Two decks share one context, the ducking and the music volume: the
 * theme deck always holds the theme (theme.data.ts: the intro, the pause menu, the radio's
 * theme), the station deck holds WEB5 FM's soundtrack track (soundtrack.data.ts). Nothing loads
 * before unlock() (the autoplay gate), nor while the music is off (Music off, its volume at 0, the
 * session mute): a deck then keeps its track and loads it once the music is on, so OP3 never
 * counts a play nobody hears. An element streams, it never decodes the whole file up front. A
 * failed stream switches to the local copy, keeping the position. Places that want music (the
 * intro, the pause menu, the scooter radio) claim it; the claim with the highest priority sets
 * level, filter and the deck that plays, the other deck fades out.
 *
 * Without WebAudio, the element or both sources the player is unavailable and silent, and the
 * intro keeps its procedural placeholder beat.
 */
import type { SoundtrackTrack } from './soundtrack.data';
import { MUSIC_FADES, MUSIC_KEYS, MUSIC_LEVELS, THEME } from './theme.data';

/** Who wants the music, by priority (first wins). */
export const CLAIM_ORDER = ['intro', 'menu', 'radio'] as const;
export type ClaimOwner = (typeof CLAIM_ORDER)[number];

/** The two decks: the theme (intro, pause menu, the radio's theme) and the station (WEB5 FM). */
export type DeckName = 'theme' | 'station';

/** A track a deck plays: the theme or a soundtrack track (its radio weeks and night aside). */
export type MusicTrack = Omit<SoundtrackTrack, 'weeks' | 'night'>;

/** What a place wants: a level 0..1, a low-pass cut-off (null open), a fade, a deck. */
export interface Claim {
  level: number;
  lowpassHz?: number | null;
  fadeS?: number;
  /** The deck that plays for this claim; the theme deck when not set. */
  deck?: DeckName;
}

/** Where the sound comes from. */
export type ThemeSource = 'stream' | 'fallback';

/** The music settings of the menu. */
export interface MusicSettings {
  on: boolean;
  volume: number;
}

/** The part of Storage the settings use. */
export interface MusicStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Read the music settings; unreadable values fall back to on and the default volume. */
export function readMusicSettings(storage: MusicStorage | null): MusicSettings {
  let on: string | null = null;
  let volume: string | null = null;
  try {
    on = storage?.getItem(MUSIC_KEYS.on) ?? null;
    volume = storage?.getItem(MUSIC_KEYS.volume) ?? null;
  } catch {
    // Blocked storage: defaults.
  }
  const value = volume === null ? Number.NaN : Number(volume);
  return {
    on: on !== '0',
    volume: Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : MUSIC_LEVELS.volume,
  };
}

/** Remember the music settings; false if the browser refused. */
export function writeMusicSettings(storage: MusicStorage | null, settings: MusicSettings): boolean {
  try {
    if (!storage) return false;
    storage.setItem(MUSIC_KEYS.on, settings.on ? '1' : '0');
    storage.setItem(MUSIC_KEYS.volume, String(Math.round(settings.volume * 100) / 100));
    return true;
  } catch {
    return false;
  }
}

/** The claim that decides, or null without any. */
export function winningClaim(
  claims: ReadonlyMap<ClaimOwner, Claim>,
): { owner: ClaimOwner; claim: Claim } | null {
  for (const owner of CLAIM_ORDER) {
    const claim = claims.get(owner);
    if (claim) return { owner, claim };
  }
  return null;
}

/** Ducking factor: speech holds it down, a sound effect dips it for a moment, a scene most. */
export function duckFactor(state: { speech: boolean; sfx: boolean; scene: boolean }): number {
  let factor = 1;
  if (state.speech) factor = Math.min(factor, MUSIC_LEVELS.speechDuck);
  if (state.sfx) factor = Math.min(factor, MUSIC_LEVELS.sfxDuck);
  if (state.scene) factor = Math.min(factor, MUSIC_LEVELS.sceneDuck);
  return factor;
}

/** Overall music gain of the settings and the session mute (?audio=0, the intro's switch). */
export function masterGain(settings: MusicSettings, muted: boolean): number {
  return settings.on && !muted ? settings.volume : 0;
}

/** Decibels to a linear gain. */
export function dbToGain(db: number): number {
  return 10 ** (db / 20);
}

/**
 * The first fallback copy of a track (the theme by default) the browser can play, as a URL below
 * the asset base; null if none.
 */
export function pickFallback(
  assetBaseUrl: string,
  canPlay: (type: string) => string,
  fallback: MusicTrack['fallback'] = THEME.fallback,
): string | null {
  const base = assetBaseUrl.endsWith('/') ? assetBaseUrl : `${assetBaseUrl}/`;
  const copy = fallback.find((item) => canPlay(item.type) !== '');
  return copy ? `${base}${copy.path}` : null;
}

/** Where the music plays from by the address: ?theme=local plays only the copies. */
export function themeSource(search: string): 'stream' | 'local' {
  return new URLSearchParams(search).get('theme') === 'local' ? 'local' : 'stream';
}

/** Settings of createTheme. */
export interface ThemeOptions {
  assetBaseUrl: string;
  storage: MusicStorage | null;
  /** 'local' plays only the copies (offline tests, video renders); default 'stream'. */
  source?: 'stream' | 'local';
  /** Session mute (?audio=0): nothing loads, nothing plays. */
  muted?: boolean;
}

/** Load state of a deck; 'waiting' holds a track that loads once the music is on. */
export type DeckStatus = 'idle' | 'waiting' | 'loading' | 'ready' | 'failed';

/** What the debug handle reports about the station deck. */
export interface StationDebugState {
  status: DeckStatus;
  source: ThemeSource | null;
  /** Soundtrack id of the track on the deck. */
  track: string | null;
  positionS: number;
  durationS: number;
  paused: boolean;
  ended: boolean;
  /** Effective gain at the output: master x level x duck x stream trim. */
  gain: number;
  level: number;
  plays: { stream: number; fallback: number };
  error: string | null;
}

/** What the debug handle reports (the theme deck, and the station deck under `station`). */
export interface ThemeDebugState {
  status: DeckStatus;
  source: ThemeSource | null;
  owner: ClaimOwner | null;
  positionS: number;
  paused: boolean;
  /** Effective gain at the output: master x level x duck (x stream trim). */
  gain: number;
  level: number;
  duck: number;
  lowpassHz: number;
  settings: MusicSettings;
  plays: { stream: number; fallback: number };
  error: string | null;
  station: StationDebugState;
}

/** The station deck: WEB5 FM's soundtrack track, one at a time. */
export interface StationDeck {
  /** The track on the deck; null before the first play. */
  readonly track: MusicTrack | null;
  /** True once the track played to its end. */
  readonly ended: boolean;
  /** True when neither the stream nor a copy of the track can play. */
  readonly failed: boolean;
  /**
   * Put a track on the deck as a new play: its stream through OP3, so the play counts for the
   * artist (the copy under ?theme=local). Plays once a claim wants the deck; needs unlock().
   */
  play(track: MusicTrack): void;
  positionS(): number;
  /** Jump inside the track, seconds (the debug hook that skips to its end). */
  seek(seconds: number): void;
}

/** The game-wide music player. */
export interface ThemePlayer {
  /** True once a source plays (or can play); false before unlock and after both failed. */
  readonly available: boolean;
  readonly failed: boolean;
  readonly source: ThemeSource | null;
  readonly settings: MusicSettings;
  /**
   * True while the music can be heard: on, its volume above 0, no session mute. While false
   * nothing loads: a deck keeps its track until the music is on again.
   */
  readonly audible: boolean;
  /** Create the context and start streaming; call from a key or pointer handler. */
  unlock(): void;
  /** Set, change or drop (null) the claim of a place; a drop fades over releaseFadeS. */
  claim(owner: ClaimOwner, claim: Claim | null, releaseFadeS?: number): void;
  /** True once the theme played to its end and nothing restarted it. */
  readonly ended: boolean;
  /** Jump to a theme position, seconds, with a short dip. */
  seek(seconds: number): void;
  positionS(): number;
  readonly durationS: number;
  /** Start the theme again from the top; a stream reloads, so the new play counts. */
  restart(): void;
  /** The second deck, for WEB5 FM's soundtrack tracks. */
  readonly station: StationDeck;
  /** Someone speaks (held) / a scene with its own sounds runs (held). */
  setSpeech(on: boolean): void;
  setScene(on: boolean): void;
  /** A sound effect played now: dip for a moment. */
  sfx(): void;
  setSettings(settings: MusicSettings): void;
  setMuted(muted: boolean): void;
  /** Called when the theme reached its end. */
  onEnded(listener: () => void): () => void;
  /** Step fades and the pause after silence; cheap, call every frame. */
  update(): void;
  /** Shared output for other intro sounds (same context), once unlocked. */
  output(): { context: AudioContext; node: AudioNode } | null;
  /** A recordable stream of everything on the output (QA), once unlocked. */
  tap(): MediaStream | null;
  debug(): ThemeDebugState;
  dispose(): void;
}

/** Cut-off that counts as an open filter, Hz. */
const OPEN_HZ = 20000;

/** One of the two decks: an <audio> element with its stream trim, low-pass and level. */
interface Deck {
  readonly name: DeckName;
  track: MusicTrack | null;
  element: HTMLAudioElement | null;
  trim: GainNode | null;
  filter: BiquadFilterNode | null;
  level: GainNode | null;
  status: DeckStatus;
  source: ThemeSource | null;
  error: string | null;
  timer: ReturnType<typeof setTimeout> | null;
  levelNow: number;
  lowpassNow: number;
  silentSince: number | null;
  freshPlay: boolean;
  plays: { stream: number; fallback: number };
}

function newDeck(name: DeckName, track: MusicTrack | null): Deck {
  return {
    name,
    track,
    element: null,
    trim: null,
    filter: null,
    level: null,
    status: 'idle',
    source: null,
    error: null,
    timer: null,
    levelNow: 0,
    lowpassNow: OPEN_HZ,
    silentSince: null,
    freshPlay: true,
    plays: { stream: 0, fallback: 0 },
  };
}

function reasonText(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

/** Create the player; nothing is fetched before unlock(). */
export function createTheme(options: ThemeOptions): ThemePlayer {
  let settings = readMusicSettings(options.storage);
  let muted = options.muted === true;
  const claims = new Map<ClaimOwner, Claim>();
  const listeners = new Set<() => void>();
  let context: AudioContext | null = null;
  let duck: GainNode | null = null;
  let master: GainNode | null = null;
  let bus: GainNode | null = null;
  let tapNode: MediaStreamAudioDestinationNode | null = null;
  const theme = newDeck('theme', THEME);
  const station = newDeck('station', null);
  const decks = [theme, station] as const;
  let speech = false;
  let scene = false;
  let sfxUntil = 0;
  let duckNow = 1;
  /** A skip waiting for the dip of the station track on air (stationDeck.play), else null. */
  let swapTimer: ReturnType<typeof setTimeout> | null = null;

  const now = (): number => (context ? context.currentTime : 0);

  function fallbackUrl(deck: Deck): string | null {
    if (!deck.track) return null;
    const probe = deck.element ?? document.createElement('audio');
    const canPlay = (type: string): string => probe.canPlayType(type);
    return pickFallback(options.assetBaseUrl, canPlay, deck.track.fallback);
  }

  function load(deck: Deck, url: string, kind: ThemeSource, keepS = 0): void {
    const element = deck.element;
    if (!element || !deck.track) return;
    deck.source = kind;
    deck.status = 'loading';
    deck.freshPlay = keepS < 1;
    const trimGain = kind === 'stream' ? dbToGain(deck.track.streamGainDb) : 1;
    if (deck.trim && context) deck.trim.gain.setValueAtTime(trimGain, now());
    element.src = url;
    element.load();
    if (keepS > 0) {
      const at = keepS;
      element.addEventListener(
        'loadedmetadata',
        () => {
          if (deck.element) deck.element.currentTime = at;
        },
        { once: true },
      );
    }
    if (deck.timer) clearTimeout(deck.timer);
    deck.timer =
      kind === 'stream'
        ? setTimeout(() => {
            if (deck.status === 'loading') failStream(deck, 'stream timeout');
          }, THEME.streamTimeoutS * 1000)
        : null;
    apply();
  }

  function failStream(deck: Deck, reason: string): void {
    deck.error = reason;
    const url = deck.source === 'stream' ? fallbackUrl(deck) : null;
    if (!url) {
      deck.status = 'failed';
      deck.source = null;
      return;
    }
    const element = deck.element;
    const keep = element && Number.isFinite(element.currentTime) ? element.currentTime : 0;
    load(deck, url, 'fallback', keep);
  }

  /** True while the music can be heard (masterGain above 0). */
  function audible(): boolean {
    return masterGain(settings, muted) > 0;
  }

  /**
   * The music is off: the deck keeps its track without loading it. A track it held before stops
   * loading and leaves the element, so it neither ends nor fails nor plays on later.
   */
  function wait(deck: Deck): void {
    if (deck.timer) clearTimeout(deck.timer);
    deck.timer = null;
    deck.status = 'waiting';
    deck.source = null;
    deck.error = null;
    const element = deck.element;
    if (element?.src) {
      element.pause();
      element.removeAttribute('src');
      element.load();
    }
  }

  /** The music is on again: every waiting deck loads its track, a new play. */
  function wake(): void {
    if (!audible()) return;
    for (const deck of decks) if (deck.status === 'waiting') start(deck);
  }

  /**
   * Load the deck's track: the copy under ?theme=local, else the stream through OP3. While the
   * music is off the deck waits instead (wait, wake): no play is counted that nobody hears.
   */
  function start(deck: Deck): void {
    if (!deck.track) return;
    if (!audible()) {
      wait(deck);
      return;
    }
    if (options.source !== 'local') {
      load(deck, deck.track.streamUrl, 'stream');
      return;
    }
    const url = fallbackUrl(deck);
    if (url) {
      load(deck, url, 'fallback');
    } else {
      deck.status = 'failed';
      deck.source = null;
      deck.error = 'no playable copy';
    }
  }

  function wantedLevel(): { deck: DeckName; level: number; lowpassHz: number; fadeS: number } {
    const win = winningClaim(claims);
    return {
      deck: win?.claim.deck ?? 'theme',
      level: win ? Math.min(Math.max(win.claim.level, 0), 1) : 0,
      lowpassHz: win?.claim.lowpassHz ?? OPEN_HZ,
      fadeS: win?.claim.fadeS ?? MUSIC_FADES.radioOut,
    };
  }

  /** Push the current wishes into the graph and start or stop the elements. */
  function apply(fadeOverride?: number): void {
    if (!context || !master) return;
    const want = wantedLevel();
    const fade = Math.max(fadeOverride ?? want.fadeS, 0.02);
    const t = now();
    const gain = masterGain(settings, muted);
    for (const deck of decks) {
      if (!deck.level || !deck.filter) continue;
      const mine = deck.name === want.deck;
      const target = mine ? want.level : 0;
      if (target !== deck.levelNow) {
        deck.level.gain.cancelScheduledValues(t);
        deck.level.gain.setTargetAtTime(target, t, fade / 3);
        deck.levelNow = target;
      }
      if (mine && want.lowpassHz !== deck.lowpassNow) {
        deck.filter.frequency.cancelScheduledValues(t);
        deck.filter.frequency.setTargetAtTime(want.lowpassHz, t, fade / 3);
        deck.lowpassNow = want.lowpassHz;
      }
      const element = deck.element;
      if (target > 0 && gain > 0) {
        deck.silentSince = null;
        if (element && element.paused && deck.status !== 'failed' && !element.ended) {
          void element.play().catch((reason: unknown) => {
            deck.error = reasonText(reason);
          });
        }
      } else if (deck.silentSince === null) {
        deck.silentSince = performance.now();
      }
    }
    master.gain.setTargetAtTime(gain, t, 0.08);
  }

  /**
   * Set the position, then play on if a claim wants sound (a track that had ended or paused in
   * silence does not start by itself); before the metadata it waits for them.
   */
  function jump(deck: Deck, target: number): void {
    const audio = deck.element;
    // A waiting deck has nothing to jump in: it starts from the top once the music is on.
    if (!audio || deck.status === 'waiting') return;
    const go = (): void => {
      audio.currentTime = target;
      deck.silentSince = null;
      deck.levelNow = Number.NaN;
      apply();
    };
    if (audio.readyState >= 1) {
      go();
      return;
    }
    audio.addEventListener('loadedmetadata', go, { once: true });
  }

  function setDuck(): void {
    if (!context || !duck) return;
    const target = duckFactor({ speech, scene, sfx: performance.now() < sfxUntil });
    if (target === duckNow) return;
    duck.gain.setTargetAtTime(target, now(), target < duckNow ? 0.05 : 0.25);
    duckNow = target;
  }

  function attach(deck: Deck, audio: HTMLAudioElement): void {
    audio.addEventListener('canplay', () => {
      if (deck.status === 'loading') deck.status = 'ready';
      if (deck.timer) clearTimeout(deck.timer);
      deck.timer = null;
    });
    audio.addEventListener('playing', () => {
      if (!deck.freshPlay || !deck.source) return;
      deck.freshPlay = false;
      deck.plays[deck.source] += 1;
    });
    audio.addEventListener('error', () => {
      failStream(deck, audio.error ? `media error ${audio.error.code}` : 'media error');
    });
    if (deck.name === 'theme') {
      audio.addEventListener('ended', () => {
        for (const listener of listeners) listener();
      });
    }
  }

  /** Give a deck its element and nodes in the shared context, into the ducking. */
  function wire(deck: Deck): void {
    if (!context || !duck) throw new Error('no audio context');
    const audio = document.createElement('audio');
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    const node = context.createMediaElementSource(audio);
    const trim = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = OPEN_HZ;
    filter.Q.value = 0.7;
    const level = context.createGain();
    level.gain.value = 0;
    node.connect(trim).connect(filter).connect(level).connect(duck);
    Object.assign(deck, { element: audio, trim, filter, level, levelNow: 0, lowpassNow: OPEN_HZ });
    attach(deck, audio);
  }

  function deckGain(deck: Deck): number {
    return (
      (master?.gain.value ?? 0) *
      (deck.level?.gain.value ?? 0) *
      (duck?.gain.value ?? 1) *
      (deck.trim?.gain.value ?? 1)
    );
  }

  function positionOf(deck: Deck): number {
    const element = deck.element;
    return element && Number.isFinite(element.currentTime) ? element.currentTime : 0;
  }

  const stationDeck: StationDeck = {
    get track(): MusicTrack | null {
      return station.track;
    },
    // While a skip dips the old track out, the next one is on its way: not ended, not failed.
    get ended(): boolean {
      return swapTimer === null && station.status !== 'waiting' && station.element?.ended === true;
    },
    get failed(): boolean {
      return swapTimer === null && station.status === 'failed';
    },
    play(track: MusicTrack): void {
      if (!context || !duck) return;
      if (!station.element) {
        try {
          wire(station);
        } catch (reason) {
          station.error = reasonText(reason);
          station.status = 'failed';
          return;
        }
      }
      station.error = null;
      if (swapTimer) clearTimeout(swapTimer);
      swapTimer = null;
      // Only a track that sounds needs the dip; a loading or failed one is cut at once.
      const { element, level } = station;
      const sounding =
        element !== null &&
        level !== null &&
        station.status === 'ready' &&
        station.levelNow > 0 &&
        !element.paused &&
        !element.ended;
      if (!sounding || !level) {
        station.track = track;
        start(station);
        return;
      }
      // A skip while a track sounds: a short dip hides the cut, then the next track loads and
      // apply() fades it in (levelNow NaN). A second skip inside the dip only changes the track
      // that loads, so a skipped-over track costs no stream play. Until the swap the deck holds
      // the old track (a stream error in the dip falls back to the old track's copy).
      const t = now();
      level.gain.cancelScheduledValues(t);
      level.gain.setValueAtTime(level.gain.value, t);
      level.gain.linearRampToValueAtTime(0.0001, t + MUSIC_FADES.skipDip);
      swapTimer = setTimeout(() => {
        swapTimer = null;
        station.track = track;
        station.levelNow = Number.NaN;
        start(station);
      }, MUSIC_FADES.skipDip * 1000);
    },
    positionS(): number {
      return positionOf(station);
    },
    seek(seconds: number): void {
      if (!station.track || !Number.isFinite(seconds)) return;
      jump(station, Math.min(Math.max(seconds, 0), station.track.durationS - 0.05));
    },
  };

  const player: ThemePlayer = {
    // A waiting theme can play once the music is on: the intro needs no placeholder beat.
    get available(): boolean {
      return theme.status === 'ready' || theme.status === 'loading' || theme.status === 'waiting';
    },
    get ended(): boolean {
      return theme.status !== 'waiting' && theme.element?.ended === true;
    },
    get failed(): boolean {
      return theme.status === 'failed';
    },
    get source(): ThemeSource | null {
      return theme.source;
    },
    get settings(): MusicSettings {
      return { ...settings };
    },
    get audible(): boolean {
      return audible();
    },
    durationS: THEME.durationS,
    station: stationDeck,
    unlock(): void {
      if (context) {
        void context.resume().catch(() => undefined);
        return;
      }
      if (muted) return;
      const Ctor = typeof window === 'undefined' ? undefined : window.AudioContext;
      if (!Ctor) {
        theme.status = 'failed';
        return;
      }
      try {
        context = new Ctor();
        duck = context.createGain();
        master = context.createGain();
        master.gain.value = masterGain(settings, muted);
        bus = context.createGain();
        duck.connect(master).connect(bus);
        bus.connect(context.destination);
        wire(theme);
      } catch (reason) {
        theme.error = reasonText(reason);
        theme.status = 'failed';
        context = null;
        theme.element = null;
        return;
      }
      start(theme);
    },
    claim(owner: ClaimOwner, value: Claim | null, releaseFadeS?: number): void {
      const before = claims.get(owner);
      if (value === null) {
        if (!before) return;
        claims.delete(owner);
        apply(releaseFadeS ?? before.fadeS);
        return;
      }
      if (
        before &&
        before.level === value.level &&
        (before.lowpassHz ?? null) === (value.lowpassHz ?? null) &&
        (before.deck ?? 'theme') === (value.deck ?? 'theme')
      ) {
        return;
      }
      claims.set(owner, value);
      apply();
    },
    seek(seconds: number): void {
      if (!theme.element || !Number.isFinite(seconds)) return;
      const target = Math.min(Math.max(seconds, 0), THEME.durationS - 0.05);
      if (duck && context) {
        // A short dip hides the jump: down, jump, back up (setDuck restores it).
        const t = now();
        duck.gain.cancelScheduledValues(t);
        duck.gain.setValueAtTime(duck.gain.value, t);
        duck.gain.linearRampToValueAtTime(0.0001, t + MUSIC_FADES.seekDip);
        duck.gain.setTargetAtTime(duckNow, t + MUSIC_FADES.seekDip + 0.02, 0.12);
        setTimeout(() => jump(theme, target), MUSIC_FADES.seekDip * 1000);
      } else {
        jump(theme, target);
      }
    },
    positionS(): number {
      return positionOf(theme);
    },
    restart(): void {
      const element = theme.element;
      if (!element || theme.status === 'failed' || theme.status === 'waiting') return;
      // A new stream play: with the music off the deck waits for it instead (start).
      if (theme.source === 'stream') start(theme);
      else {
        theme.freshPlay = true;
        element.currentTime = 0;
        apply();
      }
    },
    setSpeech(on: boolean): void {
      speech = on;
      setDuck();
    },
    setScene(on: boolean): void {
      scene = on;
      setDuck();
    },
    sfx(): void {
      sfxUntil = performance.now() + MUSIC_LEVELS.sfxHoldS * 1000;
      setDuck();
    },
    setSettings(next: MusicSettings): void {
      settings = { on: next.on, volume: Math.min(Math.max(next.volume, 0), 1) };
      writeMusicSettings(options.storage, settings);
      wake();
      apply();
    },
    setMuted(value: boolean): void {
      muted = value;
      wake();
      apply();
    },
    onEnded(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update(): void {
      setDuck();
      for (const deck of decks) {
        const element = deck.element;
        if (!element || deck.silentSince === null || element.paused) continue;
        if (performance.now() - deck.silentSince > MUSIC_FADES.pauseAfterS * 1000) element.pause();
      }
    },
    output() {
      return context && bus ? { context, node: bus } : null;
    },
    tap(): MediaStream | null {
      if (!context || !bus) return null;
      if (!tapNode) {
        tapNode = context.createMediaStreamDestination();
        bus.connect(tapNode);
      }
      return tapNode.stream;
    },
    debug(): ThemeDebugState {
      const win = winningClaim(claims);
      return {
        status: theme.status,
        source: theme.source,
        owner: win?.owner ?? null,
        positionS: positionOf(theme),
        paused: theme.element?.paused ?? true,
        gain: deckGain(theme),
        level: theme.level?.gain.value ?? 0,
        duck: duck?.gain.value ?? 1,
        lowpassHz: theme.filter?.frequency.value ?? OPEN_HZ,
        settings: { ...settings },
        plays: { ...theme.plays },
        error: theme.error,
        station: {
          status: station.status,
          source: station.source,
          track: station.track?.id ?? null,
          positionS: positionOf(station),
          durationS: station.track?.durationS ?? 0,
          paused: station.element?.paused ?? true,
          ended: station.element?.ended === true,
          gain: deckGain(station),
          level: station.level?.gain.value ?? 0,
          plays: { ...station.plays },
          error: station.error,
        },
      };
    },
    dispose(): void {
      if (swapTimer) clearTimeout(swapTimer);
      swapTimer = null;
      for (const deck of decks) {
        if (deck.timer) clearTimeout(deck.timer);
        deck.element?.pause();
        deck.element?.removeAttribute('src');
        deck.element = null;
      }
      if (context) void context.close().catch(() => undefined);
      context = null;
      listeners.clear();
    },
  };
  return player;
}
