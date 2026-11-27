/**
 * Round 21 (navigation) and round 26 (short start) together: the guard measures along the
 * route, its lines share the navigation's queue, "back on track" lands on the route, and the
 * taxi drives along the streets.
 */
import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import type { NavRoad } from '../src/navigation/graph';
import { createNavigation, type NavigationFrame } from '../src/navigation/index';
import { SPEAKERS } from '../src/navigation/lines.data';
import { findRoute } from '../src/navigation/route';
import { GUARD } from '../src/objectives/data';
import { createStoryDirector, type StoryPorts } from '../src/objectives/director';
import { pathEnd, pathStart, poseOnPath, usablePath } from '../src/taxi/logic';
import { createRng } from '../src/util/random';

/** One long street east and a cross street at its end. */
const ROADS: NavRoad[] = [
  { kind: 'secondary', name: 'Long Road', points: Array.from({ length: 41 }, (_, i) => [i * 50, 0]) },
  { kind: 'secondary', name: 'Cross Street', points: [[2000, -200], [2000, 0], [2000, 200]] },
];

function makeNav() {
  const said: { speaker: string; text: string }[] = [];
  let speaking = 0;
  const rng = createRng('first-hour');
  const nav = createNavigation({
    scene: new Scene(),
    roads: ROADS,
    places: [],
    pois: [],
    groundAt: () => 0,
    say: (speaker, text, seconds) => {
      said.push({ speaker, text });
      speaking = seconds;
    },
    speakingS: () => speaking,
    random: () => rng.next(),
    storage: null,
  });
  const tick = (dt: number, frame: Partial<NavigationFrame>): void => {
    speaking = Math.max(speaking - dt, 0);
    nav.update(dt, {
      x: 0, y: 0, z: 0, heading: Math.PI / 2, speed: 0, riding: false, gigiAboard: false,
      visible: true, goal: { id: 'g', label: 'Goal', x: 2000, z: 150 }, ...frame,
    });
  };
  return { nav, said, tick };
}

describe('the navigation as the guard sees it', () => {
  it('reports the route left and a point on the route before the goal, for its goal only', () => {
    const { nav, tick } = makeNav();
    tick(0.1, { x: 100, z: 0 });
    const left = nav.remainingM('g');
    expect(left).not.toBeNull();
    // 1900 m along Long Road, then 150 m up Cross Street.
    expect(left as number).toBeGreaterThan(2000);
    expect(left as number).toBeLessThan(2100);
    expect(nav.remainingM('other')).toBeNull();
    const spot = nav.pointBefore('g', 60);
    expect(spot).not.toBeNull();
    // On Cross Street, 60 m short of the goal, the camera looking up the street (+z).
    expect(spot?.x).toBeCloseTo(2000, 0);
    expect(spot?.z).toBeCloseTo(90, 0);
    const forward = { x: -Math.sin(spot?.yaw ?? 0), z: -Math.cos(spot?.yaw ?? 0) };
    expect(forward.z).toBeGreaterThan(0.99);
    expect(nav.pointBefore('other', 60)).toBeNull();
  });

  it('says story lines on foot through its queue and plans afresh after a jump', () => {
    const { nav, said, tick } = makeNav();
    tick(0.1, { x: 100, z: 0 });
    expect(nav.storyLine('BRAINORB', 'The cowork is the other way.')).toBe(true);
    for (let i = 0; i < 10; i += 1) tick(0.1, { x: 100, z: 0 });
    expect(said.at(-1)).toEqual({ speaker: 'BRAINORB', text: 'The cowork is the other way.' });
    nav.jumped();
    expect(nav.remainingM('g')).toBeNull();
    tick(0.1, { x: 2000, z: 90 });
    expect(nav.remainingM('g') as number).toBeLessThan(80);
  });

  it('drops the leash line while Gigi has just said "turn round" from the trailer', () => {
    const { nav, said, tick } = makeNav();
    // Riding west, away from the goal: the route starts behind the scooter.
    for (let i = 0; i < 30; i += 1) {
      tick(0.1, { x: 1000 - i, z: 0, heading: -Math.PI / 2, speed: 8, riding: true,
        gigiAboard: true });
    }
    expect(nav.state().turnAround).toBe(true);
    expect(said.some((line) => line.speaker === SPEAKERS.gigi)).toBe(true);
    expect(nav.storyLine('GIGI', 'The flat is the other way.')).toBe(false);
  });
});

