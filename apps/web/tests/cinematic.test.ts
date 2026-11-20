import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { applyPose, evaluateTrack, pointOnPath } from '../src/cinematic/engine/camera';
import { createCore, type CoreHooks } from '../src/cinematic/engine/core';
import { clamp01, EASE_NAMES, ease } from '../src/cinematic/engine/easing';
import { gradeColour, keyedSaturation, orangeWeight } from '../src/cinematic/engine/grade';
import {
  DEV_PARAMS,
  hasSeenIntro,
  INTRO_STORAGE_KEY,
  introMode,
  markIntroSeen,
  safeStorage,
  shouldPlayIntro,
  type StorageLike,
} from '../src/cinematic/engine/storage';
import {
  buildTimeline,
  fadeAt,
  formatTime,
  LETTERBOX_SLIDE_S,
  letterboxAt,
  locate,
  saturationAt,
  sceneIds,
  subtitleAt,
} from '../src/cinematic/engine/timeline';
import type { ShotSpec, TimedShot } from '../src/cinematic/engine/types';
import { INTRO_HANDOVER, INTRO_SHOTS } from '../src/cinematic/shots';

function shot(id: string, durationS: number, extra: Partial<ShotSpec> = {}): ShotSpec {
  return {
    id,
    nr: 1,
    durationS,
    scene: 'set',
    stage: 'studio',
    place: id,
    camera: { kind: 'spline', path: [[0, 1, 0]], look: [0, 1, -1], fov: 45 },
    saturation: 1,
    ...extra,
  };
}

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const throwing: StorageLike = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};

describe('easing', () => {
  it('maps 0 to 0 and 1 to 1 and clamps', () => {
    for (const name of EASE_NAMES) {
      expect(ease(name, 0)).toBeCloseTo(0, 9);
      expect(ease(name, 1)).toBeCloseTo(1, 9);
      expect(ease(name, -3)).toBeCloseTo(0, 9);
      expect(ease(name, 7)).toBeCloseTo(1, 9);
    }
    expect(clamp01(Number.NaN)).toBe(0);
  });

  it('is monotonic and symmetric where it should be', () => {
    for (const name of EASE_NAMES) {
      let previous = 0;
      for (let i = 1; i <= 50; i += 1) {
        const value = ease(name, i / 50);
        expect(value).toBeGreaterThanOrEqual(previous - 1e-12);
        previous = value;
      }
    }
    expect(ease('inOutSine', 0.5)).toBeCloseTo(0.5, 9);
    expect(ease('inOutCubic', 0.25) + ease('inOutCubic', 0.75)).toBeCloseTo(1, 9);
    expect(ease('step', 0.999)).toBe(0);
    expect(ease(undefined, 0.5)).toBeCloseTo(0.5, 9);
  });
});

