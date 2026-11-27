/**
 * Talk engine: a pure reducer over beats, slides and choice cards (docs/MAPSKY.md). No DOM, no
 * clock: the same actions give the same state.
 */
import {
  type Beat,
  type Builder,
  type ChoiceBeat,
  type LineBeat,
  type Screen,
  type TalkDef,
  type TalkId,
  TALK_ORDER,
  TALKS,
} from './mapsky.data';

export interface TalkState {
  talk: TalkId;
  slide: number;
  beat: number;
  /** Set while the current beat is a choice card: the answer and its line, and the wait. */
  choice: { picked: number | null; sub: number; waitedS: number } | null;
  builder: boolean;
  done: 'seen' | 'skipped' | null;
}

export type TalkAction =
  | { type: 'next' }
  | { type: 'nextSlide' }
  | { type: 'prevSlide' }
  | { type: 'choose'; index: number }
  | { type: 'tick'; dt: number }
  | { type: 'skip' }
  | { type: 'builder'; on?: boolean };

export const isChoice = (beat: Beat | undefined): beat is ChoiceBeat =>
  beat !== undefined && 'choice' in beat;

const talkOf = (state: TalkState): TalkDef => TALKS[state.talk];

/** State at the first beat of a slide (clamped). */
export function startTalk(talk: TalkId, slide = 0): TalkState {
  const count = TALKS[talk].slides.length;
  const at = Number.isInteger(slide) ? Math.min(Math.max(slide, 0), count - 1) : 0;
  return atBeat({ talk, slide: at, beat: 0, choice: null, builder: false, done: null }, 0);
}

function atBeat(state: TalkState, beat: number): TalkState {
  const beats = talkOf(state).slides[state.slide].beats;
  const choice = isChoice(beats[beat]) ? { picked: null, sub: 0, waitedS: 0 } : null;
  return { ...state, beat, choice };
}

function toSlide(state: TalkState, slide: number): TalkState {
  const count = talkOf(state).slides.length;
  if (slide >= count) return { ...state, choice: null, done: 'seen' };
  return atBeat({ ...state, slide: Math.max(slide, 0) }, 0);
}

function advance(state: TalkState): TalkState {
  const beats = talkOf(state).slides[state.slide].beats;
  if (state.beat + 1 < beats.length) return atBeat(state, state.beat + 1);
  return toSlide(state, state.slide + 1);
}

function choose(state: TalkState, index: number): TalkState {
  const beat = talkOf(state).slides[state.slide].beats[state.beat];
  if (!isChoice(beat) || !state.choice || state.choice.picked !== null) return state;
  if (!Number.isInteger(index) || index < 0 || index >= beat.choice.options.length) return state;
  return { ...state, choice: { ...state.choice, picked: index, sub: 0 } };
}

/** One step; a finished talk ignores everything but the Builder toggle. */
export function reduceTalk(state: TalkState, action: TalkAction): TalkState {
  if (action.type === 'builder') return { ...state, builder: action.on ?? !state.builder };
  if (state.done) return state;
  switch (action.type) {
    case 'next': {
      const beat = talkOf(state).slides[state.slide].beats[state.beat];
      if (isChoice(beat) && state.choice) {
        // A choice card holds the talk until someone answers.
        if (state.choice.picked === null) return state;
        const option = beat.choice.options[state.choice.picked];
        if (state.choice.sub + 1 < option.beats.length) {
          return { ...state, choice: { ...state.choice, sub: state.choice.sub + 1 } };
        }
      }
      return advance(state);
    }
    case 'nextSlide':
      return toSlide(state, state.slide + 1);
    case 'prevSlide':
      return toSlide(state, Math.max(state.slide - 1, 0));
    case 'choose':
      return choose(state, action.index);
    case 'tick': {
      const beat = talkOf(state).slides[state.slide].beats[state.beat];
      if (!isChoice(beat) || !state.choice || state.choice.picked !== null) return state;
      const waitedS = state.choice.waitedS + Math.max(Number(action.dt) || 0, 0);
      const waiting = { ...state, choice: { ...state.choice, waitedS } };
      return waitedS >= beat.choice.autoAfterS ? choose(waiting, beat.choice.autoPick) : waiting;
    }
    case 'skip':
      return { ...state, choice: null, done: 'skipped' };
  }
}

/** Apply actions one after the other. */
export function replayTalk(start: TalkState, actions: readonly TalkAction[]): TalkState {
  return actions.reduce(reduceTalk, start);
}

/** Line beats shown so far on this slide, in order (choice answers included). */
export function linesOf(state: TalkState): LineBeat[] {
  const beats = talkOf(state).slides[state.slide].beats;
  const out: LineBeat[] = [];
  const last = state.done ? beats.length - 1 : state.beat;
  for (let i = 0; i <= last && i < beats.length; i += 1) {
    const beat = beats[i];
    if (!isChoice(beat)) {
      out.push(beat);
      continue;
    }
    // An answered card earlier on the slide is not kept; only the open one shows its answer.
    if (i < state.beat || !state.choice || state.choice.picked === null) continue;
    out.push(...beat.choice.options[state.choice.picked].beats.slice(0, state.choice.sub + 1));
  }
  return out;
}

