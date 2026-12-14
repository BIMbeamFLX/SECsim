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
  ARRIVAL_ACT,
  ARRIVAL_END_S,
  ARRIVAL_PLAYABLE_S,
  ARRIVAL_SHOTS,
  ARRIVAL_WORLD_S,
  arrivalActRate,
  arrivalActTime,
  COAST_START_S,
  DOORS_OPEN,
  KIOSK_END_S,
  doorsOpenAt,
  fadeAt,
  shotAt,
  shotTimeOfAct,
} from '../src/cinematic/scenes/arrival/script';
import { busOffsetX, coastScooterX, samplePath } from '../src/cinematic/scenes/arrival';
import { buildTimeline, locate } from '../src/cinematic/engine/timeline';
import { LINE_BY_KEY } from '../src/cinematic/script/lines';
import { INTRO_SHOTS } from '../src/cinematic/shots';
import { buildRoadGraph } from '../src/navigation/graph';
import { findRoute } from '../src/navigation/route';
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

  it('takes the act time from one table: continuous, never backwards, ending the intro', () => {
    const timeline = buildTimeline(INTRO_SHOTS);
    const arrival = timeline.shots.filter((shot) => shot.scene === 'arrival');
    // Every timeline shot of the chapter has its knots, and the knots span its whole length.
    expect(arrival.map((shot) => shot.id).sort()).toEqual(Object.keys(ARRIVAL_ACT).sort());
    for (const shot of arrival) {
      const knots = ARRIVAL_ACT[shot.id];
      expect(knots[knots.length - 1][0], shot.id).toBeCloseTo(shot.durationS, 6);
    }
    const actAt = (timeS: number): number => {
      const { shot, localS } = locate(timeline, timeS);
      return arrivalActTime(shot.id, localS);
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
    // The dissolve ends on the first playable act second; the handover shot plays it.
    const before = arrival[arrival.length - 2];
    expect(arrivalActTime(before.id, before.durationS)).toBe(ARRIVAL_PLAYABLE_S);
    // The swap: the walk to the kiosk, then the act holds while it plays; a swap that ends
    // early lands on the scooter shot's first knot without a jump of more than a second.
    expect(arrivalActTime('swap', 0)).toBe(19);
    expect(arrivalActRate('swap', 8)).toBeLessThan(0.1);
    const swapEnd = ARRIVAL_ACT.swap[ARRIVAL_ACT.swap.length - 1][1];
    expect(KIOSK_END_S - swapEnd).toBeGreaterThanOrEqual(0);
    expect(KIOSK_END_S - arrivalActTime('swap', 2)).toBeLessThan(1.2);
    expect(arrivalActTime('s24', 0)).toBe(KIOSK_END_S);
    expect(arrivalActTime('s24', 7)).toBe(COAST_START_S);
    expect(arrivalActRate('s20', 2)).toBeCloseTo(1, 9);
  });

  it('has no CATCH! and no Gigi at the airport: nobody picks the player up (arrival v3)', () => {
    const chapter7 = INTRO_SHOTS.filter((item) => item.chapter === 7);
    expect(chapter7.some((item) => item.minigame?.id === 'catch')).toBe(false);
    expect(chapter7.find((item) => item.minigame?.role === 'play')?.minigame?.id).toBe('swap');
    const keys = chapter7.flatMap((item) =>
      (item.text ?? []).flatMap((cue) =>
        typeof cue === 'string' ? [cue] : 'pause' in cue ? [] : [cue.key],
      ),
    );
    const speakers = keys.map((key) => LINE_BY_KEY.get(key)?.speaker ?? null);
    expect(speakers).not.toContain('GIGI');
    expect(LINE_BY_KEY.get('arrival.s21.cap')?.text.startsWith('Sunday.')).toBe(true);
    expect(keys).toContain('arrival.s23.note');
  });

  it('lets the tour bus wait, then pull away to the left', () => {
    expect(busOffsetX(10)).toBeCloseTo(0, 9);
    expect(busOffsetX(14)).toBeLessThan(-1);
    expect(busOffsetX(16)).toBeLessThan(busOffsetX(14));
  });

  it('fires the beats of the act at their cues: doors in s21, the bump in s25b', () => {
    const shot = (id: string) => INTRO_SHOTS.find((item) => item.id === id);
    const doors = shotTimeOfAct('s21', DOORS_OPEN.atS) ?? -1;
    const fsssh = shot('s21')?.sfx?.find((cue) => cue.name === 'doors')?.at;
    expect(Math.abs((fsssh as number) - doors)).toBeLessThanOrEqual(0.1);
    expect(doorsOpenAt(DOORS_OPEN.atS)).toBe(0);
    expect(doorsOpenAt(DOORS_OPEN.atS + DOORS_OPEN.forS)).toBe(1);
    const bumpAct = 27 + (coastScooterX(27) - COAST.bumpX) / 14;
    const bump = shotTimeOfAct('s25b', bumpAct) ?? -1;
    // The bump is felt in the side shot; the antenna stays in its crate until Tuesday.
    expect(bump).toBeGreaterThan(0);
    expect(shot('s25b')?.sfx ?? []).toEqual([]);
  });

  it('fades to black into the tunnel and flashes white out of it', () => {
    expect(fadeAt(30)).toEqual({ black: 0, white: 0 });
    expect(fadeAt(36.99).black).toBeGreaterThan(0.9);
    expect(fadeAt(ARRIVAL_WORLD_S).white).toBe(1);
    expect(fadeAt(ARRIVAL_WORLD_S + 1)).toEqual({ black: 0, white: 0 });
  });

  it('drives the coast road into the tunnel over the bump in the side shot', () => {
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

  it('starts on Rua Ivens, facing west towards the flat', () => {
    const { scooter } = handover;
    expect(Math.hypot(scooter.x - 242, scooter.z - 999.9)).toBeLessThan(5);
    expect(scooter.y).toBeGreaterThan(0);
    expect(scooter.y).toBeLessThan(55);
    expect(Math.sin(scooter.heading)).toBeLessThan(-0.90);
    const roads = JSON.parse(readFileSync(join(REAL_WORLD_DIR, 'roads.json'), 'utf8')) as {
      roads: { name?: string; points: [number, number][] }[];
    };
    const onIvens = roads.roads.some(
      (road) =>
        road.name === 'Rua Ivens' &&
        road.points.some(([x, z]) => Math.hypot(x - scooter.x, z - scooter.z) < 25),
    );
    expect(onIvens).toBe(true);
  });

  it('puts the empty trailer and the blocker behind the scooter and the goal at the flat', () => {
    const { scooter, trailer, blocker, goal } = handover;
    // Nobody rides along on Sunday, and no line is said at the handover (arrival v3, A8).
    expect(trailer.passenger).toBeNull();
    expect(handover.line).toBeNull();
    expect(blocker.speaker).toBe('YOU');
    expect(trailer.x).toBeGreaterThan(scooter.x + 2);
    expect(blocker.x).toBeGreaterThan(scooter.x + 50);
    expect(goal.nr).toBe(3);
    const distance = Math.hypot(goal.x - scooter.x, goal.z - scooter.z);
    // The last few blocks should be a half-minute ride with the trailer.
    expect(distance).toBeGreaterThan(240);
    expect(distance).toBeLessThan(300);
    const ride = findRoute(buildRoadGraph(world.roads), {
      mode: 'ride', from: scooter, to: goal, heading: scooter.heading,
    });
    expect(ride?.length).toBeGreaterThan(distance - 1);
    expect(ride?.length).toBeLessThan(360);
    expect(ride?.ignoresOneway).toBeFalsy();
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
        return true;
      },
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
      'goal 3',
      'blocker',
      'view',
      'photo off',
      'view',
      'hint W A S D to ride',
    ]);
  });
});
