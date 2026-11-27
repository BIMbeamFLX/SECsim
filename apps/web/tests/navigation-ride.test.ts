import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import type { NavRoad } from '../src/navigation/graph';
import { createNavigation, type NavigationFrame } from '../src/navigation/index';
import { BANTER, CALLS, MISSED, SPEAKERS, TURN_AROUND, VOICE } from '../src/navigation/lines.data';
import {
  createLandmarkMemory,
  createLineMemory,
  createVoiceQueue,
  eventLine,
} from '../src/navigation/voice';
import { createRng } from '../src/util/random';

const rng = (seed: string): (() => number) => {
  const r = createRng(seed);
  return () => r.next();
};

describe('line fixes', () => {
  it('says "left means left" only after a missed left', () => {
    const memory = createLineMemory();
    const random = rng('missed');
    for (let i = 0; i < 40; i += 1) {
      const text = eventLine('missed', { id: null, label: null }, memory, random, 'right');
      expect(text).not.toMatch(/Left means left/);
    }
    const lefts = new Set<string>();
    for (let i = 0; i < 40; i += 1) {
      lefts.add(eventLine('missed', { id: null, label: null }, memory, random, 'left') ?? '');
    }
    expect([...lefts].some((t) => t.startsWith('Left means left'))).toBe(true);
    expect([...lefts].some((t) => t.includes('Your other right'))).toBe(false);
    expect(MISSED.length).toBeGreaterThanOrEqual(5);
  });

  it('every call line says the turn as a turn, not as "right there"', () => {
    for (const line of CALLS) expect(line.text).not.toMatch(/\{Turn\} there/);
  });

  it('counts its letters', () => {
    const ape = BANTER.find((b) => b.id === 'ape');
    expect(ape?.gigi).toMatch(/four letters/);
  });

  it('has turn-around lines', () => {
    expect(TURN_AROUND.length).toBeGreaterThanOrEqual(4);
  });

  it('names one landmark at most twice a ride and never in calls close together', () => {
    const memory = createLandmarkMemory();
    const said = ['the museum', 'the museum', 'the museum', 'the museum', 'the museum',
      'the museum', 'the museum', 'the museum'].map((name) => memory.pick(name));
    expect(said.filter((name) => name === 'the museum')).toHaveLength(2);
    expect(said[1]).toBeNull();
    memory.reset();
    expect(memory.pick('the museum')).toBe('the museum');
  });
});

