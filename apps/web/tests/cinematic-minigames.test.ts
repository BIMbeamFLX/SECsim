import { describe, expect, it } from 'vitest';
import { createRng } from '../src/util/random';
import {
  DEFAULT_RESULTS,
  loadResults,
  parseResults,
  RESULTS_STORAGE_KEY,
  saveResults,
  withPlayed,
} from '../src/cinematic/engine/results';
import { buildTimeline, cuesAt, subtitleAt } from '../src/cinematic/engine/timeline';
import type { TimedShot } from '../src/cinematic/engine/types';
import {
  CATCH_FLIGHT_S,
  CATCH_MISS_S,
  CATCH_RULES,
  type CatchState,
  catchWindowS,
  ringRadius,
} from '../src/cinematic/minigames/catch';
import {
  DECLINE_CARDS,
  DECLINE_FIRST_SELF_ACCEPT_S,
  DECLINE_RULES,
  DECLINE_SELF_ACCEPT_S,
  DECLINE_START_MIN,
  type DeclineState,
  declineClock,
  LUNCH_AFTER_DODGE_S,
  LUNCH_CARD,
} from '../src/cinematic/minigames/decline';
import {
  bankIn,
  SEAL_BANK_READ_S,
  SEAL_RULES,
  SEAL_SLIDE_S,
  SEAL_STAMP_IDLE_S,
  type SealState,
} from '../src/cinematic/minigames/seal';
import { MINIGAMES } from '../src/cinematic/minigames/index';
import { createSession, runSession } from '../src/cinematic/minigames/session';
import {
  beatAt,
  STACK_DARE_AFTER_S,
  STACK_DARE_S,
  STACK_DROPS,
  STACK_FALL_S,
  STACK_GAGS,
  STACK_RULES,
  STACK_OK_DX,
  STACK_WINDOW_S,
  type StackState,
  stackResultLines,
} from '../src/cinematic/minigames/stack';
import { storyBiscuits } from '../src/cinematic/scenes/cabin/layout';
import {
  deskFlowers,
  deskPlaces,
  flowerSpots,
  greyFade,
  PLAYER_DESK,
} from '../src/cinematic/scenes/office/layout';
import type {
  GameStateBase,
  MinigameInput,
  MinigameRules,
} from '../src/cinematic/minigames/types';
import { line } from '../src/cinematic/script/lines';
import {
  SWAP_RULES,
  SWAP_WINDOW_S,
  type SwapState,
} from '../src/cinematic/minigames/swap';
import { SWAP_TIMING } from '../src/wallet/prices.data';
import { readingShare } from '../src/cinematic/script/reading';
import { lineText, preRollS } from '../src/cinematic/script/text';
import { INTRO_SHOTS } from '../src/cinematic/shots';

const timeline = buildTimeline(INTRO_SHOTS);
const shotOf = (id: string): TimedShot => {
  const found = timeline.shots.find((shot) => shot.id === id);
  if (!found) throw new Error(`no shot ${id}`);
  return found;
};

const press = (target: string): MinigameInput => ({ kind: 'press', target });
const hover = (target: string): MinigameInput => ({ kind: 'hover', target });

/** Run a game of a play shot from its start with inputs at shot seconds. */
function play<S extends GameStateBase, R>(
  rules: MinigameRules<S, R>,
  shotId: string | { id: string; durationS: number; preRollS: number },
  script: { atS: number; input: MinigameInput }[] = [],
  options: { reducedMotion?: boolean; fps?: number; seed?: string } = {},
) {
  const spec =
    typeof shotId === 'string'
      ? { id: shotId, durationS: shotOf(shotId).durationS, preRollS: preRollS(shotOf(shotId)) }
      : shotId;
  return runSession(rules, createRng(options.seed ?? `test:${spec.id}`), {
    reducedMotion: options.reducedMotion,
    preRollS: spec.preRollS,
    untilS: spec.durationS,
    fps: options.fps,
    script,
  });
}

/** Keys of events in order, for comparing two runs. */
const trace = (state: GameStateBase): string[] =>
  state.events.map((event) => `${event.kind}:${event.target ?? ''}@${event.at.toFixed(3)}`);