describe('timeline', () => {
  it('lays shots end to end and finds the shot at a time', () => {
    const timeline = buildTimeline([shot('a', 3), shot('b', 2), shot('c', 5)]);
    expect(timeline.durationS).toBe(10);
    expect(timeline.shots.map((s) => s.startS)).toEqual([0, 3, 5]);
    expect(locate(timeline, 0).shot.id).toBe('a');
    expect(locate(timeline, 2.999).shot.id).toBe('a');
    expect(locate(timeline, 3).shot.id).toBe('b');
    expect(locate(timeline, 6).localS).toBeCloseTo(1);
    expect(locate(timeline, 6).progress).toBeCloseTo(0.2);
    expect(locate(timeline, -1).shot.id).toBe('a');
    expect(locate(timeline, 99).shot.id).toBe('c');
    expect(locate(timeline, 99).progress).toBe(1);
  });

  it('rejects bad shot lists', () => {
    expect(() => buildTimeline([])).toThrow();
    expect(() => buildTimeline([shot('a', 0)])).toThrow();
    expect(() => buildTimeline([shot('a', 1), shot('a', 1)])).toThrow();
    expect(() =>
      buildTimeline([shot('a', 1, { handover: true }), shot('b', 1, { handover: true })]),
    ).toThrow();
  });

  it('ramps saturation, fades and subtitles inside a shot', () => {
    const timeline = buildTimeline([
      shot('grey', 2, { saturation: 0 }),
      shot('lift', 4, {
        saturation: [0.2, 1],
        fadeIn: { color: 'white', seconds: 1 },
        fadeOut: { color: 'black', seconds: 1 },
        lines: [{ speaker: 'Gigi', text: 'Hi.', at: 1, duration: 1.5 }],
      }),
    ]);
    expect(saturationAt(timeline, 1)).toBe(0);
    expect(saturationAt(timeline, 2)).toBeCloseTo(0.2);
    expect(saturationAt(timeline, 4)).toBeCloseTo(0.6);
    expect(saturationAt(timeline, 6)).toBeCloseTo(1);
    expect(fadeAt(timeline, 2)).toEqual({ color: 'white', alpha: 1 });
    expect(fadeAt(timeline, 2.5).alpha).toBeCloseTo(0.5);
    expect(fadeAt(timeline, 4).alpha).toBe(0);
    expect(fadeAt(timeline, 5.5)).toEqual({ color: 'black', alpha: 0.5 });
    expect(subtitleAt(timeline, 2.9)).toBeNull();
    expect(subtitleAt(timeline, 3.2)).toEqual({ speaker: 'Gigi', text: 'Hi.' });
    expect(subtitleAt(timeline, 4.5)).toBeNull();
  });

  it('slides the cinema bars only where the setting changes', () => {
    const timeline = buildTimeline([
      shot('a', 2),
      shot('b', 2),
      shot('c', 2, { letterbox: false }),
    ]);
    expect(letterboxAt(timeline, 0)).toBe(1);
    expect(letterboxAt(timeline, 2.1)).toBe(1);
    expect(letterboxAt(timeline, 4)).toBe(1);
    expect(letterboxAt(timeline, 4 + LETTERBOX_SLIDE_S / 2)).toBeCloseTo(0.5);
    expect(letterboxAt(timeline, 4 + LETTERBOX_SLIDE_S)).toBe(0);
  });
});

describe('intro shot list', () => {
  const timeline = buildTimeline(INTRO_SHOTS);

  it('runs 2:45 with the act breaks of docs/INTRO.md', () => {
    expect(formatTime(timeline.durationS)).toBe('2:45');
    const startOf = (nr: number): string =>
      formatTime(timeline.shots.find((s) => s.nr === nr)?.startS ?? -1);
    expect(startOf(8)).toBe('0:36');
    expect(startOf(10)).toBe('0:53');
    expect(startOf(14)).toBe('1:19');
    expect(startOf(20)).toBe('1:58');
    expect(startOf(26)).toBe('2:35');
    expect(startOf(27)).toBe('2:41');
    expect(timeline.handoverS).toBe(161);
  });

  it('covers all 27 storyboard shots and the five sets', () => {
    expect(new Set(INTRO_SHOTS.map((s) => s.nr)).size).toBe(27);
    expect(sceneIds(timeline)).toEqual(['office', 'packing', 'cabin', 'approach', 'arrival']);
    for (const item of timeline.shots) {
      const studio = ['office', 'packing', 'cabin'].includes(item.scene);
      expect(item.stage).toBe(studio ? 'studio' : 'world');
    }
  });

  it('keeps act 1 grey and reaches full colour at the first look at Madeira', () => {
    const act1 = timeline.shots.filter((s) => s.nr <= 9);
    for (const item of act1) expect(saturationAt(timeline, item.startS + 0.5)).toBe(0);
    const reveal = timeline.shots.find((s) => s.nr === 14) as TimedShot;
    expect(saturationAt(timeline, reveal.endS - 1e-3)).toBeCloseTo(1, 3);
    for (const item of timeline.shots.filter((s) => s.nr > 14)) {
      expect(saturationAt(timeline, item.startS + 0.1)).toBe(1);
    }
  });

  it('has readable subtitles inside their shots', () => {
    for (const item of timeline.shots) {
      for (const line of item.lines ?? []) {
        expect(line.duration).toBeGreaterThanOrEqual(1.5);
        expect(line.at + line.duration).toBeLessThanOrEqual(item.durationS + 1e-9);
        expect(line.text.length).toBeLessThanOrEqual(50);
      }
    }
  });

  it('uses no brands and no forbidden words', () => {
    const text = JSON.stringify(INTRO_SHOTS).toLowerCase();
    for (const word of ['vespa', 'blockchain', 'crypto', 'airline', 'drone']) {
      expect(text).not.toContain(word);
    }
  });

  it('has one prompt, one handover, a playable last shot and a staged rider before it', () => {
    expect(INTRO_SHOTS.filter((s) => s.prompt)).toHaveLength(1);
    const last = timeline.shots[timeline.shots.length - 1];
    expect(last.handover).toBe(true);
    expect(last.camera).toBeNull();
    expect(last.letterbox).toBe(false);
    const staged = timeline.shots.find((s) => s.stageRider) as TimedShot;
    expect(staged.startS).toBeLessThan(last.startS);
    expect(INTRO_HANDOVER.heading).toBeCloseTo(-Math.PI / 2);
  });

  it('ends the shot before the handover on the follow camera pose', () => {
    const before = timeline.shots[timeline.shots.length - 2];
    const track = before.camera;
    expect(track?.kind).toBe('keys');
    const pose = evaluateTrack(track!, before.durationS, before.durationS);
    expect(pose.position.x - pose.look.x).toBeGreaterThan(5);
    expect(Math.abs(pose.position.z - INTRO_HANDOVER.z)).toBeLessThan(1);
  });
});

