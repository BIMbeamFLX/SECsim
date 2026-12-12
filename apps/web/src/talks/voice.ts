/**
 * Voice clips: a speaker's own recorded words, played under the line they say. The clip table
 * is data (voice.data.ts, from tools/assets/voice.json, cut by tools/assets/voice.py); this
 * module picks a file the browser can play, plays one clip at a time, loads the next voiced line
 * ahead and tells when a clip ended by itself or failed. No DOM: the talk passes the audio
 * element in. With the sound off, the speaker's voice switched off, no playable file or a file
 * that fails (after the next playable file, tried once), the line simply stays text.
 */

/** One file of a clip, below the asset base, with its MIME type for canPlayType. */
export interface VoiceFile {
  path: string;
  type: string;
}

/** A clip: who speaks, the exact words (the line's text), its length and its files. */
export interface VoiceClip {
  speaker: string;
  text: string;
  durationS: number;
  files: readonly VoiceFile[];
}

/**
 * Seconds past a clip's length that its file may take to start playing; a file still silent
 * then counts as failed (a stalled or held download never fires an error).
 */
export const VOICE_GRACE_S = 3;

/** Every file the browser can play, in the clip's order, as URLs below the asset base. */
export function playableVoiceUrls(
  clip: VoiceClip,
  assetBaseUrl: string,
  canPlay: (type: string) => string,
): string[] {
  const base = assetBaseUrl.endsWith('/') ? assetBaseUrl : `${assetBaseUrl}/`;
  return clip.files.filter((item) => canPlay(item.type) !== '').map((item) => base + item.path);
}

/** The first file the browser can play, as a URL below the asset base; null if none. */
export function pickVoiceUrl(
  clip: VoiceClip,
  assetBaseUrl: string,
  canPlay: (type: string) => string,
): string | null {
  return playableVoiceUrls(clip, assetBaseUrl, canPlay)[0] ?? null;
}

/** Runs a function after some milliseconds unless the returned cancel runs first. */
export type VoiceTimer = (ms: number, run: () => void) => () => void;

function afterMs(ms: number, run: () => void): () => void {
  const handle = setTimeout(run, ms);
  return () => clearTimeout(handle);
}

/** The part of an audio element the player uses; tests pass a fake. */
export interface VoiceAudio {
  play(): Promise<void>;
  pause(): void;
  onended: (() => void) | null;
  onerror: (() => void) | null;
}

export interface VoicePlayerOptions {
  clips: Readonly<Record<string, VoiceClip>>;
  /** Speakers whose voice may play, the switch per speaker: false silences all their clips. */
  on: Readonly<Record<string, boolean>>;
  assetBaseUrl: string;
  /** True while no voice may play (the sound off, the session's ?voice=0, the page hidden). */
  muted: () => boolean;
  canPlay: (type: string) => string;
  /** A new audio element for a URL; it starts loading at once (preload "auto"). */
  makeAudio: (url: string) => VoiceAudio;
  /** Told when a clip really starts (its play() resolved) and when it stops or ends. */
  onSpeech?: (speaking: boolean) => void;
  /**
   * Told when a clip played to its end by itself, after the player let go of it; never for a
   * clip stopped, replaced, refused or failed. The skip card hands on to its next voiced line.
   */
  onEnded?: (id: string) => void;
  /**
   * Told when a clip failed, after the player let go of it: its file gave an error, a refused
   * play() or no sound within the clip's length plus VOICE_GRACE_S, and so did the next
   * playable file, tried once if the first never sounded. Never for a clip stopped or replaced.
   * The skip card hands on as after an end, so one broken file does not silence the rest.
   */
  onFailed?: (id: string) => void;
  /** The clock of the start check; tests pass their own. Default: setTimeout. */
  after?: VoiceTimer;
}

