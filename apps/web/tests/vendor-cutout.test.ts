/**
 * The Market Hall coffee vendor's look (docs/W1-DEMO-SPEC.md 5.1): his world cutout, cut from
 * his approved A-pose, is served from the asset base (art2d `cutouts-coffee-vendor`), since a
 * new picture may not join the bundled cutouts. He stands as that cutout: no crowd figure loads
 * under it, nothing tints it, and nothing reports a missing model.
 */
import { Scene, Texture, TextureLoader } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { art2dUrl } from '../src/art2d';
import { makeCastIllustration } from '../src/npc/castIllustration';
import { W1_NPCS } from '../src/npc/data';
import type { NpcDef } from '../src/npc/logic';
import { createNpcSystem } from '../src/npc/system';
import type { PhysicsWorld } from '../src/physics/world';
import {
  type CharacterAvatar,
  type CharacterAvatarOptions,
  createCharacterAvatar,
} from '../src/player/avatar';
import { VENDOR_ID } from '../src/week1/heist/market';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The vendor's definition as the game adds it (npc/data.ts). */
function vendor(): NpcDef {
  const def = W1_NPCS.find((npc) => npc.id === VENDOR_ID);
  if (!def) throw new Error('no coffee vendor in W1_NPCS');
  return def;
}

/** Just enough of the physics world for the NPC system's capsules. */
function physicsStub(): PhysicsWorld {
  const desc = { setTranslation: () => desc };
  const collider = { setEnabled() {}, setTranslation() {}, setHalfHeight() {} };
  return {
    rapier: { ColliderDesc: { capsule: () => desc } },
    world: { createCollider: () => collider, removeCollider() {} },
  } as unknown as PhysicsWorld;
}

describe('the coffee vendor’s cutout', () => {
  it('loads from the asset base where no cutout is bundled; a bundled one still wins', () => {
    vi.stubGlobal('document', {});
    const load = vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture());
    const figure = makeCastIllustration(VENDOR_ID, 1.7);
    expect(figure?.object.name).toBe(`cast-illustration:${VENDOR_ID}`);
    expect(load.mock.calls[0]?.[0]).toBe(art2dUrl('cutouts-coffee-vendor'));
    figure?.dispose();
    const ze = makeCastIllustration('ze', 1.72);
    expect(load.mock.calls[1]?.[0]).not.toContain('assets/art2d/');
    ze?.dispose();
    expect(makeCastIllustration('unknown', 1.7)).toBeNull();
  });

  it('is all he wears: no model file of the crowd, no tint', () => {
    expect(vendor().model).toBe('');
    expect(vendor().tint).toBeUndefined();
  });

  it('stands in the world as the cutout, asks for no model and reports nothing', async () => {
    const element = {
      style: { cssText: '', display: '' },
      className: '',
      textContent: '',
      remove: () => {},
      getContext: () => null,
    };
    vi.stubGlobal('document', { createElement: () => element });
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
    vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture());
    const asked = new Map<string, CharacterAvatarOptions>();
    const figures = new Map<string, CharacterAvatar>();
    const onError = vi.fn();
    const modelled: NpcDef = { ...vendor(), id: 'modelled', name: 'Modelled', model: 'm/x.glb' };
    const npcs = createNpcSystem({
      scene: new Scene(),
      physics: physicsStub(),
      hudContainer: { append: () => {} } as unknown as HTMLElement,
      heightAt: () => 0,
      arrivalOf: () => ({ x: 0, z: 0 }),
      nearestFree: (x, z) => ({ x, z }),
      defs: [vendor(), modelled],
      onError,
      createFigure: (options) => {
        asked.set(options.name, options);
        // The modelled one's file never arrives here: only the vendor's own loader is real.
        const pending = (): Promise<never> => new Promise(() => {});
        const figure = createCharacterAvatar({ ...options, load: options.load ?? pending });
        figures.set(options.name, figure);
        return figure;
      },
    });
    try {
      // The system gives him a loader that never settles; a def with a file keeps the glTF one.
      const own = asked.get(VENDOR_ID)?.load;
      expect(own).toBeTypeOf('function');
      const after = (ms: number): Promise<string> =>
        new Promise((resolve) => setTimeout(() => resolve('pending'), ms));
      const loading = own?.('any.glb', 1.7).then(() => 'loaded', () => 'failed');
      expect(await Promise.race([loading, after(20)])).toBe('pending');
      expect(asked.get(VENDOR_ID)?.tint).toBeUndefined();
      expect(asked.get('modelled')?.load).toBeUndefined();
      expect(asked.get('modelled')?.url).toMatch(/m\/x\.glb$/);
      const figure = figures.get(VENDOR_ID);
      expect(figure?.object.getObjectByName(`cast-illustration:${VENDOR_ID}`)).toBeDefined();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(figure?.info()).toMatchObject({
        model: `${VENDOR_ID} (illustration)`,
        loaded: false,
        failed: false,
      });
      expect(figure?.object.getObjectByName(`cast-illustration:${VENDOR_ID}`)).toBeDefined();
      expect(onError).not.toHaveBeenCalled();
      expect(npcs.list().find((npc) => npc.id === VENDOR_ID)?.loaded).toBe(false);
    } finally {
      npcs.dispose();
    }
  });
});
