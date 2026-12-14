/**
 * The voice in a running talk (talks/index.ts): a line's clip plays when the line shows and
 * stops on the next line, a choice card, the skip card, Esc, a hidden page or the slide's
 * recording; the voice tag shows only while the clip really plays; the talk never moves on by
 * itself; the next voiced line on the auto path loads ahead; the skip card speaks its voiced
 * lines one after another until it closes, past a clip that fails as past one that ends; the
 * menu never opens over a talk. The talk and the clip table are small fixtures here (the real
 * kick-off's lines change with its deck), the overlay is a mock that records what it is given,
 * and Audio is a fake.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTalks, type Talks, type TalksOptions } from '../src/talks';
import {
  bestVoiceAt,
  nextVoice,
  reduceTalk,
  startTalk,
  type TalkState,
} from '../src/talks/engine';
import type { TalkDef } from '../src/talks/types';
import type { TalkViewHandlers, TalkViewModel } from '../src/talks/view';
import type { VoiceClip } from '../src/talks/voice';

const fx = vi.hoisted(() => {
  const G = 'Gigi';
  const clip = (name: string, text: string): VoiceClip => ({
    speaker: 'gigi',
    text,
    durationS: 2,
    files: [{ path: `assets/audio/voice/gigi/${name}.ogg`, type: 'audio/ogg; codecs=opus' }],
  });
  const CLIPS: Record<string, VoiceClip> = {
    'gigi-not-steal': clip('not-steal', 'In short, you shall not steal.'),
    'gigi-separation': clip('separation', 'Bitcoin is about the separation of money and state.'),
    'gigi-keys': clip('keys', 'Your keys, your coins.'),
    'gigi-rabbit': clip('rabbit', 'Follow the white rabbit.'),
  };
  const TALK: TalkDef = {
    id: 'kickoff',
    speaker: 'gigi',
    title: 'Fixture',
    card: 'FIXTURE',
    prompt: 'E · fixture',
    footer: { brand: 'SEC', note: 'FIXTURE' },
    slides: [
      {
        screen: { title: 'ONE', art: 'kickoff-title' },
        beats: [
          { speaker: G, text: CLIPS['gigi-not-steal'].text, voice: 'gigi-not-steal' },
          { speaker: 'Jin', text: 'Coffee is self-serve.' },
          { speaker: G, text: CLIPS['gigi-separation'].text, voice: 'gigi-separation' },
        ],
      },
      {
        screen: { title: 'TWO', art: 'kickoff-where' },
        beats: [
          {
            choice: {
              prompt: 'Who holds your keys?',
              options: [
                {
                  label: 'Me',
                  beats: [{ speaker: G, text: CLIPS['gigi-keys'].text, voice: 'gigi-keys' }],
                },
                {
                  label: 'A bank',
                  beats: [{ speaker: 'Franchovy', text: 'A bank holds a promise.' }],
                },
              ],
              autoAfterS: 20,
              autoPick: 0,
            },
          },
          { speaker: null, text: '(A white rabbit looks back.)' },
          { speaker: G, text: CLIPS['gigi-rabbit'].text, voice: 'gigi-rabbit' },
        ],
      },
    ],
    best: [
      { speaker: G, text: CLIPS['gigi-rabbit'].text, voice: 'gigi-rabbit' },
      { speaker: 'Jin', text: 'Coffee is self-serve.' },
      { speaker: G, text: CLIPS['gigi-separation'].text, voice: 'gigi-separation' },
    ],
  };
  /** What each overlay was given. */
  const views: { models: TalkViewModel[]; handlers: TalkViewHandlers; stopped: number }[] = [];
  return { CLIPS, ON: { gigi: true }, TALK, views };
});

vi.mock('../src/talks/voice.data', () => ({
  VOICE_CLIPS: fx.CLIPS,
  VOICE_ON: fx.ON,
  VOICE_TAG: { gigi: "Gigi's own voice" },
  voiceParam: () => true,
}));

