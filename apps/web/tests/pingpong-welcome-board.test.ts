/**
 * The welcome match skips the lobby (E at the table starts it at once), so its rule and the
 * tech stack promise stand on the board's rule line while it runs, and its intro lines play in
 * turn: LGTM's answer follows BrainOrb's line. The overlay is DOM and stays out: the view is
 * mocked and records what the session asks of it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Line } from '../src/minigames/pingpong/commentary';
import type { ResultInfo } from '../src/minigames/pingpong/view';
import { lobbyRule, WELCOME, welcomePlan } from '../src/minigames/pingpong/welcome';
import { RELAY } from '../src/week1/heist/market-relay.data';

const calls = vi.hoisted(() => ({
  welcome: [] as boolean[],
  subtitles: [] as (Line | null)[],
  results: [] as ResultInfo[],
  lobbies: 0,
}));

vi.mock('../src/minigames/pingpong/view', () => ({
  createPingPongView: () => ({
    root: null,
    showLobby() {
      calls.lobbies += 1;
    },
    showResult(result: ResultInfo) {
      calls.results.push(result);
    },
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
    calls.results.length = 0;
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

  it('kicks the first serve off the centre tape in the actual courtyard match', () => {
    const games = table(0);
    games.update(0.1, AT_TABLE, true, false);
    expect(games.debug.state().tape).toBe('centre');
    expect(games.debug.state().waiting).toBe(true);
    games.debug.autoplay();
    games.update(0.8, AT_TABLE, false, false);
    expect(games.debug.state().ball?.vx).toBe(0);
    games.update(0.25, AT_TABLE, false, false);
    expect(games.debug.state().ball?.vx).toBeGreaterThan(0);
    expect(games.debug.state().score).toEqual({ player: 0, pablo: 0 });
    games.dispose();
  });

  it.each([0, 3])('lends the handheld after a story win with %i past losses', (losses) => {
    const games = table(losses);
    games.update(0.1, AT_TABLE, true, false);
    expect(calls.results).toHaveLength(0);
    games.debug.finish('player');
    const result = calls.results[0];
    expect(result.consoleSync).toBe('08:32:00');
    expect(RELAY.stamp).toContain(`Tin ${result.consoleSync}`);
    expect(result.reward).toBe('Meshtastic radio');
    games.dispose();
  });

  it.each(['player', 'pablo'] as const)('continues a story win on Space (%s)', (winner) => {
    const host = new EventTarget();
    vi.stubGlobal('window', host);
    const games = table(0);
    games.update(0.1, AT_TABLE, true, false);
    games.debug.finish(winner);
    host.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space' }));
    games.update(0.1, AT_TABLE, false, false);
    expect(games.debug.state().phase).toBe(winner === 'player' ? 'closed' : 'serve');
    games.dispose();
  });

  it('keeps the handheld with Pablo when the player loses', () => {
    const games = table(0);
    games.update(0.1, AT_TABLE, true, false);
    games.debug.finish('pablo');
    expect(calls.results[0].consoleSync).toBeNull();
    games.dispose();
  });

  it('drops the promise, tape and handheld for a free match', () => {
    const games = createMinigames({
      container: {} as HTMLElement,
      tablePose: () => TABLE,
      award: () => true,
      muted: true,
    });
    games.debug.start('chill');
    expect(games.debug.state().tape).toBeUndefined();
    expect(calls.welcome.includes(true)).toBe(false);
    expect(calls.welcome.at(-1)).toBe(false);
    games.debug.finish('player');
    expect(calls.results[0].consoleSync).toBeNull();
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
