import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { ROSTER_DIR } from '../src/assets';
import { CAST } from '../src/npc/cast';
import { NPC, NPCS } from '../src/npc/data';
import { wrapText } from '../src/npc/label';
import {
  createDialog,
  headYawFor,
  lookTarget,
  nameOpacity,
  type NpcDef,
  resolveNpcPosition,
  yawTowards,
} from '../src/npc/logic';
import { tintCharacter } from '../src/player/avatar/model';

const BASE: NpcDef = { id: 'a', name: 'A', model: 'a.glb', facing: 0, lines: ['one', 'two'] };

describe('resolveNpcPosition', () => {
  const arrivals = (nr: number) => (nr === 2 ? { x: 100, z: 200 } : null);
  const free = (x: number, z: number) => ({ x, z });

  it('uses the arrival point of the location plus the offset', () => {
    const def = { ...BASE, placeNr: 2, offsetX: 2.5, offsetZ: -1.5 };
    expect(resolveNpcPosition(def, arrivals, free)).toEqual({ x: 102.5, z: 198.5 });
  });

  it('uses own coordinates and moves to free ground', () => {
    const shifted = (x: number, z: number) => ({ x: x + 1, z });
    expect(resolveNpcPosition({ ...BASE, x: 5, z: 6 }, arrivals, shifted)).toEqual({ x: 6, z: 6 });
  });

  it('gives up without a place, for an unknown location or without free ground', () => {
    expect(resolveNpcPosition(BASE, arrivals, free)).toBeNull();
    expect(resolveNpcPosition({ ...BASE, placeNr: 99 }, arrivals, free)).toBeNull();
    expect(resolveNpcPosition({ ...BASE, x: 1, z: 2 }, arrivals, () => null)).toBeNull();
    expect(resolveNpcPosition({ ...BASE, x: Number.NaN, z: 2 }, arrivals, free)).toBeNull();
  });
});

describe('looking at the player', () => {
  const npc = { x: 10, z: 10 };

  it('measures yaw like the player heading: 0 is +z, PI / 2 is +x', () => {
    expect(yawTowards(npc, { x: 10, z: 15 })).toBeCloseTo(0, 9);
    expect(yawTowards(npc, { x: 15, z: 10 })).toBeCloseTo(Math.PI / 2, 9);
    expect(yawTowards(npc, { x: 5, z: 10 })).toBeCloseTo(-Math.PI / 2, 9);
    expect(Math.abs(yawTowards(npc, { x: 10, z: 5 }))).toBeCloseTo(Math.PI, 9);
  });

  it('looks at the player only inside the notice radius', () => {
    expect(lookTarget(1.2, npc, { x: 15, z: 10 }, 6)).toBeCloseTo(Math.PI / 2, 9);
    expect(lookTarget(1.2, npc, { x: 16.1, z: 10 }, 6)).toBe(1.2);
    expect(lookTarget(1.2, npc, { x: 10, z: 10 }, 6)).toBe(1.2);
  });

  it('limits the head turn and takes the shorter way round', () => {
    expect(headYawFor(0, 0.3, 0.7)).toBeCloseTo(0.3, 9);
    expect(headYawFor(0, 2, 0.7)).toBe(0.7);
    expect(headYawFor(0, -2, 0.7)).toBe(-0.7);
    expect(headYawFor(3, -3, 0.7)).toBeCloseTo(Math.PI * 2 - 6, 9);
  });

  it('fades the name tag with distance', () => {
    expect(nameOpacity(2, 9, 13)).toBe(1);
    expect(nameOpacity(11, 9, 13)).toBeCloseTo(0.5, 9);
    expect(nameOpacity(13, 9, 13)).toBe(0);
    expect(nameOpacity(50, 9, 13)).toBe(0);
  });
});

describe('createDialog', () => {
  it('shows the lines in order, closes, then starts over', () => {
    const dialog = createDialog(['a', 'b', 'c']);
    expect(dialog.current).toBeNull();
    expect([dialog.next(), dialog.next(), dialog.next()]).toEqual(['a', 'b', 'c']);
    expect(dialog.current).toBe('c');
    expect(dialog.next()).toBeNull();
    expect(dialog.current).toBeNull();
    expect(dialog.next()).toBe('a');
  });

  it('resets and copes with no lines', () => {
    const dialog = createDialog(['a', 'b']);
    dialog.next();
    dialog.reset();
    expect(dialog.current).toBeNull();
    expect(dialog.next()).toBe('a');
    expect(createDialog([]).next()).toBeNull();
  });
});

