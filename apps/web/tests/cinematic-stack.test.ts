import { describe, expect, it } from 'vitest';
import { createRng } from '../src/util/random';
import { buildTimeline } from '../src/cinematic/engine/timeline';
import { runSession } from '../src/cinematic/minigames/session';
import { STACK_RULES, type StackState } from '../src/cinematic/minigames/stack';
import { STACK_GAME } from '../src/cinematic/minigames/stack-view';
import {
  CABIN_PANEL_MOVES,
  copyHold,
  copyHolders,
  lidPasser,
  panelMoveAt,
  POV_SHOTS,
  storyBiscuits,
} from '../src/cinematic/scenes/cabin/layout';
import { seatedPassengers } from '../src/cinematic/scenes/cabin/people';
import {
  arcPoint,
  BISCUIT,
  BISCUIT_H,
  cascadeStarts,
  COPY_ARMS,
  DOUGH,
  GOLD,
  GOLD_DOUGH,
  ICING,
  RED,
  slideS,
  STACK_FULL,
  STACK_PRE_S,
  STACK_RESULT,
  stackColours,
  stackPose,
} from '../src/cinematic/scenes/cabin/stack-pose';
import { preRollS } from '../src/cinematic/script/text';
import { INTRO_SHOTS } from '../src/cinematic/shots';

const timeline = buildTimeline(INTRO_SHOTS);
const shot = (id: string) => {
  const found = timeline.shots.find((item) => item.id === id);
  if (!found) throw new Error(id);
  return found;
};

/** A game state at a play time of a scripted run. */
function stateAt(playS: number, taps: number[] = []): StackState {
  const pre = preRollS(shot('mg3'));
  return runSession(STACK_RULES, createRng('test:pose'), {
    preRollS: pre,
    untilS: pre + playS,
    script: taps.map((t) => ({ atS: pre + t, input: { kind: 'press', target: 'tap' } })),
  }).state as StackState;
}