describe('voice queue fixes', () => {
  function run() {
    const shown: { speaker: string; text: string; at: number }[] = [];
    let now = 0;
    const queue = createVoiceQueue((speaker, text) => shown.push({ speaker, text, at: now }),
      () => 2);
    const step = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 0.1) {
        now += 0.1;
        queue.update(0.1);
      }
    };
    return { shown, queue, step };
  }

  it('drops a line that is no longer valid when its turn comes', () => {
    const { shown, queue, step } = run();
    let routeVersion = 1;
    queue.push({ speaker: 'GIGI', text: 'chat', priority: 1 });
    queue.push({ speaker: 'GIGI', text: 'Riding away. Bold.', priority: 2,
      valid: () => routeVersion === 1 });
    routeVersion = 2;
    step(8);
    expect(shown.map((s) => s.text)).toEqual(['chat']);
  });

  it('drops waiting lines on request', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: 'GIGI', text: 'now', priority: 1 });
    queue.push({ speaker: 'GIGI', text: 'stale', priority: 2, tag: 'wrong-way' });
    queue.drop((line) => line.tag === 'wrong-way');
    step(6);
    expect(shown.map((s) => s.text)).toEqual(['now']);
  });

  it('the answer follows Gigi right away, before a story line that came in between', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: SPEAKERS.gigi, text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: SPEAKERS.builder, text: 'A', priority: 1, group: 'x' });
    step(0.5);
    queue.push({ speaker: SPEAKERS.gigi, text: 'story', priority: 1.5 });
    step(10);
    expect(shown.map((s) => s.text)).toEqual(['Q', 'A', 'story']);
    expect(shown[1].at - shown[0].at).toBeLessThan(2 + VOICE.gapS + VOICE.replyGapMaxS + 0.2);
  });

  it('a call that can wait lets the exchange finish, then says the distance as it is then', () => {
    const { shown, queue, step } = run();
    let leftM = 110;
    queue.push({ speaker: SPEAKERS.gigi, text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: SPEAKERS.builder, text: 'A', priority: 1, group: 'x' });
    step(0.5);
    queue.push({ speaker: SPEAKERS.gigi, text: 'Left in 110 m.', priority: 3,
      urgent: () => leftM < 45, refresh: () => `Left in ${leftM} m.` });
    leftM = 70;
    step(8);
    expect(shown.map((s) => s.text)).toEqual(['Q', 'A', 'Left in 70 m.']);
  });

  it('a story line finishes before a call that can wait', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: SPEAKERS.gigi, text: 'Slow down.', priority: 1.5 });
    step(0.2);
    queue.push({ speaker: SPEAKERS.gigi, text: 'call', priority: 3, urgent: () => false });
    step(6);
    expect(shown.map((s) => s.text)).toEqual(['Slow down.', 'call']);
    expect(shown[1].at - shown[0].at).toBeGreaterThanOrEqual(2);
  });

  it('a call that becomes urgent cuts the exchange', () => {
    const { shown, queue, step } = run();
    let leftM = 60;
    queue.push({ speaker: SPEAKERS.gigi, text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: SPEAKERS.builder, text: 'A', priority: 1, group: 'x' });
    step(0.5);
    queue.push({ speaker: SPEAKERS.gigi, text: 'call', priority: 3, urgent: () => leftM < 45,
      refresh: () => `Left in ${leftM} m.` });
    step(0.5);
    leftM = 40;
    step(8);
    expect(shown.map((s) => s.text)).toEqual(['Q', 'Left in 40 m.']);
  });

  it('an answer that would come late is dropped, not said out of context', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: SPEAKERS.gigi, text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: SPEAKERS.builder, text: 'A', priority: 1, group: 'x' });
    step(2.1);
    // A long call right after Gigi's line: the answer would come too late.
    queue.push({ speaker: SPEAKERS.gigi, text: 'call', priority: 3 });
    step(10);
    expect(shown.map((s) => s.text)).toEqual(['Q', 'call']);
  });
});

/** One long straight street east and a cross street: room for banter, one turn. */
const ROADS: NavRoad[] = [
  { kind: 'secondary', name: 'Long Road', points: Array.from({ length: 41 }, (_, i) => [i * 50, 0]) },
  { kind: 'secondary', name: 'Cross Street', points: [[2000, -200], [2000, 0], [2000, 200]] },
];

function makeNav(obstacleAt?: (x: number, z: number) => boolean) {
  const said: { speaker: string; text: string }[] = [];
  let speaking = 0;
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
    random: rng('ride'),
    storage: null,
    obstacleAt,
  });
  const tick = (dt: number, frame: Partial<NavigationFrame>): void => {
    speaking = Math.max(speaking - dt, 0);
    nav.update(dt, {
      x: 0, y: 0, z: 0, heading: Math.PI / 2, speed: 0, riding: true, gigiAboard: true,
      visible: true, goal: { id: 'g', label: 'Goal', x: 2000, z: 150 }, ...frame,
    });
  };
  return { nav, said, tick };
}

