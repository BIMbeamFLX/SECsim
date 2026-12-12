/**
 * The table's story gate (src/minigames, `allowed`): before the kick-off has ended the table
 * offers nothing, no prompt, no how-to card (game.ts opens it only on the table's prompt) and
 * no lobby, so a match played first cannot hand out the radio and leave the welcome match
 * nothing to win. The overlay is DOM and stays out: the view is mocked.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMinigames, PINGPONG_PROMPT } from '../src/minigames';

vi.mock('../src/minigames/pingpong/view', () => ({
  createPingPongView: () => ({
    root: null,
    showLobby() {},
    showResult() {},
    hideCards() {},
    setWelcome() {},
    setSubtitle() {},
    setSoundLabel() {},
    draw() {},
    paddleX: () => 0,
    dispose() {},
  }),
}));

/** A table at the origin and a player standing at its middle. */
const TABLE = { x: 0, y: 0, z: 0, rot: 0 };
const AT_TABLE = { x: 0, z: 0 };

describe('the table before Friday', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('offers nothing while the story does not allow it, and opens on E once it does', () => {
    let allowed = false;
    const games = createMinigames({
      container: {} as HTMLElement,
      tablePose: () => TABLE,
      award: () => true,
      allowed: () => allowed,
      muted: true,
    });
    expect(games.update(0.1, AT_TABLE, true, false)).toBe(false);
    expect(games.prompt()).toBeNull();
    expect(games.active).toBe(false);
    allowed = true;
    expect(games.update(0.1, AT_TABLE, false, false)).toBe(false);
    expect(games.prompt()).toBe(PINGPONG_PROMPT);
    expect(games.update(0.1, AT_TABLE, true, false)).toBe(true);
    expect(games.active).toBe(true);
    games.dispose();
  });

  it('is open without the gate, and the debug API ignores it', () => {
    const open = createMinigames({
      container: {} as HTMLElement,
      tablePose: () => TABLE,
      award: () => true,
      muted: true,
    });
    open.update(0.1, AT_TABLE, false, false);
    expect(open.prompt()).toBe(PINGPONG_PROMPT);
    open.dispose();
    const shut = createMinigames({
      container: {} as HTMLElement,
      tablePose: () => TABLE,
      award: () => true,
      allowed: () => false,
      muted: true,
    });
    expect(shut.debug.open()).toBe(true);
    expect(shut.active).toBe(true);
    shut.dispose();
  });

  it('is wired so in game.ts: the table opens for the Friday match', () => {
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    const block = game.slice(game.indexOf('createMinigames({'), game.indexOf('createLockin({'));
    expect(block).toContain("allowed: () => story.passed('play-match') &&");
  });

  it('gives E to a story step in reach, not to a rematch', () => {
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    const block = game.slice(game.indexOf('createMinigames({'), game.indexOf('createLockin({'));
    expect(block).toContain("story.passed('play-match') && story.usePrompt() === null,");
  });
});