describe('minigame results store', () => {
  it('falls back to the defaults for missing, broken or out-of-range values', () => {
    expect(parseResults(null)).toEqual(DEFAULT_RESULTS);
    expect(parseResults('not json')).toEqual(DEFAULT_RESULTS);
    expect(parseResults('[1,2]')).toEqual(DEFAULT_RESULTS);
    const odd = parseResults(
      JSON.stringify({ declined: 99, towerHeight: 0, glyphSeed: '', caught: 'yes', played: ['x'] }),
    );
    expect(odd).toEqual(DEFAULT_RESULTS);
    const good = parseResults(
      JSON.stringify({
        declined: 3,
        towerHeight: 7,
        glyphSeed: 'secsim:intro:player:42',
        gmDelivered: true,
        caught: false,
        played: ['stack', 'decline'],
      }),
    );
    expect(good.declined).toBe(3);
    expect(good.towerHeight).toBe(7);
    expect(good.caught).toBe(false);
    expect(good.played).toEqual(['decline', 'stack']);
  });

  it('survives storage that is missing or throws, and round-trips through its own key', () => {
    expect(loadResults(null)).toEqual(DEFAULT_RESULTS);
    expect(saveResults(null, DEFAULT_RESULTS)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadResults(broken)).toEqual(DEFAULT_RESULTS);
    expect(saveResults(broken, DEFAULT_RESULTS)).toBe(false);
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
    const results = withPlayed({ ...DEFAULT_RESULTS, declined: 5 }, 'decline');
    expect(saveResults(storage, results)).toBe(true);
    expect([...data.keys()]).toEqual([RESULTS_STORAGE_KEY]);
    expect(loadResults(storage)).toEqual(results);
    expect(withPlayed(results, 'decline')).toBe(results);
  });
});

describe('minigame session', () => {
  it('drops input in the pre-roll, plays after it and ends with the default on a skip', () => {
    const session = createSession(DECLINE_RULES, createRng('s'), false, 1);
    expect(session.phase).toBe('pre');
    expect(session.advance(0.5, [press('enter')])).toBe(0);
    expect(session.state.inputs).toBe(0);
    session.advance(1.1, []);
    expect(session.phase).toBe('play');
    // The first card has arrived at play second 0; Enter declines it.
    session.advance(1.2, [press('enter')]);
    expect(session.state.inputs).toBe(1);
    expect(session.end('default')).toEqual(DECLINE_RULES.defaultResult);
    expect(session.outcome).toBe('default');
    expect(session.end('timeout')).toEqual(DECLINE_RULES.defaultResult);
  });

  it('resolves itself at the timeout along the automatic path', () => {
    const session = createSession(DECLINE_RULES, createRng('s'), false, 0);
    session.advance(3, []);
    const result = session.end('timeout');
    expect(result.declined).toBe(0);
    expect(DECLINE_RULES.done(session.state)).toBe(true);
  });
});

