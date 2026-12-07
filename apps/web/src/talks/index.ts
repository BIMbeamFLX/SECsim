/**
 * Mapsky's talks (docs/MAPSKY.md): E near Mapsky in the cowork courtyard opens his W1 pitch,
 * then his W2 talk, as a slide overlay. Keys are captured while it is open. Nothing else in the
 * game depends on a talk: learning stays optional. The game asks update() each frame whether
 * the talk takes the input, like the lock-in.
 */
import { readStored, writeStored } from '../collectibles/store';
import type { GroundPoint } from '../npc/logic';
import {
  currentLine,
  linesOf,
  lineText,
  nextTalk,
  offerAt,
  openChoice,
  parseTalksSave,
  poolFor,
  reduceTalk,
  screenOf,
  startTalk,
  type TalkAction,
  type TalkState,
  type TalksSave,
} from './engine';
import { MAPSKY_NPC, poolLines, TALK_ORDER, TALKS, type TalkId, UI } from './mapsky.data';
import { createTalkView, type TalkView } from './view';

/** Storage key of the talks. */
export const TALKS_KEY = 'secsim.talks.v1';

/** The talk named by ?talk=pitch|money, or null. */
export function talkParam(search: string): TalkId | null {
  const value = new URLSearchParams(search).get('talk');
  return value !== null && (TALK_ORDER as readonly string[]).includes(value)
    ? (value as TalkId)
    : null;
}

/** What the talks need from the game. */
export interface TalksOptions {
  /** HUD element the overlay is added to. */
  container: HTMLElement;
  /** Where Mapsky stands; null while he is not placed or hidden. */
  mapskyAt(): GroundPoint | null;
  /** Swap an NPC's T lines (NpcSystem.setLines). */
  setLines(id: string, lines: readonly string[]): unknown;
  /** True while no talk may be offered, e.g. during a story beat or with the menu open. */
  blocked(): boolean;
  /** False keeps a talk off the E offer, e.g. week 2's talk during week 1; default all. */
  allow?(id: TalkId): boolean;
  /**
   * True while the sound is off: the session mute (?audio=0) or the sound-effects switch. The
   * recorded pitch then stays silent and its button hidden; default false.
   */
  muted?(): boolean;
}

/** The recorded pitch: on the pitch's opening slide, in the talk, never with the sound off. */
export function pitchPlayable(
  talk: TalkId,
  slide: number,
  mode: TalksDebugState['mode'],
  muted: boolean,
): boolean {
  return talk === 'pitch' && slide === 0 && mode === 'talk' && !muted;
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
  builder: { open: boolean; text: string } | null;
  done: 'seen' | 'skipped' | null;
  /** E prompt the HUD shows now, or null. */
  prompt: string | null;
  /** Talk E near Mapsky would start; null after both. */
  offer: TalkId | null;
  pool: 'before' | 'afterPitch' | 'afterMoney';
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
  /** Leave like Esc: the slide is saved for the next start. */
  close(): void;
  /** Forget both talks and the save. */
  reset(): void;
}

/** The talks of the running game. */
export interface Talks {
  /** One frame; true while a talk takes the input. */
  update(dt: number, player: GroundPoint, interact: boolean, riding: boolean): boolean;
  /** HUD hint near Mapsky; null if none. */
  prompt(): string | null;
  readonly active: boolean;
  readonly debug: TalksDebugApi;
  dispose(): void;
}

/** True if a key press belongs to the talk: everything but modifier combinations. */
const capturesKey = (event: KeyboardEvent): boolean =>
  !(event.ctrlKey || event.metaKey || event.altKey);

