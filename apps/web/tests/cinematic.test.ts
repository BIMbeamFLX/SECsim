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
  chapterStarts,
  fadeAt,
  FILM_MAX_DT_S,
  filmStepS,
  formatTime,
  LETTERBOX_SLIDE_S,
  letterboxAt,
  locate,
  MAX_DT_S,
  SLOW_FRAME_S,
  SLOW_RUN,
  slowRun,
  nextChapterS,
  saturationAt,
  sceneIds,
  TICK_PHASE_S,
  tickDelayS,
  tierPath,
  subtitleAt,
} from '../src/cinematic/engine/timeline';
import type { ShotSpec, TimedShot } from '../src/cinematic/engine/types';
import { CARD_S, INTRO_HANDOVER, INTRO_SHOTS } from '../src/cinematic/shots';

function shot(id: string, durationS: number, extra: Partial<ShotSpec> = {}): ShotSpec {
  return {
    id,
    nr: 1,
    chapter: 1,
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
        text: [{ key: 'cabin.s19.pilot', at: 1, for: 1.5 }],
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
    expect(subtitleAt(timeline, 3.2)).toEqual({
      speaker: 'PILOT',
      text: "Thank you. I'm here all week.",
    });
    expect(subtitleAt(timeline, 5.4)).toBeNull();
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

  it('opens on the riddle clock for 21 s, its captions on the stretched beats', () => {
    const card = timeline.shots[0];
    expect(card.id).toBe('c00');
    expect(CARD_S).toBe(21);
    expect(card.durationS).toBe(CARD_S);
    expect(timeline.shots[1].startS).toBe(CARD_S);
    const at = (key: string): number | undefined =>
      card.cues.find((cue) => cue.key === key)?.atS;
    expect(at('card.c00.riddle.1')).toBeCloseTo(0.6, 9);
    expect(at('card.c00.riddle.2')).toBeCloseTo(6.15, 9);
    expect(at('card.c00.riddle.3')).toBeCloseTo(12.3, 9);
    expect(card.needS).toBeLessThanOrEqual(CARD_S);
    for (const cue of card.cues) expect(cue.untilS).toBe(CARD_S);
    // The clock ticks on the audio clock, not as frame-fired sfx: 21 ticks in the card.
    expect(card.ticking).toBe(true);
    expect(card.sfx?.some(sound => sound.name === 'tick')).toBe(false);
    expect(at('card.c00.bank')).toBeCloseTo(at('card.c00.riddle.3')!, 9);
    expect(at('card.c00.stamp')).toBe(card.sfx?.find(sound => sound.name === 'stamp')?.at);
    let ticks = 0;
    for (let t = tickDelayS(0); t < CARD_S; t += 1) ticks += 1;
    expect(ticks).toBe(CARD_S);
  });

  it('keeps the tick on the shot beat from any frame', () => {
    expect(TICK_PHASE_S).toBe(0.5);
    expect(tickDelayS(0)).toBeCloseTo(0.5, 9);
    expect(tickDelayS(0.5)).toBe(0);
    expect(tickDelayS(0.7)).toBeCloseTo(0.8, 9);
    expect(tickDelayS(20.9)).toBeCloseTo(0.6, 9);
    for (let s = 0; s < 30; s += 0.37) {
      const d = tickDelayS(s);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThan(1);
      expect((s + d - TICK_PHASE_S) % 1).toBeCloseTo(0, 6);
    }
  });

  it('runs the card on the wall clock through stalled frames, then caps the step again', () => {
    // Frames as measured on a cold start: the world load stalls the main thread for 1 to 4 s.
    const frames = [0.016, 1.466, 0.016, 3.9, 0.25, 0.016, 1.2];
    const cardS = timeline.shots[0].durationS;
    expect(timeline.shots[0].realTime).toBe(true);
    let filmS = 0;
    let wallS = 0;
    for (let i = 0; filmS < cardS; i += 1) {
      const raw = frames[i % frames.length];
      const { shot } = locate(timeline, filmS);
      filmS += filmStepS(raw, shot, filmS);
      wallS += raw;
    }
    // The card ends on the wall clock within one frame, and the next shot starts at its start.
    expect(filmS).toBeCloseTo(cardS, 9);
    expect(wallS - cardS).toBeLessThan(1.5);
    expect(wallS).toBeGreaterThanOrEqual(cardS);
    const next = timeline.shots[1];
    expect(next.realTime).toBeFalsy();
    expect(filmStepS(1.466, next, next.startS)).toBe(FILM_MAX_DT_S);
    // A slow frame up to the cap moves the film by its real time; a play shot keeps MAX_DT_S.
    expect(filmStepS(0.2, next, next.startS + 1)).toBeCloseTo(0.2, 9);
    const play = timeline.shots.find((item) => item.kind === 'play') as TimedShot;
    expect(filmStepS(0.2, play, play.startS + 1)).toBe(MAX_DT_S);
    // A long upload during the card consumes wall time without advancing past the cut.
    expect(filmStepS(8.9, timeline.shots[0], 0.5)).toBeCloseTo(8.9, 9);
    expect(filmStepS(30, timeline.shots[0], 0.5)).toBe(CARD_S - 0.5);
    expect(filmStepS(0.2, timeline.shots[0], 20.98)).toBeCloseTo(0.02, 9);
  });

  it('leaves the riddle at 21 s even if the island is still loading', () => {
    let officeReady = false;
    const core = createCore(timeline, {
      isReady: s => s.scene === 'card' || (s.scene === 'office' && officeReady),
      worldReady: () => false,
    });
    core.start();
    core.advance(CARD_S);
    expect(core.shot.id).toBe('s01');
    expect(core.phase).toBe('holding');
    officeReady = true;
    core.advance(1);
    expect(core.phase).toBe('playing');
    expect(core.timeS).toBe(CARD_S);
    core.advance(0.1);
    expect(core.timeS).toBeCloseTo(21.1);
  });

  it('takes the game tier only under the black cut into the bay', () => {
    const tier = timeline.shots.filter((item) => item.gameTier);
    expect(tier.map((item) => item.id)).toEqual(['s26']);
    const before = timeline.shots[tier[0].index - 1];
    expect(before.fadeOut?.color).toBe('black');
    expect(fadeAt(timeline, tier[0].startS)).toEqual({ color: 'black', alpha: 1 });
  });

  it('rides through the tunnel while the game rebuilds, not on a black hold', () => {
    const tier = timeline.shots.find((item) => item.gameTier) as TimedShot;
    expect(tier.holdArt).toBe('tunnel');
    expect(tier.hold).toBe('hold.tunnel');
    expect(timeline.shots.filter((item) => item.holdArt).map((item) => item.id)).toEqual(['s26']);
  });

  it('warms the way from the tier cut to the handover, one view a film second', () => {
    const views = tierPath(timeline);
    const ids = [...new Set(views.map((view) => view.shot.id))];
    expect(ids).toEqual(['s26', 's26b']);
    for (const id of ids) {
      const shot = timeline.shots.find((item) => item.id === id) as TimedShot;
      const local = views.filter((view) => view.shot.id === id).map((view) => view.localS);
      expect(local[0]).toBe(0);
      expect(local.at(-1)).toBe(shot.durationS);
      expect(local).toHaveLength(Math.ceil(shot.durationS) + 1);
    }
    expect(views.some((view) => view.shot.handover)).toBe(false);
    expect(tierPath(buildTimeline([shot('a', 2, { stage: 'world' })]))).toEqual([]);
  });

  it('gets the game tier ready ahead in the arrival, before the cut that takes it', () => {
    const ready = timeline.shots.filter((item) => item.prepareTier);
    const tier = timeline.shots.find((item) => item.gameTier);
    expect(ready.map((item) => item.id)).toEqual(['s20']);
    expect(ready[0].chapter).toBe(7);
    expect(ready[0].index).toBeLessThan(tier?.index ?? -1);
  });

  it('keeps only the opening card on the wall clock (the world loads behind it)', () => {
    expect(timeline.shots.filter((item) => item.realTime).map((item) => item.id)).toEqual([
      'c00',
    ]);
  });

  it('drops the tier only after a run of slow world frames, not on one stall', () => {
    let run = 0;
    for (const raw of [0.016, 1.5, 0.016, 0.3, 0.016]) run = slowRun(run, raw);
    expect(run).toBe(0);
    for (let i = 0; i < SLOW_RUN; i += 1) run = slowRun(run, SLOW_FRAME_S * 1.5);
    expect(run).toBe(SLOW_RUN);
    expect(slowRun(run, SLOW_FRAME_S)).toBe(0);
  });

  it('runs seven chapters in order, the first one the comic of floor 4', () => {
    const chapters = chapterStarts(timeline);
    expect(chapters.map((item) => item.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(timeline.shots[0].id).toBe('c00');
    expect(timeline.shots.filter((item) => item.chapter === 1).every((item) => item.panels)).toBe(
      true,
    );
    const sets = ['card', 'office', 'packing', 'cabin', 'approach', 'arrival'];
    expect(sceneIds(timeline)).toEqual(sets);
    for (const item of timeline.shots) {
      const studio = ['card', 'office', 'packing', 'cabin'].includes(item.scene);
      expect(item.stage).toBe(studio ? 'studio' : 'world');
    }
  });

  it('stays under the length guard and starts the first minigame after 0:35', () => {
    // Felix: 4 to 7 minutes if every minute carries (2026-11-21). This is the maximal timeline:
    // every minigame to its timeout and every page turning by itself after its words.
    expect(timeline.durationS).toBeLessThanOrEqual(7 * 60 + 10);
    const first = timeline.shots.find((item) => item.kind === 'play') as TimedShot;
    expect(first.id).toBe('mg1');
    expect(first.startS).toBeGreaterThanOrEqual(35);
    // The bridge out of the office opens chapter 2 (after the 21 s riddle card); packing follows.
    expect(formatTime(timeline.shots.find((item) => item.id === 't10')?.startS ?? 0)).toBe('2:02');
    expect(formatTime(timeline.shots.find((item) => item.id === 's10')?.startS ?? 0)).toBe('2:06');
  });

  it('keeps act 1 grey with orange as its only colour and reaches full colour over Madeira', () => {
    for (const item of timeline.shots.filter((s) => s.chapter === 1)) {
      expect(saturationAt(timeline, item.startS + 0.5), item.id).toBe(0);
    }
    for (const id of ['s07', 's08', 's08b']) {
      expect(INTRO_SHOTS.find((item) => item.id === id)?.keepOrange, id).toBe(true);
    }
    const reveal = timeline.shots.find((s) => s.nr === 14) as TimedShot;
    expect(saturationAt(timeline, reveal.endS - 1e-3)).toBeCloseTo(1, 3);
    for (const item of timeline.shots.filter((s) => s.nr > 14)) {
      expect(saturationAt(timeline, item.startS + 0.1)).toBe(1);
    }
  });

  it('has a phone screen with the story button (s08) and one without (s08b)', () => {
    const prompts = INTRO_SHOTS.filter((item) => item.prompt);
    expect(prompts.map((item) => item.id)).toEqual(['s08', 's08b']);
    expect(prompts[0].prompt?.button).toBe('phone.s08.button');
    expect(prompts[1].prompt?.button).toBeNull();
    const s08 = timeline.shots.find((item) => item.id === 's08') as TimedShot;
    const phone = s08.cues.filter((cue) => cue.type === 'phone');
    const readEnd = Math.max(...phone.map((cue) => cue.atS + cue.durationS));
    expect(readEnd).toBeLessThanOrEqual((s08.prompt?.autoAfterS ?? 0) + 0.2);
  });

  it('has one handover, last, with a staged rider before it', () => {
    expect(INTRO_SHOTS.filter((s) => s.handover)).toHaveLength(1);
    const last = timeline.shots[timeline.shots.length - 1];
    expect(last.handover).toBe(true);
    expect(last.camera).toBeNull();
    expect(last.letterbox).toBe(false);
    const staged = timeline.shots.find((s) => s.stageRider) as TimedShot;
    expect(staged.startS).toBeLessThan(last.startS);
    // Westwards along the seafront, towards the flat in the old town.
    expect(Math.sin(INTRO_HANDOVER.heading)).toBeLessThan(-0.90);
  });

  it('ends the shot before the handover on the follow camera pose', () => {
    const before = timeline.shots[timeline.shots.length - 2];
    const track = before.camera;
    expect(track?.kind).toBe('keys');
    const pose = evaluateTrack(track!, before.durationS, before.durationS);
    // Straight behind the scooter: along the back of its heading, not beside it.
    const backX = -Math.sin(INTRO_HANDOVER.heading);
    const backZ = -Math.cos(INTRO_HANDOVER.heading);
    const dx = pose.position.x - pose.look.x;
    const dz = pose.position.z - pose.look.z;
    expect(dx * backX + dz * backZ).toBeGreaterThan(5);
    expect(Math.abs(dx * backZ - dz * backX)).toBeLessThan(1);
  });

  it('jumps from any shot to the first shot of the next chapter, none from the last', () => {
    const starts = chapterStarts(timeline);
    for (const item of timeline.shots) {
      const next = starts.find((c) => c.chapter > item.chapter);
      expect(nextChapterS(timeline, item.startS + 0.1), item.id).toBe(next?.startS ?? null);
    }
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
      chapter: 2,
      prompt: {
        from: 'phone.s08.from',
        text: 'phone.s08.text',
        button: 'phone.s08.button',
        autoAfterS: 3,
      },
    }),
    shot('c', 2, { chapter: 3, handover: true, stage: 'world' }),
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

describe('chapters and early ends', () => {
  it('jumps to the next chapter with N and ends a shot early, never after the handover', () => {
    const r = recorder();
    const jumps: string[] = [];
    const core = createCore(coreTimeline(), {
      ...r.hooks,
      onJump: (from, to, reason) => jumps.push(`${reason}:${from.id}>${to.id}`),
    });
    expect(core.nextChapter()).toBe(false);
    core.start();
    core.advance(0.5);
    expect(core.nextChapter()).toBe(true);
    expect(core.shot.id).toBe('b');
    expect(core.timeS).toBe(2);
    expect(core.complete()).toBe(true);
    expect(core.shot.id).toBe('c');
    expect(core.handedOver).toBe(true);
    expect(core.nextChapter()).toBe(false);
    expect(core.complete()).toBe(false);
    expect(jumps).toEqual(['chapter:a>b', 'complete:b>c']);
  });

  it('holds when the next chapter is not ready yet', () => {
    const r = recorder();
    r.ready.delete('b');
    const core = createCore(coreTimeline(), r.hooks);
    core.start();
    expect(core.nextChapter()).toBe(true);
    expect(core.phase).toBe('holding');
    expect(core.timeS).toBe(2);
  });

  it('does not press a phone screen without a button', () => {
    const r = recorder();
    const core = createCore(
      buildTimeline([
        shot('p', 3, {
          prompt: { from: 'phone.s08.from', text: 'phone.s08b.seal', button: null, autoAfterS: 0 },
        }),
        shot('q', 1),
      ]),
      r.hooks,
    );
    core.start();
    expect(core.press()).toBe(false);
    core.advance(1);
    expect(r.events).not.toContain('prompt:auto');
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