describe('DECLINE! (mg1)', () => {
  const shot = shotOf('mg1');

  it('resolves all eight cards by itself before the timeout, accepting all of them', () => {
    const session = play(DECLINE_RULES, 'mg1');
    expect(session.phase).toBe('done');
    const state = session.state as DeclineState;
    expect(state.t).toBeLessThan(shot.durationS - preRollS(shot) - 0.2);
    expect(state.cards.every((card) => card.decided === 'accept')).toBe(true);
    expect(DECLINE_RULES.result(state)).toEqual({ declined: 0 });
    expect(declineClock(state)).toBe(16 * 60 + 40);
  });

  it('lets a player look first: the first cards wait 3.5 s, lunch waits for the chase', () => {
    const quiet = play(DECLINE_RULES, 'mg1').state as DeclineState;
    const decidedAfter = (state: DeclineState, i: number): number =>
      state.cards[i].decidedAt - (state.cards[i].arriveAt ?? 0);
    expect(decidedAfter(quiet, 0)).toBeGreaterThanOrEqual(DECLINE_FIRST_SELF_ACCEPT_S - 0.02);
    expect(decidedAfter(quiet, 1)).toBeGreaterThanOrEqual(DECLINE_FIRST_SELF_ACCEPT_S - 0.02);
    expect(decidedAfter(quiet, 4)).toBeLessThan(DECLINE_SELF_ACCEPT_S + 0.05);
    // A careful player looks for 1.6 s, the lunch cross hops at 2.9 s: the chase still wins.
    const chase = play(DECLINE_RULES, 'mg1', [
      { atS: 2.9, input: hover(`x:${LUNCH_CARD}`) },
      { atS: 2.9 + LUNCH_AFTER_DODGE_S - 0.3, input: press(`x:${LUNCH_CARD}`) },
    ]).state as DeclineState;
    expect(chase.cards[LUNCH_CARD].decided).toBe('decline');
  });

  it('declines a card per click on its cross; the lunch cross dodges once first', () => {
    const script: { atS: number; input: MinigameInput }[] = [
      { atS: 0.4, input: hover(`x:${LUNCH_CARD}`) },
      // Right after the hop the click lands where the cross was: nothing happens.
      { atS: 0.45, input: press(`x:${LUNCH_CARD}`) },
      { atS: 0.8, input: press(`x:${LUNCH_CARD}`) },
    ];
    for (let i = 1; i < DECLINE_CARDS; i += 1) {
      script.push({ atS: 0.9 + i * 0.6, input: press(`x:${i}`) });
    }
    const session = play(DECLINE_RULES, 'mg1', script);
    const state = session.state as DeclineState;
    const kinds = state.events.map((event) => event.kind);
    expect(kinds.filter((kind) => kind === 'dodge')).toHaveLength(1);
    expect(DECLINE_RULES.result(state).declined).toBe(DECLINE_CARDS);
    expect(session.phase).toBe('done');
    // Saying no is faster: the cards come sooner and the game ends well before its timeout.
    expect(state.t).toBeLessThan(8);
    expect(kinds.filter((kind) => kind === 'flower')).toHaveLength(DECLINE_CARDS);
    // Kept half hours run on smoothly instead of jumping; the afternoon still ends at 16:40.
    expect(declineClock(state)).toBeGreaterThan(DECLINE_START_MIN + 200);
    expect(declineClock(state)).toBeLessThanOrEqual(DECLINE_START_MIN + 250);
  });

  it('is playable with Enter only: Enter declines the oldest open card', () => {
    const script = Array.from({ length: 10 }, (_, i) => ({
      atS: 0.3 + i * 0.7,
      input: press('enter'),
    }));
    const state = play(DECLINE_RULES, 'mg1', script).state as DeclineState;
    expect(DECLINE_RULES.result(state).declined).toBe(DECLINE_CARDS);
    expect(state.events.some((event) => event.kind === 'dodge')).toBe(false);
  });

  it('stamps MANDATORY instead of the dodge with reduced motion; a second click declines', () => {
    const script = [
      { atS: 0.3, input: hover(`x:${LUNCH_CARD}`) },
      { atS: 0.5, input: press(`x:${LUNCH_CARD}`) },
      { atS: 0.8, input: press(`x:${LUNCH_CARD}`) },
    ];
    const state = play(DECLINE_RULES, 'mg1', script, { reducedMotion: true }).state as DeclineState;
    const kinds = state.events.map((event) => event.kind);
    expect(kinds).not.toContain('dodge');
    expect(kinds).toContain('mandatory');
    expect(state.cards[LUNCH_CARD].decided).toBe('decline');
  });

  it('ignores Space, arrows and clicks on cards that are gone or not there yet', () => {
    const script = [
      { atS: 0.3, input: press('space') },
      { atS: 0.35, input: press('ArrowLeft') },
      { atS: 0.4, input: press('x:7') },
      { atS: 0.45, input: press('accept:6') },
    ];
    const state = play(DECLINE_RULES, 'mg1', script).state as DeclineState;
    expect(state.inputs).toBe(0);
    expect(DECLINE_RULES.result(state).declined).toBe(0);
  });

  it('runs the same with the same seed and inputs, at any frame rate', () => {
    const script = [0.5, 1.4, 2.8, 4.1].map((atS) => ({ atS, input: press('enter') }));
    const a = play(DECLINE_RULES, 'mg1', script, { fps: 60 }).state;
    const b = play(DECLINE_RULES, 'mg1', script, { fps: 60 }).state;
    const c = play(DECLINE_RULES, 'mg1', script, { fps: 24 }).state;
    expect(trace(a)).toEqual(trace(b));
    expect(DECLINE_RULES.result(a as DeclineState)).toEqual(
      DECLINE_RULES.result(c as DeclineState),
    );
  });

  it('shows the result variant from the count: none, or the kept minutes', () => {
    const result = shotOf('mg1r');
    // The day's cards stand alone first; the line comes after them.
    expect(cuesAt(result, 1, 'none')).toEqual([]);
    expect(cuesAt(result, 3, 'none').map((cue) => cue.key)).toEqual(['mg1.result.none']);
    expect(cuesAt(result, 3, 'some').map((cue) => cue.key)).toEqual(['mg1.result.some']);
    expect(lineText('mg1.result.some', { minutes: '90' })).toBe(
      '90 minutes kept. The bank sends a survey.',
    );
  });
});