describe('ride banter in the game loop', () => {
  it('stays quiet while the scooter rocks back and forth against a table', () => {
    const { said, tick } = makeNav();
    for (let i = 0; i < 600; i += 1) {
      const speed = i % 20 < 10 ? 4 : -3;
      tick(0.1, { x: 300 + (i % 20 < 10 ? 1 : 0), speed });
    }
    expect(said.filter((s) => s.speaker === SPEAKERS.builder)).toHaveLength(0);
  });

  it('chats while really riding, and every question gets its answer', () => {
    const { said, tick } = makeNav();
    let x = 0;
    for (let i = 0; i < 900; i += 1) {
      x += 1.2;
      tick(0.1, { x, speed: 12 });
    }
    const gigi = said.filter((s) => s.speaker === SPEAKERS.gigi &&
      BANTER.some((b) => b.gigi === s.text));
    const you = said.filter((s) => s.speaker === SPEAKERS.builder);
    expect(gigi.length).toBeGreaterThan(0);
    expect(you).toHaveLength(gigi.length);
  });

  it('drops what waits in the voice queue when a story beat starts', () => {
    const { nav, said, tick } = makeNav();
    tick(0.1, { x: 10, speed: 10 });
    expect(nav.storyLine('GIGI', 'Waiting one')).toBe(true);
    expect(nav.storyLine('GIGI', 'Waiting two')).toBe(true);
    // The beat starts in the same frame (the guide hides): nothing from the queue after it.
    tick(0.1, { x: 11, speed: 10, visible: false });
    const before = said.length;
    for (let i = 0; i < 100; i += 1) tick(0.1, { x: 11, speed: 0, visible: false });
    expect(said.length).toBe(before);
    expect(said.map((s) => s.text)).not.toContain('Waiting two');
  });

  it('starts no banter once the arrive line for the goal was said', () => {
    const { nav, said, tick } = makeNav();
    // Ride up Cross Street to the goal at (2000, 150) and keep riding slowly past it.
    let z = -200;
    for (let i = 0; i < 85; i += 1) {
      z += 4;
      tick(0.1, { x: 2000, z, heading: 0, speed: 12 });
    }
    expect(nav.state().events).toContain('arrive');
    const at = said.length;
    for (let i = 0; i < 400; i += 1) {
      tick(0.1, { x: 2000, z: 150 + (i % 20), heading: 0, speed: 4 });
    }
    const banter = said.slice(at).filter((s) => BANTER.some((b) => b.gigi === s.text));
    expect(banter).toHaveLength(0);
  });

  it('takes no story line from Gigi while the trailer is unhitched', () => {
    const { nav, tick } = makeNav();
    tick(0.1, { x: 10, speed: 10, gigiAboard: false });
    expect(nav.rideLine('GIGI', 'Fun fact')).toBe(false);
    tick(0.1, { x: 11, speed: 10, gigiAboard: true });
    expect(nav.rideLine('GIGI', 'Fun fact')).toBe(true);
  });

  it('holds a story line while a turn is close', () => {
    const { nav, tick } = makeNav();
    // 100 m before the junction at x = 2000 on Long Road.
    tick(0.1, { x: 1900, speed: 10 });
    expect(nav.rideLine('GIGI', 'Slow down')).toBe(false);
    const far = makeNav();
    far.tick(0.1, { x: 1500, speed: 10 });
    expect(far.nav.rideLine('GIGI', 'Slow down')).toBe(true);
  });

  it('turn around: the chip says so', () => {
    const { nav, tick } = makeNav();
    // Heading west, away from the goal in the east, at speed.
    tick(0.1, { x: 1000, heading: -Math.PI / 2, speed: 12 });
    expect(nav.state().turnAround).toBe(true);
    expect(nav.chip()?.next).toBe('Turn around');
    expect(nav.chip()?.kind).toBe('u-turn');
  });

  it('checks the route for props and routes round them', () => {
    // A cafe terrace on Long Road at x = 1025: probed, blocked, penalised.
    const { nav, tick } = makeNav((x, z) => Math.abs(x - 1025) < 1.5 && Math.abs(z) < 1);
    for (let i = 0; i < 400; i += 1) tick(0.1, { x: 10, speed: 0 });
    const probe = nav.state().probe;
    expect(probe.pending).toBe(0);
    expect(probe.blocked).toBe(1);
    expect(nav.graph.ridePenalty.some((p) => p > 0)).toBe(true);
    expect(probe.at[0].x).toBeCloseTo(1025, -1);
  });
});