vi.mock('../src/talks/talks.data', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/talks/talks.data')>();
  return { ...real, TALKS: { ...real.TALKS, kickoff: fx.TALK } };
});

vi.mock('../src/talks/view', () => ({
  createTalkView: (_container: HTMLElement, handlers: TalkViewHandlers) => {
    const seen = { models: [] as TalkViewModel[], handlers, stopped: 0 };
    fx.views.push(seen);
    return {
      root: null,
      toggleAudio() {},
      stopAudio() {
        seen.stopped += 1;
      },
      render(model: TalkViewModel) {
        seen.models.push(model);
      },
      dispose() {},
    };
  },
}));

/** A fake audio element: a test starts or ends what it plays. */
class FakeAudio {
  static made: FakeAudio[] = [];
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  played = 0;
  paused = 0;
  private begin = (): void => {};

  constructor(readonly src = '') {
    // The probe for canPlayType has no file.
    if (src) FakeAudio.made.push(this);
  }

  canPlayType(type: string): string {
    return type.startsWith('audio/ogg') ? 'probably' : '';
  }

  play(): Promise<void> {
    this.played += 1;
    return new Promise((resolve) => {
      this.begin = resolve;
    });
  }

  pause(): void {
    this.paused += 1;
  }

  /** play() resolves: the clip really plays. */
  start(): void {
    this.begin();
  }
}

const BASE = 'https://cdn.example/game/';
const TAG = "Gigi's own voice";
const stored = new Map<string, string>();
const listeners = new Set<() => void>();
const page = { visibilityState: 'visible' as DocumentVisibilityState };

/** Lets every settled play() reach the player. */
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
/** The element made for a clip, by file name. */
const element = (name: string): FakeAudio | undefined =>
  FakeAudio.made.find((audio) => audio.src === `${BASE}assets/audio/voice/gigi/${name}.ogg`);
/** The last model the overlay rendered. */
const shown = (): TalkViewModel | undefined => fx.views.at(-1)?.models.at(-1);

beforeEach(() => {
  stored.clear();
  listeners.clear();
  fx.views.length = 0;
  fx.ON.gigi = true;
  FakeAudio.made = [];
  page.visibilityState = 'visible';
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  });
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('document', {
    pointerLockElement: null,
    get visibilityState() {
      return page.visibilityState;
    },
    addEventListener: (type: string, fn: () => void) => {
      if (type === 'visibilitychange') listeners.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => {
      if (type === 'visibilitychange') listeners.delete(fn);
    },
  });
  vi.stubGlobal('Audio', FakeAudio);
});

/** Every talk a test made: closed after it, so no clip's start check outlives the test. */
const booted: Talks[] = [];