describe('STACK! in 3D (cabin/stack-pose.ts)', () => {
  it('times the pre-roll from the reading chain of mg3', () => {
    expect(preRollS(shot('mg3'))).toBeCloseTo(STACK_PRE_S, 2);
  });

  it('gives ten joint colours in a fixed order, round and round, never gold', () => {
    const colours = stackColours();
    expect(colours).toHaveLength(10);
    // Each colour is the next of the order: the ramp a newcomer reads as "fits the one below".
    for (let i = 1; i < colours.length; i += 1) {
      expect(colours[i]).toBe((colours[i - 1] + 1) % ICING.length);
    }
    expect(stackColours()).toEqual(colours);
    expect(ICING).not.toContain(GOLD);
    // Bitcoin orange tops the five of s13.
    expect(ICING[colours[4]]).toBe(0xf7931a);
  });

  it('makes a joint thick enough to read (10 mm band of jam on icing)', () => {
    expect(BISCUIT.jamM + BISCUIT.icingM).toBeGreaterThanOrEqual(0.01);
    expect(BISCUIT_H).toBeCloseTo(0.02, 6);
  });

  it('leans a sloppy tower and keeps one on the beat straight', () => {
    const pre = preRollS(shot('mg3'));
    const beat = (k: number) => 0.9 + k * 0.6;
    const straight = stateAt(4, [beat(1) + 0.01, beat(3) + 0.01]);
    const sloppy = stateAt(4, [beat(1) + 0.28, beat(3) + 0.28]);
    const top = (s: StackState) => stackPose('mg3', pre + s.t, s, 5).player[6];
    expect(top(straight).x).toBe(0);
    expect(top(straight).roll).toBe(0);
    expect(top(sloppy).x).toBeGreaterThan(0.03);
  });

  it('fits every joint: the jam of each biscuit is the icing of the one below', () => {
    const pose = stackPose('s14a', 1, null, 10);
    expect(pose.player).toHaveLength(10);
    expect(pose.player[0].jam).toBe(DOUGH);
    for (let i = 1; i < 10; i += 1) expect(pose.player[i].jam).toBe(pose.player[i - 1].icing);
    // Outside STACK no copies and no loose biscuits.
    expect(pose.copies).toEqual([]);
    expect(pose.extra).toEqual([]);
  });

  it('copies each landing row by row, front to back', () => {
    const state = stateAt(3.1, [1.5]);
    const landed = state.tower[0].at;
    const k = (dt: number) => stackPose('mg3', STACK_PRE_S + landed + dt, { ...state, t: landed + dt }, 5);
    const early = k(0.08).copies.map((row) => row.count);
    expect(early[0]).toBe(6);
    expect(early.slice(1).every((n) => n === 5)).toBe(true);
    const mid = k(0.2).copies.map((row) => row.count);
    expect(mid).toEqual([6, 6, 6, 5, 5]);
    expect(k(0.4).copies.every((row) => row.count === 6)).toBe(true);
    // The player's tower has its sixth.
    expect(k(0.4).player).toHaveLength(6);
  });

  it('holds the gold one out in the dare and swaps it in at the bottom', () => {
    const dare = stateAt(9.6);
    expect(dare.phase).toBe('swapped');
    const atDare = stackPose('mg3', STACK_PRE_S + (dare.dareAt ?? 0) + 0.5, {
      ...dare, phase: 'dare', t: (dare.dareAt ?? 0) + 0.5,
    }, 5);
    expect(atDare.gold).not.toBeNull();
    expect(atDare.extra.some((b) => b.icing === GOLD)).toBe(true);
    const after = stackPose('mg3', STACK_PRE_S + dare.t, dare, 5);
    expect(after.player[0].icing).toBe(GOLD);
    expect(after.player[0].dough).toBe(GOLD_DOUGH);
    expect(after.player[1].jam).not.toBe(GOLD);
  });

  it('cascades bottom up in mg3r, ends by 2.1 s, then the copy rebuilds a fitting tower', () => {
    const starts = cascadeStarts(false);
    expect(starts).toHaveLength(9);
    for (let i = 1; i < starts.length; i += 1) expect(starts[i]).toBeGreaterThan(starts[i - 1]);
    expect(starts[8] + slideS(false)).toBeLessThanOrEqual(STACK_RESULT.cascadeEndS);
    // The joint over the gold one is red in the first shot of the result.
    expect(stackPose('mg3r', 0, null, 10).player[0].icing).toBe(GOLD);
    const red = stackPose('mg3r', 0.25, null, 10);
    expect(red.player[1].jam).toBe(RED);
    // The fake stays gold all through the cascade, with its tag: the one the player swapped.
    for (const t of [0.25, 0.8, 1.6]) {
      const pose = stackPose('mg3r', t, null, 10);
      expect(pose.player[0].icing).toBe(GOLD);
      expect(pose.gold).not.toBeNull();
    }
    expect(stackPose('mg3r', 3, null, 10).gold).toBeNull();
    // The joints above are not red yet: they go one by one.
    expect(red.player[5].jam).not.toBe(RED);
    // Mid cascade the lower ones have left the tower, the top ones still stand on it.
    const mid = stackPose('mg3r', 1.0, null, 10);
    expect(Math.hypot(mid.player[1].x, mid.player[1].z)).toBeGreaterThan(0.05);
    expect(mid.player[9].x).toBe(0);
    expect(mid.player[9].y).toBeLessThan(9 * BISCUIT_H);
    // The lid passes forward in 4.6 to 5.6 s; after it the tower fits again, on the lid.
    expect(stackPose('mg3r', 4.5, null, 10).lidPass).toBeNull();
    expect(stackPose('mg3r', 4.6, null, 10).lidPass).toBeCloseTo(0, 6);
    expect(stackPose('mg3r', 5.55, null, 10).lidPass ?? 0).toBeGreaterThan(0.9);
    const rebuilt = stackPose('mg3r', 7, null, 10);
    expect(rebuilt.onLid).toBe(true);
    expect(rebuilt.player).toHaveLength(STACK_FULL);
    expect(rebuilt.player.some((b) => b.icing === GOLD)).toBe(false);
    // The cabin lifted its towers: every row has ten, lifted in a wave front to back.
    const lifted = stackPose('mg3r', 3.0, null, 10).copies;
    expect(lifted.every((row) => row.count === 10)).toBe(true);
    for (let i = 1; i < lifted.length; i += 1) {
      expect(lifted[i].lift).toBeLessThanOrEqual(lifted[i - 1].lift);
    }
  });

  it('arcs a point from a to b, raised in the middle', () => {
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 1, y: 0, z: 1 };
    expect(arcPoint(a, b, 0, 0.3)).toEqual(a);
    expect(arcPoint(a, b, 1, 0.3).x).toBeCloseTo(1, 9);
    expect(arcPoint(a, b, 0.5, 0.3).y).toBeCloseTo(0.3, 9);
  });

  it('lets the cabin raise its lids in the pre-roll and puts them on the holders', () => {
    expect(stackPose('mg3', 1, null, 5).arms).toBeCloseTo(0, 6);
    expect(stackPose('mg3', 4.5, null, 5).arms).toBeCloseTo(COPY_ARMS, 6);
    const holders = copyHolders(seatedPassengers('medium'));
    expect(holders.length).toBeGreaterThanOrEqual(12);
    expect(holders.length).toBeLessThanOrEqual(24);
    expect(holders.every((p) => p.row >= 4 && p.row <= 8)).toBe(true);
    expect(copyHolders(seatedPassengers('low')).every((p) => p.row < 7)).toBe(true);
    const passer = lidPasser(holders);
    expect(passer?.row).toBe(5);
    const p = holders[0];
    expect(copyHold(p, 1)[1]).toBeGreaterThan(copyHold(p, 0)[1]);
    expect(copyHold(p, 1)[2]).toBeLessThan(copyHold(p, 0)[2] + 1e-9);
  });

  it('films STACK with 4A in the picture and moves the camera through the shot', () => {
    expect(POV_SHOTS.has('mg3')).toBe(false);
    expect(POV_SHOTS.has('mg3r')).toBe(false);
    const moves = CABIN_PANEL_MOVES['mg3r.main'];
    // A cut at 2.1 s: the key jumps, no blend.
    const before = panelMoveAt(moves, 2.09);
    const after = panelMoveAt(moves, 2.1);
    expect(before.pos).not.toEqual(after.pos);
    expect(panelMoveAt(moves, 0)).toEqual(moves[0].key);
    expect(storyBiscuits('s13', 0, 10)).toBe(3);
    expect(storyBiscuits('s13', 11, 10)).toBe(5);
  });

  it('pitches the landing up a semitone per perfect hit and quiets the copy echoes', () => {
    const perfect = STACK_GAME.sound({ n: 1, kind: 'land', at: 0, target: 'perfect:3' });
    expect(perfect).toEqual({ name: 'tok', semitones: 3 });
    expect(STACK_GAME.sound({ n: 2, kind: 'land', at: 0, target: 'ok:0' })).toEqual({
      name: 'tok',
      semitones: 0,
    });
    const echo = STACK_GAME.sound({ n: 3, kind: 'echo', at: 0, target: '1' });
    expect(echo).toEqual({ name: 'tok', semitones: -5, gain: 0.25 });
  });
});
