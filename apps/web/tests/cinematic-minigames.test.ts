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
  firstFit,
  overCase,
  PACK_COLS,
  PACK_FIRST_IDLE_S,
  PACK_ORDER,
  PACK_ROWS,
  PACK_RULES,
  PACK_SIZE,
  type PackState,
} from '../src/cinematic/minigames/pack';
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
  STACK_AUTO_SWAP_S,
  STACK_BASE,
  STACK_DARE_S,
  STACK_RULES,
  type StackState,
  swing,
  swingX,
} from '../src/cinematic/minigames/stack';
import { storyBiscuits } from '../src/cinematic/scenes/cabin/layout';
import {
  deskFlowers,
  deskPlaces,
  flowerSpots,
  greyFade,
  PLAYER_DESK,
} from '../src/cinematic/scenes/office/layout';
import { CASE, caseCorners, packingPose } from '../src/cinematic/scenes/packing';
import type {
  GameStateBase,
  MinigameInput,
  MinigameRules,
} from '../src/cinematic/minigames/types';
import { line } from '../src/cinematic/script/lines';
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
  shotId: string,
  script: { atS: number; input: MinigameInput }[] = [],
  options: { reducedMotion?: boolean; fps?: number; seed?: string } = {},
) {
  const shot = shotOf(shotId);
  return runSession(rules, createRng(options.seed ?? `test:${shotId}`), {
    reducedMotion: options.reducedMotion,
    preRollS: preRollS(shot),
    untilS: shot.durationS,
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

  it('lets a player look first: the first cards wait 3.5 s, the lunch card waits for the chase', () => {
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

describe('PACK! (mg2)', () => {
  const shot = shotOf('mg2');
  const items = (state: PackState) => new Map(state.items.map((item) => [item.id, item]));

  it('packs everything by itself when nobody plays, lid gag and caption included', () => {
    const session = play(PACK_RULES, 'mg2');
    const state = session.state as PackState;
    expect(session.phase).toBe('done');
    expect(state.t).toBeLessThan(shot.durationS - 0.1);
    const byId = items(state);
    expect(byId.get('keys')?.fate).toBe('pocket');
    expect(byId.get('antenna')?.fate).toBe('door');
    for (const id of ['laptop', 'laptop2', 'shirt', 'cables', 'adapter', 'bat'] as const) {
      expect(byId.get(id)?.fate, id).toBe('case');
      expect(byId.get(id)?.auto, id).toBe(true);
    }
    const kinds = state.events.map((event) => event.kind);
    expect(kinds).toEqual(expect.arrayContaining(['sproing', 'boing', 'bonk', 'slap', 'lid']));
    // The keys line stays up for its reading time before the play ends.
    const badge = state.badgeAt ?? 99;
    expect(state.doneAt ?? 0).toBeGreaterThanOrEqual(badge + 2.47);
    // A newcomer may look at the bed first: no help before the first idle threshold.
    const first = Math.min(...state.items.map((entry) => entry.at));
    expect(first).toBeGreaterThanOrEqual(PACK_FIRST_IDLE_S - 0.02);
  });

  it('never takes the thing the player reaches for, and the antenna counts over the case', () => {
    // The player holds the laptop from 3 s and drops it late: the hand leaves it alone.
    const script: { atS: number; input: MinigameInput }[] = [
      { atS: 3, input: hover('item:laptop') },
      { atS: 8.6, input: { kind: 'drop', target: 'item:laptop', x: 0.5, y: 0.5 } },
    ];
    const state = play(PACK_RULES, 'mg2', script).state as PackState;
    const laptop = items(state).get('laptop');
    expect(laptop?.auto).toBe(false);
    expect(laptop?.fate).toBe('case');
    // Held by its middle, the seven cells of the antenna start left of the case: still a SLAP.
    expect(overCase('antenna', -3, 1)).toBe(true);
    expect(overCase('antenna', -8, 1)).toBe(false);
    const antenna = play(PACK_RULES, 'mg2', [
      { atS: 0.5, input: { kind: 'drop', target: 'item:antenna', x: -2.6, y: 1.4 } },
    ]).state as PackState;
    expect(items(antenna).get('antenna')?.fate).toBe('door');
    expect(antenna.events.some((event) => event.kind === 'slap')).toBe(true);
    expect(antenna.events.some((event) => event.kind === 'return')).toBe(false);
  });

  it('is playable with Enter only and fills the 6 x 4 case exactly, nothing squeezed', () => {
    const script = PACK_ORDER.map((_, i) => ({ atS: 0.2 + i * 0.3, input: press('enter') }));
    const state = play(PACK_RULES, 'mg2', script).state as PackState;
    const cells = state.items
      .filter((item) => item.fate === 'case')
      .reduce((sum, item) => sum + PACK_SIZE[item.id].w * PACK_SIZE[item.id].h, 0);
    expect(cells).toBe(PACK_COLS * PACK_ROWS);
    expect(state.items.some((item) => item.squeezed)).toBe(false);
    expect(state.items.every((item) => !item.auto)).toBe(true);
    expect(firstFit(state, 1, 1)).toBeNull();
  });

  it('is playable with the mouse only: a click packs, a drop places near the cell', () => {
    const script: { atS: number; input: MinigameInput }[] = [
      { atS: 0.3, input: { kind: 'drop', target: 'item:laptop', x: 3.4, y: 2.2 } },
      { atS: 0.6, input: { kind: 'drop', target: 'item:bat', x: 9, y: 1 } },
      { atS: 0.9, input: press('item:keys') },
      { atS: 1.2, input: press('item:antenna') },
      { atS: 1.5, input: press('item:shirt') },
    ];
    const state = play(PACK_RULES, 'mg2', script).state as PackState;
    const byId = items(state);
    expect([byId.get('laptop')?.col, byId.get('laptop')?.row]).toEqual([3, 2]);
    expect(byId.get('laptop')?.auto).toBe(false);
    expect(state.events.find((event) => event.kind === 'return')?.target).toBe('bat');
    expect(byId.get('keys')?.auto).toBe(false);
    expect(byId.get('antenna')?.fate).toBe('door');
    expect(state.inputs).toBe(4);
  });

  it('never fails: a thing that fits nowhere goes on top, and the lid still tries', () => {
    const drops = [
      ['shirt', 2, 1],
      ['laptop', 0, 0],
      ['laptop2', 3, 2],
      ['cables', 0, 2],
      ['adapter', 5, 0],
    ] as const;
    const script = drops.map(([id, x, y], i) => ({
      atS: 0.2 + i * 0.25,
      input: { kind: 'drop', target: `item:${id}`, x, y } as MinigameInput,
    }));
    const session = play(PACK_RULES, 'mg2', script);
    const state = session.state as PackState;
    expect(state.items.some((item) => item.squeezed)).toBe(true);
    expect(session.phase).toBe('done');
    expect(PACK_RULES.result(state)).toEqual({ packed: true });
  });

  it('shows an empty open case under the game and the taped case in the result', () => {
    for (const id of ['s10', 'mg2']) {
      const pose = packingPose(id, 1);
      expect(pose.items, id).toBe(-1);
      expect(pose.lid, id).toBeGreaterThan(Math.PI * 0.9);
      expect(pose.sitting || pose.taped, id).toBe(false);
    }
    expect(packingPose('mg2r', 0.1).sitting).toBe(false);
    const end = packingPose('mg2r', 2);
    expect(end.sitting && end.taped).toBe(true);
    expect(end.lid).toBeLessThan(0.1);
    const { a, b } = caseCorners();
    // The grid's cells come out nearly square: 6 across the length, 4 across the depth.
    const cellX = (b[0] - a[0]) / PACK_COLS;
    const cellZ = (b[2] - a[2]) / PACK_ROWS;
    expect(Math.abs(cellX / cellZ - 1)).toBeLessThan(0.05);
    expect(b[0] - a[0]).toBeLessThan(CASE.length);
  });

  it('ignores Space and arrows and runs the same with the same inputs', () => {
    const noise = [
      { atS: 0.2, input: press('space') },
      { atS: 0.3, input: press('ArrowRight') },
    ];
    const quiet = play(PACK_RULES, 'mg2', noise).state as PackState;
    expect(quiet.inputs).toBe(0);
    const script = [0.4, 0.9, 1.3].map((atS) => ({ atS, input: press('enter') }));
    expect(trace(play(PACK_RULES, 'mg2', script).state)).toEqual(
      trace(play(PACK_RULES, 'mg2', script).state),
    );
  });
});

describe('STACK! (mg3)', () => {
  const shot = shotOf('mg3');
  const pre = preRollS(shot);

  it('has a pre-roll of about 7.5 s: the b-word jar and the ledger line, no input before it', () => {
    expect(pre).toBeGreaterThan(7);
    expect(pre).toBeLessThan(8);
    const state = play(STACK_RULES, 'mg3', [{ atS: 1, input: press('enter') }]).state;
    expect(state.inputs).toBe(0);
  });

  it('stacks by itself when nobody plays: the hand drops, dares and swaps before the end', () => {
    const session = play(STACK_RULES, 'mg3');
    const state = session.state as StackState;
    expect(session.phase).toBe('done');
    expect(state.t).toBeLessThan(shot.durationS - pre);
    expect(state.swapAuto).toBe(true);
    expect(state.dareAt).toBeCloseTo(STACK_DARE_S, 1);
    expect(state.swapAt).toBeCloseTo(STACK_AUTO_SWAP_S, 1);
    expect(state.tower.length).toBeGreaterThan(STACK_BASE);
    expect(state.tower.every((biscuit) => biscuit.auto)).toBe(true);
    expect(STACK_RULES.result(state).towerHeight).toBe(state.tower.length);
  });

  it('lands a well-timed drop on the notch and drops a wild one into the coffee', () => {
    const session = createSession(STACK_RULES, createRng('test:mg3'), false, pre);
    let t = 0;
    const until = (ok: () => boolean): void => {
      for (let i = 0; i < 2000 && !ok(); i += 1) {
        t += 1 / 120;
        session.advance(t, []);
      }
    };
    const state = (): StackState => session.state as StackState;
    const near = (x: number): boolean =>
      state().phase === 'stack' &&
      !state().falling &&
      state().t >= state().swingAt &&
      Math.abs(swingX(state(), state().t) - x) < 0.04;
    until(() => near(0));
    session.advance((t += 1 / 120), [press('drop')]);
    until(() => state().falling === null && state().dropped === 1);
    expect(state().tower.length).toBe(STACK_BASE + 1);
    until(() => near(swing(false).amplitude * 0.98));
    session.advance((t += 1 / 120), [press('enter')]);
    until(() => state().misses === 1);
    expect(STACK_RULES.lines(state())).toContain('mg3.miss');
    expect(state().tower.length).toBe(STACK_BASE + 1);
    expect(state().events.map((event) => event.kind)).toEqual(
      expect.arrayContaining(['drop', 'first', 'miss']),
    );
  });

  it('dares after five drops; Enter swaps the bottom biscuit and ends the play', () => {
    const script: { atS: number; input: MinigameInput }[] = [];
    // Drops right after each biscuit comes in; reduced motion keeps every one on the tower.
    for (let i = 0; i < 5; i += 1) {
      script.push({ atS: pre + 0.3 + i * 0.7, input: press('enter') });
    }
    script.push({ atS: pre + 4.2, input: press('enter') });
    const session = play(STACK_RULES, 'mg3', script, { reducedMotion: true });
    const state = session.state as StackState;
    expect(state.misses).toBe(0);
    expect(state.dropped).toBe(5);
    expect(state.dareAt).not.toBeNull();
    expect(state.dareAt ?? 99).toBeLessThan(STACK_DARE_S);
    expect(state.swapAuto).toBe(false);
    expect(session.phase).toBe('done');
    expect(STACK_RULES.result(state).towerHeight).toBe(STACK_BASE + 5);
  });

  it('keeps the swing small and slow with reduced motion, so every drop lands', () => {
    const state = STACK_RULES.init(createRng('x'), true);
    for (let t = 0; t < 5; t += 0.05) expect(Math.abs(swingX(state, t))).toBeLessThanOrEqual(0.6);
    expect(swing(true).periodS).toBeGreaterThan(swing(false).periodS);
  });

  it('shows one verb per beat, the dare while it waits and the miss line only after a miss', () => {
    const state = STACK_RULES.init(createRng('x'), false);
    expect(STACK_RULES.lines(state)).toEqual(['mg3.verb']);
    state.phase = 'dare';
    expect(STACK_RULES.lines(state)).toEqual(['mg3.verb2', 'mg3.cheat']);
    state.missAt = state.t;
    expect(STACK_RULES.lines(state)).toContain('mg3.miss');
  });

  it('ignores a swap click before the dare and Space at any time; same inputs, same run', () => {
    const script = [
      { atS: pre + 0.5, input: press('swap') },
      { atS: pre + 0.6, input: press('space') },
    ];
    const state = play(STACK_RULES, 'mg3', script).state as StackState;
    expect(state.swapAuto).toBe(true);
    const drops = [0.4, 1.1, 1.9].map((t) => ({ atS: pre + t, input: press('enter') }));
    expect(trace(play(STACK_RULES, 'mg3', drops).state)).toEqual(
      trace(play(STACK_RULES, 'mg3', drops).state),
    );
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

describe('CATCH! (mg5)', () => {
  const shot = shotOf('mg5');
  const pre = preRollS(shot);
  const at = (playS: number) => pre + playS;

  it('opens after Gigi line and catches by itself at the end of the window', () => {
    expect(pre).toBeGreaterThan(2);
    expect(pre).toBeLessThan(2.4);
    const session = play(CATCH_RULES, 'mg5');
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
    const hit = play(CATCH_RULES, 'mg5', [
      { atS: at(CATCH_FLIGHT_S - 0.4), input: press('catch') },
    ]).state as CatchState;
    expect(hit.byPlayer).toBe(true);
    expect(hit.events.map((event) => event.kind)).toContain('snap');
    const early = play(CATCH_RULES, 'mg5', [
      { atS: at(CATCH_FLIGHT_S - 0.6), input: press('enter') },
    ]).state as CatchState;
    expect(CATCH_RULES.result(early)).toEqual({ caught: false });
    const reduced = play(
      CATCH_RULES,
      'mg5',
      [{ atS: at(CATCH_FLIGHT_S - 0.7), input: press('enter') }],
      { reducedMotion: true },
    ).state as CatchState;
    expect(reduced.byPlayer).toBe(true);
    expect(ringRadius(CATCH_FLIGHT_S, true)).toBeGreaterThan(ringRadius(CATCH_FLIGHT_S, false));
    expect(ringRadius(0, false)).toBeGreaterThan(ringRadius(CATCH_FLIGHT_S, false) * 4);
  });

  it('keeps the espresso line up for its reading time, and the window ends 2.6 s early', () => {
    expect(pre + CATCH_FLIGHT_S).toBeLessThanOrEqual(shot.durationS - 2.6 + 1e-9);
    const session = play(CATCH_RULES, 'mg5', [{ atS: at(0.3), input: press('catch') }]);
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
    const state = play(CATCH_RULES, 'mg5', [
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
    expect(storyBiscuits('mg3', 1, 7)).toBe(0);
    expect(storyBiscuits('s14a', 1, 7)).toBe(7);
    expect(storyBiscuits('s13', 0, 7)).toBeLessThan(storyBiscuits('s13', 10, 7) ?? 0);
    expect(storyBiscuits('s11', 0, 7)).toBeNull();
  });
});

describe('minigame shots', () => {
  const plays = timeline.shots.filter((shot) => shot.kind === 'play');

  it('registers a game for every minigame shot, its window filling the play shot', () => {
    expect(plays.map((shot) => shot.minigame?.id)).toEqual([
      'decline',
      'pack',
      'stack',
      'seal',
      'catch',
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
          key: 'mg2.cap.keys',
          type: 'caption',
          text: lineText('mg2.cap.keys'),
          byGame: true,
          glance: true,
        },
      ],
    };
    expect(cuesAt(shot, 1, null).map((cue) => cue.key)).not.toContain('mg2.cap.keys');
    expect(cuesAt(shot, 1, null, new Set(['mg2.cap.keys'])).map((cue) => cue.key)).toContain(
      'mg2.cap.keys',
    );
    const single = buildTimeline([{ ...INTRO_SHOTS[0], textStyle: 'subtitle', id: 'x' }]);
    const fake: TimedShot = { ...single.shots[0], cues: shot.cues };
    const lone = { ...single, shots: [fake] };
    expect(subtitleAt(lone, 1, false, null, new Set(['mg2.cap.keys']))?.text).toBe(
      lineText('mg2.cap.keys'),
    );
  });
});