/** Create the talks; nothing shows until the player asks Mapsky. */
export function createTalks(options: TalksOptions): Talks {
  let save = parseTalksSave(readStored(TALKS_KEY));
  let state: TalkState | null = null;
  let mode: TalksDebugState['mode'] = 'closed';
  let view: TalkView | null = null;
  let offer: TalkId | null = null;
  let pool = poolFor(save);
  options.setLines(MAPSKY_NPC.id, poolLines(pool));

  function store(): void {
    writeStored(TALKS_KEY, JSON.stringify(save));
  }

  function swapPool(): void {
    const next = poolFor(save);
    if (next === pool) return;
    pool = next;
    options.setLines(MAPSKY_NPC.id, poolLines(pool));
  }

  function render(): void {
    if (!view || !state) return;
    const talk = TALKS[state.talk];
    const screen = screenOf(state);
    const choice = openChoice(state);
    view.render({
      pitchAvailable: pitchPlayable(state.talk, state.slide, mode, options.muted?.() ?? false),
      card: talk.card,
      count: `${UI.slide} ${state.slide + 1} / ${talk.slides.length}`,
      screen,
      best: mode === 'skipped' ? talk.best : null,
      line: mode === 'skipped' ? null : currentLine(state),
      choice: choice && mode === 'talk' ? { prompt: choice.prompt, options: choice.options.map((o) => o.label) } : null,
      builder:
        mode === 'talk' && screen.builder
          ? {
              open: state.builder,
              text: screen.builder.text,
              confidence: UI.confidence[screen.builder.confidence],
            }
          : null,
    });
  }

  function finish(): void {
    if (!state?.done) return;
    const id = state.talk;
    if (state.done === 'seen') save.seen[id] = true;
    else save.skipped[id] = true;
    if (save.resume?.talk === id) save.resume = null;
    store();
    swapPool();
    if (state.done === 'skipped') {
      mode = 'skipped';
      render();
    } else close(false);
  }

  function dispatch(action: TalkAction): void {
    if (!state || mode !== 'talk') return;
    const before = state;
    state = reduceTalk(state, action);
    if (state === before) return;
    if (state.done) finish();
    else render();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (!capturesKey(event)) return;
    // The world, the HUD, the NPCs (T) and the scooter (E) must not see this key.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    const code = event.code;
    if (mode === 'skipped') {
      if (code === 'Space' || code === 'Enter' || code === 'Escape' || code === 'KeyE') {
        close(false);
      }
      return;
    }
    if (code === 'KeyR') view?.togglePitch();
    else if (code === 'Space' || code === 'Enter') dispatch({ type: 'next' });
    else if (code === 'ArrowRight' || code === 'KeyD') dispatch({ type: 'nextSlide' });
    else if (code === 'ArrowLeft' || code === 'KeyA') dispatch({ type: 'prevSlide' });
    else if (/^Digit[1-3]$/.test(code)) dispatch({ type: 'choose', index: Number(code.slice(5)) - 1 });
    else if (code === 'KeyB') dispatch({ type: 'builder' });
    else if (code === 'KeyS') dispatch({ type: 'skip' });
    else if (code === 'Escape') close(true);
  }

  function open(id: TalkId): boolean {
    if (mode !== 'closed') return false;
    if (document.pointerLockElement) document.exitPointerLock();
    const resume = save.resume?.talk === id ? save.resume.slide : 0;
    state = startTalk(id, resume);
    mode = 'talk';
    view = createTalkView(options.container, {
      onNext: () => (mode === 'skipped' ? close(false) : dispatch({ type: 'next' })),
      onPrev: () => dispatch({ type: 'prevSlide' }),
      onNextSlide: () => dispatch({ type: 'nextSlide' }),
      onChoose: (index) => dispatch({ type: 'choose', index }),
      onBuilder: () => dispatch({ type: 'builder' }),
      onSkip: () => dispatch({ type: 'skip' }),
      onLeave: () => close(true),
    });
    window.addEventListener('keydown', onKeyDown, true);
    render();
    return true;
  }

  /** Close the overlay; keep marks the slide to resume from. */
  function close(keep: boolean): void {
    if (mode === 'closed') return;
    if (keep && mode === 'talk' && state && !state.done) {
      save.resume = { talk: state.talk, slide: state.slide };
      store();
    }
    mode = 'closed';
    window.removeEventListener('keydown', onKeyDown, true);
    view?.dispose();
    view = null;
  }

  function update(dt: number, player: GroundPoint, interact: boolean, riding: boolean): boolean {
    if (mode === 'closed') {
      offer = offerAt(save, player, options.mapskyAt(), riding, options.blocked());
      if (offer && options.allow && !options.allow(offer)) offer = null;
      if (interact && offer) {
        open(offer);
        return true;
      }
      return false;
    }
    dispatch({ type: 'tick', dt });
    return true;
  }

  const snapshot = (): TalksDebugState => {
    const s = mode === 'closed' ? null : state;
    const screen = s ? screenOf(s) : null;
    const choice = s ? openChoice(s) : null;
    const now = s && mode === 'talk' ? currentLine(s) : null;
    return {
      open: mode !== 'closed',
      mode,
      talk: s?.talk ?? null,
      slide: s?.slide ?? 0,
      slides: s ? TALKS[s.talk].slides.length : 0,
      beat: s?.beat ?? 0,
      screen: screen ? { title: screen.title, sub: screen.sub ?? null, art: screen.art } : null,
      line: now ? lineText(now) : null,
      lines: s && mode === 'talk' ? linesOf(s).map(lineText) : [],
      choice:
        choice && s?.choice
          ? { prompt: choice.prompt, options: choice.options.map((o) => o.label), waitedS: s.choice.waitedS }
          : null,
      builder: s && screen?.builder ? { open: s.builder, text: screen.builder.text } : null,
      done: s?.done ?? null,
      prompt: mode === 'closed' && offer ? UI.prompts[offer] : null,
      offer: nextTalk(save),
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
        state = { ...startTalk(state.talk, target), builder: state.builder };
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
    prompt: () => (mode === 'closed' && offer ? UI.prompts[offer] : null),
    get active(): boolean {
      return mode !== 'closed';
    },
    debug,
    dispose(): void {
      close(true);
    },
  };
}
