import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildTimeline,
  isComicText,
  locate,
  subtitleAt,
} from '../src/cinematic/engine/timeline';
import type { WorldHost } from '../src/cinematic/engine/types';
import type { HandoverTarget } from '../src/cinematic/scenes/arrival/handover';
import { mergeStaticMeshes } from '../src/cinematic/scenes/arrival/merge';
import { arrivalHooks, arrivalPlan, isArrivalHost } from '../src/cinematic/scenes/arrival/plan';
import { ARRIVAL_SUBTITLES, arrivalActTime } from '../src/cinematic/scenes/arrival/script';
import { packingCut } from '../src/cinematic/scenes/packing';
import { INTRO_SHOTS } from '../src/cinematic/shots';
import type { Road, WorldLocation } from '../src/world/format';

function bareHost(): WorldHost {
  return {
    scene: new Scene(),
    camera: new PerspectiveCamera(),
    renderer: {} as WorldHost['renderer'],
    canvas: {} as HTMLCanvasElement,
    heightAt: () => 80,
    setCinematic: () => {},
    placeRider: () => true,
    setTime: () => {},
    setView: () => {},
  };
}

function recordingTarget(calls: string[]): HandoverTarget {
  return {
    setTime: () => calls.push('time'),
    mountScooterAt: (pose) => {
      calls.push(`mount ${pose.heading.toFixed(2)}`);
      return true;
    },
    attachTrailer: () => {
      calls.push('trailer');
      return true;
    },
    placeGigi: () => calls.push('gigi'),
    setGoal: () => calls.push('goal'),
    setView: () => calls.push('view'),
    photo: () => calls.push('photo'),
    showHint: () => calls.push('hint'),
    say: () => calls.push('say'),
    addSoftBlocker: () => calls.push('blocker'),
  };
}

function arrivalHost(calls: string[]): WorldHost {
  const road: Road = {
    kind: 'secondary',
    name: 'Test avenue',
    points: [
      [2400, 938],
      [2000, 938],
    ],
  } as Road;
  const goal = { nr: 3, name: 'Flat', x: 300, z: 900 } as WorldLocation;
  return {
    ...bareHost(),
    data: { roads: [road], locations: [goal] },
    handoverTarget: recordingTarget(calls),
  } as WorldHost;
}

describe('intro integration', () => {
  it('shows the arrival subtitles at the times of the arrival script', () => {
    const timeline = buildTimeline(INTRO_SHOTS);
    // Each arrival shot runs on its own act time; find the timeline second of an act second.
    const arrival = timeline.shots.filter((shot) => shot.scene === 'arrival');
    const actAt = (timeS: number): number => {
      const { shot, localS } = locate(timeline, timeS);
      const first = arrival.find((item) => item.nr === shot.nr) ?? shot;
      return arrivalActTime(shot.id, shot.nr, localS, timeS - first.startS);
    };
    let checked = 0;
    for (const line of ARRIVAL_SUBTITLES) {
      const middle = (line.startS + line.endS) / 2;
      let timeS = arrival[0].startS;
      while (timeS < timeline.durationS && actAt(timeS) < middle) timeS += 0.01;
      const shot = locate(timeline, timeS).shot;
      // CATCH! and its result letter Gigi's lines as balloons over the world.
      if (isComicText(shot)) continue;
      expect(subtitleAt(timeline, timeS)?.text, line.text).toBe(line.text);
      checked += 1;
    }
    expect(checked).toBeGreaterThanOrEqual(ARRIVAL_SUBTITLES.length - 2);
  });

  it('opens on the card without 3D and holds the first office shot for the studio sets', () => {
    expect(INTRO_SHOTS[0].scene).toBe('card');
    expect(INTRO_SHOTS[0].waitAll).toBeUndefined();
    expect(INTRO_SHOTS[1].waitAll).toBe(true);
    expect(INTRO_SHOTS[1].hold).toBe('hold.clockin');
    expect(INTRO_SHOTS.filter((shot) => shot.waitAll)).toHaveLength(1);
  });

  it('films the cabin on the studio stage and act 4 in the world', () => {
    for (const shot of INTRO_SHOTS) {
      if (shot.scene === 'cabin') expect(shot.stage).toBe('studio');
      if (shot.scene === 'arrival') expect(shot.stage).toBe('world');
    }
  });

  it('cuts the packing shot into four jumps', () => {
    expect([0, 1.9, 2, 3.9, 4, 5.9, 6, 7.9].map(packingCut)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it('merges static meshes by material and keeps moving parts', () => {
    const root = new Group();
    const material = new MeshStandardMaterial();
    for (let i = 0; i < 10; i += 1) {
      const mesh = new Mesh(new BoxGeometry(1, 1, 1), material);
      mesh.position.set(i * 2, 0, 0);
      root.add(mesh);
    }
    const door = new Mesh(new BoxGeometry(1, 1, 1), material);
    door.userData.keep = true;
    root.add(door);
    const stats = mergeStaticMeshes(root);
    expect(stats).toEqual({ before: 10, after: 1 });
    expect(door.parent).toBe(root);
    const merged = root.children.find((child) => child.name === 'merged') as Mesh;
    merged.geometry.computeBoundingBox();
    expect(merged.geometry.boundingBox?.max.x).toBeCloseTo(18.5, 6);
  });

  it('falls back to the plain handover when the host has no world data', () => {
    const host = bareHost();
    expect(isArrivalHost(host)).toBe(false);
    expect(arrivalPlan(host)).toBeNull();
    const hooks = arrivalHooks();
    expect(hooks.stage(host)).toBe(false);
    expect(hooks.play(host, false)).toBe(false);
  });

  it('stages the rider facing the goal and keeps the overlay lines on a natural end', () => {
    const calls: string[] = [];
    const host = arrivalHost(calls);
    const hooks = arrivalHooks();
    expect(hooks.stage(host)).toBe(true);
    expect(calls).toContain(`mount ${(-Math.PI / 2).toFixed(2)}`);
    expect(calls).toEqual(expect.arrayContaining(['trailer', 'goal', 'blocker', 'view']));
    calls.length = 0;
    expect(hooks.play(host, false)).toBe(true);
    expect(calls).not.toContain('say');
    expect(calls).not.toContain('hint');
    calls.length = 0;
    expect(hooks.play(host, true)).toBe(true);
    expect(calls).toEqual(expect.arrayContaining(['photo', 'hint', 'say']));
  });
});
