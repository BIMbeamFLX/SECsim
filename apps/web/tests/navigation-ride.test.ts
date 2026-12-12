import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import type { NavRoad } from '../src/navigation/graph';
import { createNavigation, type NavigationFrame } from '../src/navigation/index';
import { VOICE } from '../src/navigation/lines.data';
import { createVoiceQueue } from '../src/navigation/voice';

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
    queue.push({ speaker: 'LGTM', text: 'chat', priority: 1 });
    queue.push({ speaker: 'LGTM', text: 'Riding away. Bold.', priority: 2,
      valid: () => routeVersion === 1 });
    routeVersion = 2;
    step(8);
    expect(shown.map((s) => s.text)).toEqual(['chat']);
  });

  it('drops waiting lines on request', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: 'LGTM', text: 'now', priority: 1 });
    queue.push({ speaker: 'LGTM', text: 'stale', priority: 2, tag: 'wrong-way' });
    queue.drop((line) => line.tag === 'wrong-way');
    step(6);
    expect(shown.map((s) => s.text)).toEqual(['now']);
  });

  it('the answer follows its question right away, before a line that came in between', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: 'BRAINORB', text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: 'YOU', text: 'A', priority: 1, group: 'x' });
    step(0.5);
    queue.push({ speaker: 'BRAINORB', text: 'story', priority: 1.5 });
    step(10);
    expect(shown.map((s) => s.text)).toEqual(['Q', 'A', 'story']);
    expect(shown[1].at - shown[0].at).toBeLessThan(2 + VOICE.gapS + VOICE.replyGapMaxS + 0.2);
  });

  it('a line that can wait lets the group finish, then says its text as it is then', () => {
    const { shown, queue, step } = run();
    let leftM = 110;
    queue.push({ speaker: 'BRAINORB', text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: 'YOU', text: 'A', priority: 1, group: 'x' });
    step(0.5);
    queue.push({ speaker: 'BRAINORB', text: 'Left in 110 m.', priority: 3,
      urgent: () => leftM < 45, refresh: () => `Left in ${leftM} m.` });
    leftM = 70;
    step(8);
    expect(shown.map((s) => s.text)).toEqual(['Q', 'A', 'Left in 70 m.']);
  });

  it('a lower line finishes before a line that can wait', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: 'BRAINORB', text: 'Slow down.', priority: 1.5 });
    step(0.2);
    queue.push({ speaker: 'BRAINORB', text: 'call', priority: 3, urgent: () => false });
    step(6);
    expect(shown.map((s) => s.text)).toEqual(['Slow down.', 'call']);
    expect(shown[1].at - shown[0].at).toBeGreaterThanOrEqual(2);
  });

  it('a line that becomes urgent cuts the group', () => {
    const { shown, queue, step } = run();
    let leftM = 60;
    queue.push({ speaker: 'BRAINORB', text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: 'YOU', text: 'A', priority: 1, group: 'x' });
    step(0.5);
    queue.push({ speaker: 'BRAINORB', text: 'call', priority: 3, urgent: () => leftM < 45,
      refresh: () => `Left in ${leftM} m.` });
    step(0.5);
    leftM = 40;
    step(8);
    expect(shown.map((s) => s.text)).toEqual(['Q', 'Left in 40 m.']);
  });

  it('an answer that would come late is dropped, not said out of context', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: 'BRAINORB', text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: 'YOU', text: 'A', priority: 1, group: 'x' });
    step(2.1);
    // A long line right after the question: the answer would come too late.
    queue.push({ speaker: 'BRAINORB', text: 'call', priority: 3 });
    step(10);
    expect(shown.map((s) => s.text)).toEqual(['Q', 'call']);
  });
});

/** One long straight street east and a cross street: one turn. */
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
    groundAt: () => 0,
    say: (speaker, text, seconds) => {
      said.push({ speaker, text });
      speaking = seconds;
    },
    speakingS: () => speaking,
    storage: null,
    obstacleAt,
  });
  const tick = (dt: number, frame: Partial<NavigationFrame>): void => {
    speaking = Math.max(speaking - dt, 0);
    nav.update(dt, {
      x: 0, y: 0, z: 0, heading: Math.PI / 2, speed: 0, riding: true,
      visible: true, goal: { id: 'g', label: 'Goal', x: 2000, z: 150 }, ...frame,
    });
  };
  return { nav, said, tick };
}

describe('the navigation in the game loop', () => {
  it('rides to the goal without a word: the chip and the guide show the way', () => {
    const { nav, said, tick } = makeNav();
    // Away from the goal first: the chip says turn around, nobody says a word.
    for (let i = 0; i < 30; i += 1) tick(0.1, { x: 1000 - i, heading: -Math.PI / 2, speed: 8 });
    expect(nav.state().turnAround).toBe(true);
    // Then east along Long Road to the junction and up Cross Street, past the goal.
    let x = 0;
    for (let i = 0; i < 1700; i += 1) {
      x = Math.min(x + 1.2, 2000);
      tick(0.1, { x, speed: 12 });
    }
    let z = 0;
    for (let i = 0; i < 40; i += 1) {
      z += 4;
      tick(0.1, { x: 2000, z, heading: 0, speed: 12 });
    }
    expect(nav.state().events).toContain('arrive');
    expect(said).toEqual([]);
    expect(nav.state().said).toEqual([]);
  });

  it('drops what waits in the voice queue when a story beat starts', () => {
    const { nav, said, tick } = makeNav();
    tick(0.1, { x: 10, speed: 10 });
    nav.storyLine('LGTM', 'Waiting one');
    nav.storyLine('LGTM', 'Waiting two');
    // The beat starts in the same frame (the guide hides): nothing from the queue after it.
    tick(0.1, { x: 11, speed: 10, visible: false });
    const before = said.length;
    for (let i = 0; i < 100; i += 1) tick(0.1, { x: 11, speed: 0, visible: false });
    expect(said.length).toBe(before);
    expect(said.map((s) => s.text)).not.toContain('Waiting two');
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
