import {
  Group,
  type Material,
  MeshBasicMaterial,
  PointLight,
  SpotLight,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it } from 'vitest';
import { canRunShot, type LoadReadiness, nextSetToLoad } from '../src/cinematic/engine/readiness';
import { buildTimeline } from '../src/cinematic/engine/timeline';
import { INTRO_SHOTS } from '../src/cinematic/shots';
import {
  adoptPrograms,
  hideUntilLinked,
  lightCounts,
  missingLights,
  onlyDeferrable,
  retainPrograms,
  standInLights,
  waitForPrograms,
} from '../src/render/warmup';
import { loadingText, stepShare } from '../src/ui/progress';

/** A renderer that only answers whether a material's program is linked. */
/** First uses (getUniforms calls) per material of a fake renderer. */
const firstUses = new WeakMap<Material, number>();

function fakeRenderer(
  ready: Set<Material>,
  programs: { usedTimes: number }[] = [],
): WebGLRenderer {
  const states = new Map<Material, unknown>();
  return {
    properties: {
      get: (material: Material) => {
        if (!states.has(material)) {
          states.set(material, {
            currentProgram: {
              isReady: () => ready.has(material),
              getUniforms: () => firstUses.set(material, (firstUses.get(material) ?? 0) + 1),
            },
          });
        }
        return states.get(material);
      },
    },
    info: { programs },
  } as unknown as WebGLRenderer;
}

const ALL_READY: LoadReadiness = {
  host: true,
  studio: true,
  world: true,
  own: true,
  quiet: true,
};
const NOTHING: LoadReadiness = {
  host: false,
  studio: false,
  world: false,
  own: true,
  quiet: false,
};

describe('intro load order', () => {
  it('cuts to the office on its own readiness and waits for quiet at the first game', () => {
    const [card, office] = INTRO_SHOTS;
    expect(card.scene).toBe('card');
    expect(card.realTime).toBe(true);
    expect(canRunShot(card, NOTHING)).toBe(true);
    expect(office.scene).toBe('office');
    expect(canRunShot(office, NOTHING)).toBe(true);
    expect(canRunShot(office, { ...ALL_READY, own: false })).toBe(false);
    expect(office.hold).toBe('hold.clockin');
    const game = INTRO_SHOTS.find(shot => shot.kind === 'play')!;
    expect(INTRO_SHOTS.filter(shot => shot.waitQuiet)).toEqual([game]);
    expect(canRunShot(game, { ...ALL_READY, quiet: false })).toBe(false);
    expect(canRunShot(game, { ...ALL_READY, studio: false })).toBe(false);
    expect(canRunShot(game, ALL_READY)).toBe(true);
  });

  it('plays the studio film before the first world shot without waiting on the world', () => {
    const timeline = buildTimeline(INTRO_SHOTS);
    const firstWorld = timeline.shots.findIndex((shot) => shot.stage === 'world');
    expect(timeline.shots[firstWorld].id).toBe('s12');
    expect(timeline.shots[firstWorld].startS).toBeGreaterThan(60);
    const loading: LoadReadiness = { ...NOTHING, studio: true };
    for (const shot of timeline.shots.slice(1, firstWorld)) {
      // A minigame never takes input while the world loads (INTRO.md section 5.1).
      expect(canRunShot(shot, loading), shot.id).toBe(shot.kind !== 'play');
      expect(canRunShot(shot, { ...loading, host: true, world: true, quiet: true })).toBe(true);
    }
  });

  it('holds a world shot until the world, its sets and the warm-up views are ready', () => {
    const world = INTRO_SHOTS.find((shot) => shot.stage === 'world');
    if (!world) throw new Error('no world shot');
    expect(canRunShot(world, { ...ALL_READY, host: false })).toBe(false);
    expect(canRunShot(world, { ...ALL_READY, world: false })).toBe(false);
    expect(canRunShot(world, { ...ALL_READY, own: false })).toBe(false);
    expect(canRunShot(world, ALL_READY)).toBe(true);
  });

  it('builds one set at a time in the order of first appearance', () => {
    const sets = [
      { id: 'office', stage: 'studio' as const, status: 'new' as const },
      { id: 'approach', stage: 'world' as const, status: 'new' as const },
      { id: 'cabin', stage: 'studio' as const, status: 'new' as const },
    ];
    expect(nextSetToLoad(sets, false)).toBe('office');
    expect(nextSetToLoad([{ ...sets[0], status: 'loading' }, ...sets.slice(1)], true)).toBeNull();
    const officeDone = [{ ...sets[0], status: 'ready' as const }, ...sets.slice(1)];
    expect(nextSetToLoad(officeDone, false)).toBe('cabin');
    expect(nextSetToLoad(officeDone, true)).toBe('approach');
  });
});

