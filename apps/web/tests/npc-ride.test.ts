import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type Object3D, Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NpcDef } from '../src/npc/logic';
import {
  createNpcSystem,
  type NpcSystem,
  RIDER_FULL_DETAIL_M,
  riderScreenPx,
} from '../src/npc/system';
import type { PhysicsWorld } from '../src/physics/world';
import type { CharacterAvatar } from '../src/player/avatar';
import { AVATAR } from '../src/player/avatar/settings';
import { addDistanceCull, cullLod, isSimpleShown } from '../src/render/distanceCull';
import { currentDetailTier } from '../src/render/screenLod';
import { createKickModel } from '../src/vehicles/kick';
import { SCOOTER_NODES } from '../src/vehicles/model';

/** A stub collider that remembers its shape, place and switch. */
interface ColliderStub {
  half: number;
  at: { x: number; y: number; z: number };
  enabled: boolean;
}

/**
 * A loaded figure without a rig: one shadow-casting body under its distance LOD, as the
 * avatar's, the stances it was given and the screen sizes its levels were picked by.
 */
function stubFigure(): CharacterAvatar & { poses: string[]; body: Mesh; sizes: number[] } {
  const object = new Group();
  const body = new Mesh(new BoxGeometry(0.4, 1.7, 0.3), new MeshBasicMaterial());
  body.castShadow = true;
  addDistanceCull(object, 250).add(body);
  const sizes: number[] = [];
  const lod = cullLod(object);
  if (lod) lod.onScreenSize = (px) => sizes.push(px);
  const poses: string[] = [];
  return {
    object,
    body,
    poses,
    sizes,
    ready: Promise.resolve(true),
    update() {},
    tick() {},
    setHeadYaw() {},
    sit: () => null,
    setPose(stance: string) {
      poses.push(stance);
    },
    info: () => ({
      model: 'stub',
      clip: 'idle',
      loaded: true,
      failed: false,
      stance: 'stand',
      rate: 1,
      walkMps: 0,
    }),
    dispose() {},
  } as unknown as CharacterAvatar & { poses: string[]; body: Mesh; sizes: number[] };
}