describe('STACK! (mg3)', () => {
  const shot = shotOf('mg3');
  const pre = preRollS(shot);
  const tap = (atS: number): { atS: number; input: MinigameInput } => ({ atS, input: press('tap') });
  /** Shot seconds of beat k. */
  const beat = (k: number, reduced = false): number => pre + beatAt(k, reduced);

  it('keeps its pre-roll short (the b-word jar gag only) and takes no input before it', () => {
    // Felix 2026-11-26: the start was too tedious. The spec's 4.5 s pre-roll.
    expect(pre).toBeGreaterThan(4);
    expect(pre).toBeLessThanOrEqual(4.6);
    const state = play(STACK_RULES, 'mg3', [tap(1), { atS: 2, input: press('enter') }]).state;
    expect(state.inputs).toBe(0);
  });

  it('stacks by itself when nobody plays: five on the beat, the dare, his own swap', () => {
    const session = play(STACK_RULES, 'mg3');
    const state = session.state as StackState;
    expect(session.phase).toBe('done');
    expect(state.t).toBeLessThan(STACK_WINDOW_S);
    expect(state.tower).toHaveLength(STACK_DROPS);
    expect(state.tower.every((item) => item.grade === 'auto')).toBe(true);
    expect(state.cheater).toBe('neighbour');
    expect(STACK_RULES.result(state)).toEqual({ towerHeight: 10, perfect: 0, cheater: 'neighbour' });
    // Reduced motion (slower beat) still ends inside the window.
    const slow = play(STACK_RULES, 'mg3', [], { reducedMotion: true });
    expect(slow.phase).toBe('done');
    // With a second to spare: his swap never waits for the last moment of the window.
    expect((slow.state as StackState).swapAt ?? 99).toBeLessThanOrEqual(STACK_WINDOW_S - 1.1 + 1e-6);
  });

  it('grades a run on the beat perfect, with a rising streak in the landings', () => {
    const script = [0, 1, 2, 3, 4].map((k) => tap(beat(k * 2) + 0.01));
    const state = play(STACK_RULES, 'mg3', script).state as StackState;
    expect(state.perfect).toBe(5);
    const lands = state.events.filter((event) => event.kind === 'land').map((e) => e.target);
    expect(lands).toEqual(['perfect:1', 'perfect:2', 'perfect:3', 'perfect:4', 'perfect:5']);
  });

  it('lands an off-beat press too (grade ok), crooked on the side of the miss', () => {
    const late = play(STACK_RULES, 'mg3', [tap(beat(1) + 0.28)]).state as StackState;
    expect(late.tower[0].grade).toBe('ok');
    expect(late.tower[0].dx).toBeCloseTo(STACK_OK_DX, 6);
    expect(late.doneAt).not.toBeNull();
    const early = play(STACK_RULES, 'mg3', [tap(beat(2) - 0.28)]).state as StackState;
    expect(early.tower[0].grade).toBe('ok');
    expect(early.tower[0].dx).toBeCloseTo(-STACK_OK_DX, 6);
    // On the beat it stays straight.
    const onBeat = play(STACK_RULES, 'mg3', [tap(beat(1) + 0.01)]).state as StackState;
    expect(onBeat.tower[0].dx).toBe(0);
  });

  it('ignores presses while a biscuit falls: ten in half a second give one landing', () => {
    const start = beat(1);
    const script = Array.from({ length: 10 }, (_, i) => tap(start + i * (STACK_FALL_S / 10)));
    const session = createSession(STACK_RULES, createRng('test:mg3'), false, pre);
    let t = 0;
    let next = 0;
    while (t < start + 0.5) {
      t += 1 / 120;
      const inputs: MinigameInput[] = [];
      while (next < script.length && script[next].atS <= t) inputs.push(script[next++].input);
      session.advance(t, inputs);
    }
    expect((session.state as StackState).tower).toHaveLength(1);
  });

  it('dares 0.5 s after the fifth landing, or at 6.5 s with the rest filled at once', () => {
    const script = [0, 1, 2, 3, 4].map((k) => tap(beat(k * 2)));
    const state = play(STACK_RULES, 'mg3', script).state as StackState;
    const fifth = state.tower[4].at;
    expect(state.dareAt ?? 0).toBeCloseTo(fifth + STACK_DARE_AFTER_S, 1);
    // One landing, then nothing (the neighbour waits 2 s idle, then drops on the beat): the
    // dare comes once five stand, at the latest at 6.5 s.
    const lazy = play(STACK_RULES, 'mg3', [tap(beat(0))]).state as StackState;
    expect(lazy.dareAt ?? 99).toBeLessThanOrEqual(STACK_DARE_S + 1e-6);
    expect(lazy.tower).toHaveLength(STACK_DROPS);
  });

  it('lets the player cheat in the dare, or the neighbour swaps after 3 s', () => {
    const script = [0, 1, 2, 3, 4].map((k) => tap(beat(k * 2)));
    const dared = play(STACK_RULES, 'mg3', script).state as StackState;
    const at = pre + (dared.dareAt ?? 0) + 0.3;
    const cheat = play(STACK_RULES, 'mg3', [...script, { atS: at, input: press('enter') }]);
    expect((cheat.state as StackState).cheater).toBe('player');
    expect(STACK_RULES.result(cheat.state as StackState).cheater).toBe('player');
    expect(dared.cheater).toBe('neighbour');
    // Three seconds after the dare, but always inside the play window.
    const wait = (dared.swapAt ?? 0) - (dared.dareAt ?? 0);
    expect(wait).toBeGreaterThan(2.5);
    expect(wait).toBeLessThanOrEqual(3 + 1e-6);
    expect((dared.doneAt ?? 99) + 1e-6).toBeLessThan(STACK_WINDOW_S);
  });

  it('finishes at any time with the rebuilt tower of ten and the neighbour as cheater', () => {
    for (const untilS of [0, pre + 0.5, pre + 3]) {
      const session = createSession(STACK_RULES, createRng('x'), false, pre);
      session.advance(untilS, []);
      const state = STACK_RULES.finish(session.state as StackState);
      expect(STACK_RULES.done(state)).toBe(true);
      expect(STACK_RULES.result(state)).toEqual({ towerHeight: 10, perfect: 0, cheater: 'neighbour' });
    }
    expect(STACK_RULES.defaultResult.towerHeight).toBe(10);
  });

  it('runs the same twice; the gag is seeded; Space and other targets never reach it', () => {
    const script = [tap(beat(0)), tap(beat(3) + 0.12), { atS: beat(5), input: press('space') }];
    expect(trace(play(STACK_RULES, 'mg3', script).state)).toEqual(
      trace(play(STACK_RULES, 'mg3', script).state),
    );
    expect(play(STACK_RULES, 'mg3', script).state.inputs).toBe(2);
    for (const seed of ['a', 'b', 'c', 'd']) {
      const gag = STACK_RULES.init(createRng(seed), false).gag;
      expect(gag).toBeGreaterThanOrEqual(0);
      expect(gag).toBeLessThan(STACK_GAGS);
    }
  });

  it('shows the key hint, the dare and the result lines at their times', () => {
    const state = STACK_RULES.init(createRng('x'), false);
    expect(STACK_RULES.lines(state)).toEqual(['mg3.hint.stack']);
    state.phase = 'dare';
    expect(STACK_RULES.lines(state)).toEqual(['mg3.dare', 'mg3.hint.swap']);
    state.phase = 'swapped';
    expect(STACK_RULES.lines(state)).toEqual([]);
    state.gag = 3;
    state.cheater = 'neighbour';
    expect(stackResultLines(state, 1)).toEqual(['mg3.b.reply']);
    expect(stackResultLines(state, 3)).toEqual(['mg3.gag.3']);
    expect(stackResultLines(state, 6)).toEqual(['mg3.result.say']);
    state.cheater = 'player';
    expect(stackResultLines(state, 1)).toEqual([]);
  });
});
describe('SEAL! (mg4)', () => {
  const shot = shotOf('mg4');

  it('rolls, reads the bank napkin, stamps and relays by itself before the timeout', () => {
    const session = play(SEAL_RULES, 'mg4');
    const state = session.state as SealState;
    expect(session.phase).toBe('done');
    expect(state.t).toBeLessThan(shot.durationS - 0.1);
    expect(state.rollAuto && state.stampAuto).toBe(true);
    expect(state.bankHow).toBe('ignored');
    // The bank's napkin stays for its reading time before it is flicked away.
    const shown = (state.bankGoneAt ?? 0) - ((state.bankAt ?? 0) + SEAL_SLIDE_S);
    expect(shown).toBeGreaterThanOrEqual(SEAL_BANK_READ_S - 1e-6);
    const kinds = state.events.map((event) => event.kind);
    expect(kinds).toEqual(
      expect.arrayContaining(['roll', 'rolled', 'flick', 'nope', 'stamp', 'refused', 'forged']),
    );
    expect(kinds).toContain('delivered');
    const result = SEAL_RULES.result(state);
    expect(result.gmDelivered).toBe(true);
    expect(result.glyphSeed).toMatch(/^secsim:intro:player:\d+:\d+$/);
  });

  it('is playable with the mouse: die, OK on the bank napkin (slapped away), the gm napkin', () => {
    const session = createSession(SEAL_RULES, createRng('test:mg4'), false, 0);
    const state = (): SealState => session.state as SealState;
    let t = 0;
    const tick = (inputs: MinigameInput[] = []): void => {
      t += 1 / 60;
      session.advance(t, inputs);
    };
    tick([press('die')]);
    while (!bankIn(state()) && t < 6) tick();
    tick([press('ok')]);
    expect(state().bankHow).toBe('ok');
    expect(state().events.map((event) => event.kind)).toEqual(
      expect.arrayContaining(['slap', 'nope']),
    );
    tick([press('napkin')]);
    expect(state().phase).toBe('relay');
    expect(state().rollAuto || state().stampAuto).toBe(false);
    while (session.phase !== 'done' && t < 12) tick();
    expect(session.phase).toBe('done');
    expect(state().t).toBeLessThan(6.5);
  });

  it('gives the player who ignored the bank time to seal: the hand waits 2.8 s', () => {
    const session = play(SEAL_RULES, 'mg4', [{ atS: 0.4, input: press('die') }]);
    const state = session.state as SealState;
    expect(state.bankHow).toBe('ignored');
    expect(state.stampAuto).toBe(true);
    expect((state.stampAt ?? 0) - (state.sealAt ?? 0)).toBeGreaterThanOrEqual(
      SEAL_STAMP_IDLE_S - 0.02,
    );
    // A click 2 s into the SEAL! beat is the player's own seal.
    const sealAt = state.sealAt ?? 0;
    const own = play(SEAL_RULES, 'mg4', [
      { atS: 0.4, input: press('die') },
      { atS: sealAt + 2, input: press('napkin') },
    ]).state as SealState;
    expect(own.stampAuto).toBe(false);
  });

  it('is playable with Enter only; Enter never answers the bank', () => {
    const script = [0.3, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5].map((atS) => ({
      atS,
      input: press('enter'),
    }));
    const session = play(SEAL_RULES, 'mg4', script);
    const state = session.state as SealState;
    expect(state.rollAuto).toBe(false);
    expect(state.bankHow).toBe('ignored');
    expect(state.stampAuto).toBe(false);
    expect(session.phase).toBe('done');
  });

  it('makes the seal from the seed and the moment of the roll; Space does nothing', () => {
    const roll = (atS: number) =>
      SEAL_RULES.result(play(SEAL_RULES, 'mg4', [{ atS, input: press('die') }]).state as SealState)
        .glyphSeed;
    expect(roll(0.5)).toBe(roll(0.5));
    expect(roll(0.5)).not.toBe(roll(0.9));
    const quiet = play(SEAL_RULES, 'mg4', [{ atS: 0.4, input: press('space') }]).state;
    expect((quiet as SealState).rollAuto).toBe(true);
  });

  it('shows one verb per beat and the caption right after the roll', () => {
    const state = SEAL_RULES.init(createRng('x'), false);
    expect(SEAL_RULES.lines(state)).toEqual(['mg4.verb.roll']);
    state.phase = 'seal';
    state.rolledAt = state.t;
    expect(SEAL_RULES.lines(state)).toEqual(['mg4.verb.seal', 'mg4.issued']);
  });
});