describe('camera tracks', () => {
  it('passes through every spline point', () => {
    const path = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 0, 10],
    ] as const;
    expect(pointOnPath(path, 0).distanceTo(new Vector3(0, 0, 0))).toBeLessThan(1e-9);
    expect(pointOnPath(path, 1).distanceTo(new Vector3(10, 0, 10))).toBeLessThan(1e-9);
    expect(pointOnPath([[1, 2, 3]], 0.4).toArray()).toEqual([1, 2, 3]);
  });

  it('eases keyframes and holds the ends', () => {
    const track = {
      kind: 'keys' as const,
      keys: [
        { at: 1, position: [0, 0, 0] as const, look: [0, 0, -1] as const, fov: 30 },
        {
          at: 3,
          position: [10, 0, 0] as const,
          look: [10, 0, -1] as const,
          fov: 50,
          ease: 'linear' as const,
        },
      ],
    };
    expect(evaluateTrack(track, 0, 4).position.x).toBe(0);
    expect(evaluateTrack(track, 2, 4).position.x).toBeCloseTo(5);
    expect(evaluateTrack(track, 2, 4).fov).toBeCloseTo(40);
    expect(evaluateTrack(track, 4, 4).position.x).toBe(10);
  });

  it('adds terrain height and a deterministic shake, none with reduced motion', () => {
    const track = {
      kind: 'spline' as const,
      path: [[5, 2, 5]] as const,
      look: [0, 1, 0] as const,
      fov: 40,
      heights: 'ground' as const,
      shake: 0.2,
    };
    const groundAt = (): number => 100;
    const still = evaluateTrack(track, 1.3, 4, { groundAt, reducedMotion: true });
    expect(still.position.toArray()).toEqual([5, 102, 5]);
    expect(still.look.y).toBe(101);
    const a = evaluateTrack(track, 1.3, 4, { groundAt, seed: 3 });
    const b = evaluateTrack(track, 1.3, 4, { groundAt, seed: 3 });
    expect(a.position.toArray()).toEqual(b.position.toArray());
    expect(a.position.distanceTo(still.position)).toBeGreaterThan(0);
    expect(a.position.distanceTo(still.position)).toBeLessThan(0.2 * Math.sqrt(3) + 1e-9);
  });

  it('points a camera at the target', () => {
    const camera = new PerspectiveCamera();
    const pose = evaluateTrack(
      { kind: 'spline', path: [[0, 0, 10]], look: [0, 0, 0], fov: 33 },
      0,
      1,
    );
    applyPose(camera, pose, 0.1, 500);
    const direction = camera.getWorldDirection(new Vector3());
    expect(direction.z).toBeCloseTo(-1);
    expect(camera.fov).toBe(33);
    expect(camera.far).toBe(500);
  });
});

