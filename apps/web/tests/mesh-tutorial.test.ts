/**
 * The guided first run of First Light (src/mesh/tutorial.ts): every step advances only when the
 * player does it, K skips at any step, the corrections show, the read steps move on. On the
 * baked world: the lane of the deliberate failure really hears nothing.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseTour } from '../src/mesh';
import { createNetwork } from '../src/mesh/network';
import { FIRST_LIGHT } from '../src/mesh/puzzles.data';
import { createRoofIndex } from '../src/mesh/roofs';
import { sightRules } from '../src/mesh/sight';
import {
  reduceTutor,
  startTutor,
  type TutorEvent,
  type TutorFacts,
  type TutorState,
  TUTOR_LOOK_S,
  TUTOR_READ_S,
  TUTOR_STEPS,
  tutorActive,
  tutorAllowsPickup,
  tutorNext,
  tutorNumber,
  tutorTarget,
} from '../src/mesh/tutorial';
import { GUIDE_NEXT, MESH_GUIDE } from '../src/ui/howto.data';
import { gridFromWorld, heightBilinearAt, isWalkable } from '../src/world/heightfield';
import { applyLandmarkSites } from '../src/world/layers/landmarks/sites';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const idle: TutorFacts = { nearCrate: false, carrying: false, nearRoof: false, aiming: false };
const tick = (facts: Partial<TutorFacts> = {}, dt = 0.1): TutorEvent => ({
  type: 'tick',
  dt,
  facts: { ...idle, ...facts },
});
const run = (state: TutorState, events: TutorEvent[]): TutorState => events.reduce(reduceTutor, state);
/** Hold Q long enough to count as a look. */
const look = (facts: Partial<TutorFacts>): TutorEvent[] =>
  Array.from({ length: Math.ceil(TUTOR_LOOK_S / 0.1) + 1 }, () => tick({ ...facts, aiming: true }));