describe('NpcSystem.ride', () => {
  let npcs: NpcSystem;
  let scene: Scene;
  const figures = new Map<string, ReturnType<typeof stubFigure>>();
  const colliders: ColliderStub[] = [];
  const kicks = createKickModel();
  /** Free ground two metres east of any point asked for. */
  const nearestFree = vi.fn((x: number, z: number) => ({ x: x + 2, z }));

  const def = (id: string, x: number): NpcDef => ({
    id,
    name: id,
    model: `${id}.glb`,
    x,
    z: 0,
    facing: 0,
    lines: ['Hello.', 'Again.'],
  });

  beforeEach(() => {
    const element = {
      style: { cssText: '', display: '' },
      className: '',
      textContent: '',
      remove: () => {},
      getContext: () => null,
    };
    vi.stubGlobal('document', { createElement: () => element });
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
    vi.stubGlobal('Image', class {});
    figures.clear();
    colliders.length = 0;
    nearestFree.mockClear();
    const physics = {
      rapier: {
        ColliderDesc: {
          capsule: (half: number) => ({
            half,
            at: { x: 0, y: 0, z: 0 },
            setTranslation(x: number, y: number, z: number) {
              this.at = { x, y, z };
              return this;
            },
          }),
        },
      },
      world: {
        createCollider(desc: { half: number; at: ColliderStub['at'] }) {
          const collider: ColliderStub & Record<string, unknown> = {
            half: desc.half,
            at: desc.at,
            enabled: true,
            setHalfHeight(half: number) {
              collider.half = half;
            },
            setTranslation(next: ColliderStub['at']) {
              collider.at = { ...next };
            },
            setEnabled(enabled: boolean) {
              collider.enabled = enabled;
            },
          };
          colliders.push(collider);
          return collider;
        },
        removeCollider: () => {},
      },
    } as unknown as PhysicsWorld;
    scene = new Scene();
    npcs = createNpcSystem({
      scene,
      physics,
      hudContainer: { append: () => {} } as unknown as HTMLElement,
      heightAt: () => 1,
      arrivalOf: () => null,
      nearestFree,
      defs: [def('gigi', 0), def('shadrach', 10)],
      createFigure: (options) => {
        const figure = stubFigure();
        figures.set(options.name, figure);
        return figure;
      },
    });
    nearestFree.mockClear();
  });

  afterEach(() => {
    npcs.dispose();
    vi.unstubAllGlobals();
  });

  /** The body collider of figure i (each has a body and a legs capsule, in that order). */
  const body = (i: number): ColliderStub => colliders[i * 2];
  const root = (id: string): Object3D => scene.getObjectByName(`npc:${id}`) as Object3D;

  it('rides straight to the pose: no free-ground search, the kick under it, collider off', () => {
    const kick = kicks.instantiate();
    expect(npcs.ride('gigi', kick, { x: 3, y: 1.5, z: 4, yaw: 0.5, lean: 0.1, bodyRad: 0.1 }))
      .toBe(true);
    expect(nearestFree).not.toHaveBeenCalled();
    expect(root('gigi').position.toArray()).toEqual([3, 1.5, 4]);
    expect(kick.parent).toBe(root('gigi'));
    expect([kick.rotation.y, kick.rotation.z, kick.rotation.order]).toEqual([0.5, 0.1, 'YXZ']);
    const figure = figures.get('gigi');
    expect(figure?.object.parent?.name).toBe(SCOOTER_NODES.seat);
    expect(figure?.object.rotation.x).toBe(0.1);
    expect(figure?.poses).toEqual(['kick']);
    expect(body(0).enabled).toBe(false);
    const listed = npcs.list().find((npc) => npc.id === 'gigi');
    expect([listed?.x, listed?.z, listed?.facing]).toEqual([3, 4, 0.5]);
    // The next frame moves it on the same kick.
    npcs.ride('gigi', kick, { x: 5, y: 1.6, z: 4, yaw: 0.7 });
    expect(root('gigi').position.toArray()).toEqual([5, 1.6, 4]);
    expect(kick.rotation.z).toBe(0);
    expect(figure?.poses).toEqual(['kick']);
  });

  it('withholds draft T lines from Gigi even after a pool swap', () => {
    npcs.update(1 / 30, { x: 0.5, z: 0 });
    expect(npcs.hint()).toBeNull();
    expect(npcs.talk()).toBeNull();
    npcs.setLines('gigi', ['Draft.']);
    expect(npcs.talk()).toBeNull();
  });

  it('keeps its dialog and is not talked to while it rides', () => {
    npcs.update(1 / 30, { x: 10.5, z: 0 });
    expect(npcs.talk()).toBe('Hello.');
    npcs.ride('shadrach', kicks.instantiate(), { x: 0.2, y: 1, z: 0, yaw: 0 });
    expect(npcs.list().find((npc) => npc.id === 'shadrach')?.line).toBe('Hello.');
    npcs.update(1 / 30, { x: 0.5, z: 0 });
    expect(npcs.hint()).toBeNull();
    expect(npcs.talk()).toBeNull();
  });

  it('gets off where it rode, standing, its collider back and the kick left to the caller', () => {
    const kick = kicks.instantiate();
    npcs.ride('gigi', kick, { x: 3, y: 1.5, z: 4, yaw: 0.5, bodyRad: 0.1 });
    expect(npcs.dismount('gigi')).toBe(true);
    expect(kick.parent).toBeNull();
    const figure = figures.get('gigi');
    expect(figure?.object.parent).toBe(root('gigi'));
    expect(figure?.object.rotation.toArray().slice(0, 3)).toEqual([0, 0.5, 0]);
    expect(figure?.poses).toEqual(['kick', 'stand']);
    expect(body(0).enabled).toBe(true);
    expect(body(0).at.x).toBe(3);
    expect(body(0).at.z).toBe(4);
    expect(npcs.list().find((npc) => npc.id === 'gigi')?.facing).toBe(0.5);
    expect(npcs.dismount('gigi')).toBe(false);
  });

  it('takes a rider off before moveTo, home and sit place it', () => {
    const kick = kicks.instantiate();
    npcs.ride('shadrach', kick, { x: 3, y: 1, z: 4, yaw: 0 });
    expect(npcs.moveTo('shadrach', 20, 0)).toBe(true);
    expect(kick.parent).toBeNull();
    expect(body(1).enabled).toBe(true);
    expect(npcs.list().find((npc) => npc.id === 'shadrach')?.x).toBe(22);
    npcs.ride('shadrach', kick, { x: 3, y: 1, z: 4, yaw: 0 });
    expect(npcs.home('shadrach')).toBe(true);
    expect(kick.parent).toBeNull();
    expect(npcs.dismount('shadrach')).toBe(false);
  });

  it('draws a rider beyond 6 m of the camera at its simple level, and leaves the figure be', () => {
    const tier = currentDetailTier();
    const simple = AVATAR.simple.belowPx[tier];
    const distant = AVATAR.distant.belowPx;
    // Within 6 m its own size; beyond, simple whether it was shown or not, distant never.
    expect(riderScreenPx(300, RIDER_FULL_DETAIL_M)).toBe(300);
    const far = riderScreenPx(300, RIDER_FULL_DETAIL_M + 0.1);
    for (const shown of [false, true]) {
      expect(isSimpleShown(far, simple, shown)).toBe(true);
      expect(isSimpleShown(far, distant, shown)).toBe(false);
    }
    expect(riderScreenPx(10, 40)).toBe(10);

    const figure = figures.get('gigi');
    const lod = figure && cullLod(figure.object);
    const own = lod?.onScreenSize;
    npcs.ride('gigi', kicks.instantiate(), { x: 3, y: 1, z: 4, yaw: 0 });
    lod?.onScreenSize?.(300, 4);
    lod?.onScreenSize?.(300, 9);
    expect(figure?.sizes).toEqual([300, far]);
    npcs.dismount('gigi');
    expect(lod?.onScreenSize).toBe(own);
  });

  it('switches the shadow of a far rider off and back on, and never rides hidden', () => {
    const kick = kicks.instantiate();
    const figure = figures.get('gigi');
    npcs.ride('gigi', kick, { x: 3, y: 1, z: 4, yaw: 0, shadow: false });
    npcs.update(1 / 30, { x: 50, z: 50 });
    expect(figure?.body.castShadow).toBe(false);
    npcs.ride('gigi', kick, { x: 3, y: 1, z: 4, yaw: 0, shadow: true });
    npcs.update(1 / 30, { x: 50, z: 50 });
    expect(figure?.body.castShadow).toBe(true);
    npcs.ride('gigi', kick, { x: 3, y: 1, z: 4, yaw: 0, shadow: false });
    npcs.update(1 / 30, { x: 50, z: 50 });
    npcs.dismount('gigi');
    expect(figure?.body.castShadow).toBe(true);

    npcs.ride('gigi', kick, { x: 3, y: 1, z: 4, yaw: 0 });
    npcs.setHidden('gigi', true);
    npcs.setHidden('gigi', false);
    expect(body(0).enabled).toBe(false);
    npcs.setHidden('shadrach', true);
    expect(npcs.ride('shadrach', kicks.instantiate(), { x: 0, y: 0, z: 0, yaw: 0 })).toBe(false);
    expect(npcs.ride('nobody', kicks.instantiate(), { x: 0, y: 0, z: 0, yaw: 0 })).toBe(false);
  });
});
