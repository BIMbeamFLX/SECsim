import { BoxGeometry, Group, Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { CinematicContext } from '../src/cinematic/engine/types';
import { ATLAS_RECTS, grainWindow, veneerWindow, VENEER, GRAIN } from '../src/cinematic/scenes/packing/atlas';
import { ATLAS_UNITS, Batch, WHITE } from '../src/cinematic/scenes/packing/batch';
import { buildBedroom, LAYERS } from '../src/cinematic/scenes/packing/build';
import {
  BED_TOP_M,
  CASE,
  caseCorners,
  floorOcclusion,
  LID_HEIGHT_M,
  PACK_ITEMS,
  PACK_TIMES,
  PACKING_BUDGET,
  packingPose,
  sheetOcclusion,
  wallOcclusion,
} from '../src/cinematic/scenes/packing/layout';
import { INTRO_SHOTS } from '../src/cinematic/shots';

vi.mock('../src/cinematic/scenes/office/figure', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/cinematic/scenes/office/figure')>();
  // A fresh clone has no figure file: the loader rejects.
  return { ...real, loadBuilder: vi.fn(async () => Promise.reject(new Error('no file'))) };
});

const { createScene } = await import('../src/cinematic/scenes/packing');

/**
 * The seated figure at the end of s10 per pass, measured in Chrome (medium: 18 calls and 53 183 triangles
 * with it, 8 and 25 045 without, shadow pass included): about 14 000 triangles and 5 calls.
 */
const FIGURE = { triangles: 15000, calls: 6 } as const;

/** The plain pass after the scene: one full-screen triangle pair. */
const POST = { triangles: 2, calls: 1 } as const;

