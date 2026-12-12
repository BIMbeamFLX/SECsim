/**
 * Esc in a talk saves its slide for the next start. Gigi's kick-off and Mapsky's pitch are on
 * offer together, so each talk keeps its own slide: leaving one never moves the other. The
 * overlay is DOM and stays out; the save in storage is what is checked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTalks, type Talks, TALKS_KEY } from '../src/talks';
import type { TalkId } from '../src/talks/types';

vi.mock('../src/talks/view', () => ({
  createTalkView: () => ({
    root: null,
    toggleAudio() {},
    stopAudio() {},
    render() {},
    dispose() {},
  }),
}));

const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  });
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('document', {
    pointerLockElement: null,
    addEventListener() {},
    removeEventListener() {},
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The talks of a game started over the stored save. */
const boot = (): Talks =>
  createTalks({
    container: {} as HTMLElement,
    speakerAt: () => null,
    setLines: () => true,
    blocked: () => false,
  });

/** Open a talk, go to a slide (0-based) and leave with Esc. */
function leaveAt(talks: Talks, id: TalkId, slide: number): void {
  expect(talks.debug.start(id)).toBe(true);
  talks.debug.slide(slide);
  talks.debug.close();
}

/** The slide a talk opens on, closed again after the look. */
function opensAt(talks: Talks, id: TalkId): number {
  expect(talks.debug.start(id)).toBe(true);
  const { slide } = talks.debug.state();
  talks.debug.close();
  return slide;
}

describe('talk resume across speakers', () => {
  it('keeps pending stage directions and guest replies out of the bubble and slides', () => {
    const bubble: string[] = [];
    const talks = createTalks({
      container: {} as HTMLElement,
      speakerAt: () => null,
      setLines: (_, lines) => bubble.push(...lines),
      blocked: () => false,
    });
    for (const id of ['pitch', 'money'] as const) {
      expect(talks.debug.start(id)).toBe(true);
      for (let n = 0; n < 200 && talks.active; n++) {
        const state = talks.debug.state();
        expect(state.line ?? '').not.toMatch(/^(?:Gigi:|\(Gigi\b)/);
        if (state.choice) talks.debug.choose(0);
        else talks.debug.next();
      }
      expect(talks.active).toBe(false);
    }
    expect(bubble.length).toBeGreaterThan(0);
    for (const text of bubble) expect(text).not.toMatch(/^\(Gigi\b/);
    talks.dispose();
  });

  it("keeps Gigi's slide when Mapsky's pitch is left after it, also after a reload", () => {
    const talks = boot();
    leaveAt(talks, 'kickoff', 4);
    leaveAt(talks, 'pitch', 1);
    expect(opensAt(talks, 'kickoff')).toBe(4);
    expect(opensAt(talks, 'pitch')).toBe(1);
    const again = boot();
    expect(opensAt(again, 'kickoff')).toBe(4);
    expect(opensAt(again, 'pitch')).toBe(1);
    expect(opensAt(again, 'money')).toBe(0);
  });

  it('forgets only the slide of the talk that ends', () => {
    const talks = boot();
    leaveAt(talks, 'kickoff', 4);
    leaveAt(talks, 'pitch', 1);
    talks.debug.start('pitch');
    talks.debug.skip();
    talks.debug.close();
    expect(JSON.parse(stored.get(TALKS_KEY) ?? 'null')?.resume).toEqual({ kickoff: 4 });
    expect(opensAt(talks, 'kickoff')).toBe(4);
  });
});