describe('grade', () => {
  it('turns grey at saturation 0 and keeps orange when asked', () => {
    const grey = gradeColour([0.8, 0.2, 0.1], 0);
    expect(grey[0]).toBeCloseTo(grey[1]);
    expect(grey[1]).toBeCloseTo(grey[2]);
    expect(gradeColour([0.3, 0.5, 0.7], 1)).toEqual([0.3, 0.5, 0.7]);
    const orange: [number, number, number] = [0.93, 0.29, 0.01];
    expect(orangeWeight(...orange)).toBeCloseTo(1);
    const kept = gradeColour(orange, 0, 1);
    for (let i = 0; i < 3; i += 1) expect(kept[i]).toBeCloseTo(orange[i], 9);
    expect(keyedSaturation(0.3, 0.5, 0.7, 0, 1)).toBe(0);
    expect(keyedSaturation(0.8, 0.45, 0.3, 0, 1)).toBeLessThan(0.05);
  });
});

interface Recorder {
  hooks: CoreHooks;
  events: string[];
  ready: Set<string>;
  world: { ready: boolean };
}

function recorder(): Recorder {
  const events: string[] = [];
  const ready = new Set<string>(['a', 'b', 'c']);
  const world = { ready: true };
  return {
    events,
    ready,
    world,
    hooks: {
      isReady: (s) => ready.has(s.id),
      worldReady: () => world.ready,
      onShot: (s) => events.push(`shot:${s.id}`),
      onPrompt: (auto) => events.push(`prompt:${auto ? 'auto' : 'player'}`),
      onHandover: () => events.push('handover'),
      onFinish: (skipped) => events.push(`finish:${skipped ? 'skip' : 'end'}`),
    },
  };
}

function coreTimeline() {
  return buildTimeline([
    shot('a', 2),
    shot('b', 4, {
      prompt: { from: 'x', text: 'y', button: 'ok', autoAfterS: 3 },
    }),
    shot('c', 2, { handover: true, stage: 'world' }),
  ]);
}

describe('core', () => {
  it('plays to the end, presses the button itself and hands over once', () => {
    const r = recorder();
    const core = createCore(coreTimeline(), r.hooks);
    core.openGate();
    expect(core.phase).toBe('gate');
    core.advance(1);
    expect(core.timeS).toBe(0);
    core.start();
    for (let i = 0; i < 100; i += 1) core.advance(0.1);
    expect(core.phase).toBe('done');
    expect(r.events).toEqual([
      'shot:a',
      'shot:b',
      'prompt:auto',
      'shot:c',
      'handover',
      'finish:end',
    ]);
    expect(core.skipped).toBe(false);
  });

  it('cuts the prompt shot short when the player presses', () => {
    const r = recorder();
    const core = createCore(coreTimeline(), r.hooks);
    core.start();
    expect(core.press()).toBe(false);
    core.advance(2.5);
    expect(core.shot.id).toBe('b');
    expect(core.press()).toBe(true);
    expect(core.press()).toBe(false);
    expect(core.timeS).toBe(6);
    expect(r.events).toContain('prompt:player');
    expect(r.events).toContain('handover');
  });

  it('holds at a shot whose set is not ready and resumes', () => {
    const r = recorder();
    r.ready.delete('b');
    const core = createCore(coreTimeline(), r.hooks);
    core.start();
    core.advance(1.5);
    core.advance(1.5);
    expect(core.phase).toBe('holding');
    expect(core.timeS).toBe(2);
    core.advance(5);
    expect(core.timeS).toBe(2);
    r.ready.add('b');
    core.advance(0.5);
    expect(core.phase).toBe('playing');
    core.advance(0.5);
    expect(core.timeS).toBeCloseTo(2.5);
  });

  it('skips to the end state, waiting for the world if needed', () => {
    const r = recorder();
    r.world.ready = false;
    const core = createCore(coreTimeline(), r.hooks);
    core.start();
    core.advance(1);
    core.skip();
    expect(core.phase).toBe('holding');
    expect(core.seek(0)).toBe(false);
    core.advance(1);
    expect(core.phase).toBe('holding');
    r.world.ready = true;
    core.advance(0.016);
    expect(core.phase).toBe('done');
    expect(core.skipped).toBe(true);
    expect(core.handedOver).toBe(true);
    expect(r.events.slice(-2)).toEqual(['handover', 'finish:skip']);
    core.skip();
    expect(r.events.filter((e) => e.startsWith('finish'))).toHaveLength(1);
  });

  it('skips from the start screen and after the handover', () => {
    const first = recorder();
    const gated = createCore(coreTimeline(), first.hooks);
    gated.openGate();
    gated.skip();
    expect(gated.phase).toBe('done');
    expect(first.events).toEqual(['shot:c', 'handover', 'finish:skip']);

    const second = recorder();
    const late = createCore(coreTimeline(), second.hooks);
    late.start();
    late.advance(6.5);
    expect(late.handedOver).toBe(true);
    late.skip();
    expect(second.events.filter((e) => e === 'handover')).toHaveLength(1);
    expect(second.events[second.events.length - 1]).toBe('finish:skip');
  });

  it('seeks, re-arms the button and refuses to seek after the handover', () => {
    const r = recorder();
    const core = createCore(coreTimeline(), r.hooks);
    expect(core.seek(3)).toBe(false);
    core.start();
    expect(core.seek(5.5)).toBe(true);
    expect(core.prompt()).toEqual({ pressed: true, auto: true });
    expect(core.seek(2.5)).toBe(true);
    expect(core.prompt().pressed).toBe(false);
    expect(core.seek(Number.NaN)).toBe(false);
    expect(core.seek(7)).toBe(true);
    expect(core.handedOver).toBe(true);
    expect(core.seek(1)).toBe(false);
    core.reset();
    expect(core.phase).toBe('idle');
    expect(core.handedOver).toBe(false);
  });
});