/** A small story world: ride-to-flat done, the cowork 2 km down the road. */
function storyWorld(routeM: { value: number | null }) {
  const said: string[] = [];
  const queued: string[] = [];
  const stored = { value: 'go-to-cowork' as string | null };
  const ports: StoryPorts = {
    npcs: {
      setHidden: () => true,
      moveTo: () => true,
      home: () => true,
      position: () => ({ x: 0, z: 0 }),
    },
    ui: { say: (speaker, text) => said.push(`${speaker}: ${text}`), toast: () => {},
      setCompact: () => {} },
    arrivalOf: (nr) => (nr === 2 ? { x: 2000, z: 150 } : nr === 3 ? { x: 0, z: 0 } : null),
    spot: () => null,
    dropPassenger: () => null,
    door: { spot: null, open: () => {} },
    beacon: { show: () => {}, hide: () => {} },
    suppressLabels: () => {},
    load: () => stored.value,
    save: (id) => {
      stored.value = id;
    },
    guardVoice: (speaker, text) => {
      queued.push(`${speaker}: ${text}`);
      return true;
    },
    routeM: () => routeM.value,
    respawnAt: (_id, beforeM) => ({ x: 2000, z: 150 - beforeM, yaw: Math.PI }),
  };
  return { ports, said, queued };
}

describe('the guard with a route', () => {
  const run = (story: ReturnType<typeof createStoryDirector>, seconds: number,
    at: { x: number; z: number }): void => {
    for (let t = 0; t < seconds; t += 0.1) {
      story.update(0.1, { ...at, speed: 2, riding: false }, false);
    }
  };

  it('measures along the route, queues its line and lands "back on track" on the route', () => {
    const routeM = { value: null as number | null };
    const world = storyWorld(routeM);
    const story = createStoryDirector(world.ports);
    run(story, 1, { x: 0, z: 0 });
    expect(story.state().objective).toBe('go-to-cowork');
    // The route appears: 2050 m by road. Walking it straight does not pull the leash.
    routeM.value = 2050;
    run(story, 0.5, { x: 0, z: 0 });
    routeM.value = 1900;
    run(story, 0.5, { x: 150, z: 0 });
    expect(world.queued).toHaveLength(0);
    // Off the route the reroute is longer: past the leash, one line, into the queue.
    routeM.value = 1900 + GUARD.leashM + 20;
    run(story, 0.5, { x: 150, z: -300 });
    expect(world.queued).toHaveLength(1);
    expect(world.said.some((line) => world.queued.includes(line))).toBe(false);
    // Far off: "back on track" on the route, not on the crow's line.
    routeM.value = 1900 + GUARD.lostM + 20;
    run(story, 0.2, { x: 150, z: -900 });
    expect(story.lost()).toEqual({ x: 2000, z: 150 - GUARD.respawnBeforeM, yaw: Math.PI });
  });

  it('does not take the jump from crow to route for wandering off', () => {
    const routeM = { value: null as number | null };
    const world = storyWorld(routeM);
    const story = createStoryDirector(world.ports);
    run(story, 1, { x: 1990, z: -300 });
    // Straight line about 450 m; the route by road is much longer, and that is no wandering.
    routeM.value = 450 + GUARD.lostM + 50;
    run(story, 0.5, { x: 1990, z: -300 });
    expect(world.queued).toHaveLength(0);
    expect(story.lost()).toBeNull();
  });
});

describe('the taxi along the streets', () => {
  const corner = [{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 30 }];

  it('cuts the first and last metres of a polyline', () => {
    expect(pathStart(corner, 10)).toEqual([{ x: 0, z: 0 }, { x: 10, z: 0 }]);
    expect(pathStart(corner, 25)).toEqual([{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 5 }]);
    expect(pathEnd(corner, 40)).toEqual([{ x: 10, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 30 }]);
    expect(pathStart([], 10)).toEqual([]);
  });

  it('drives round the corner, heading along each stretch', () => {
    const start = poseOnPath(corner, 0);
    expect(start).toMatchObject({ x: 0, z: 0 });
    expect(start?.heading).toBeCloseTo(Math.PI / 2);
    const after = poseOnPath(corner, 0.6);
    expect(after?.x).toBeCloseTo(20);
    expect(after?.z).toBeCloseTo(10);
    expect(after?.heading).toBeCloseTo(0);
    expect(poseOnPath(corner, 1)).toMatchObject({ x: 20, z: 30 });
    expect(poseOnPath([], 0.5)).toBeNull();
  });

  it('takes a road route only when it is long enough to drive', () => {
    expect(usablePath(null, 30)).toBe(false);
    expect(usablePath([{ x: 0, z: 0 }, { x: 10, z: 0 }], 30)).toBe(false);
    expect(usablePath(corner, 30)).toBe(true);
    const route = findRoute(
      (() => {
        const { nav } = makeNav();
        return nav.graph;
      })(),
      { from: { x: 1900, z: 0 }, to: { x: 2000, z: 150 }, mode: 'ride' },
    );
    expect(route).not.toBeNull();
    const approach = pathEnd(route?.points ?? [], 32);
    expect(approach.at(-1)?.x).toBeCloseTo(2000, 0);
    expect(approach.at(-1)?.z).toBeCloseTo(150, 0);
  });
});