describe('CATCH! (re-homed to the flat door)', () => {
  // CATCH! left the airport (arrival v3); its play shot at the flat comes with the move-in.
  // Until then the rules run on the shape they had: 8 s with a 2.2 s pre-roll.
  const shot = { id: 'catch', durationS: 8, preRollS: 2.2 };
  const pre = shot.preRollS;
  const at = (playS: number) => pre + playS;

  it('opens after the pre-roll and catches by itself at the end of the window', () => {
    const session = play(CATCH_RULES, shot);
    const state = session.state as CatchState;
    expect(session.phase).toBe('done');
    expect(state.byPlayer).toBe(false);
    expect(state.caughtAt).toBeCloseTo(CATCH_FLIGHT_S, 1);
    expect(CATCH_RULES.result(state)).toEqual({ caught: true });
    expect(state.t).toBeLessThan(shot.durationS - pre);
  });

  it('snaps inside the window (0.4 s, 0.7 s with reduced motion) and misses before it', () => {
    expect(catchWindowS(false)).toBeGreaterThanOrEqual(0.4);
    expect(catchWindowS(true)).toBeGreaterThanOrEqual(0.7);
    const hit = play(CATCH_RULES, shot, [
      { atS: at(CATCH_FLIGHT_S - 0.4), input: press('catch') },
    ]).state as CatchState;
    expect(hit.byPlayer).toBe(true);
    expect(hit.events.map((event) => event.kind)).toContain('snap');
    const early = play(CATCH_RULES, shot, [
      { atS: at(CATCH_FLIGHT_S - 0.6), input: press('enter') },
    ]).state as CatchState;
    expect(CATCH_RULES.result(early)).toEqual({ caught: false });
    const reduced = play(
      CATCH_RULES,
      shot,
      [{ atS: at(CATCH_FLIGHT_S - 0.7), input: press('enter') }],
      { reducedMotion: true },
    ).state as CatchState;
    expect(reduced.byPlayer).toBe(true);
    expect(ringRadius(CATCH_FLIGHT_S, true)).toBeGreaterThan(ringRadius(CATCH_FLIGHT_S, false));
    expect(ringRadius(0, false)).toBeGreaterThan(ringRadius(CATCH_FLIGHT_S, false) * 4);
  });

  it('keeps the espresso line up for its reading time, and the window ends 2.6 s early', () => {
    expect(pre + CATCH_FLIGHT_S).toBeLessThanOrEqual(shot.durationS - 2.6 + 1e-9);
    const session = play(CATCH_RULES, shot, [{ atS: at(0.3), input: press('catch') }]);
    const state = session.state as CatchState;
    expect(state.phase).toBe('missed');
    expect(session.phase).toBe('done');
    expect(state.t).toBeGreaterThanOrEqual((state.missAt ?? 0) + CATCH_MISS_S);
    const probe = CATCH_RULES.init(createRng('x'), false);
    probe.phase = 'missed';
    probe.missAt = 0;
    expect(CATCH_RULES.lines(probe)).toEqual(['mg5.miss']);
  });

  it('ignores Space and input in the pre-roll; a skip catches by default', () => {
    const state = play(CATCH_RULES, shot, [
      { atS: 0.5, input: press('enter') },
      { atS: at(0.5), input: press('space') },
    ]).state as CatchState;
    expect(state.inputs).toBe(0);
    expect(CATCH_RULES.defaultResult).toEqual({ caught: true });
  });
});