describe('bedroom set geometry', () => {
  it('builds every static layer on every tier', () => {
    for (const quality of ['low', 'medium', 'high'] as const) {
      const room = buildBedroom(quality);
      for (const layer of LAYERS) {
        expect(room.layers[layer], `${quality} ${layer}`).not.toBeNull();
        expect(room.triangles[layer]).toBeGreaterThan(0);
      }
    }
  });

  it('is deterministic', () => {
    const a = buildBedroom('medium');
    const b = buildBedroom('medium');
    expect(a.triangles).toEqual(b.triangles);
    const pa = a.layers.matte?.attributes.position.array;
    const pb = b.layers.matte?.attributes.position.array;
    expect(pa?.length).toBe(pb?.length);
    expect(pa?.slice(0, 300)).toEqual(pb?.slice(0, 300));
  });

  it('stays inside the budget per tier, shadow pass and seated figure included', () => {
    for (const quality of ['low', 'medium', 'high'] as const) {
      const room = buildBedroom(quality);
      const all = LAYERS.reduce((sum, layer) => sum + room.triangles[layer], 0);
      // Only the window light casts shadows, and not on the low tier; the glow layer casts none.
      const shadow = quality === 'low' ? 0 : all - room.triangles.glow;
      const passes = quality === 'low' ? 1 : 2;
      const triangles = all + shadow + FIGURE.triangles * passes + POST.triangles;
      const calls = LAYERS.length + (passes - 1) * (LAYERS.length - 1) + FIGURE.calls * passes + POST.calls;
      const budget = PACKING_BUDGET[quality];
      expect(triangles, quality).toBeLessThanOrEqual(budget.triangles);
      expect(calls, quality).toBeLessThanOrEqual(budget.calls);
    }
  });

  it('presses the lid fully shut once the player has landed on the case', () => {
    const landed = PACK_TIMES.drop[1];
    for (const t of [landed, landed + 0.3, PACK_TIMES.tape, PACK_TIMES.end]) {
      const pose = packingPose('s10', t);
      expect(pose.sitting, `${t}`).toBe(true);
      expect(pose.lid, `${t}`).toBe(0);
      expect(pose.drop, `${t}`).toBeLessThan(0.05);
    }
    // Still falling: above the lid, the lid not yet down.
    const falling = packingPose('s10', (PACK_TIMES.drop[0] + PACK_TIMES.drop[1]) / 2);
    expect(falling.drop).toBeGreaterThan(0.3);
    expect(falling.lid).toBeGreaterThan(0.3);
  });

  it('gives the low tier a lighter variant', () => {
    const sum = (quality: 'low' | 'medium'): number => {
      const room = buildBedroom(quality);
      return LAYERS.reduce((total, layer) => total + room.triangles[layer], 0);
    };
    expect(sum('low')).toBeLessThan(sum('medium') * 0.5);
  });

  it('keeps every vertex colour finite and the UVs inside the atlas', () => {
    const room = buildBedroom('medium');
    for (const layer of LAYERS) {
      const geometry = room.layers[layer];
      if (!geometry) continue;
      const color = geometry.attributes.color.array;
      for (let i = 0; i < color.length; i += 1) {
        expect(Number.isFinite(color[i])).toBe(true);
        expect(color[i]).toBeGreaterThanOrEqual(0);
      }
      const uv = geometry.attributes.uv.array;
      for (let i = 0; i < uv.length; i += 1) {
        expect(uv[i]).toBeGreaterThanOrEqual(0);
        expect(uv[i]).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('bedroom atlas', () => {
  const inside = (r: { x: number; y: number; w: number; h: number }, o: typeof r): boolean =>
    r.x >= o.x - 1e-9 && r.y >= o.y - 1e-9 && r.x + r.w <= o.x + o.w + 1e-9 && r.y + r.h <= o.y + o.h + 1e-9;

  it('has no overlapping pictures and all inside the sheet', () => {
    const rects = Object.entries(ATLAS_RECTS);
    for (const [name, r] of rects) {
      expect(inside(r, { x: 0, y: 0, w: ATLAS_UNITS, h: ATLAS_UNITS }), name).toBe(true);
    }
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const [an, a] = rects[i] as [string, typeof WHITE];
        const [bn, b] = rects[j] as [string, typeof WHITE];
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `${an} / ${bn}`).toBe(true);
      }
    }
  });

  it('picks grain and veneer windows inside their sheets', () => {
    for (const along of [-1, 0, 0.37, 1, 2]) {
      for (let strip = -1; strip < 6; strip += 1) expect(inside(grainWindow(strip, along), GRAIN)).toBe(true);
      expect(inside(veneerWindow(along, 1 - along), VENEER)).toBe(true);
    }
  });
});

describe('bedroom batch', () => {
  it('maps an unpainted part to the white texel and counts its triangles', () => {
    const batch = new Batch();
    batch.add(new BoxGeometry(1, 1, 1), { color: 0xffffff, shade: () => 0.5 });
    expect(batch.triangles).toBe(12);
    const geometry = batch.build();
    const uv = geometry?.attributes.uv;
    const u = (uv?.getX(0) ?? 0) * ATLAS_UNITS;
    expect(u).toBeGreaterThan(WHITE.x);
    expect(u).toBeLessThan(WHITE.x + WHITE.w);
    expect(geometry?.attributes.color.getX(0)).toBeCloseTo(0.5);
    expect(batch.triangles).toBe(0);
    expect(batch.build()).toBeNull();
  });
});

describe('PACK! as an animation (s10)', () => {
  const shot = INTRO_SHOTS.find((item) => item.id === 's10');
  const cueAt = (key: string): number | undefined => {
    for (const cue of shot?.text ?? []) {
      if (typeof cue === 'object' && 'key' in cue && cue.key === key) {
        return typeof cue.at === 'number' ? cue.at : undefined;
      }
    }
    return undefined;
  };
  const soundAt = (name: string): number | undefined => {
    const at = shot?.sfx?.find((item) => item.name === name)?.at;
    return typeof at === 'number' ? at : undefined;
  };

  it('runs 4 to 6 s on the clock of the set, with no input and no caption', () => {
    expect(shot?.durationS).toBe(PACK_TIMES.end);
    expect(PACK_TIMES.end).toBeGreaterThanOrEqual(4);
    expect(PACK_TIMES.end).toBeLessThanOrEqual(6);
    expect(shot?.minigame).toBeUndefined();
    expect(shot?.kind).toBeUndefined();
    expect(INTRO_SHOTS.some((item) => item.id === 'mg2' || item.id === 'mg2r')).toBe(false);
    // Sound words only where something lands, at the moment it does.
    expect(cueAt('pack.sfx.knot')).toBe(PACK_TIMES.spring[0]);
    expect(cueAt('pack.sfx.sit')).toBe(PACK_TIMES.drop[1]);
    expect(cueAt('pack.sfx.tape')).toBe(PACK_TIMES.tape);
    expect(soundAt('sproing')).toBe(PACK_TIMES.spring[0]);
    expect(soundAt('boing')).toBe(PACK_TIMES.bounce[0]);
    expect(soundAt('chunk')).toBe(PACK_TIMES.drop[1]);
    expect(soundAt('rip')).toBe(PACK_TIMES.tape);
    const keys = (shot?.text ?? []).map((cue) =>
      typeof cue === 'string' ? cue : 'key' in cue ? cue.key : '',
    );
    expect(keys.filter((key) => !/^pack\.(tag|sfx)\./.test(key))).toEqual([]);
  });

  it('starts from the empty open case of the bridge', () => {
    const bridge = packingPose('t10', 2);
    const first = packingPose('s10', 0);
    expect(bridge.lid).toBeGreaterThan(Math.PI * 0.9);
    expect(first.lid).toBe(bridge.lid);
    for (const id of PACK_ITEMS) {
      expect(bridge.items[id].shown, id).toBe(false);
      expect(first.items[id].shown, id).toBe(false);
    }
    expect(first.sitting || first.taped).toBe(false);
  });

  it('throws the things in one after another and lands each inside the case', () => {
    const { a, b } = caseCorners();
    let before = 0;
    for (const id of PACK_ITEMS) {
      const [from, to] = PACK_TIMES.flights[id];
      expect(from, id).toBeGreaterThanOrEqual(before);
      before = to;
      expect(packingPose('s10', from - 0.01).items[id].shown, id).toBe(false);
      const midway = packingPose('s10', (from + to) / 2).items[id];
      const landed = packingPose('s10', to + 0.2).items[id];
      expect(midway.shown && landed.shown, id).toBe(true);
      expect(midway.y, id).toBeGreaterThan(landed.y);
      expect(landed.x, id).toBeGreaterThan(a[0]);
      expect(landed.x, id).toBeLessThan(b[0]);
      expect(landed.z, id).toBeGreaterThan(a[2]);
      expect(landed.z, id).toBeLessThan(b[2]);
      expect(landed.y, id).toBeGreaterThan(a[1]);
      expect(landed.y, id).toBeLessThan(BED_TOP_M + CASE.height + LID_HEIGHT_M);
    }
    expect(before).toBeLessThanOrEqual(PACK_TIMES.slam[0]);
  });

  it('springs the knot, swivels the antenna, and the lid says nope before the player lands', () => {
    const knot = (t: number): number => packingPose('s10', t).items.cables.scale;
    expect(knot(PACK_TIMES.spring[0])).toBeLessThan(0.6);
    expect(knot(PACK_TIMES.spring[1] + 0.1)).toBeCloseTo(1, 5);
    const yaw = (t: number): number => packingPose('s10', t).items.antenna.yaw;
    expect(yaw(PACK_TIMES.swivel[0])).toBeCloseTo(0, 5);
    expect(Math.abs(yaw(PACK_TIMES.swivel[1]))).toBeGreaterThan(0.4);
    const lid = (t: number): number => packingPose('s10', t).lid;
    expect(lid(PACK_TIMES.slam[0] - 0.01)).toBeGreaterThan(Math.PI * 0.9);
    expect(lid(PACK_TIMES.slam[1])).toBeLessThan(0.3);
    expect(lid(PACK_TIMES.bounce[1])).toBeGreaterThan(lid(PACK_TIMES.slam[1]) + 0.2);
    expect(packingPose('s10', PACK_TIMES.bounce[1]).sitting).toBe(false);
    expect(packingPose('s10', PACK_TIMES.tape - 0.01).taped).toBe(false);
    expect(packingPose('s10', PACK_TIMES.tape).taped).toBe(true);
    // Shut: the things are inside and not drawn.
    const end = packingPose('s10', PACK_TIMES.end);
    for (const id of PACK_ITEMS) expect(end.items[id].shown, id).toBe(false);
  });
});

describe('bedroom layout', () => {

  it('bakes occlusion between 0 and 1, darker under the bed than on open floor', () => {
    const open = floorOcclusion(1.3, 2.4);
    const under = floorOcclusion(0, 0);
    expect(open).toBeLessThanOrEqual(1);
    expect(under).toBeGreaterThan(0);
    expect(under).toBeLessThan(open * 0.5);
    expect(wallOcclusion(0, 0)).toBeLessThan(wallOcclusion(1.2, 1.5));
    expect(sheetOcclusion(CASE.x, CASE.z)).toBeLessThan(sheetOcclusion(-0.3, 0.6));
  });
});

describe('bedroom set without asset files', () => {
  it('builds, poses and answers anchors when the figure file is missing', async () => {
    const set = createScene();
    let shot = { id: 's10', scene: 'packing' };
    const context = {
      stageScene: new Scene(),
      root: new Group(),
      world: {},
      assetBaseUrl: '/',
      renderer: {},
      quality: 'medium',
      reducedMotion: false,
      rng: () => ({ next: () => 0.5, range: (a: number) => a }),
      locate: () => ({ shot, localS: 2 }),
    } as unknown as CinematicContext;
    await set.init(context);
    expect(() => set.update(10, 1 / 60)).not.toThrow();
    shot = { id: 't10', scene: 'packing' };
    expect(() => set.update(11, 1 / 60)).not.toThrow();
    const anchor = set.anchor?.('CASE_A', 't10', 'main');
    expect(anchor).not.toBeNull();
    const names = new Set<string>();
    set.scene?.traverse((o) => names.add(o.name));
    for (const layer of LAYERS) expect(names.has(`bedroom-${layer}`), layer).toBe(true);
    set.dispose();
  });
});