describe('guided first run', () => {
  it('walks the whole loop, one done step at a time', () => {
    let s = startTutor();
    expect(s.step).toBe('crate');
    s = run(s, [tick(), tick()]);
    expect(s.step, 'waiting does nothing').toBe('crate');
    s = reduceTutor(s, tick({ nearCrate: true }));
    expect(s.step).toBe('take');
    s = reduceTutor(s, tick({ nearCrate: true, carrying: true }));
    expect(s.step).toBe('roof');
    s = run(s, [tick({ carrying: true }), tick({ carrying: true })]);
    expect(s.step).toBe('roof');
    s = reduceTutor(s, tick({ carrying: true, nearRoof: true }));
    expect(s.step).toBe('aim');
    s = reduceTutor(s, tick({ carrying: true, nearRoof: true, aiming: true }));
    expect(s.step, 'a quick tap is not a look').toBe('aim');
    s = run(s, look({ carrying: true, nearRoof: true }));
    expect(s.step).toBe('plant');
    s = reduceTutor(s, { type: 'plant', onAir: true });
    expect(s.step).toBe('onair');
    s = run(s, [tick(), tick()]);
    expect(s.step).toBe('onair');
    s = reduceTutor(s, tick({}, TUTOR_READ_S.onair));
    expect(s.step).toBe('fail');
    s = reduceTutor(s, { type: 'plant', onAir: false });
    expect(s.step).toBe('pickup');
    s = run(s, [tick(), tick()]);
    expect(s.step, 'pickup waits for X').toBe('pickup');
    s = reduceTutor(s, { type: 'pickup' });
    expect(s.step).toBe('goal');
    s = reduceTutor(s, { type: 'next' });
    expect(s.step).toBe('done');
    expect(tutorActive(s)).toBe(false);
    expect(s.skipped).toBe(false);
  });

  it('K skips at every step', () => {
    for (const step of TUTOR_STEPS.filter((item) => item !== 'done')) {
      const s = reduceTutor({ ...startTutor(), step }, { type: 'skip' });
      expect(s.step, step).toBe('done');
      expect(s.skipped, step).toBe(true);
    }
  });

  it('Enter only moves the read steps', () => {
    for (const step of TUTOR_STEPS.filter((item) => item !== 'done')) {
      const s = reduceTutor({ ...startTutor(), step }, { type: 'next' });
      if (TUTOR_READ_S[step] !== undefined) expect(s.step, step).not.toBe(step);
      else expect(s.step, step).toBe(step);
    }
  });

  it('a first plant that stays dark asks for X and the roof', () => {
    let s = run(startTutor(), [tick({ nearCrate: true }), tick({ carrying: true })]);
    expect(s.step).toBe('roof');
    s = reduceTutor(s, { type: 'plant', onAir: false });
    expect(s.step).toBe('plant');
    expect(s.note).toBe('notYet');
    expect(tutorTarget(s, false)).toBe('roof');
    s = reduceTutor(s, { type: 'pickup' });
    expect(s.note).toBeNull();
    s = reduceTutor(s, { type: 'plant', onAir: true });
    expect(s.step).toBe('onair');
  });

  it('after a dark plant and the pickup, the antenna in hand goes back to the roof step', () => {
    let s = run(startTutor(), [tick({ nearCrate: true }), tick({ carrying: true })]);
    s = reduceTutor(s, { type: 'plant', onAir: false });
    s = run(s, [tick(), tick({}, 0.5)]);
    expect([s.step, s.note], 'the note waits for X').toEqual(['plant', 'notYet']);
    s = reduceTutor(s, { type: 'pickup' });
    s = reduceTutor(s, tick({ carrying: true }));
    expect(s.step, 'not "let go of Q" while Q is up').toBe('roof');
    expect(tutorNext(s, true)).toBe('roof');
    s = reduceTutor(s, tick({ carrying: true, nearRoof: true }));
    expect(s.step).toBe('aim');
  });

  it('holding Q on the plant step keeps it, however long', () => {
    let s: TutorState = { ...startTutor(), step: 'plant' };
    s = run(s, [tick({ carrying: true, aiming: true }, 2), tick({ carrying: true, aiming: true })]);
    expect(s.step).toBe('plant');
  });

  it('an on-air plant before the roof still counts: the loop is learnt', () => {
    const s = reduceTutor({ ...startTutor(), step: 'take' }, { type: 'plant', onAir: true });
    expect(s.step).toBe('onair');
  });

  it('the deliberate failure that works anyway gets a note', () => {
    let s: TutorState = { ...startTutor(), step: 'fail' };
    s = reduceTutor(s, { type: 'plant', onAir: true });
    expect(s.step).toBe('fail');
    expect(s.note).toBe('onAirAnyway');
    s = reduceTutor(s, { type: 'pickup' });
    expect(s.step).toBe('fail');
    expect(s.note).toBeNull();
    s = reduceTutor(s, { type: 'plant', onAir: false });
    expect(s.step).toBe('pickup');
  });

  it('lost the antenna on the way: back to the crate', () => {
    let s: TutorState = { ...startTutor(), step: 'roof' };
    s = run(s, [tick(), tick(), tick(), tick(), tick(), tick()]);
    expect(s.step).toBe('take');
  });

  it('points the goal chip at the place of each step', () => {
    expect(tutorTarget({ ...startTutor(), step: 'crate' }, false)).toBe('crate');
    expect(tutorTarget({ ...startTutor(), step: 'roof' }, true)).toBe('roof');
    expect(tutorTarget({ ...startTutor(), step: 'fail' }, false)).toBe('crate');
    expect(tutorTarget({ ...startTutor(), step: 'fail' }, true)).toBe('lane');
    expect(tutorTarget({ ...startTutor(), step: 'onair' }, false)).toBe('onair');
    expect(tutorTarget({ ...startTutor(), step: 'pickup' }, false)).toBe('stake');
    expect(tutorTarget({ ...startTutor(), step: 'goal' }, true)).toBe('place');
    expect(tutorTarget({ ...startTutor(), step: 'done' }, true)).toBeNull();
  });

  it('every step points the goal chip somewhere: no other goal shows during the tour', () => {
    for (const step of TUTOR_STEPS.filter((item) => item !== 'done')) {
      for (const carrying of [false, true]) {
        expect(tutorTarget({ ...startTutor(), step }, carrying), step).not.toBeNull();
      }
    }
  });

  it('the box under the chip says the next move of every step, the correction first', () => {
    for (const step of TUTOR_STEPS.filter((item) => item !== 'done')) {
      for (const carrying of [false, true]) {
        const id = tutorNext({ ...startTutor(), step }, carrying);
        expect(id, step).not.toBeNull();
        expect(GUIDE_NEXT[id as keyof typeof GUIDE_NEXT], step).toMatch(/^Next: /);
      }
    }
    expect(tutorNext({ ...startTutor(), step: 'pickup' }, false)).toBe('pickup');
    expect(GUIDE_NEXT.pickup).toContain('hold X');
    expect(tutorNext({ ...startTutor(), step: 'fail' }, false)).toBe('failTake');
    expect(tutorNext({ ...startTutor(), step: 'fail' }, true)).toBe('failCarry');
    expect(tutorNext({ ...startTutor(), step: 'plant', note: 'notYet' }, false)).toBe('note');
    expect(tutorNext({ ...startTutor(), step: 'done' }, false)).toBeNull();
  });

  it('X picks up only where the tour asks for it', () => {
    expect(tutorAllowsPickup(null)).toBe(true);
    expect(tutorAllowsPickup({ ...startTutor(), step: 'done' })).toBe(true);
    expect(tutorAllowsPickup({ ...startTutor(), step: 'onair' }), 'the one good antenna stays').toBe(false);
    expect(tutorAllowsPickup({ ...startTutor(), step: 'fail' })).toBe(false);
    expect(tutorAllowsPickup({ ...startTutor(), step: 'pickup' })).toBe(true);
    expect(tutorAllowsPickup({ ...startTutor(), step: 'plant', note: 'notYet' })).toBe(true);
    expect(tutorAllowsPickup({ ...startTutor(), step: 'fail', note: 'onAirAnyway' })).toBe(true);
  });

  it('every step has a coach line, numbered', () => {
    for (const step of TUTOR_STEPS.filter((item) => item !== 'done')) {
      const line = MESH_GUIDE[step as keyof typeof MESH_GUIDE];
      expect(line, step).toBeDefined();
      expect(line.text.length, step).toBeLessThanOrEqual(110);
      expect(line.who, step).toBe('BitBlitBoi');
    }
    expect(tutorNumber('crate')).toEqual({ n: 1, total: 9 });
    expect(tutorNumber('goal')).toEqual({ n: 9, total: 9 });
  });

  it('resumes a stored step after a reload, nothing for junk', () => {
    expect(parseTour('roof')?.step).toBe('roof');
    expect(parseTour('done')).toBeNull();
    expect(parseTour('')).toBeNull();
    expect(parseTour('sudo')).toBeNull();
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasWorld)('guided run on the baked world', () => {
  it('the lane of the deliberate failure hears nothing, the cowork roof is on air', async () => {
    const data = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    applyLandmarkSites(data);
    const grid = gridFromWorld(data);
    const roofs = createRoofIndex(data.buildings);
    const world = {
      groundAt: (x: number, z: number) => heightBilinearAt(grid, x, z),
      seaLevelM: grid.seaLevel,
      roofsAlong: roofs.roofsAlong,
    };
    const net = createNetwork(FIRST_LIGHT, world, sightRules());
    const roof = net.plantNode({ x: 0, z: 0, perchId: 'cowork-roof' }, 0, 'test');
    expect(roof?.status).toBe('onAir');
    const lane = FIRST_LIGHT.probes.tourFail;
    expect(isWalkable(grid, lane.x, lane.z)).toBe(true);
    expect(roofs.roofAt(lane.x, lane.z)).toBeNull();
    expect(Math.hypot(lane.x - FIRST_LIGHT.crateAt.x, lane.z - FIRST_LIGHT.crateAt.z)).toBeLessThan(40);
    const strings = net.preview({ x: lane.x, z: lane.z }, 0, 64);
    expect(strings.every((item) => item.sight.state === 'none')).toBe(true);
    const planted = net.plantNode({ x: lane.x, z: lane.z }, 0, 'test');
    expect(planted?.status).not.toBe('onAir');
  }, 60000);
});