/** The line on screen now, or null while a choice card waits. */
export function currentLine(state: TalkState): LineBeat | null {
  if (state.done) return null;
  const beat = talkOf(state).slides[state.slide].beats[state.beat];
  if (isChoice(beat)) {
    if (!state.choice || state.choice.picked === null) return null;
    return beat.choice.options[state.choice.picked].beats[state.choice.sub] ?? null;
  }
  return beat;
}

/** The open choice card, or null. */
export function openChoice(state: TalkState): ChoiceBeat['choice'] | null {
  if (state.done || !state.choice || state.choice.picked !== null) return null;
  const beat = talkOf(state).slides[state.slide].beats[state.beat];
  return isChoice(beat) ? beat.choice : null;
}

/** What the projector shows: the slide, or the last screen swap at or before this beat. */
export function screenOf(state: TalkState): Screen & { builder?: Builder } {
  const slide = talkOf(state).slides[state.slide];
  let screen: Screen = slide.screen;
  let builder = slide.builder;
  for (let i = 0; i <= state.beat && i < slide.beats.length; i += 1) {
    const beat = slide.beats[i];
    if (isChoice(beat) || !beat.screen) continue;
    screen = beat.screen;
    if (beat.screen.builder) builder = beat.screen.builder;
  }
  return builder ? { ...screen, builder } : { ...screen };
}

/** The save of the talks, `secsim.talks.v1`. */
export interface TalksSave {
  v: 1;
  seen: Record<TalkId, boolean>;
  skipped: Record<TalkId, boolean>;
  resume: { talk: TalkId; slide: number } | null;
}

export function emptyTalksSave(): TalksSave {
  return {
    v: 1,
    seen: { pitch: false, money: false },
    skipped: { pitch: false, money: false },
    resume: null,
  };
}

const isTalkId = (value: unknown): value is TalkId =>
  typeof value === 'string' && (TALK_ORDER as readonly string[]).includes(value);

/** The save from storage text; anything unreadable gives a fresh one. */
export function parseTalksSave(text: string | null): TalksSave {
  const save = emptyTalksSave();
  if (!text) return save;
  try {
    const value = JSON.parse(text) as Record<string, unknown> | null;
    if (!value || typeof value !== 'object' || value.v !== 1) return save;
    for (const id of TALK_ORDER) {
      const seen = value.seen as Record<string, unknown> | undefined;
      const skipped = value.skipped as Record<string, unknown> | undefined;
      save.seen[id] = typeof seen === 'object' && seen !== null && seen[id] === true;
      save.skipped[id] = typeof skipped === 'object' && skipped !== null && skipped[id] === true;
    }
    const resume = value.resume as Record<string, unknown> | null | undefined;
    if (resume && typeof resume === 'object' && isTalkId(resume.talk)) {
      const slide = resume.slide;
      const count = TALKS[resume.talk].slides.length;
      if (typeof slide === 'number' && Number.isInteger(slide) && slide >= 0 && slide < count) {
        save.resume = { talk: resume.talk, slide };
      }
    }
    return save;
  } catch {
    return save;
  }
}

/** True once a talk was seen to the end or skipped. */
export const talkDone = (save: TalksSave, id: TalkId): boolean => save.seen[id] || save.skipped[id];

/** The talk Mapsky offers next: pitch, then money; null after both. */
export function nextTalk(save: TalksSave): TalkId | null {
  return TALK_ORDER.find((id) => !talkDone(save, id)) ?? null;
}

/** Mapsky's T pool for the progress. */
export function poolFor(save: TalksSave): 'before' | 'afterPitch' | 'afterMoney' {
  if (talkDone(save, 'money')) return 'afterMoney';
  if (talkDone(save, 'pitch')) return 'afterPitch';
  return 'before';
}

/** Reach from Mapsky inside which E offers a talk, metres. */
export const OFFER_M = 2.5;

/** The talk E would start here, or null. */
export function offerAt(
  save: TalksSave,
  player: { x: number; z: number },
  mapsky: { x: number; z: number } | null,
  riding: boolean,
  blocked: boolean,
): TalkId | null {
  if (!mapsky || riding || blocked) return null;
  if (Math.hypot(player.x - mapsky.x, player.z - mapsky.z) > OFFER_M) return null;
  return nextTalk(save);
}

/** "Speaker: text", or the stage direction alone. */
export const lineText = (beat: LineBeat): string =>
  beat.speaker ? `${beat.speaker}: ${beat.text}` : beat.text;