describe('early shader compile', () => {
  it('counts visible spot and point lights only', () => {
    const scene = new Group();
    const hidden = new SpotLight();
    hidden.visible = false;
    scene.add(new SpotLight(), new SpotLight(), new PointLight(), hidden);
    expect(lightCounts(scene)).toEqual({ spot: 2, point: 1 });
  });

  it('adds dark stand-ins for the lights still to come', () => {
    const missing = missingLights({ spot: 4, point: 0 }, { spot: 1, point: 2 });
    expect(missing).toEqual({ spot: 3, point: 0 });
    const rig = standInLights(missing);
    expect(lightCounts(rig)).toEqual(missing);
    rig.traverse((object) => {
      if (object instanceof SpotLight) {
        expect(object.intensity).toBe(0);
        expect(object.castShadow).toBe(false);
      }
    });
  });

  it('keeps each program alive once across rebuilds', () => {
    const programs = [{ usedTimes: 1 }, { usedTimes: 3 }];
    const kept = new WeakSet<object>();
    const renderer = fakeRenderer(new Set(), programs);
    expect(retainPrograms(renderer, kept)).toBe(2);
    expect(retainPrograms(renderer, kept)).toBe(0);
    expect(programs.map((program) => program.usedTimes)).toEqual([2, 4]);
  });
});

describe('loading line', () => {
  it('shows 100 % only when the last program is linked', () => {
    expect(loadingText('shaders 75/76', stepShare(0.7, 1, 75 / 76))).toContain('(99 %)');
    expect(loadingText('shaders 76/76', stepShare(0.7, 1, 1))).toContain('(100 %)');
    expect(loadingText('sea', 0.29)).toContain('(29 %)');
  });
});

describe('slow programs after the first frame', () => {
  it('defers only when every pending program may be deferred', () => {
    const ground = new MeshBasicMaterial();
    const houses = new MeshBasicMaterial();
    const optional = (material: Material): boolean => material === houses;
    expect(onlyDeferrable([houses], optional)).toBe(true);
    expect(onlyDeferrable([houses, ground], optional)).toBe(false);
    expect(onlyDeferrable([], optional)).toBe(false);
  });

  it('waits for the ground, then hands the slow houses over after the budget', async () => {
    const ground = new MeshBasicMaterial();
    const houses = new MeshBasicMaterial();
    const ready = new Set<Material>();
    setTimeout(() => ready.add(ground), 40);
    const start = performance.now();
    const late = await waitForPrograms(fakeRenderer(ready), [ground, houses], undefined, {
      budgetMs: 30,
      canDefer: (material) => material === houses,
    });
    expect(late).toEqual([houses]);
    expect(ready.has(ground)).toBe(true);
    expect(performance.now() - start).toBeGreaterThanOrEqual(60);
  });

  it('waits for everything without a defer policy', async () => {
    const houses = new MeshBasicMaterial();
    const ready = new Set<Material>();
    setTimeout(() => ready.add(houses), 30);
    expect(await waitForPrograms(fakeRenderer(ready), [houses])).toEqual([]);
  });

  it('hides deferred materials until their program links', () => {
    const houses = new MeshBasicMaterial();
    const glass = new MeshBasicMaterial({ visible: false });
    const ready = new Set<Material>();
    const hidden = hideUntilLinked(fakeRenderer(ready), [houses, glass]);
    expect(houses.visible).toBe(false);
    expect(hidden.update()).toBe(false);
    ready.add(houses);
    ready.add(glass);
    expect(firstUses.get(houses)).toBeUndefined();
    expect(hidden.update()).toBe(true);
    expect(houses.visible).toBe(true);
    expect(glass.visible).toBe(false);
    expect(hidden.pending).toBe(0);
    // Each took its first use (link status, logs, uniform list) while still hidden.
    expect(firstUses.get(houses)).toBe(1);
    expect(firstUses.get(glass)).toBe(1);
  });

  it('takes the first use of every linked program once, during loading', async () => {
    const uses = [0, 0, 0];
    let linked = false;
    const programs = [
      { usedTimes: 1, isReady: () => true, getUniforms: () => (uses[0] += 1) },
      { usedTimes: 1, isReady: () => linked, getUniforms: () => (uses[1] += 1) },
      { usedTimes: 1, isReady: () => true, getUniforms: () => (uses[2] += 1) },
    ];
    const renderer = fakeRenderer(new Set(), programs);
    expect(await adoptPrograms(renderer)).toBe(2);
    expect(uses).toEqual([1, 0, 1]);
    // A program that links later is adopted by the next pass; none is asked twice.
    linked = true;
    expect(await adoptPrograms(renderer)).toBe(1);
    expect(await adoptPrograms(renderer)).toBe(0);
    expect(uses).toEqual([1, 1, 1]);
  });
});
