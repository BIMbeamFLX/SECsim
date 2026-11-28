/**
 * Harbour and coast kit: manifests and files of the models, the decoding of quantized
 * geometry, and the placement rules (armour looks, levels, quay props, pier-head lights,
 * buoys, gulls, cruisers). The check of the built models is skipped when they are missing.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BufferAttribute, BufferGeometry, Color, Frustum, InstancedMesh, Matrix4,
  MeshStandardMaterial, Quaternion, Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG, type Quality } from '../src/config';
import { createRng } from '../src/util/random';
import type { PierPlan } from '../src/world/mesh/piers';
import type { QuayFace } from '../src/world/mesh/quay';
import type { ArmourPiece } from '../src/world/layers/harbour/armour';
import type { BoatPlacement } from '../src/world/layers/harbour/boats';
import {
  ARMOUR_ROCKS,
  ARMOUR_SCALE,
  armourLook,
  assignLevels,
  GULLS,
  gullCells,
  gullPose,
  LIGHTS,
  planHarbourLights,
  planMarks,
  planMoorings,
  planQuayProps,
  pickYachts,
  QUAY_PROPS,
  roadBlocker,
} from '../src/world/layers/harbour/coast';
import { CoastKitPool, KIT_DETAIL } from '../src/world/layers/harbour/coastKit';
import {
  flattenGeometry,
  KIT_NAMES,
  parseKitIndex,
  parseKitManifest,
  pickKitDetailFile,
} from '../src/world/layers/harbour/kit';

const KIT_DIR = join(__dirname, '..', 'public', 'assets', 'models', 'harbour');

function manifest(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: 'rock_a',
    title: 'Rock 07',
    author: 'Jenelle van Heerden',
    source: 'https://polyhaven.com/a/rock_07',
    license: 'CC0-1.0',
    origin: 'centre',
    size_m: { x: 1.14, y: 1.079, z: 2.209 },
    bounds: { min: [-0.57, -0.54, -1.1], max: [0.57, 0.54, 1.1] },
    apex: [0, 0.54, 0],
    triangles: { lod0: 600, lod1: 120, lod2: 40 },
    files: {
      'lod0.glb': { texture_px: 1024 },
      'lod1.glb': { texture_px: 0 },
      'lod2.glb': { texture_px: 0 },
      'lod0_512.glb': { texture_px: 512 },
      'lod0_256.glb': { texture_px: 256 },
    },
    ...extra,
  };
}

function piece(x: number, z: number, size: number): ArmourPiece {
  return { x, y: 0, z, axis: [0, 1, 0], angle: 0, scale: [size, size, size], shade: 1 };
}

function face(ax: number, bx: number, top: number, sea = true): QuayFace {
  // A straight quay along x with the water to the south (+z).
  return {
    ax,
    az: 0,
    bx,
    bz: 0,
    topY: top,
    topA: top,
    topB: top,
    lowA: -2.6,
    lowB: -2.6,
    nx: 0,
    nz: 1,
    sea,
  };
}

function plan(
  kind: PierPlan['kind'],
  ring: [number, number][],
  extra: Partial<PierPlan> = {},
): PierPlan {
  const xs = ring.map((p) => p[0]);
  const zs = ring.map((p) => p[1]);
  return {
    id: 1,
    kind,
    ring,
    topY: 3.3,
    bottomY: -6,
    seaY: 0,
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
    ...extra,
  };
}

describe('kit manifests', () => {
  it('reads levels, copies per texture size and morph targets', () => {
    const parsed = parseKitManifest(
      manifest({ morph_targets: ['flap_up', 'sit'], far_material: 'x_far' }),
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.levels).toEqual([600, 120, 40]);
    expect(parsed?.origin).toBe('centre');
    expect(parsed?.farMaterial).toBe('x_far');
    expect(parsed?.morphTargets).toEqual(['flap_up', 'sit']);
    expect(pickKitDetailFile(parsed!, 256)).toBe('lod0_256.glb');
    expect(pickKitDetailFile(parsed!, 512)).toBe('lod0_512.glb');
    expect(pickKitDetailFile(parsed!, 1024)).toBe('lod0.glb');
  });

  it('rejects manifests without a coarse level or without lod0.glb', () => {
    expect(parseKitManifest(manifest({ triangles: { lod0: 600 } }))).toBeNull();
    expect(parseKitManifest(manifest({ files: { 'lod1.glb': {} } }))).toBeNull();
    expect(parseKitManifest(null)).toBeNull();
  });

  it('keeps only known names from the index', () => {
    expect(parseKitIndex({ props: ['gull', 'nonsense', 'rock_a'] })).toEqual(['rock_a', 'gull']);
    expect(parseKitIndex({})).toEqual([]);
  });
});

describe('quantized geometry', () => {
  it('applies the node transform to positions and morph deltas, not offsets to deltas', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Int16Array([32767, 0, 0, 0, 32767, 0]), 3, true),
    );
    geometry.morphAttributes.position = [
      new BufferAttribute(new Int16Array([0, 32767, 0, 0, 0, 0]), 3, true),
    ];
    const matrix = new Matrix4().compose(
      new Vector3(10, 0, 0),
      new Quaternion(),
      new Vector3(2, 2, 2),
    );
    flattenGeometry(geometry, matrix);
    const position = geometry.getAttribute('position');
    expect(position.array).toBeInstanceOf(Float32Array);
    expect(position.getX(0)).toBeCloseTo(12, 3);
    expect(position.getY(1)).toBeCloseTo(2, 3);
    const delta = geometry.morphAttributes.position[0];
    expect(delta.getX(0)).toBeCloseTo(0, 5);
    expect(delta.getY(0)).toBeCloseTo(2, 3);
  });
});

describe('armour looks and levels', () => {
  it('retains static slots and their tints, including across visibility and buoy motion', () => {
    const part = { geometry: new BufferGeometry(), material: new MeshStandardMaterial() };
    const asset = { manifest: parseKitManifest(manifest())!, lods: [[part]], dispose() {} };
    const items = [0, 10].map((x, i) => ({
      set: 0, matrix: new Matrix4().makeTranslation(x, 0, 0),
      colour: new Color(i, 0, 1 - i), radius: 1,
    }));
    const pool = new CoastKitPool('test', [asset], items, { maxCount: [1], maxM: [30] }, false);
    const mesh = pool.object.children[0] as InstancedMesh;
    const frustum = new Frustum();
    for (const plane of frustum.planes) plane.setComponents(1, 0, 0, 1000);
    const camera = new Vector3();
    pool.update(camera, frustum);
    const version = mesh.instanceMatrix.version;
    const tint = mesh.instanceColor!.version;
    pool.update(camera, frustum);
    pool.update(camera.set(1, 0, 0), frustum);
    expect(mesh.instanceMatrix.version).toBe(version);
    expect(mesh.instanceColor!.version).toBe(tint);

    // Same camera, frustum changes: replace slot zero with the second item and its tint.
    frustum.planes[0].constant = -6;
    pool.update(camera, frustum);
    expect(mesh.instanceMatrix.array[12]).toBe(10);
    expect(mesh.instanceColor!.array[0]).toBe(1);
    const redTint = mesh.instanceColor!.version;
    pool.setMatrix(1, new Matrix4().makeTranslation(10, 2, 0));
    pool.update(camera, frustum);
    expect(mesh.instanceMatrix.array[13]).toBe(2);
    expect(mesh.instanceColor!.version).toBe(redTint);
    pool.update(camera.set(150, 0, 0), frustum);
    expect(mesh.visible).toBe(false);
    pool.setMatrix(1, new Matrix4().makeTranslation(10, 3, 0));
    pool.update(camera, frustum);
    expect(pool.update(camera.set(10, 0, 0), frustum)).toBe(600);
    expect(mesh.visible).toBe(true);
    expect(mesh.instanceMatrix.array[13]).toBe(3);
    pool.dispose();
    part.geometry.dispose();
    part.material.dispose();
  });

  it('picks every rock variant and scales within the range', () => {
    const variants = new Set<number>();
    for (let i = 0; i < 200; i += 1) {
      const look = armourLook(piece(i * 3.7, i * 1.3, 0.55 + (i % 20) * 0.05), false);
      variants.add(look.variant);
      expect(look.scale).toBeGreaterThanOrEqual(ARMOUR_SCALE.min);
      expect(look.scale).toBeLessThanOrEqual(ARMOUR_SCALE.max);
    }
    expect(variants.size).toBe(ARMOUR_ROCKS.length);
    expect(armourLook(piece(1, 2, 1), false)).toEqual(armourLook(piece(1, 2, 1), false));
    expect(armourLook(piece(1, 2, 1.1), true)).toEqual({ variant: 0, scale: 1.1 });
  });

  it('gives the nearest items the finest level within count and reach', () => {
    const distances = new Float32Array([50, 5, 300, 20, Infinity, 7]);
    const levels = new Int8Array(distances.length);
    const order = new Uint32Array(distances.length);
    const used = assignLevels(
      distances,
      { maxM: [30, 100, 250], maxCount: [2, 5, 5] },
      levels,
      order,
    );
    expect(Array.from(levels)).toEqual([1, 0, -1, 1, -1, 0]);
    expect(used).toEqual([2, 2, 0]);
  });

  it('keeps the armour of each tier within 40 % of the harbour budget at its worst', () => {
    const perLevel = [600, 120, 40];
    for (const [tier, detail] of Object.entries(KIT_DETAIL)) {
      const worst = detail.armour.maxCount.reduce(
        (sum, count, level) => sum + count * perLevel[level],
        0,
      );
      const budget = CONFIG.quality[tier as Quality].layerTriangles.harbour;
      expect(worst, tier).toBeLessThanOrEqual(budget * 0.4);
    }
  });
});

describe('quay props', () => {
  it('sets a group every 25 m of harbour quay, back from the edge, lifebuoys every second', () => {
    const props = planQuayProps(
      [face(0, 100, 2.2), face(100, 200, 2.2)],
      0,
      createRng('quay'),
      () => false,
    );
    const groups = new Set(props.map((prop) => Math.round(prop.x / 5) * 5));
    expect(groups.size).toBeGreaterThanOrEqual(7);
    const lifebuoys = props.filter((prop) => prop.kind === 'lifebuoy_stand');
    expect(lifebuoys.length).toBe(4);
    for (const prop of props) {
      expect(prop.z).toBeCloseTo(-QUAY_PROPS.setbackM, 5);
      expect(prop.y).toBeGreaterThanOrEqual(2.2);
    }
    for (const lifebuoy of lifebuoys) expect(lifebuoy.yaw).toBeCloseTo(0, 5);
  });

  it('leaves town sea walls, land faces and blocked spots empty', () => {
    expect(planQuayProps([face(0, 200, 1.25)], 0, createRng('town'), () => false)).toEqual([]);
    expect(planQuayProps([face(0, 200, 2.2, false)], 0, createRng('land'), () => false)).toEqual(
      [],
    );
    expect(planQuayProps([face(0, 200, 2.2)], 0, createRng('road'), () => true)).toEqual([]);
  });

  it('blocks spots on roads and footways by their width', () => {
    const road = {
      id: 1,
      kind: 'footway',
      width_m: 3,
      bridge: false,
      tunnel: false,
      points: [
        [0, -5],
        [100, -5],
      ] as [number, number][],
    };
    const blocked = roadBlocker([road], { minX: -10, maxX: 110, minZ: -20, maxZ: 20 }, 0.8);
    expect(blocked(50, -5)).toBe(true);
    expect(blocked(50, -7.2)).toBe(true);
    expect(blocked(50, -8)).toBe(false);
    expect(blocked(150, -5)).toBe(false);
  });
});

describe('pier-head lights and buoys', () => {
  // Breakwater from the shore (x 0) out to x 120 m; the sea deepens towards +x.
  const groundAt = (x: number): number => 2 - x * 0.1;
  const breakwater = plan('breakwater', [
    [0, -8],
    [120, -8],
    [120, 8],
    [0, 8],
  ]);

  it('puts a red light on the crest near the deep end of a breakwater', () => {
    const [light] = planHarbourLights([breakwater], (x) => groundAt(x));
    expect(light.kind).toBe('harbour_light_red');
    expect(light.x).toBeGreaterThan(100);
    expect(light.x).toBeLessThanOrEqual(120 - LIGHTS.rubbleInsetM + 1e-6 + 1);
    expect(light.y).toBe(3.3);
    expect(light.outX).toBeGreaterThan(0.5);
  });

  it('lights jetties green and skips short structures and heads on land', () => {
    const jetty = plan(
      'jetty',
      [
        [0, -2],
        [80, -2],
        [80, 2],
        [0, 2],
      ],
      {
        id: 2,
        line: [
          [0, 0],
          [80, 0],
        ],
        topY: 2.2,
      },
    );
    const short = plan(
      'breakwater',
      [
        [0, -3],
        [20, -3],
        [20, 3],
        [0, 3],
      ],
      { id: 3 },
    );
    const lights = planHarbourLights([jetty, short], (x) => groundAt(x));
    expect(lights.map((light) => light.kind)).toEqual(['harbour_light_green']);
    expect(planHarbourLights([breakwater], () => 5)).toEqual([]);
    const twin = { ...breakwater, id: 9 };
    expect(planHarbourLights([breakwater, twin], (x) => groundAt(x)).length).toBe(1);
  });

  it('lays marks out at sea in the colour of the light and a light buoy farther out', () => {
    const lights = planHarbourLights([breakwater], (x) => groundAt(x));
    const marks = planMarks(lights, () => true);
    expect(marks.map((mark) => mark.kind)).toEqual(['marker_port', 'buoy_light']);
    expect(marks[0].x).toBeGreaterThan(lights[0].x);
    expect(planMarks(lights, () => false)).toEqual([]);
  });

  it('moors buoys only on calm free water, nearest the middle first', () => {
    const pontoon = plan('pontoon', [
      [0, 0],
      [60, 0],
      [60, 3],
      [0, 3],
    ]);
    const buoys = planMoorings(
      [pontoon],
      (x) => (x > 30 ? 1 : 0),
      () => true,
      createRng('m'),
      5,
    );
    expect(buoys.length).toBe(5);
    for (const buoy of buoys) expect(buoy.x).toBeGreaterThan(30);
    expect(
      planMoorings(
        [pontoon],
        () => 0,
        () => true,
        createRng('m'),
        5,
      ),
    ).toEqual([]);
  });
});

describe('gulls', () => {
  it('fly over sea cells only, within the flock radius', () => {
    expect(gullCells(0, 0, () => false)).toEqual([]);
    const cells = gullCells(0, 0, () => true);
    expect(cells.length).toBeGreaterThan(3);
    const gulls = cells.reduce((sum, cell) => sum + cell.keys.length, 0);
    expect(gulls).toBeGreaterThanOrEqual(15);
    expect(gulls).toBeLessThanOrEqual(80);
    for (const cell of cells)
      expect(Math.hypot(cell.cx, cell.cz)).toBeLessThanOrEqual(GULLS.radiusM);
  });

  it('circle smoothly above the sea and never flap up and down at once', () => {
    const pose = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, up: 0, down: 0 };
    let last = gullPose(12345, 0, 0, 0, 0, { ...pose });
    for (let step = 1; step < 600; step += 1) {
      const now = gullPose(12345, 0, 0, 0, step / 30, { ...pose });
      expect(now.y).toBeGreaterThan(4);
      expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThan(0.5);
      expect(now.up * now.down).toBe(0);
      expect(now.up).toBeLessThanOrEqual(1);
      last = now;
    }
  });
});

describe('cruisers at marina berths', () => {
  const boat = (type: BoatPlacement['type'], swell: number): BoatPlacement => ({
    type,
    x: 0,
    z: 0,
    yaw: 0,
    scale: 1,
    hull: '#ffffff',
    accent: '#000000',
    swell,
  });

  it('turn only calm sailing berths into cruisers, the same ones every time', () => {
    const boats = [...Array(200)].map((_, i) =>
      boat(i % 2 ? 'sail' : 'motor', i % 4 < 2 ? 0.2 : 0.9),
    );
    const first = pickYachts(boats, 0.35, createRng('y'));
    const again = pickYachts(boats, 0.35, createRng('y'));
    expect(first.yachts).toEqual(again.yachts);
    expect(first.yachts.length + first.others.length).toBe(boats.length);
    for (const yacht of first.yachts) {
      expect(yacht.type).toBe('sail');
      expect(yacht.swell).toBeLessThan(0.45);
    }
    expect(first.yachts.length).toBeGreaterThan(5);
    expect(pickYachts(boats, 0, createRng('y')).yachts).toEqual([]);
  });
});

describe.skipIf(!existsSync(join(KIT_DIR, 'manifest.json')))('built kit models', () => {
  it('lists parseable sets whose files exist and stay within their budgets', () => {
    const index = parseKitIndex(JSON.parse(readFileSync(join(KIT_DIR, 'manifest.json'), 'utf8')));
    expect(index.length).toBe(KIT_NAMES.length);
    for (const name of index) {
      const raw = JSON.parse(readFileSync(join(KIT_DIR, name, 'manifest.json'), 'utf8'));
      const parsed = parseKitManifest(raw);
      expect(parsed, name).not.toBeNull();
      const files = readdirSync(join(KIT_DIR, name));
      for (const file of Object.keys(raw.files)) expect(files, `${name}/${file}`).toContain(file);
      expect(parsed!.levels[0], name).toBeLessThanOrEqual(2500);
      expect(parsed!.levels[parsed!.levels.length - 1], name).toBeLessThanOrEqual(500);
      for (const px of Object.values(parsed!.detailFiles))
        expect(px, name).toBeLessThanOrEqual(1024);
    }
  });
});
