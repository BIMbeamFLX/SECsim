import { Group, Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { type AirportPatch, loadAirportPatch } from '../src/cinematic/scenes/approach/airport';
import { DEFAULT_RUNWAY } from '../src/cinematic/scenes/approach/flight';
import { createRng } from '../src/util/random';
import type { CinematicContext } from '../src/cinematic/engine/types';
import type { IslandKind } from '../src/world/layers/backdrop/island';
import { type IslandControl, registerIslandControl } from '../src/world/layers/backdrop/switch';

vi.mock('../src/cinematic/scenes/approach/airport', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/cinematic/scenes/approach/airport')>();
  return {
    ...real,
    loadAirportPatch: vi.fn(async () => ({ object: new Group(), dispose: vi.fn() })),
  };
});

const { createScene, ensureArrivalIsland } = await import('../src/cinematic/scenes/approach');

/** An island control whose real island finishes building only when the test says so. */
function slowControl(): {
  control: IslandControl;
  finishReal: () => void;
  released: IslandKind[];
} {
  let shown: IslandKind = 'collage';
  let finish: () => void = () => undefined;
  const released: IslandKind[] = [];
  const control: IslandControl = {
    get shown() {
      return shown;
    },
    kinds: ['real', 'collage'],
    show: (kind) => {
      if (kind === 'collage') {
        shown = 'collage';
        return Promise.resolve(true);
      }
      return new Promise((resolve) => {
        finish = () => {
          shown = 'real';
          resolve(true);
        };
      });
    },
    select: (kind) => {
      if (kind === 'real') return false;
      shown = kind;
      return true;
    },
    release: (kind) => {
      released.push(kind);
    },
    groundAt: () => null,
    patchOffset: () => [0, 0],
  };
  return { control, finishReal: () => finish(), released };
}

function contextFor(scene: Scene): CinematicContext {
  return {
    stageScene: scene,
    root: new Group(),
    world: {},
    assetBaseUrl: '/',
    renderer: {},
    quality: 'low',
    rng: () => ({ next: () => 0.5, range: (a: number) => a }),
  } as unknown as CinematicContext;
}

describe('approach set skipped early', () => {
  it('aborts the airport download at handover and settles waiting scenes', async () => {
    vi.mocked(loadAirportPatch).mockImplementationOnce(({signal}) => new Promise((_resolve, reject) => {
      signal!.addEventListener('abort', () => reject(signal!.reason), {once: true});
    }));
    const { whenApproachSettled } = await import('../src/cinematic/scenes/approach');
    const set = createScene();
    const init = set.init(contextFor(new Scene()));
    const waiting = whenApproachSettled();
    const signal = vi.mocked(loadAirportPatch).mock.lastCall![0].signal;
    set.dispose();
    expect(signal?.aborted).toBe(true);
    await init;
    await expect(waiting).resolves.toBeNull();
  });

  it('moves the runway with the island when a chapter jump bypasses the banking turn', async () => {
    const scene = new Scene();
    const { control, finishReal } = slowControl();
    control.patchOffset = () => [-5875, 3225];
    registerIslandControl(scene, control);
    const place = vi.fn();
    vi.mocked(loadAirportPatch).mockResolvedValueOnce({
      object: new Group(), runway: DEFAULT_RUNWAY, bounds: [12000, -5000, 14500, -3000],
      place, dispose: vi.fn(),
    } as unknown as AirportPatch);
    const set = createScene();
    try {
      const init = set.init({ ...contextFor(scene), rng: createRng });
      await new Promise((resolve) => setTimeout(resolve, 0));
      finishReal();
      await init;
      expect(control.shown).toBe('real');
      ensureArrivalIsland();
      ensureArrivalIsland();
      expect(control.shown).toBe('collage');
      expect(place).toHaveBeenCalledExactlyOnceWith(-5875, 3225);
    } finally {
      set.dispose();
      registerIslandControl(scene, null);
    }
  });

  it('leaves the game on the collage when skipped while the real island builds', async () => {
    const scene = new Scene();
    const { control, finishReal, released } = slowControl();
    registerIslandControl(scene, control);
    const set = createScene();
    const init = set.init(contextFor(scene));
    await new Promise((resolve) => setTimeout(resolve, 0));
    set.dispose();
    finishReal();
    await init;
    expect(control.shown).toBe('collage');
    expect(released).toContain('real');
    registerIslandControl(scene, null);
  });
});
