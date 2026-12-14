/**
 * The slide talks: E near a speaker opens their next talk as a slide overlay (talks.data.ts
 * lists them: Gigi's week 1 kick-off; Mapsky's pitch, then his talk, both from week 2,
 * docs/MAPSKY.md). gates.ts says which talk E may offer when. Keys are captured while it is
 * open. The quest log reads how a talk ended, and seen or skipped both count: learning stays
 * optional. The game asks update() each frame whether the talk takes the input, like the
 * lock-in. A line with a voice clip plays the speaker's own recorded words under it (voice.ts,
 * voice.data.ts): one clip at a time, never over the slide's recording, and always with subtitles.
 * Gigi's full deck can play automatically. The skip card speaks its voiced lines
 * one after another.
 */
import { readStored, writeStored } from '../collectibles/store';
import type { GroundPoint } from '../npc/logic';
import {
  bestVoiceAt,
  currentLine,
  isTalkId,
  linesOf,
  lineText,
  nextTalk,
  nextVoice,
  offerAt,
  openChoice,
  parseTalksSave,
  poolFor,
  reduceTalk,
  screenOf,
  type SpeakerPoints,
  startTalk,
  type TalkAction,
  type TalkState,
  type TalksSave,
} from './engine';
import { type TalkGateFacts, talkAllowed } from './gates';
import { MAPSKY_NPC, type PoolId, poolLines } from './mapsky.data';
import { SPEAKERS, TALK_ORDER, TALKS, UI } from './talks.data';
import type { LineBeat, SpeakerId, TalkId } from './types';
import { createTalkView, type TalkView } from './view';
import { createVoicePlayer, type VoiceAudio, voiceAllowed } from './voice';
import { VOICE_CLIPS, VOICE_ON, VOICE_TAG } from './voice.data';

/** Storage key of the talks. */
export const TALKS_KEY = 'secsim.talks.v1';

/** The talk named by ?talk=<id> (any TalkId), or null; ?talk=1 is the taxi's talk, not this. */
export function talkParam(search: string): TalkId | null {
  const value = new URLSearchParams(search).get('talk');
  return isTalkId(value) ? value : null;
}

/** What the talks need from the game. */
export interface TalksOptions {
  /** HUD element the overlay is added to. */
  container: HTMLElement;
  /** Where a speaker stands; null while the figure is not placed or hidden. */
  speakerAt(id: SpeakerId): GroundPoint | null;
  /** Swap an NPC's T lines (NpcSystem.setLines). */
  setLines(id: string, lines: readonly string[]): unknown;
  /** True while no talk may be offered, e.g. during a story beat or with the menu open. */
  blocked(): boolean;
  /**
   * Where the story and the quest log stand, for the gates (gates.ts): the kick-off only at
   * its step, Mapsky from week 2. Without it every talk is on offer.
   */
  progress?(): TalkGateFacts;
  /**
   * True while the sound is off: the session mute (?audio=0) or the sound-effects switch. A
   * talk's recording then stays silent and its button hidden, and no voice clip plays; default
   * false.
   */
  muted?(): boolean;
  /** False keeps every voice clip silent for the session (?voice=0, voiceParam); default true. */
  voice?: boolean;
  /** Base URL the voice clips load from (src/assets.ts); default "./". */
  assetBaseUrl?: string;
}

/** A talk's recording (TalkDef.audio): on its slide, in the talk, never with the sound off. */
export function audioPlayable(
  talk: TalkId,
  slide: number,
  mode: TalksDebugState['mode'],
  muted: boolean,
): boolean {
  const audio = TALKS[talk].audio;
  return audio !== undefined && slide === audio.slide && mode === 'talk' && !muted;
}