describe('results back into the sets', () => {
  it('puts one orange flower per declined card by the phone, after DECLINE! only', () => {
    expect(deskFlowers('s05c', 8)).toBe(0);
    expect(deskFlowers('s07', 3)).toBe(3);
    expect(deskFlowers('s08b', 12)).toBe(8);
    const d = deskPlaces()[PLAYER_DESK];
    const phone = { x: d.x - 0.45, z: d.z + 0.05 };
    for (const spot of flowerSpots()) {
      const dist = Math.hypot(spot.x - phone.x, spot.z - phone.z);
      expect(dist).toBeGreaterThan(0.12);
      expect(dist).toBeLessThan(0.3);
      // Each leans towards the phone: its yaw points from the flower to the phone.
      const towards = Math.atan2(phone.x - spot.x, phone.z - spot.z);
      expect(Math.abs(Math.sin(spot.yaw - towards))).toBeLessThan(1e-9);
    }
  });

  it('pales the Grey Gentlemen with every no, and stacks the rebuilt tower in the cabin', () => {
    expect(greyFade('s09', 8)).toBeGreaterThan(greyFade('s09', 0));
    expect(greyFade('s09', 8)).toBeLessThanOrEqual(0.8);
    expect(storyBiscuits('mg3', 1, 7)).toBe(5);
    expect(storyBiscuits('s14a', 1, 7)).toBe(7);
    expect(storyBiscuits('s13', 0, 7)).toBeLessThan(storyBiscuits('s13', 10, 7) ?? 0);
    expect(storyBiscuits('s11', 0, 7)).toBeNull();
  });
});

