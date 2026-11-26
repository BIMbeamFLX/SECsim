/**
 * The theme player: one <audio> element streamed from Wavlake (theme.data.ts) feeding WebAudio
 * for fades, a low-pass and ducking. Nothing loads before unlock() (the autoplay gate); then the
 * element streams, it never decodes the whole file up front. A failed stream switches to the
 * local copy, keeping the position. Places that want music (the intro, the pause menu, the
 * scooter radio) claim it; the claim with the highest priority sets level and filter.
 *
 * Without WebAudio, the element or both sources the player is unavailable and silent, and the
 * intro keeps its procedural placeholder beat.
 */
import { MUSIC_FADES, MUSIC_KEYS, MUSIC_LEVELS, THEME } from './theme.data';

/** Who wants the music, by priority (first wins). */
export const CLAIM_ORDER = ['intro', 'menu', 'radio'] as const;
export type ClaimOwner = (typeof CLAIM_ORDER)[number];

/** What a place wants: a level 0..1, a low-pass cut-off (null open), a fade. */
export interface Claim {
  level: number;
  lowpassHz?: number | null;
  fadeS?: number;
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

/** The first fallback copy the browser can play, as a URL below the asset base; null if none. */
export function pickFallback(
  assetBaseUrl: string,
  canPlay: (type: string) => string,
): string | null {
  const base = assetBaseUrl.endsWith('/') ? assetBaseUrl : `${assetBaseUrl}/`;
  const copy = THEME.fallback.find((item) => canPlay(item.type) !== '');
  return copy ? `${base}${copy.path}` : null;
}

/** Where the theme plays from by the address: ?theme=local plays only the copy. */
export function themeSource(search: string): 'stream' | 'local' {
  return new URLSearchParams(search).get('theme') === 'local' ? 'local' : 'stream';
}

/** Settings of createTheme. */
export interface ThemeOptions {
  assetBaseUrl: string;
  storage: MusicStorage | null;
  /** 'local' plays only the copy (offline tests, video renders); default 'stream'. */
  source?: 'stream' | 'local';
  /** Session mute (?audio=0): nothing loads, nothing plays. */
  muted?: boolean;
}

/** What the debug handle reports. */
export interface ThemeDebugState {
  status: 'idle' | 'loading' | 'ready' | 'failed';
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
}

/** The game-wide theme player. */
export interface ThemePlayer {
  /** True once a source plays (or can play); false before unlock and after both failed. */
  readonly available: boolean;
  readonly failed: boolean;
  readonly source: ThemeSource | null;
  readonly settings: MusicSettings;
  /** Create the context and start streaming; call from a key or pointer handler. */
  unlock(): void;
  /** Set, change or drop (null) the claim of a place; a drop fades over releaseFadeS. */
  claim(owner: ClaimOwner, claim: Claim | null, releaseFadeS?: number): void;
  /** True once the track played to its end and nothing restarted it. */
  readonly ended: boolean;
  /** Jump to a track position, seconds, with a short dip. */
  seek(seconds: number): void;
  positionS(): number;
  readonly durationS: number;
  /** Start again from the top; a stream reloads, so the new play counts for the artist. */
  restart(): void;
  /** Someone speaks (held) / a scene with its own sounds runs (held). */
  setSpeech(on: boolean): void;
  setScene(on: boolean): void;
  /** A sound effect played now: dip for a moment. */
  sfx(): void;
  setSettings(settings: MusicSettings): void;
  setMuted(muted: boolean): void;
  /** Called when the track reached its end. */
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

/** Create the player; nothing is fetched before unlock(). */
export function createTheme(options: ThemeOptions): ThemePlayer {
  let settings = readMusicSettings(options.storage);
  let muted = options.muted === true;
  const claims = new Map<ClaimOwner, Claim>();
  const listeners = new Set<() => void>();
  let context: AudioContext | null = null;
  let element: HTMLAudioElement | null = null;
  let trim: GainNode | null = null;
  let filter: BiquadFilterNode | null = null;
  let level: GainNode | null = null;
  let duck: GainNode | null = null;
  let master: GainNode | null = null;
  let bus: GainNode | null = null;
  let tapNode: MediaStreamAudioDestinationNode | null = null;
  let status: ThemeDebugState['status'] = 'idle';
  let source: ThemeSource | null = null;
  let error: string | null = null;
  let streamTimer: ReturnType<typeof setTimeout> | null = null;
  let speech = false;
  let scene = false;
  let sfxUntil = 0;
  let duckNow = 1;
  let levelNow = 0;
  let lowpassNow = OPEN_HZ;
  let silentSince: number | null = null;
  let freshPlay = true;
  const plays = { stream: 0, fallback: 0 };

  const now = (): number => (context ? context.currentTime : 0);

  function fallbackUrl(): string | null {
    const probe = element ?? document.createElement('audio');
    return pickFallback(options.assetBaseUrl, (type) => probe.canPlayType(type));
  }

  function load(url: string, kind: ThemeSource, keepS = 0): void {
    if (!element) return;
    source = kind;
    status = 'loading';
    freshPlay = keepS < 1;
    const trimGain = kind === 'stream' ? dbToGain(THEME.streamGainDb) : 1;
    if (trim && context) trim.gain.setValueAtTime(trimGain, now());
    element.src = url;
    element.load();
    if (keepS > 0) {
      const at = keepS;
      element.addEventListener(
        'loadedmetadata',
        () => {
          if (element) element.currentTime = at;
        },
        { once: true },
      );
    }
    if (streamTimer) clearTimeout(streamTimer);
    streamTimer =
      kind === 'stream'
        ? setTimeout(() => {
            if (status === 'loading') failStream('stream timeout');
          }, THEME.streamTimeoutS * 1000)
        : null;
    apply();
  }

  function failStream(reason: string): void {
    error = reason;
    if (source !== 'stream') {
      status = 'failed';
      source = null;
      return;
    }
    const url = fallbackUrl();
    if (!url) {
      status = 'failed';
      source = null;
      return;
    }
    const keep = element && Number.isFinite(element.currentTime) ? element.currentTime : 0;
    load(url, 'fallback', keep);
  }

  function wantedLevel(): { level: number; lowpassHz: number; fadeS: number } {
    const win = winningClaim(claims);
    return {
      level: win ? Math.min(Math.max(win.claim.level, 0), 1) : 0,
      lowpassHz: win?.claim.lowpassHz ?? OPEN_HZ,
      fadeS: win?.claim.fadeS ?? MUSIC_FADES.radioOut,
    };
  }

  /** Push the current wishes into the graph and start or stop the element. */
  function apply(fadeOverride?: number): void {
    if (!context || !level || !filter || !master) return;
    const want = wantedLevel();
    const fade = Math.max(fadeOverride ?? want.fadeS, 0.02);
    const t = now();
    if (want.level !== levelNow) {
      level.gain.cancelScheduledValues(t);
      level.gain.setTargetAtTime(want.level, t, fade / 3);
      levelNow = want.level;
    }
    if (want.lowpassHz !== lowpassNow) {
      filter.frequency.cancelScheduledValues(t);
      filter.frequency.setTargetAtTime(want.lowpassHz, t, fade / 3);
      lowpassNow = want.lowpassHz;
    }
    master.gain.setTargetAtTime(masterGain(settings, muted), t, 0.08);
    const audible = want.level > 0 && masterGain(settings, muted) > 0;
    if (audible) {
      silentSince = null;
      if (element && element.paused && status !== 'failed' && !element.ended) {
        void element.play().catch((reason: unknown) => {
          error = reason instanceof Error ? reason.message : String(reason);
        });
      }
    } else if (silentSince === null) {
      silentSince = performance.now();
    }
  }

  /**
   * Set the position, then play on if a claim wants sound (a track that had ended or paused in
   * silence does not start by itself); before the metadata it waits for them.
   */
  function jump(target: number): void {
    const audio = element;
    if (!audio) return;
    const go = (): void => {
      audio.currentTime = target;
      silentSince = null;
      levelNow = Number.NaN;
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

  function attach(audio: HTMLAudioElement): void {
    audio.addEventListener('canplay', () => {
      if (status === 'loading') status = 'ready';
      if (streamTimer) clearTimeout(streamTimer);
      streamTimer = null;
    });
    audio.addEventListener('playing', () => {
      if (!freshPlay || !source) return;
      freshPlay = false;
      plays[source] += 1;
    });
    audio.addEventListener('error', () => {
      failStream(audio.error ? `media error ${audio.error.code}` : 'media error');
    });
    audio.addEventListener('ended', () => {
      for (const listener of listeners) listener();
    });
  }

  const player: ThemePlayer = {
    get available(): boolean {
      return status === 'ready' || status === 'loading';
    },
    get ended(): boolean {
      return element?.ended === true;
    },
    get failed(): boolean {
      return status === 'failed';
    },
    get source(): ThemeSource | null {
      return source;
    },
    get settings(): MusicSettings {
      return { ...settings };
    },
    durationS: THEME.durationS,
    unlock(): void {
      if (context) {
        void context.resume().catch(() => undefined);
        return;
      }
      if (muted) return;
      const Ctor = typeof window === 'undefined' ? undefined : window.AudioContext;
      if (!Ctor) {
        status = 'failed';
        return;
      }
      try {
        context = new Ctor();
        const audio = document.createElement('audio');
        audio.crossOrigin = 'anonymous';
        audio.preload = 'auto';
        element = audio;
        attach(audio);
        const node = context.createMediaElementSource(audio);
        trim = context.createGain();
        filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = OPEN_HZ;
        filter.Q.value = 0.7;
        level = context.createGain();
        level.gain.value = 0;
        duck = context.createGain();
        master = context.createGain();
        master.gain.value = masterGain(settings, muted);
        bus = context.createGain();
        node.connect(trim).connect(filter).connect(level).connect(duck);
        duck.connect(master).connect(bus);
        bus.connect(context.destination);
      } catch (reason) {
        error = reason instanceof Error ? reason.message : String(reason);
        status = 'failed';
        context = null;
        element = null;
        return;
      }
      if (options.source === 'local') {
        const url = fallbackUrl();
        if (url) load(url, 'fallback');
        else status = 'failed';
      } else {
        load(THEME.streamUrl, 'stream');
      }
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
        (before.lowpassHz ?? null) === (value.lowpassHz ?? null)
      ) {
        return;
      }
      claims.set(owner, value);
      apply();
    },
    seek(seconds: number): void {
      if (!element || !Number.isFinite(seconds)) return;
      const target = Math.min(Math.max(seconds, 0), THEME.durationS - 0.05);
      if (duck && context) {
        // A short dip hides the jump: down, jump, back up (setDuck restores it).
        const t = now();
        duck.gain.cancelScheduledValues(t);
        duck.gain.setValueAtTime(duck.gain.value, t);
        duck.gain.linearRampToValueAtTime(0.0001, t + MUSIC_FADES.seekDip);
        duck.gain.setTargetAtTime(duckNow, t + MUSIC_FADES.seekDip + 0.02, 0.12);
        setTimeout(() => jump(target), MUSIC_FADES.seekDip * 1000);
      } else {
        jump(target);
      }
    },
    positionS(): number {
      return element && Number.isFinite(element.currentTime) ? element.currentTime : 0;
    },
    restart(): void {
      if (!element || status === 'failed') return;
      if (source === 'stream') load(THEME.streamUrl, 'stream');
      else {
        freshPlay = true;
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
      apply();
    },
    setMuted(value: boolean): void {
      muted = value;
      apply();
    },
    onEnded(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update(): void {
      setDuck();
      if (!element || silentSince === null || element.paused) return;
      if (performance.now() - silentSince > MUSIC_FADES.pauseAfterS * 1000) element.pause();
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
      const lvl = level?.gain.value ?? 0;
      const dk = duck?.gain.value ?? 1;
      const trimGain = trim?.gain.value ?? 1;
      return {
        status,
        source,
        owner: win?.owner ?? null,
        positionS: player.positionS(),
        paused: element?.paused ?? true,
        gain: (master?.gain.value ?? 0) * lvl * dk * trimGain,
        level: lvl,
        duck: dk,
        lowpassHz: filter?.frequency.value ?? OPEN_HZ,
        settings: { ...settings },
        plays: { ...plays },
        error,
      };
    },
    dispose(): void {
      if (streamTimer) clearTimeout(streamTimer);
      element?.pause();
      element?.removeAttribute('src');
      element = null;
      if (context) void context.close().catch(() => undefined);
      context = null;
      listeners.clear();
    },
  };
  return player;
}
