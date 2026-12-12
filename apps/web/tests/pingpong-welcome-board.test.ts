/**
 * The welcome match skips the lobby (E at the table starts it at once), so its rule and the
 * tech stack promise stand on the board's rule line while it runs, and its intro lines play in
 * turn: LGTM's answer follows BrainOrb's line. The overlay is DOM and stays out: the view is
 * mocked and records what the session asks of it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Line } from '../src/minigames/pingpong/commentary';
import { lobbyRule, WELCOME, welcomePlan } from '../src/minigames/pingpong/welcome';

const calls = vi.hoisted(() => ({
  welcome: [] as boolean[],
  subtitles: [] as (Line | null)[],
  lobbies: 0,
}));

vi.mock('../src/minigames/pingpong/view', () => ({
  createPingPongView: () => ({
    root: null,
    showLobby() {
      calls.lobbies += 1;
    },
    showResult() {},
    hideCards() {},
    setWelcome(on: boolean) {
      calls.welcome.push(on);
    },
    setSubtitle(line: Line | null) {
      calls.subtitles.push(line);
    },
    setSoundLabel() {},
    draw() {},
    paddleX: () => 0,
    dispose() {},
  }),
}));

const { createMinigames } = await import('../src/minigames');

const TABLE = { x: 0, y: 0, z: 0, rot: 0 };
const AT_TABLE = { x: 0, z: 0 };

function table(losses: number) {
  const store = new Map<string, string>([[WELCOME.storageKey, String(losses)]]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  });
  return createMinigames({
    container: {} as HTMLElement,
    tablePose: () => TABLE,
    award: () => true,
    welcome: () => true,
    muted: true,
  });
}

/** Lines shown so far, without the clears. */
const shown = () => calls.subtitles.filter((line): line is Line => line !== null);

describe('the welcome match on the board', () => {
  beforeEach(() => {
    calls.welcome.length = 0;
    calls.subtitles.length = 0;
    calls.lobbies = 0;
    vi.stubGlobal('window', {
      addEventListener() {},
      removeEventListener() {},
      matchMedia: () => ({ matches: true }),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('states its rule and the tech stack promise on the rule line while it runs', () => {
    const games = table(0);
    expect(games.update(0.1, AT_TABLE, true, false)).toBe(true);
    expect(games.debug.state().welcome.running).toBe(true);
    // The lobby opens and closes in the same frame; the board takes its promise over.
    expect(calls.welcome.at(-1)).toBe(true);
    expect(lobbyRule(true)).toContain('Win it and Pablo hands over something for your tech stack.');
    games.dispose();
  });

  it('drops the promise for a free match', () => {
    const games = createMinigames({
      container: {} as HTMLElement,
      tablePose: () => TABLE,
      award: () => true,
      muted: true,
    });
    games.debug.start('chill');
    expect(calls.welcome.includes(true)).toBe(false);
    expect(calls.welcome.at(-1)).toBe(false);
    games.dispose();
  });

  it('plays the intro in turn, so LGTM answers BrainOrb before the commentary', () => {
    const plan = welcomePlan(3);
    expect(plan.intro).toHaveLength(2);
    const games = table(3);
    games.update(0.1, AT_TABLE, true, false);
    expect(shown()).toEqual([plan.intro[0]]);
    // The first line stays up its time, then LGTM's line follows.
    for (let t = 0; t < 4.6; t += 0.1) games.update(0.1, AT_TABLE, false, false);
    expect(shown()).toEqual([plan.intro[0], plan.intro[1]]);
    expect(games.debug.state().subtitle).toBe(`LGTM: ${plan.intro[1].text}`);
    games.dispose();
  });

  it("shows Pablo's single line alone, word for word", () => {
    const plan = welcomePlan(0);
    const games = table(0);
    games.update(0.1, AT_TABLE, true, false);
    for (let t = 0; t < 5; t += 0.1) games.update(0.1, AT_TABLE, false, false);
    expect(shown()[0]).toEqual(plan.intro[0]);
    expect(shown().filter((line) => line.text === plan.intro[0].text)).toHaveLength(1);
    games.dispose();
  });
});