describe('SWAP (the kiosk, arrival v3)', () => {
  const shot = shotOf('swap');

  it('plays by itself: swaps after the idle wait, shows the receipt and closes', () => {
    const session = play(SWAP_RULES, 'swap');
    const state = session.state as SwapState;
    expect(session.phase).toBe('done');
    expect(state.byPlayer).toBe(false);
    expect(state.events.map((event) => event.kind)).toEqual(['receipt', 'done', 'closed']);
    expect(state.events[0].at).toBeCloseTo(SWAP_TIMING.idleS, 1);
    expect(SWAP_RULES.result(state)).toEqual({ swapped: true });
    expect(state.wallet.sats).toBe(100_000);
    expect(state.wallet.eurCents).toBe(228_104);
    expect(state.t).toBeLessThanOrEqual(shot.durationS);
  });

  it('swaps on E (Enter) or a click at once and ends early', () => {
    const quick = play(SWAP_RULES, 'swap', [{ atS: 0.5, input: press('swap') }])
      .state as SwapState;
    expect(quick.byPlayer).toBe(true);
    expect(quick.events[0]).toMatchObject({ kind: 'receipt' });
    expect(quick.events[0].at).toBeLessThan(0.6);
    const enter = play(SWAP_RULES, 'swap', [{ atS: 0.5, input: press('enter') }])
      .state as SwapState;
    expect(enter.byPlayer).toBe(true);
    expect(enter.doneAt ?? 99).toBeLessThan(SWAP_WINDOW_S - SWAP_TIMING.idleS + 1);
  });

  it('a skip still books the swap: the sats are there either way', () => {
    const state = SWAP_RULES.finish(SWAP_RULES.init(createRng('x'), false));
    expect(SWAP_RULES.done(state)).toBe(true);
    expect(SWAP_RULES.result(state)).toEqual({ swapped: true });
    expect(SWAP_RULES.defaultResult).toEqual({ swapped: true });
    expect(state.wallet.log.filter((entry) => entry.kind === 'swap')).toHaveLength(1);
  });
});

