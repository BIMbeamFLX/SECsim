import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  arrivalHandover,
  applyHandoverWorld,
  bayRevealPose,
  followCameraPose,
  type ArrivalHandover,
  type HandoverTarget,
  startPlay,
} from '../src/cinematic/scenes/arrival/handover';
import { COAST } from '../src/cinematic/scenes/arrival/coastroad';
import {
  ARRIVAL_END_S,
  ARRIVAL_PLAYABLE_S,
  ARRIVAL_SHOTS,
  ARRIVAL_SUBTITLES,
  ARRIVAL_WORLD_S,
  arrivalActTime,
  CATCH_ACT,
  fadeAt,
  shotAt,
  subtitleAt,
} from '../src/cinematic/scenes/arrival/script';
import { coastScooterX, samplePath } from '../src/cinematic/scenes/arrival';
import { buildTimeline, locate } from '../src/cinematic/engine/timeline';
import { INTRO_SHOTS } from '../src/cinematic/shots';
import { CONFIG } from '../src/config';
import type { WorldData } from '../src/world/format';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe('arrival script', () => {
  it('runs the shots 20 to 27 without gaps and ends with the intro', () => {
    expect(ARRIVAL_SHOTS.map((shot) => shot.nr)).toEqual([20, 21, 22, 23, 24, 25, 26, 27]);
    for (let i = 1; i < ARRIVAL_SHOTS.length; i += 1) {
      const before = ARRIVAL_SHOTS[i - 1];
      expect(ARRIVAL_SHOTS[i].startS).toBeCloseTo(before.startS + before.durationS, 9);
    }
    const last = ARRIVAL_SHOTS[ARRIVAL_SHOTS.length - 1];
    expect(last.startS + last.durationS).toBe(ARRIVAL_END_S);
    expect(shotAt(ARRIVAL_WORLD_S).world).toBe(true);
    expect(shotAt(ARRIVAL_PLAYABLE_S).nr).toBe(27);
  });

  it('takes the act time from the shots: continuous, never backwards, ending the intro', () => {
    const timeline = buildTimeline(INTRO_SHOTS);
    const arrival = timeline.shots.filter((shot) => shot.scene === 'arrival');
    const actAt = (timeS: number): number => {
      const { shot, localS } = locate(timeline, timeS);
      const first = arrival.find((item) => item.nr === shot.nr) ?? shot;
      return arrivalActTime(shot.id, shot.nr, localS, timeS - first.startS);
    };
    expect(actAt(arrival[0].startS)).toBe(0);
    expect(actAt(timeline.durationS)).toBeCloseTo(ARRIVAL_END_S, 6);
    let last = -1;
    for (let t = arrival[0].startS; t <= timeline.durationS; t += 0.05) {
      const act = actAt(t);
      expect(act, `t ${t.toFixed(2)}`).toBeGreaterThanOrEqual(last - 1e-9);
      if (last >= 0) expect(act - last, `t ${t.toFixed(2)}`).toBeLessThan(0.11);
      last = act;
    }
    // The key toss: Gigi's line, the slow throw ending in the hand, the result to the road.
    expect(arrivalActTime('mg5', 24, 0, 0)).toBe(21);
    expect(arrivalActTime('mg5', 24, 5.4, 0)).toBe(24);
    expect(arrivalActTime('mg5r', 24, 5, 0)).toBe(27);
    expect(CATCH_ACT.mg5r[0][1]).toBe(CATCH_ACT.mg5[CATCH_ACT.mg5.length - 1][1]);
  });

  it('keeps subtitles short, readable, apart and free of banned words', () => {
    let end = 0;
    for (const line of ARRIVAL_SUBTITLES) {
      expect(line.text.length).toBeLessThanOrEqual(42);
      expect(line.endS - line.startS).toBeGreaterThanOrEqual(1.5);
      expect(line.startS).toBeGreaterThanOrEqual(end);
      expect(line.text).toMatch(/^[\x20-\x7e]+$/);
      expect(line.text.toLowerCase()).not.toMatch(/blockchain|crypto|vespa/);
      end = line.endS;
    }
    expect(subtitleAt(12)?.text).toBe('There you are. Welcome to Madeira.');
    expect(subtitleAt(8)).toBeNull();
  });

  it('fades to black into the tunnel and flashes white out of it', () => {
    expect(fadeAt(30)).toEqual({ black: 0, white: 0 });
    expect(fadeAt(36.99).black).toBeGreaterThan(0.9);
    expect(fadeAt(ARRIVAL_WORLD_S).white).toBe(1);
    expect(fadeAt(ARRIVAL_WORLD_S + 1)).toEqual({ black: 0, white: 0 });
  });

  it('drives the coast road into the tunnel and drops the antenna in the side shot', () => {
    expect(coastScooterX(36.6)).toBeLessThanOrEqual(COAST.portalX + 1);
    expect(coastScooterX(36.2)).toBeGreaterThan(COAST.portalX);
    const bumpT = 27 + (coastScooterX(27) - COAST.bumpX) / 14;
    expect(bumpT).toBeGreaterThan(30.5);
    expect(bumpT).toBeLessThan(34);
  });

  it('samples timed paths with speed and heading', () => {
    const path: [number, number, number][] = [
      [0, 0, 0],
      [2, 2, 0],
      [3, 2, 0],
    ];
    expect(samplePath(path, 1)).toEqual({ x: 1, z: 0, speed: 1, heading: Math.PI / 2 });
    expect(samplePath(path, 2.5).speed).toBe(0);
    expect(samplePath(path, 9).x).toBe(2);
  });
});