describe('storage', () => {
  it('plays on the first visit only and honours ?intro', () => {
    const storage = memoryStorage();
    expect(shouldPlayIntro('', storage)).toBe(true);
    expect(markIntroSeen(storage)).toBe(true);
    expect(storage.data.get(INTRO_STORAGE_KEY)).toBe('seen');
    expect(hasSeenIntro(storage)).toBe(true);
    expect(shouldPlayIntro('', storage)).toBe(false);
    expect(shouldPlayIntro('?intro=1', storage)).toBe(true);
    expect(shouldPlayIntro('?intro=0', memoryStorage())).toBe(false);
    expect(introMode('?intro=yes')).toBe('auto');
  });

  it('stays out of automated and developer runs unless forced', () => {
    expect(shouldPlayIntro('', memoryStorage(), true)).toBe(false);
    expect(shouldPlayIntro('?intro=1', memoryStorage(), true)).toBe(true);
    for (const name of DEV_PARAMS) {
      expect(shouldPlayIntro(`?${name}=1`, memoryStorage())).toBe(false);
    }
    expect(shouldPlayIntro('?quality=low', memoryStorage())).toBe(true);
  });

  it('falls back to playing when storage is missing or throws', () => {
    expect(safeStorage(() => {
      throw new Error('blocked');
    })).toBeNull();
    expect(safeStorage(() => undefined)).toBeNull();
    expect(hasSeenIntro(null)).toBe(false);
    expect(markIntroSeen(null)).toBe(false);
    expect(hasSeenIntro(throwing)).toBe(false);
    expect(markIntroSeen(throwing)).toBe(false);
    expect(shouldPlayIntro('', throwing)).toBe(true);
    expect(shouldPlayIntro('', null)).toBe(true);
  });
});

describe('set discovery and adapters', () => {
  it('derives scene ids from module paths', async () => {
    const { sceneIdFromPath } = await import('../src/cinematic/index');
    expect(sceneIdFromPath('./scenes/office.ts')).toBe('office');
    expect(sceneIdFromPath('./scenes/arrival/index.ts')).toBe('arrival');
    expect(sceneIdFromPath('./scenes/arrival/kit.ts')).toBeNull();
  });

  it('gives seek sets the time since their storyboard shot began', async () => {
    const { storyboardLocal } = await import('../src/cinematic/engine/adapters');
    const timeline = buildTimeline(INTRO_SHOTS);
    const shots = timeline.shots.filter((s) => s.scene === 'arrival');
    const ctx = { shots, locate: (t: number) => locate(timeline, t) };
    const cut = timeline.shots.find((s) => s.id === 's25b') as TimedShot;
    const first = timeline.shots.find((s) => s.id === 's25a') as TimedShot;
    const local = storyboardLocal(ctx as never, cut.startS + 1);
    expect(local.nr).toBe(25);
    expect(local.t).toBeCloseTo(cut.startS + 1 - first.startS);
  });
});