describe('NPC data', () => {
  it('places Gigi at location 2 with real lines', () => {
    const gigi = NPCS.find((npc) => npc.id === 'gigi');
    expect(gigi?.placeNr).toBe(2);
    expect(gigi?.name).toBe('Gigi');
    expect(gigi?.lines.length).toBeGreaterThanOrEqual(4);
    const offset = Math.hypot(gigi?.offsetX ?? 0, gigi?.offsetZ ?? 0);
    expect(offset).toBeGreaterThan(NPC.colliderRadiusM * 4);
    expect(offset).toBeLessThan(NPC.ranges.talkM);
  });

  it('places Pablo at location 2 as an invented stand-in, apart from Gigi', () => {
    const pablo = NPCS.find((npc) => npc.id === 'pablo');
    const gigi = NPCS.find((npc) => npc.id === 'gigi');
    expect(pablo?.name).toBe('Pablo');
    expect(pablo?.placeNr).toBe(2);
    expect(pablo?.model).not.toBe(gigi?.model);
    expect(pablo?.model).toBe(CAST.pablo.file);
    expect(pablo?.model).not.toContain('builder.glb');
    expect(pablo?.lines.length).toBeGreaterThanOrEqual(4);
    const apart = Math.hypot(
      (pablo?.offsetX ?? 0) - (gigi?.offsetX ?? 0),
      (pablo?.offsetZ ?? 0) - (gigi?.offsetZ ?? 0),
    );
    expect(apart).toBeGreaterThan(NPC.ranges.talkM);
    expect(apart).toBeLessThan(NPC.ranges.noticeM);
  });

  it('tints textured and self-lit parts, not the dark face', () => {
    const body = new MeshStandardMaterial({ map: new Texture() });
    const eyes = new MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000 });
    const face = new MeshStandardMaterial({ color: 0x010101 });
    const root = new Group();
    for (const material of [body, eyes, face]) root.add(new Mesh(new BoxGeometry(), material));
    tintCharacter(root, { body: [2, 1, 0.5], glow: 0x00ff00 });
    expect(body.color.toArray()).toEqual([2, 1, 0.5]);
    expect(eyes.emissive.getHex()).toBe(0x00ff00);
    expect(face.color.getHex()).toBe(0x010101);
  });

  it('has no empty, bracketed or off-tone line', () => {
    const banned = /\[|placeholder|blockchain|crypto|NIP-?\d|BOLT ?\d/i;
    for (const npc of NPCS) {
      expect(npc.lines.length, npc.id).toBeGreaterThan(0);
      expect(npc.lines.length, npc.id).toBeLessThanOrEqual(6);
      for (const line of npc.lines) {
        expect(line.trim(), npc.id).not.toBe('');
        expect(line.startsWith('['), line).toBe(false);
        expect(banned.test(line), line).toBe(false);
      }
    }
  });

  it('puts the roster flatmates BrainOrb and Franchovy at the flat in their own models', () => {
    const orb = NPCS.find((npc) => npc.id === 'brainorb');
    const fox = NPCS.find((npc) => npc.id === 'franchovy');
    for (const mate of [orb, fox]) {
      expect(mate?.placeNr).toBe(3);
      expect(mate?.model).toBe(`${ROSTER_DIR}${mate?.id}.glb`);
      expect(mate?.tint).toBeUndefined();
    }
    // BrainOrb has no legs: the orb floats with its top near head height.
    expect(orb?.hoverM).toBeGreaterThan(0.3);
    expect((orb?.hoverM ?? 0) + (orb?.heightM ?? 0)).toBeGreaterThan(1.3);
    expect(fox?.hoverM).toBeUndefined();
  });

  it('puts the harbour flatmates BitBlitBoi and Shadrach side by side at the harbour', () => {
    const bit = NPCS.find((npc) => npc.id === 'bitblitboi');
    const lion = NPCS.find((npc) => npc.id === 'shadrach');
    for (const mate of [bit, lion]) {
      expect(mate?.placeNr).toBe(4);
      expect(mate?.model).toBe(`${ROSTER_DIR}${mate?.id}.glb`);
      expect(mate?.tint).toBeUndefined();
      expect(mate?.hoverM).toBeUndefined();
      expect(mate?.lines.length).toBeGreaterThanOrEqual(2);
      expect(mate?.lines.length).toBeLessThanOrEqual(3);
    }
    const apart = Math.hypot(
      (bit?.offsetX ?? 0) - (lion?.offsetX ?? 0),
      (bit?.offsetZ ?? 0) - (lion?.offsetZ ?? 0),
    );
    expect(apart).toBeGreaterThan(NPC.colliderRadiusM * 4);
    expect(apart).toBeLessThan(NPC.ranges.talkM);
  });

  it('reads every model below the asset base: git models/ or the pipeline assets/', () => {
    const below = /^(models|assets\/models)\/.+\.glb$/;
    for (const npc of NPCS) expect(npc.model, npc.id).toMatch(below);
  });

  it('has unique ids and sane ranges', () => {
    expect(new Set(NPCS.map((npc) => npc.id)).size).toBe(NPCS.length);
    expect(NPC.ranges.talkM).toBeLessThan(NPC.ranges.noticeM);
    expect(NPC.ranges.nameNearM).toBeLessThan(NPC.ranges.nameFarM);
  });
});

describe('wrapText', () => {
  it('wraps at word boundaries', () => {
    expect(wrapText('Demo day is Friday. Ship something.', 20)).toEqual([
      'Demo day is Friday.',
      'Ship something.',
    ]);
    expect(wrapText('gm.', 20)).toEqual(['gm.']);
    expect(wrapText('  ', 20)).toEqual([]);
  });
});
