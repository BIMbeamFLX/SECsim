/**
 * Talk engine: a pure reducer over beats, slides and choice cards (docs/MAPSKY.md), the save,
 * and which speaker's talk E offers where. No DOM, no clock: the same actions give the same
 * state.
 */
import type { GroundPoint } from '../npc/logic';
import type { PoolId } from './mapsky.data';
import { SPEAKERS, TALK_ORDER, TALKS } from './talks.data';
import type {
  Beat,
  Builder,
  ChoiceBeat,
  LineBeat,
  Screen,
  SpeakerId,
  TalkDef,
  TalkId,
} from './types';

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

/**
 * The voice clip of the next voiced line the talk reaches by Space alone, every choice card
 * answered by its auto pick; null when none is left on that path. The voice loads it ahead.
 */
export function nextVoice(state: TalkState): string | null {
  let at = state;
  // Each step moves on (beat, answer or slide), so the walk ends at the talk's end at the latest.
  for (;;) {
    const choice = openChoice(at);
    const next = reduceTalk(
      at,
      choice ? { type: 'choose', index: choice.autoPick } : { type: 'next' },
    );
    if (next === at || next.done) return null;
    at = next;
    const voice = currentLine(at)?.voice;
    if (voice) return voice;
  }
}

/**
 * On a talk's skip card: the index of its first voiced line at or after `from`, or -1. The skip
 * card's voiced lines speak one after the other, each once.
 */
export function bestVoiceAt(talk: TalkId, from: number): number {
  return TALKS[talk].best.findIndex((line, i) => i >= from && line.voice !== undefined);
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
  /**
   * The 0-based slide each talk was left on (Esc); a talk without one starts at its first. One
   * per talk: two speakers' talks can both be left half heard.
   */
  resume: Partial<Record<TalkId, number>>;
}

/** One false flag per talk of TALK_ORDER. */
const noFlags = (): Record<TalkId, boolean> =>
  Object.fromEntries(TALK_ORDER.map((id) => [id, false])) as Record<TalkId, boolean>;

export function emptyTalksSave(): TalksSave {
  return { v: 1, seen: noFlags(), skipped: noFlags(), resume: {} };
}

/** True for the id of a talk; ?talk=1 (the taxi's talk) and anything else are not. */
export const isTalkId = (value: unknown): value is TalkId =>
  typeof value === 'string' && (TALK_ORDER as readonly string[]).includes(value);

/**
 * The save from storage text; anything unreadable gives a fresh one. A talk the save does not
 * name (a save from before that talk existed) reads as neither seen nor skipped. A save from
 * before the per-talk slides kept one { talk, slide }: that talk still resumes there.
 */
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
    if (resume && typeof resume === 'object') {
      const slides = isTalkId(resume.talk) ? { [resume.talk]: resume.slide } : resume;
      for (const id of TALK_ORDER) {
        const slide = slides[id];
        const count = TALKS[id].slides.length;
        if (typeof slide === 'number' && Number.isInteger(slide) && slide >= 0 && slide < count) {
          save.resume[id] = slide;
        }
      }
    }
    return save;
  } catch {
    return save;
  }
}

/** True once a talk was seen to the end or skipped. */
export const talkDone = (save: TalksSave, id: TalkId): boolean => save.seen[id] || save.skipped[id];

/** The talk a speaker offers next: their first in TALK_ORDER not seen or skipped; else null. */
export function nextTalk(save: TalksSave, speaker: SpeakerId): TalkId | null {
  return TALK_ORDER.find((id) => TALKS[id].speaker === speaker && !talkDone(save, id)) ?? null;
}

/** Mapsky's T pool for the progress; the other speakers keep their NPC lines. */
export function poolFor(save: TalksSave): PoolId {
  if (talkDone(save, 'money')) return 'afterMoney';
  if (talkDone(save, 'pitch')) return 'afterPitch';
  return 'before';
}

/** Reach from a speaker inside which E offers a talk, metres. */
export const OFFER_M = 2.5;

/** Where each speaker stands; a speaker left out or at null is not placed (or hidden). */
export type SpeakerPoints = Readonly<Partial<Record<SpeakerId, GroundPoint | null>>>;

/**
 * The talk E would start here, or null: the next talk of the nearest speaker within OFFER_M
 * whose next talk allow() lets through. A speaker with nothing left, or whose next talk is
 * held, offers nothing and leaves the offer to the next speaker in reach.
 */
export function offerAt(
  save: TalksSave,
  player: GroundPoint,
  speakers: SpeakerPoints,
  riding: boolean,
  blocked: boolean,
  allow: (id: TalkId) => boolean = () => true,
): TalkId | null {
  if (riding || blocked) return null;
  const near = SPEAKERS.flatMap((speaker) => {
    const at = speakers[speaker];
    const distance = at ? Math.hypot(player.x - at.x, player.z - at.z) : Infinity;
    return distance <= OFFER_M ? [{ speaker, distance }] : [];
  }).sort((a, b) => a.distance - b.distance);
  for (const { speaker } of near) {
    const id = nextTalk(save, speaker);
    if (id && allow(id)) return id;
  }
  return null;
}

/** "Speaker: text", or the stage direction alone. */
export const lineText = (beat: LineBeat): string =>
  beat.speaker ? `${beat.speaker}: ${beat.text}` : beat.text;