/** Snapshot for the debug API. */
export interface TalksDebugState {
  open: boolean;
  mode: 'closed' | 'talk' | 'skipped';
  talk: TalkId | null;
  slide: number;
  slides: number;
  beat: number;
  screen: { title: string; sub: string | null; art: string } | null;
  /** The line on screen, "Speaker: text". */
  line: string | null;
  /** Lines shown so far on this slide. */
  lines: string[];
  choice: { prompt: string; options: string[]; waitedS: number } | null;
  /**
   * The voice: the clip of the line on screen (loading or playing), whether it really plays,
   * and the clip loaded ahead for the next voiced line.
   */
  voice: { clip: string | null; speaking: boolean; ahead: string | null };
  builder: { open: boolean; text: string } | null;
  done: 'seen' | 'skipped' | null;
  /** E prompt the HUD shows now, or null. */
  prompt: string | null;
  /** Talk E starts here now (the prompt's talk); null away from every speaker or while open. */
  offer: TalkId | null;
  /** Per speaker, the talk E near them starts next by progress (gates aside); null when done. */
  next: Record<SpeakerId, TalkId | null>;
  /** Mapsky's T pool. */
  pool: PoolId;
  save: TalksSave;
}

/** Debug and test access, window.__secsim.talks. */
export interface TalksDebugApi {
  state(): TalksDebugState;
  /** Open a talk wherever the player is (resumes a saved slide of that talk). */
  start(id: TalkId): boolean;
  /** The next line (Space). */
  next(): TalksDebugState;
  /** Jump to a slide, 0-based. */
  slide(index: number): TalksDebugState;
  /** Answer an open choice card, 0-based. */
  choose(index: number): TalksDebugState;
  skip(): TalksDebugState;
  builder(on?: boolean): TalksDebugState;
  /** Leave like Esc: the slide is saved for this talk's next start. */
  close(): void;
  /** Forget every talk and the save. */
  reset(): void;
}

/** The talks of the running game. */
export interface Talks {
  /** One frame; true while a talk takes the input. */
  update(dt: number, player: GroundPoint, interact: boolean, riding: boolean): boolean;
  /** HUD hint near a speaker; null if none. */
  prompt(): string | null;
  readonly active: boolean;
  readonly debug: TalksDebugApi;
  dispose(): void;
}

/** True if a key press belongs to the talk: everything but modifier combinations. */
const capturesKey = (event: KeyboardEvent): boolean =>
  !(event.ctrlKey || event.metaKey || event.altKey);

/** The browser's audio element as the voice uses it; it starts loading at once. */
function audioElement(url: string): VoiceAudio {
  const element = new Audio(url);
  const audio: VoiceAudio = {
    play: () => element.play(),
    pause: () => element.pause(),
    onended: null,
    onerror: null,
  };
  element.onended = () => audio.onended?.();
  element.onerror = () => audio.onerror?.();
  return audio;
}