describe('minigame shots', () => {
  const plays = timeline.shots.filter((shot) => shot.kind === 'play');

  it('registers a game for every minigame shot, its window filling the play shot', () => {
    expect(plays.map((shot) => shot.minigame?.id)).toEqual([
      'decline',
      'stack',
      'seal',
      'swap',
    ]);
    for (const shot of plays) {
      const game = MINIGAMES[shot.minigame?.id ?? 'decline'];
      expect(game, shot.id).toBeDefined();
      const window = shot.durationS - preRollS(shot);
      expect(Math.abs((game?.rules.windowS ?? 0) - window), shot.id).toBeLessThan(0.1);
    }
  });

  it('pairs every play shot with its game and a result shot right after it', () => {
    expect(plays.length).toBeGreaterThan(0);
    for (const shot of plays) {
      expect(shot.minigame?.role, shot.id).toBe('play');
      const next = timeline.shots[shot.index + 1];
      expect(next.minigame, shot.id).toEqual({ id: shot.minigame?.id, role: 'result' });
      expect(next.kind, next.id).toBe('result');
      expect(shot.panels !== undefined || shot.stage === 'world', shot.id).toBe(true);
    }
  });

  it('keeps reading below 45 % of each play window (rule 1.10)', () => {
    for (const shot of plays) {
      const texts = shot.cues
        .filter((cue) => cue.phase === 'play' && line(cue.key).type !== 'sfx')
        .map((cue) => cue.text);
      const window = shot.durationS - preRollS(shot);
      expect(readingShare(texts, window), shot.id).toBeLessThanOrEqual(0.45);
    }
  });

  it('shows byGame lines only while the game names them, also as a subtitle', () => {
    const shot: TimedShot = {
      ...shotOf('mg1'),
      cues: [
        ...shotOf('mg1').cues,
        {
          ...shotOf('mg1').cues[0],
          key: 'mg4.issued',
          type: 'caption',
          text: lineText('mg4.issued'),
          byGame: true,
          glance: true,
        },
      ],
    };
    expect(cuesAt(shot, 1, null).map((cue) => cue.key)).not.toContain('mg4.issued');
    expect(cuesAt(shot, 1, null, new Set(['mg4.issued'])).map((cue) => cue.key)).toContain(
      'mg4.issued',
    );
    const single = buildTimeline([{ ...INTRO_SHOTS[0], textStyle: 'subtitle', id: 'x' }]);
    const fake: TimedShot = { ...single.shots[0], cues: shot.cues };
    const lone = { ...single, shots: [fake] };
    expect(subtitleAt(lone, 1, false, null, new Set(['mg4.issued']))?.text).toBe(
      lineText('mg4.issued'),
    );
  });
});