afterEach(() => {
  for (const talks of booted.splice(0)) talks.debug.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function boot(options: Partial<TalksOptions> = {}): Talks {
  const talks = createTalks({
    container: {} as HTMLElement,
    speakerAt: () => null,
    setLines: () => true,
    blocked: () => false,
    assetBaseUrl: BASE,
    ...options,
  });
  booted.push(talks);
  return talks;
}

/** The kick-off fixture, open on its first line. */
function open(options: Partial<TalksOptions> = {}): Talks {
  const talks = boot(options);
  expect(talks.debug.start('kickoff')).toBe(true);
  return talks;
}

describe('the auto path of the voice', () => {
  const at = (slide: number, ...actions: Parameters<typeof reduceTalk>[1][]): TalkState =>
    actions.reduce(reduceTalk, startTalk('kickoff', slide));

  it('finds the next voiced line by Space alone, past lines without a clip', () => {
    expect(nextVoice(at(0))).toBe('gigi-separation');
    expect(nextVoice(at(0, { type: 'next' }))).toBe('gigi-separation');
  });

  it('answers a choice card by its auto pick, or follows the answer picked', () => {
    expect(nextVoice(at(0, { type: 'next' }, { type: 'next' }))).toBe('gigi-keys');
    expect(nextVoice(at(1))).toBe('gigi-keys');
    expect(nextVoice(at(1, { type: 'choose', index: 1 }))).toBe('gigi-rabbit');
    expect(nextVoice(at(1, { type: 'choose', index: 0 }))).toBe('gigi-rabbit');
  });

  it('is null at the end of the talk and on the skip card', () => {
    const last = at(1, { type: 'choose', index: 0 }, { type: 'next' }, { type: 'next' });
    expect(nextVoice(last)).toBeNull();
    expect(nextVoice(at(0, { type: 'skip' }))).toBeNull();
  });

  it("finds the skip card's voiced lines in order, past a line without a clip", () => {
    expect(bestVoiceAt('kickoff', 0)).toBe(0);
    expect(bestVoiceAt('kickoff', 1)).toBe(2);
    expect(bestVoiceAt('kickoff', 3)).toBe(-1);
    // Mapsky's talks give nobody a voice.
    expect(bestVoiceAt('pitch', 0)).toBe(-1);
  });
});

describe('the voice in a talk', () => {
  it('holds a running clip in autoplay and stops immediately on Skip talk', () => {
    const talks = open();
    const buttons = fx.views.at(-1)!.handlers;
    buttons.onAutoplay();
    expect(shown()?.autoplay).toBe(true);
    talks.update(20, { x: 0, z: 0 }, false, false);
    expect(talks.debug.state().beat).toBe(0);
    FakeAudio.made[0].onended?.();
    talks.update(0.1, { x: 0, z: 0 }, false, false);
    expect(talks.debug.state().beat).toBe(1);
    buttons.onSkip();
    expect(talks.active).toBe(false);
    expect(talks.debug.state().voice.clip).toBeNull();
  });

  it('plays the line on screen, stops it on the next line and loads the next voiced line', () => {
    const talks = open();
    expect(talks.debug.state().voice).toEqual({
      clip: 'gigi-not-steal',
      speaking: false,
      ahead: 'gigi-separation',
    });
    const steal = element('not-steal');
    const separation = element('separation');
    expect(steal?.played).toBe(1);
    expect(separation?.played).toBe(0);
    // Jin's line has no clip: Gigi stops, the text shows.
    talks.debug.next();
    expect(steal?.paused).toBe(1);
    expect(talks.debug.state().voice.clip).toBeNull();
    expect(shown()?.line?.text).toBe('Coffee is self-serve.');
    // Gigi again: the clip loaded ahead plays, and the card's auto pick loads next.
    talks.debug.next();
    expect(talks.debug.state().voice).toEqual({
      clip: 'gigi-separation',
      speaking: false,
      ahead: 'gigi-keys',
    });
    expect(separation?.played).toBe(1);
    expect(FakeAudio.made.map((audio) => audio.src.split('/').at(-1))).toEqual([
      'not-steal.ogg',
      'separation.ogg',
      'keys.ogg',
    ]);
  });

  it('tags the line only while the clip really plays, and never moves on by itself', async () => {
    const talks = open();
    expect(shown()?.voice).toBeNull();
    element('not-steal')?.start();
    await settle();
    expect(shown()?.voice).toBe(TAG);
    expect(shown()?.line?.text).toBe('In short, you shall not steal.');
    expect(talks.debug.state().voice.speaking).toBe(true);
    element('not-steal')?.onended?.();
    expect(shown()?.voice).toBeNull();
    expect(shown()?.line?.text).toBe('In short, you shall not steal.');
    expect(talks.debug.state().beat).toBe(0);
    talks.update(30, { x: 0, z: 0 }, false, false);
    expect(talks.debug.state().beat).toBe(0);
  });

  it('stops on a choice card and plays the answer, the auto pick from the clip ahead', () => {
    const talks = open();
    talks.debug.slide(1);
    expect(element('not-steal')?.paused).toBe(1);
    expect(talks.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: 'gigi-keys' });
    // Nobody answers: the auto pick says Gigi's answer, from the element loaded ahead.
    talks.update(25, { x: 0, z: 0 }, false, false);
    expect(talks.debug.state().voice).toEqual({
      clip: 'gigi-keys',
      speaking: false,
      ahead: 'gigi-rabbit',
    });
    expect(element('keys')?.played).toBe(1);
    expect(FakeAudio.made.filter((audio) => audio.src.endsWith('keys.ogg'))).toHaveLength(1);
    // A picked answer without a clip stays text.
    const other = open();
    other.debug.slide(1);
    other.debug.choose(1);
    expect(other.debug.state().voice).toEqual({
      clip: null,
      speaking: false,
      ahead: 'gigi-rabbit',
    });
  });

  it("stops the line's clip on the skip card, on Esc and when the talk ends, and lets go", () => {
    const skipped = open();
    skipped.debug.skip();
    expect(element('not-steal')?.paused).toBe(1);
    // The skip card speaks its own first voiced line; the next one loads ahead.
    expect(skipped.debug.state().voice).toEqual({
      clip: 'gigi-rabbit',
      speaking: false,
      ahead: 'gigi-separation',
    });
    expect(shown()?.voice).toBeNull();
    skipped.debug.close();
    expect(element('rabbit')?.paused).toBe(1);
    expect(skipped.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
    expect(listeners.size).toBe(0);
    FakeAudio.made = [];
    const left = open();
    left.debug.close();
    expect(element('not-steal')?.paused).toBe(1);
    expect(left.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
    expect(listeners.size).toBe(0);
    FakeAudio.made = [];
    const ended = open();
    ended.debug.slide(1);
    ended.debug.choose(0);
    ended.debug.next();
    ended.debug.next();
    expect(ended.debug.state().voice.clip).toBe('gigi-rabbit');
    ended.debug.next();
    expect(ended.debug.state().open).toBe(false);
    expect(element('rabbit')?.paused).toBe(1);
    expect(listeners.size).toBe(0);
  });

  it('stops when the page hides; the line stays and does not start again', () => {
    const talks = open();
    expect(listeners.size).toBe(1);
    page.visibilityState = 'hidden';
    for (const fn of listeners) fn();
    expect(element('not-steal')?.paused).toBe(1);
    expect(talks.debug.state().voice.clip).toBeNull();
    page.visibilityState = 'visible';
    for (const fn of listeners) fn();
    talks.update(0.016, { x: 0, z: 0 }, false, false);
    expect(element('not-steal')?.played).toBe(1);
    expect(shown()?.line?.text).toBe('In short, you shall not steal.');
  });

  it('never plays over the slide recording: each one stops the other', () => {
    const talks = open();
    const view = fx.views.at(-1);
    // The clip started, so the recording was told to stop.
    expect(view?.stopped).toBe(1);
    view?.handlers.onRecording();
    expect(element('not-steal')?.paused).toBe(1);
    expect(talks.debug.state().voice.clip).toBeNull();
    // A line without a clip leaves the recording alone; the next clip stops it again.
    talks.debug.next();
    expect(view?.stopped).toBe(1);
    talks.debug.next();
    expect(view?.stopped).toBe(2);
  });

  it('stays silent with the sound off, ?voice=0 or the speaker switched off', () => {
    for (const options of [{ muted: () => true }, { voice: false }]) {
      const talks = open(options);
      expect(talks.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
      talks.debug.close();
    }
    fx.ON.gigi = false;
    const off = open();
    expect(off.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
    expect(FakeAudio.made).toEqual([]);
    // The line still shows.
    expect(shown()?.line?.text).toBe('In short, you shall not steal.');
  });

  it('stops a clip on the next frame once the sound goes off', () => {
    let muted = false;
    const talks = open({ muted: () => muted });
    expect(talks.debug.state().voice.clip).toBe('gigi-not-steal');
    muted = true;
    talks.update(0.016, { x: 0, z: 0 }, false, false);
    expect(element('not-steal')?.paused).toBe(1);
    expect(talks.debug.state().voice.clip).toBeNull();
    // The next voiced line stays text while the sound is off.
    talks.debug.next();
    talks.debug.next();
    expect(talks.debug.state().line).toBe(`Gigi: ${fx.CLIPS['gigi-separation'].text}`);
    expect(talks.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
  });

  it('never plays under the menu: game.ts keeps the menu shut while a talk is open', () => {
    // Under the menu the frame loop skips talks.update, so the talks could not stop a clip
    // there; the menu must not open over a talk at all.
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    const blocked = /menuBlocked: \(\) =>[^,]*,/.exec(game);
    expect(blocked).not.toBeNull();
    expect(blocked?.[0]).toMatch(/\btalks\.active \|\|/);
  });

  it('keeps every line text where there is no audio element', () => {
    vi.stubGlobal('Audio', undefined);
    const talks = open();
    expect(talks.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
    expect(shown()?.line?.text).toBe('In short, you shall not steal.');
  });
});

describe('the voice on the skip card', () => {
  /** The kick-off fixture, skipped from its first line. */
  function skipped(options: Partial<TalksOptions> = {}): Talks {
    const talks = open(options);
    talks.debug.skip();
    expect(talks.debug.state().mode).toBe('skipped');
    return talks;
  }

  it('speaks its voiced lines one after another, each tagged while it plays', async () => {
    const talks = skipped();
    const rabbit = element('rabbit');
    expect(rabbit?.played).toBe(1);
    expect(shown()?.bestSpeaking).toBeNull();
    // Each voiced line keeps its tag, hidden while silent: the card does not move as it passes.
    expect(shown()?.bestTags).toEqual([TAG, null, TAG]);
    rabbit?.start();
    await settle();
    // The tag goes with the first line of the card; the subtitle box keeps the close hint.
    expect(shown()?.voice).toBe(TAG);
    expect(shown()?.bestSpeaking).toBe(0);
    // Its clip ends: Jin's line has none, so Gigi's next voiced line speaks, from the element
    // loaded ahead. The card stays open.
    rabbit?.onended?.();
    expect(talks.debug.state().voice).toEqual({
      clip: 'gigi-separation',
      speaking: false,
      ahead: null,
    });
    const separation = element('separation');
    expect(separation?.played).toBe(1);
    expect(FakeAudio.made.filter((audio) => audio.src.endsWith('separation.ogg'))).toHaveLength(1);
    separation?.start();
    await settle();
    expect(shown()?.bestSpeaking).toBe(2);
    expect(shown()?.voice).toBe(TAG);
    // The last one ends: the card falls silent and waits for the player.
    separation?.onended?.();
    expect(talks.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
    expect(talks.debug.state().mode).toBe('skipped');
    expect(shown()?.bestSpeaking).toBeNull();
    expect(shown()?.bestTags).toEqual([TAG, null, TAG]);
    talks.update(30, { x: 0, z: 0 }, false, false);
    expect(rabbit?.played).toBe(1);
    expect(separation?.played).toBe(1);
    // Skipped again, the card speaks from its first voiced line.
    talks.debug.close();
    expect(talks.debug.start('kickoff')).toBe(true);
    expect(shown()?.bestTags).toBeNull();
    talks.debug.skip();
    expect(talks.debug.state().voice.clip).toBe('gigi-rabbit');
  });

  it('hands on when a clip fails: a broken file, a refused play or one silent too long', () => {
    const talks = skipped();
    const rabbit = element('rabbit');
    // Its only file breaks: Gigi's next voiced line speaks, from the element loaded ahead.
    rabbit?.onerror?.();
    expect(rabbit?.paused).toBe(1);
    expect(talks.debug.state().voice).toEqual({
      clip: 'gigi-separation',
      speaking: false,
      ahead: null,
    });
    expect(element('separation')?.played).toBe(1);
    expect(talks.debug.state().mode).toBe('skipped');
    expect(shown()?.bestSpeaking).toBeNull();
    talks.debug.close();
    // A file that never sounds: after the clip's length plus 3 s, the next line speaks.
    vi.useFakeTimers();
    FakeAudio.made = [];
    const held = skipped();
    vi.advanceTimersByTime((fx.CLIPS['gigi-rabbit'].durationS + 3) * 1000 - 1);
    expect(held.debug.state().voice.clip).toBe('gigi-rabbit');
    vi.advanceTimersByTime(1);
    expect(element('rabbit')?.paused).toBe(1);
    expect(held.debug.state().voice.clip).toBe('gigi-separation');
    expect(element('separation')?.played).toBe(1);
    // The last one fails too: the card falls silent and waits for the player.
    element('separation')?.onerror?.();
    expect(held.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
    expect(held.debug.state().mode).toBe('skipped');
  });

  it('moves nothing in the talk when a clip fails: the line stays text', () => {
    const talks = open();
    element('not-steal')?.onerror?.();
    expect(talks.debug.state().voice).toEqual({
      clip: null,
      speaking: false,
      ahead: 'gigi-separation',
    });
    expect(talks.debug.state().beat).toBe(0);
    expect(shown()?.line?.text).toBe('In short, you shall not steal.');
    expect(element('separation')?.played).toBe(0);
  });

  it('stops when the player closes it: a click, as Space, Enter, E and Esc do', () => {
    const talks = skipped();
    // A click on the card closes it; the keys close it the same way (close in index.ts).
    fx.views.at(-1)?.handlers.onNext();
    expect(talks.debug.state().open).toBe(false);
    expect(element('rabbit')?.paused).toBe(1);
    expect(talks.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
    expect(listeners.size).toBe(0);
  });

  it('stops on a hidden page or with the sound off, and a stopped clip hands on to nothing', () => {
    const talks = skipped();
    const rabbit = element('rabbit');
    page.visibilityState = 'hidden';
    for (const fn of listeners) fn();
    expect(rabbit?.paused).toBe(1);
    // A stopped clip hands on to nothing, even if its element still reports an end.
    rabbit?.onended?.();
    page.visibilityState = 'visible';
    for (const fn of listeners) fn();
    talks.update(0.016, { x: 0, z: 0 }, false, false);
    expect(talks.debug.state().voice.clip).toBeNull();
    expect(element('separation')?.played).toBe(0);
    talks.debug.close();
    FakeAudio.made = [];
    let muted = false;
    const quiet = skipped({ muted: () => muted });
    expect(quiet.debug.state().voice.clip).toBe('gigi-rabbit');
    muted = true;
    quiet.update(0.016, { x: 0, z: 0 }, false, false);
    expect(element('rabbit')?.paused).toBe(1);
    expect(quiet.debug.state().voice.clip).toBeNull();
    expect(element('separation')?.played).toBe(0);
  });

  it('stays silent under ?voice=0, with the sound off or the speaker switched off', () => {
    for (const options of [{ muted: () => true }, { voice: false }]) {
      const talks = skipped(options);
      expect(talks.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
      expect(shown()?.bestTags).toEqual([null, null, null]);
      talks.debug.close();
    }
    fx.ON.gigi = false;
    const off = skipped();
    expect(off.debug.state().voice).toEqual({ clip: null, speaking: false, ahead: null });
    expect(shown()?.bestTags).toEqual([null, null, null]);
    expect(FakeAudio.made).toEqual([]);
    expect(shown()?.best?.map((line) => line.text)).toEqual(fx.TALK.best.map((line) => line.text));
  });
});