export interface VoicePlayer {
  /** Plays a line's clip if it may play, after stopping any other; true when it started. */
  play(id: string | undefined): boolean;
  /**
   * Loads a clip ahead without playing it, the next voiced line's: one element at most, which
   * play() takes when that line comes. No id, or a clip that may not play, lets go of it.
   */
  preload(id: string | null | undefined): void;
  /** Stops the clip that plays, if any; the clip loaded ahead stays. */
  stop(): void;
  /** Stops the clip and lets go of the one loaded ahead: the talk closed. */
  release(): void;
  /** Id of the clip started last, not stopped, ended or failed (loading or playing), or null. */
  current(): string | null;
  /** True while a clip really plays: its play() resolved, and it has not ended or stopped. */
  speaking(): boolean;
  /** Id of the clip loaded ahead, or null. */
  preloaded(): string | null;
}

/** True when a clip may play: known, its speaker's voice on, the sound on. */
export function voiceAllowed(
  id: string | undefined,
  clips: Readonly<Record<string, VoiceClip>>,
  on: Readonly<Record<string, boolean>>,
  muted: boolean,
): boolean {
  if (!id || muted) return false;
  const clip = clips[id];
  return clip !== undefined && on[clip.speaker] === true;
}

/**
 * One clip at a time and one ahead; a new line, a closed talk or a failed file stops it. A file
 * that fails before it sounds hands over to the clip's next playable file, once.
 */
export function createVoicePlayer(options: VoicePlayerOptions): VoicePlayer {
  const after = options.after ?? afterMs;
  let audio: VoiceAudio | null = null;
  let playing: string | null = null;
  let speaking = false;
  /** Cancels the start check of the file that plays. */
  let unwatch: (() => void) | null = null;
  let ahead: { id: string; url: string; audio: VoiceAudio } | null = null;

  /** The URLs a clip may play from now, the first one first; none while it may not play. */
  function urlsOf(id: string | null | undefined): string[] {
    if (!id || !voiceAllowed(id, options.clips, options.on, options.muted())) return [];
    return playableVoiceUrls(options.clips[id], options.assetBaseUrl, options.canPlay);
  }

  /** Lets go of the file that plays, without a word to anyone. */
  function drop(): VoiceAudio | null {
    const take = audio;
    audio = null;
    unwatch?.();
    unwatch = null;
    if (take) {
      take.onended = null;
      take.onerror = null;
      take.pause();
    }
    return take;
  }

  function stop(): void {
    const was = speaking;
    drop();
    playing = null;
    speaking = false;
    if (was) options.onSpeech?.(false);
  }

  /** Plays one file of a clip: its end, or its failure after the retry, goes to the talk. */
  function start(id: string, urls: readonly string[], index: number, take: VoiceAudio): void {
    const fail = (): void => {
      if (audio !== take) return;
      const next = urls[index + 1];
      if (index === 0 && next !== undefined && !speaking) {
        drop();
        start(id, urls, 1, options.makeAudio(next));
        return;
      }
      stop();
      options.onFailed?.(id);
    };
    audio = take;
    playing = id;
    take.onended = () => {
      if (audio !== take) return;
      stop();
      options.onEnded?.(id);
    };
    take.onerror = fail;
    unwatch = after((options.clips[id].durationS + VOICE_GRACE_S) * 1000, fail);
    take.play().then(() => {
      if (audio !== take || speaking) return;
      unwatch?.();
      unwatch = null;
      speaking = true;
      options.onSpeech?.(true);
    }, fail);
  }

  function play(id: string | undefined): boolean {
    stop();
    const urls = urlsOf(id);
    if (!id || urls.length === 0) return false;
    const loaded = ahead?.id === id && ahead.url === urls[0] ? ahead.audio : null;
    if (loaded) ahead = null;
    start(id, urls, 0, loaded ?? options.makeAudio(urls[0]));
    return true;
  }

  function preload(id: string | null | undefined): void {
    const url = urlsOf(id)[0];
    if (!id || !url) {
      ahead = null;
      return;
    }
    if (ahead?.id === id && ahead.url === url) return;
    ahead = { id, url, audio: options.makeAudio(url) };
  }

  return {
    play,
    preload,
    stop,
    release(): void {
      stop();
      ahead = null;
    },
    current: () => playing,
    speaking: () => speaking,
    preloaded: () => ahead?.id ?? null,
  };
}