describe.skipIf(!hasWorld)('arrival handover in the baked world', () => {
  let world: WorldData;
  let handover: ArrivalHandover;

  beforeAll(async () => {
    world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    const grid = gridFromWorld(world);
    handover = arrivalHandover({
      roads: world.roads,
      locations: world.locations,
      heightAt: (x, z) => heightAt(grid, x, z),
    });
  });

  it('starts on Avenida Santiago Menor at the east edge, facing into the bay', () => {
    const { scooter } = handover;
    expect(Math.hypot(scooter.x - 2200, scooter.z - 938)).toBeLessThan(5);
    const east = world.meta.size_m.x / 2;
    expect(east - scooter.x).toBeGreaterThan(100);
    expect(scooter.y).toBeGreaterThan(75);
    expect(scooter.y).toBeLessThan(95);
    expect(Math.sin(scooter.heading)).toBeLessThan(-0.95);
    const roads = JSON.parse(readFileSync(join(REAL_WORLD_DIR, 'roads.json'), 'utf8')) as {
      roads: { name?: string; points: [number, number][] }[];
    };
    const near = roads.roads.find(
      (road) =>
        road.name !== undefined &&
        road.points.some(([x, z]) => Math.hypot(x - scooter.x, z - scooter.z) < 25),
    );
    expect(near?.name).toBe('Avenida Santiago Menor');
  });

  it('puts trailer and blocker behind the scooter and the goal at the flat', () => {
    const { scooter, trailer, blocker, goal } = handover;
    expect(trailer.x).toBeGreaterThan(scooter.x + 2);
    expect(blocker.x).toBeGreaterThan(scooter.x + 50);
    expect(goal.nr).toBe(3);
    const distance = Math.hypot(goal.x - scooter.x, goal.z - scooter.z);
    expect(distance).toBeGreaterThan(2000);
    expect(distance).toBeLessThan(2400);
  });

  it('frames scooter, trailer and goal in the first playable view', () => {
    const pose = followCameraPose(handover);
    const viewX = pose.lookX - pose.x;
    const viewZ = pose.lookZ - pose.z;
    const view = Math.atan2(viewX, viewZ);
    const aspect = 16 / 9;
    const halfH = Math.atan(Math.tan(((pose.fov ?? 50) * Math.PI) / 360) * aspect);
    const off = (x: number, z: number): number => {
      const angle = Math.atan2(x - pose.x, z - pose.z) - view;
      return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    };
    expect(off(handover.goal.x, handover.goal.z)).toBeLessThan(halfH * 0.85);
    expect(off(handover.trailer.x, handover.trailer.z)).toBeLessThan(halfH * 0.85);
    expect(Math.hypot(viewX, viewZ)).toBeGreaterThan(3);
    expect(pose.y).toBeGreaterThan(handover.scooter.y + 1);
  });

  it('cranes down from high above to exactly the follow pose', () => {
    const start = bayRevealPose(handover, 0);
    const end = bayRevealPose(handover, 1);
    const follow = followCameraPose(handover);
    expect(start.y).toBeGreaterThan(handover.scooter.y + 20);
    for (const key of ['x', 'y', 'z', 'lookX', 'lookY', 'lookZ', 'fov'] as const) {
      expect(end[key]).toBeCloseTo(follow[key] ?? CONFIG.camera.fovDeg, 6);
    }
  });

  it('applies the world state and hands over control in order', () => {
    const calls: string[] = [];
    const target: HandoverTarget = {
      setTime: (hours) => calls.push(`time ${hours}`),
      mountScooterAt: () => {
        calls.push('mount');
        return true;
      },
      attachTrailer: () => {
        calls.push('trailer');
        return false;
      },
      placeGigi: () => calls.push('gigi standing'),
      setGoal: (goal) => calls.push(`goal ${goal.nr}`),
      setView: () => calls.push('view'),
      photo: (pose) => calls.push(`photo ${pose === null ? 'off' : 'on'}`),
      showHint: (text) => calls.push(`hint ${text}`),
      say: (speaker) => calls.push(`say ${speaker}`),
      addSoftBlocker: () => calls.push('blocker'),
    };
    applyHandoverWorld(target, handover);
    startPlay(target, handover);
    expect(calls).toEqual([
      'time 17.5',
      'mount',
      'trailer',
      'gigi standing',
      'goal 3',
      'blocker',
      'view',
      'photo off',
      'view',
      'hint W A S D to ride',
      'say GIGI',
    ]);
  });
});
