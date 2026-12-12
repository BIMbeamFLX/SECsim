/**
 * Zé's world cutout at the barbecue (week1/cast.ts createZeCutout, W1 spec 5.1): the cutout of
 * b3-ze-apose-v2 stands in for his tinted crowd figure once its picture has loaded, the NPC keeps
 * its root (tag, collider, talk), and the cutout greys with the evening's lamps.
 */
import { Group, Sprite, SpriteMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { W1_NPCS } from '../src/npc/data';
import { createZeCutout, ZE_CUTOUT_NIGHT, ZE_HEIGHT_M, ZE_ID } from '../src/week1/cast';

/** The fake illustration's load callback and size, per id. */
const art = vi.hoisted(() => ({ load: null as (() => void) | null, asked: [] as unknown[][] }));
vi.mock('../src/npc/castIllustration', () => ({
  makeCastIllustration: (id: string, heightM: number, maxWidthM: number, draw: () => void) => {
    art.asked.push([id, heightM, maxWidthM]);
    art.load = draw;
    const object = new Sprite(new SpriteMaterial());
    object.name = `cast-illustration:${id}`;
    return { object, update() {}, dispose: () => object.removeFromParent() };
  },
}));

/** A scene with Zé's NPC as the NPC system builds it: root, figure. */
function zeScene() {
  const scene = new Group();
  const root = new Group();
  root.name = `npc:${ZE_ID}`;
  const figure = new Group();
  figure.name = `npc-figure:${ZE_ID}`;
  root.add(figure);
  scene.add(root);
  const cutout = () => root.getObjectByName(`cast-illustration:${ZE_ID}`) as Sprite | undefined;
  return { scene, root, figure, cutout };
}

describe("Zé's cutout", () => {
  it('stands as tall as his NPC', () => {
    expect(W1_NPCS.find((def) => def.id === ZE_ID)?.heightM).toBe(ZE_HEIGHT_M);
  });

  it('swaps the figure for the cutout once loaded, and back when the scene ends', () => {
    const { scene, figure, cutout } = zeScene();
    const ze = createZeCutout(scene);
    expect(art.asked.at(-1)?.slice(0, 2)).toEqual([ZE_ID, ZE_HEIGHT_M]);
    ze.wear(true);
    // Not loaded yet: the stand-in stays, so he is never nobody.
    expect(figure.visible).toBe(true);
    expect(cutout()).toBeUndefined();
    art.load?.();
    expect(figure.visible).toBe(false);
    expect(cutout()).toBeDefined();
    ze.wear(false);
    expect(figure.visible).toBe(true);
    expect(cutout()).toBeUndefined();
    ze.wear(true);
    ze.dispose();
    expect(figure.visible).toBe(true);
    expect(cutout()).toBeUndefined();
  });

  it('greys with the lamps', () => {
    const { scene, cutout } = zeScene();
    const ze = createZeCutout(scene);
    art.load?.();
    ze.wear(true);
    const colour = () => (cutout()?.material as SpriteMaterial).color.r;
    ze.shade(0);
    expect(colour()).toBe(1);
    ze.shade(1);
    expect(colour()).toBeCloseTo(ZE_CUTOUT_NIGHT, 6);
    ze.shade(0.4);
    expect(colour()).toBeGreaterThan(0.9);
    ze.dispose();
  });
});