/** Keep the source script in the CDE. Pending lines and stage directions stay off screen. */
function isDraft(line: LineBeat): boolean {
  return line.speaker === 'Gigi' || (line.speaker === null && /^\(Gigi\b/.test(line.text));
}

function skipDrafts(at: TalkState): TalkState {
  if (at.talk === 'kickoff') return at;
  let line = currentLine(at);
  while (line && isDraft(line)) {
    at = reduceTalk(at, { type: 'next' });
    line = currentLine(at);
  }
  return at;
}

/** Create the talks; nothing shows until the player asks a speaker. */
export function createTalks(options: TalksOptions): Talks {
  let save = parseTalksSave(readStored(TALKS_KEY));
  let state: TalkState | null = null;
  let mode: TalksDebugState['mode'] = 'closed';
  let view: TalkView | null = null;
  let offer: TalkId | null = null;
  let pool = poolFor(save);
  function installPool(): void {
    options.setLines(MAPSKY_NPC.id, poolLines(pool).filter(line => !/^\(Gigi\b/.test(line)));
  }
  installPool();
  // One voice for every talk of this game. Outside a browser (node tests) there is no audio
  // element: no file is playable, and every line stays text.
  const probe = typeof Audio === 'undefined' ? null : new Audio();
  const voice = createVoicePlayer({
    clips: VOICE_CLIPS,
    on: VOICE_ON,
    assetBaseUrl: options.assetBaseUrl ?? './',
    muted: () => voiceSilent(),
    canPlay: (type) => probe?.canPlayType(type) ?? '',
    makeAudio: audioElement,
    onSpeech: () => paint(),
    onEnded: () => handOn(),
    onFailed: () => handOn(),
  });
  /**
   * Where the voice last followed the talk: mode, talk, slide, beat, answer line and, on the
   * skip card, how far its lines have spoken.
   */
  let voicedAt = '';
  let autoplay = false;
  let elapsedS = 0;
  /** On the skip card: its lines before this index have spoken (their clip played to the end). */
  let bestFrom = 0;

  function store(): void {
    writeStored(TALKS_KEY, JSON.stringify(save));
  }

  function swapPool(): void {
    const next = poolFor(save);
    if (next === pool) return;
    pool = next;
    installPool();
  }

  /**
   * True while no voice may play: the sound off, ?voice=0, the page hidden. The menu needs no
   * check: game.ts keeps it shut while a talk is open (menuBlocked).
   */
  function voiceSilent(): boolean {
    return (
      options.voice === false ||
      (options.muted?.() ?? false) ||
      document.visibilityState === 'hidden'
    );
  }

  /** The tag of the voice that really plays now, or null. */
  function voiceTag(): string | null {
    const id = voice.speaking() ? voice.current() : null;
    return id ? VOICE_TAG[VOICE_CLIPS[id].speaker] : null;
  }

  /** The tag a line shows while its clip plays; null if it has no clip that may play now. */
  function lineTag(line: LineBeat): string | null {
    if (!line.voice || !voiceAllowed(line.voice, VOICE_CLIPS, VOICE_ON, voiceSilent())) return null;
    return VOICE_TAG[VOICE_CLIPS[line.voice].speaker];
  }

  /**
   * Keeps the voice with the line on screen: a new line plays its clip (a line without one
   * stops the last), a choice card stops it, and the next voiced line on the auto path loads
   * ahead. The skip card stops the line's clip and speaks its own voiced lines, one after
   * another. A clip that starts stops the slide's recording.
   */
  function speak(): void {
    if (!state) return;
    const { slide, beat, choice } = state;
    const answer = [choice?.picked ?? '-', choice?.sub ?? 0];
    const at = [mode, state.talk, slide, beat, ...answer, bestFrom].join(':');
    if (at === voicedAt) return;
    voicedAt = at;
    elapsedS = 0;
    const { clip, ahead } = voiceAt(state);
    if (voice.play(clip)) view?.stopAudio();
    voice.preload(ahead);
  }

  /**
   * The clip to play now and the one to load ahead: in the talk, the line on screen's and the
   * next voiced line's on the auto path; on the skip card, its next voiced line's and the one
   * after that.
   */
  function voiceAt(at: TalkState): { clip: string | undefined; ahead: string | null } {
    if (mode === 'talk') return { clip: currentLine(at)?.voice, ahead: nextVoice(at) };
    const now = mode === 'skipped' ? bestVoiceAt(at.talk, bestFrom) : -1;
    if (now < 0) return { clip: undefined, ahead: null };
    const { best } = TALKS[at.talk];
    return { clip: best[now].voice, ahead: best[bestVoiceAt(at.talk, now + 1)]?.voice ?? null };
  }

  /**
   * A clip played to its end, or failed (its files broken, refused or silent too long). In the
   * talk nothing moves: the player goes on, the line stays text. On the skip card its next voiced
   * line speaks; the card stays until the player closes it.
   */
  function handOn(): void {
    if (mode !== 'skipped' || !state) return;
    const now = bestVoiceAt(state.talk, bestFrom);
    if (now < 0) return;
    bestFrom = now + 1;
    render();
  }

  /** On the skip card: the index of the line whose clip really plays now, or null. */
  function bestSpeaking(): number | null {
    if (mode !== 'skipped' || !state || !voice.speaking()) return null;
    const now = bestVoiceAt(state.talk, bestFrom);
    return now < 0 ? null : now;
  }

  /** A hidden page stops the voice; the line stays and the talk waits for the player. */
  function onVisibility(): void {
    if (document.visibilityState === 'hidden') voice.stop();
  }

  function render(): void {
    if (!view || !state) return;
    speak();
    paint();
  }

  function paint(): void {
    if (!view || !state) return;
    const talk = TALKS[state.talk];
    const screen = screenOf(state);
    const choice = openChoice(state);
    view.render({
      autoplay,
      audioAvailable: audioPlayable(state.talk, state.slide, mode, options.muted?.() ?? false),
      count: `${UI.slide} ${state.slide + 1} / ${talk.slides.length}`,
      screen,
      best: mode === 'skipped' ? talk.best : null,
      bestSpeaking: bestSpeaking(),
      bestTags: mode === 'skipped' ? talk.best.map(lineTag) : null,
      line: mode === 'skipped' ? null : currentLine(state),
      voice: voiceTag(),
      choice: choice && mode === 'talk' ? { prompt: choice.prompt, options: choice.options.map((o) => o.label) } : null,
      builder:
        mode === 'talk' && screen.builder
          ? {
              open: state.builder,
              text: screen.builder.text,
              confidence: UI.confidence[screen.builder.confidence],
              source: screen.builder.source ? `${UI.source} ${screen.builder.source}` : null,
            }
          : null,
    });
  }

  function finish(highlights: boolean): void {
    if (!state?.done) return;
    const id = state.talk;
    if (state.done === 'seen') save.seen[id] = true;
    else save.skipped[id] = true;
    delete save.resume[id];
    store();
    swapPool();
    if (state.done === 'skipped' && highlights) {
      mode = 'skipped';
      render();
    } else close(false);
  }

  function dispatch(action: TalkAction, highlights = true): void {
    if (!state || mode !== 'talk') return;
    const before = state;
    state = skipDrafts(reduceTalk(state, action));
    if (state === before) return;
    if (state.done) finish(highlights);
    else render();
  }

  function toggleAutoplay(): void {
    if (state?.talk !== 'kickoff' || mode !== 'talk') return;
    autoplay = !autoplay;
    paint();
  }

  /** S goes straight to the next objective. The highlights are a separate option. */
  function skip(): void {
    if (mode === 'skipped') close(false);
    else dispatch({ type: 'skip' }, state?.talk !== 'kickoff');
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (!capturesKey(event)) return;
    // The world, the HUD, the NPCs (T) and the scooter (E) must not see this key.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    const code = event.code;
    if (code === 'KeyS') return skip();
    if (mode === 'skipped') {
      if (code === 'Space' || code === 'Enter' || code === 'Escape' || code === 'KeyE') {
        close(false);
      }
      return;
    }
    if (code === 'KeyR') view?.toggleAudio();
    else if (code === 'Space' || code === 'Enter') dispatch({ type: 'next' });
    else if (code === 'ArrowRight' || code === 'KeyD') dispatch({ type: 'nextSlide' });
    else if (code === 'ArrowLeft' || code === 'KeyA') dispatch({ type: 'prevSlide' });
    else if (/^Digit[1-3]$/.test(code)) dispatch({ type: 'choose', index: Number(code.slice(5)) - 1 });
    else if (code === 'KeyB') dispatch({ type: 'builder' });
    else if (code === 'KeyP') toggleAutoplay();
    else if (code === 'Escape') close(true);
  }

  function open(id: TalkId): boolean {
    if (mode !== 'closed') return false;
    if (document.pointerLockElement) document.exitPointerLock();
    state = skipDrafts(startTalk(id, save.resume[id] ?? 0));
    mode = 'talk';
    view = createTalkView(
      options.container,
      {
        onNext: () => (mode === 'skipped' ? close(false) : dispatch({ type: 'next' })),
        onPrev: () => dispatch({ type: 'prevSlide' }),
        onNextSlide: () => dispatch({ type: 'nextSlide' }),
        onChoose: (index) => dispatch({ type: 'choose', index }),
        onBuilder: () => dispatch({ type: 'builder' }),
        onAutoplay: toggleAutoplay,
        onHighlights: () => dispatch({ type: 'skip' }),
        onSkip: skip,
        onLeave: () => close(true),
        onRecording: () => voice.stop(),
      },
      TALKS[id],
    );
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('visibilitychange', onVisibility);
    voicedAt = '';
    bestFrom = 0;
    render();
    return true;
  }

  /** Close the overlay; keep marks the slide this talk resumes from (each talk its own). */
  function close(keep: boolean): void {
    if (mode === 'closed') return;
    if (keep && mode === 'talk' && state && !state.done) {
      save.resume[state.talk] = state.slide;
      store();
    }
    mode = 'closed';
    autoplay = false;
    window.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('visibilitychange', onVisibility);
    view?.dispose();
    view = null;
    voice.release();
    voicedAt = '';
    bestFrom = 0;
  }

  /** Where every speaker stands this frame. */
  function speakerPoints(): SpeakerPoints {
    return Object.fromEntries(SPEAKERS.map((id) => [id, options.speakerAt(id)]));
  }

  function update(dt: number, player: GroundPoint, interact: boolean, riding: boolean): boolean {
    if (mode === 'closed') {
      offer = offerAt(save, player, speakerPoints(), riding, options.blocked(), (id) => {
        const facts = options.progress?.();
        return facts ? talkAllowed(id, facts) : true;
      });
      if (interact && offer) {
        open(offer);
        return true;
      }
      return false;
    }
    if (mode === 'talk' && state && document.visibilityState !== 'hidden') {
      if (!autoplay || openChoice(state)) {
        dispatch({ type: 'tick', dt });
      } else if (!state.builder) {
        const text = currentLine(state)?.text ?? '';
        elapsedS += dt;
        // Silent and unvoiced lines get reading time. A clip always runs to its end.
        if (elapsedS >= Math.max(2.4, text.length / 16) && !voice.current()) {
          dispatch({ type: 'next' });
        }
      }
    }
    // A clip that may no longer play stops at once (the sound switched off).
    if (voice.current() !== null && voiceSilent()) voice.stop();
    return true;
  }

  const snapshot = (): TalksDebugState => {
    const s = mode === 'closed' ? null : state;
    const screen = s ? screenOf(s) : null;
    const choice = s ? openChoice(s) : null;
    const now = s && mode === 'talk' ? currentLine(s) : null;
    const offered = mode === 'closed' ? offer : null;
    return {
      open: mode !== 'closed',
      mode,
      talk: s?.talk ?? null,
      slide: s?.slide ?? 0,
      slides: s ? TALKS[s.talk].slides.length : 0,
      beat: s?.beat ?? 0,
      screen: screen ? { title: screen.title, sub: screen.sub ?? null, art: screen.art } : null,
      line: now ? lineText(now) : null,
      lines: s && mode === 'talk' ? linesOf(s).filter(l => s.talk === 'kickoff' || !isDraft(l)).map(lineText) : [],
      choice:
        choice && s?.choice
          ? { prompt: choice.prompt, options: choice.options.map((o) => o.label), waitedS: s.choice.waitedS }
          : null,
      voice: { clip: voice.current(), speaking: voice.speaking(), ahead: voice.preloaded() },
      builder: s && screen?.builder ? { open: s.builder, text: screen.builder.text } : null,
      done: s?.done ?? null,
      prompt: offered ? TALKS[offered].prompt : null,
      offer: offered,
      next: Object.fromEntries(SPEAKERS.map((id) => [id, nextTalk(save, id)])) as Record<
        SpeakerId,
        TalkId | null
      >,
      pool,
      save: structuredClone(save),
    };
  };

  const debug: TalksDebugApi = {
    state: snapshot,
    start: (id) => (TALK_ORDER.includes(id) ? open(id) : false),
    next: () => {
      dispatch({ type: 'next' });
      return snapshot();
    },
    slide: (index) => {
      if (state && mode === 'talk') {
        const target = Math.max(0, Math.min(Math.floor(Number(index)) || 0, TALKS[state.talk].slides.length - 1));
        state = { ...skipDrafts(startTalk(state.talk, target)), builder: state.builder };
        render();
      }
      return snapshot();
    },
    choose: (index) => {
      dispatch({ type: 'choose', index: Number(index) });
      return snapshot();
    },
    skip: () => {
      dispatch({ type: 'skip' });
      return snapshot();
    },
    builder: (on) => {
      dispatch(on === undefined ? { type: 'builder' } : { type: 'builder', on: Boolean(on) });
      return snapshot();
    },
    close: () => close(true),
    reset: () => {
      close(false);
      save = parseTalksSave(null);
      state = null;
      store();
      swapPool();
    },
  };

  return {
    update,
    prompt: () => (mode === 'closed' && offer ? TALKS[offer].prompt : null),
    get active(): boolean {
      return mode !== 'closed';
    },
    debug,
    dispose(): void {
      close(true);
    },
  };
}
