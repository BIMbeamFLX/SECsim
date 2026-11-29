import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AnimationMixer, type Object3D, type SkinnedMesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { toSeed } from '../src/util/random';
import type { FeaturePoi, Road, WorldLocation } from '../src/world/format';
import { gridFromWorld } from '../src/world/heightfield';
import { CROWD_SETTINGS } from '../src/world/layers/crowd';
import {
  cellRect,
  checkFigureManifest,
  directionRow,
  impostorColumn,
  pickTints,
  type FigureManifest,
} from '../src/world/layers/crowd/library';
import {
  cellKey,
  createCrowdQuery,
  densityShare,
  indexPlan,
  pingpong,
  pingpongDirection,
  PLACE_CLEARING_M,
  planCrowd,
  pointOnPath,
  sampleWalkerTurn,
  type CrowdInput,
} from '../src/world/layers/crowd/placement';
import { landmarkSeats } from '../src/world/layers/crowd/seats';
import { applyLandmarkSites, BARREIRINHA } from '../src/world/layers/landmarks/sites';
import { chairSeats, placeProps } from '../src/world/layers/props/placement';
import { buildOccupancy, occupancyOf } from '../src/world/layers/vegetation/occupancy';
import { loadWorld } from '../src/world/load';
import { dirFetch, makeGrid, REAL_WORLD_DIR } from './helpers';

function road(id: number, kind: string, width: number, points: [number, number][]): Road {
  return { id, kind, width_m: width, bridge: false, tunnel: false, points };
}

function place(nr: number, name: string, x: number, z: number): WorldLocation {
  return { nr, name, purpose: '', lat: 0, lon: 0, x, z, verified: true };
}

const LAYOUT = {
  files: { '512': 'impostor_512.webp', '1024': 'impostor_1024.webp' },
  directions: 8,
  columns: ['walk0', 'walk1', 'walk2', 'walk3', 'walk4', 'walk5', 'walk6', 'walk7', 'idle', 'sit'],
  albedo: { origin: [0, 0] as [number, number], cell: [64, 128] as [number, number] },
  mask: { origin: [640, 0] as [number, number], cell: [32, 64] as [number, number] },
  normal: { origin: [640, 512] as [number, number], cell: [32, 64] as [number, number] },
  box_m: { width: 1.25, height: 2, bottom: -0.04 },
};

function manifest(overrides: Partial<FigureManifest> = {}): FigureManifest {
  return {
    name: 'tee_m',
    title: 'Casual Character',
    author: 'Quaternius',
    source: 'https://poly.pizza/m/kZ3DmIoGip',
    license: 'CC0-1.0',
    sex: 'm',
    height_m: 1.78,
    triangles: { lod0: 1474, lod1: 439 },
    clips: {
      idle: { seconds: 1.6, fps: 15, loop: true },
      walk: { seconds: 1.33, fps: 15, loop: true },
      sit: { seconds: 6.27, fps: 15, loop: true },
    },
    walk_speed_mps: 1.28,
    seat: { height_m: 0.44, point: [0, 0.44, -0.25] },
    tints: {
      default: { top: '#878276', bottom: '#2d383f', skin: '#ba9c79' },
      linked: false,
      palettes: { top: ['#f2f0ea', '#b23a36'], bottom: ['#3c5a80'], skin: ['#5f3b26', '#f1d3b8'] },
    },
    impostor: LAYOUT,
    files: {},
    ...overrides,
  };
}

describe('crowd placement on a synthetic town', () => {
  const grid = makeGrid(101, 101, 8, 8, (_x, z) => (z > 300 ? -5 : 2 + (300 - z) * 0.05));
  const roads = [
    road(1, 'pedestrian', 6, [
      [-300, 280],
      [300, 280],
    ]),
    road(2, 'residential', 6, [
      [-300, -100],
      [300, -100],
    ]),
    road(3, 'footway', 2, [
      [0, -300],
      [0, 200],
    ]),
    { ...road(4, 'secondary', 8, [[-300, 0], [300, 0]]), tunnel: true },
    road(5, 'service', 4, [
      [-300, 100],
      [300, 100],
    ]),
  ];
  const locations = [place(6, 'Market Hall', 0, 50), place(7, 'Cathedral', 100, 280)];
  const pois: FeaturePoi[] = [{ name: 'Miradouro', kind: 'viewpoint', x: -200, z: 200 }];
  const seats = Array.from({ length: 40 }, (_, i) => ({ x: -250 + i, z: -60, yaw: 0 }));
  const occupancy = buildOccupancy({ sizeX: 800, sizeZ: 800, roads, buildings: [], areas: [] });
  const input: CrowdInput = {
    grid,
    roads,
    pois,
    locations,
    occupancy,
    seats,
    figures: [
      { canSit: true, canWave: false },
      { canSit: false, canWave: true },
    ],
    density: 1,
    seed: 42,
  };
  const plan = planCrowd(input);

  it('puts walkers on walkable ways only, at their spacing', () => {
    const byKind = new Map<number, number>();
    for (const walker of plan.walkers) {
      const path = plan.paths[walker.path];
      const z = path.points[1];
      byKind.set(Math.round(z), (byKind.get(Math.round(z)) ?? 0) + 1);
    }
    // Promenade (sea close by): 600 m minus the clearing at 12 m / 1.6 per walker.
    const promenade = byKind.get(280) ?? 0;
    expect(promenade).toBeGreaterThan(60);
    expect(promenade).toBeLessThan(85);
    // Residential: two pavements of 600 m at 120 m per walker.
    const pavement = (byKind.get(-104) ?? 0) + (byKind.get(-96) ?? 0);
    expect(pavement).toBeGreaterThanOrEqual(8);
    expect(pavement).toBeLessThanOrEqual(12);
    // No one along the tunnel or the service road (the footway only crosses them at x = 0).
    for (const path of plan.paths) {
      for (let i = 0; i < path.points.length; i += 2) {
        if (Math.abs(path.points[i]) < 3) continue;
        expect(Math.abs(path.points[i + 1])).toBeGreaterThan(1);
        expect(Math.abs(path.points[i + 1] - 100)).toBeGreaterThan(1);
      }
    }
  });

  it('compacts straight samples while keeping corners and changes of direction', () => {
    const points: [number, number][] = [[-60, 0], [-20, 0], [-20, 30], [-20, 10]];
    const routes = planCrowd({
      ...input, locations: [], roads: [road(11, 'pedestrian', 5, points)],
    }).paths;
    expect(routes).toHaveLength(1);
    expect(Array.from(routes[0].points)).toEqual(points.flat());
    expect(routes[0].length).toBe(90);
  });

  it('keeps walkers and groups clear of the place points', () => {
    const point = new Float64Array(2);
    for (const path of plan.paths) {
      for (let at = 0; at <= path.length; at++) {
        pointOnPath(path, at, point);
        for (const l of locations) {
          const d = Math.hypot(point[0] - l.x, point[1] - l.z);
          expect(d).toBeGreaterThanOrEqual(PLACE_CLEARING_M - 1e-6);
        }
      }
    }
    for (const s of plan.standers) {
      for (const l of locations) {
        expect(Math.hypot(s.x - l.x, s.z - l.z)).toBeGreaterThanOrEqual(PLACE_CLEARING_M);
      }
    }
  });

  it('seats guests only on chairs and only figures that can sit', () => {
    expect(plan.sitters.length).toBeGreaterThan(10);
    expect(plan.sitters.length).toBeLessThan(35);
    for (const sitter of plan.sitters) {
      expect(seats.some((s) => s.x === sitter.x && s.z === sitter.z)).toBe(true);
      expect(sitter.figure).toBe(0);
    }
  });

  it('groups people at the viewpoint and by the market, waving only if they can', () => {
    expect(plan.standers.length).toBeGreaterThan(3);
    for (const s of plan.standers) if (s.wave) expect(s.figure).toBe(1);
    const atView = plan.standers.filter((s) => Math.hypot(s.x + 200, s.z - 200) < 8);
    expect(atView.length).toBeGreaterThanOrEqual(2);
  });

  it('is deterministic and indexes every walker', () => {
    expect(planCrowd(input)).toEqual(plan);
    const cells = indexPlan(plan, 64);
    const seen = new Set<number>();
    for (const list of cells.walkers.values()) for (const i of list) seen.add(i);
    expect(seen.size).toBe(plan.walkers.length);
  });
});

describe('crowd motion', () => {
  it('reuses the candidate cells and emits a crossing walker once in traversal order', () => {
    const west = cellKey(-1, 0), east = cellKey(0, 0);
    const query = createCrowdQuery({
      cellM: 64, walkers: new Map([[west, [1, 2]], [east, [2, 3]]]),
      sitters: new Map([[east, [0]]]), standers: new Map([[west, [1]]]),
    });
    const both = query(0, 20, 10);
    expect(both).toEqual([
      { walkers: [1, 2], sitters: [], standers: [1] },
      { walkers: [3], sitters: [0], standers: [] },
    ]);
    expect(query(1, 21, 10)).toBe(both);
    expect(query(12, 21, 10)).toEqual([{ walkers: [2, 3], sitters: [0], standers: [] }]);
    expect(query(12, 21, 16)).toEqual(both);
  });
  it('pivots continuously at both ends and reaches walking speed again', () => {
    const pose = { s: 0, yaw: 0 };
    for (const end of [10, 20]) {
      sampleWalkerTurn(end - 0.5, 10, 1, pose);
      let last = { ...pose };
      let rotation = 0;
      for (let frame = 1; frame <= 60; frame++) {
        sampleWalkerTurn(end - 0.5 + frame / 60, 10, 1, pose);
        const step = Math.abs(pose.s - last.s);
        const angle = Math.atan2(Math.sin(pose.yaw - last.yaw), Math.cos(pose.yaw - last.yaw));
        expect(Math.abs(angle)).toBeLessThan(0.1);
        expect(step).toBeLessThanOrEqual(1 / 60 + 1e-9);
        if (frame === 30) expect(step).toBeLessThan(0.001);
        if (frame === 60) expect(step).toBeCloseTo(1 / 60, 6);
        rotation += angle;
        last = { ...pose };
      }
      expect(rotation).toBeCloseTo(Math.PI, 6);
    }
  });

  it('walks back and forth inside the path', () => {
    expect(pingpong(3, 10)).toBe(3);
    expect(pingpong(13, 10)).toBe(7);
    expect(pingpong(-3, 10)).toBe(3);
    expect(pingpongDirection(13, 10)).toBe(-1);
    for (let d = -50; d < 50; d += 1.7) {
      const s = pingpong(d, 10);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(10);
    }
  });

  it('finds points on a path', () => {
    const path = {
      points: new Float32Array([0, 0, 10, 0, 10, 10]),
      along: new Float32Array([0, 10, 20]),
      length: 20,
      box: [0, 0, 10, 10] as [number, number, number, number],
    };
    const out = new Float64Array(5);
    pointOnPath(path, 15, out);
    expect([...out]).toEqual([10, 5, 0, 1, 1]);
    pointOnPath(path, 5, out);
    expect([...out]).toEqual([5, 0, 1, 0, 0]);
  });

  it('thins out at night', () => {
    expect(densityShare(1)).toBeCloseTo(1);
    expect(densityShare(0)).toBeCloseTo(0.3);
    expect(densityShare(0.3)).toBeGreaterThan(0.3);
    expect(densityShare(0.3)).toBeLessThan(1);
  });
});

describe('crowd library helpers', () => {
  it('checks manifests', () => {
    expect(checkFigureManifest(manifest()).name).toBe('tee_m');
    expect(() => checkFigureManifest(manifest({ walk_speed_mps: 0 }))).toThrow();
    expect(() => checkFigureManifest(manifest({ seat: null }))).toThrow();
    expect(() => checkFigureManifest({ name: 'x' })).toThrow();
  });

  it('picks tints from the palettes, deterministic, linked for suits', () => {
    const m = manifest();
    expect(pickTints(m, 7)).toEqual(pickTints(m, 7));
    const skins = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) skins.add(pickTints(m, seed).skin.join());
    expect(skins.size).toBe(2);
    const suit = manifest({ tints: { ...m.tints, linked: true } });
    for (let seed = 0; seed < 10; seed += 1) {
      const t = pickTints(suit, seed);
      expect(t.bottom).toEqual(t.top);
    }
  });

  it('maps the camera direction to the atlas row as baked', () => {
    // Figure facing +z: camera in front, on its left (+x), behind.
    expect(directionRow(0, 0, 1)).toBe(0);
    expect(directionRow(0, 1, 0)).toBe(2);
    expect(directionRow(0, 0, -1)).toBe(4);
    expect(directionRow(0, -1, 0)).toBe(6);
    // Figure turned to face +x: a camera at +x sees its front.
    expect(directionRow(Math.PI / 2, 1, 0)).toBe(0);
  });

  it('finds atlas columns and cells', () => {
    expect(impostorColumn(LAYOUT, 'walk', 0)).toBe(0);
    expect(impostorColumn(LAYOUT, 'walk', 0.99)).toBe(7);
    expect(impostorColumn(LAYOUT, 'walk', 1.2)).toBe(1);
    expect(impostorColumn(LAYOUT, 'idle')).toBe(8);
    expect(impostorColumn(LAYOUT, 'sit')).toBe(9);
    expect(cellRect(LAYOUT, 'albedo', 0, 0)).toEqual([0, 1 - 128 / 1024, 64 / 1024, 1]);
    const [u0, v0, u1, v1] = cellRect(LAYOUT, 'normal', 9, 7);
    expect([u0 * 1024, (1 - v1) * 1024, u1 * 1024, (1 - v0) * 1024]).toEqual([928, 960, 960, 1024]);
  });
});

describe('crowd seats and budget', () => {
  it('seats guests at the Barreirinha terrace, facing the tables', () => {
    const seats = landmarkSeats([place(5, 'Barreirinha Bar Café', 1656.07, 1098)]);
    expect(seats.length).toBe(20);
    const { x0, x1, z0, z1 } = BARREIRINHA.terrace;
    for (const seat of seats) {
      // The last chair stands a hand's width past the terrace end, as the landmark builds it.
      expect(seat.x).toBeGreaterThan(x0);
      expect(seat.x).toBeLessThan(x1 + 0.1);
      expect(seat.z).toBeGreaterThan(z0);
      expect(seat.z).toBeLessThan(z1);
      // Facing the table: a step forward along the yaw gets closer to a table centre.
      const fx = seat.x + Math.sin(seat.yaw) * 0.3;
      const fz = seat.z + Math.cos(seat.yaw) * 0.3;
      const zc = (z0 + z1) / 2 - 0.2;
      const nearest = (x: number, z: number): number =>
        Math.min(...[0, 1, 2, 3, 4].map((t) => Math.hypot(x - (x0 + 6.7 + t * 4.4), z - zc)));
      expect(nearest(fx, fz)).toBeLessThan(nearest(seat.x, seat.z));
    }
    expect(landmarkSeats([place(5, 'Elsewhere', 0, 0)])).toEqual([]);
  });

  it('fits the skinned people of each tier into the crowd budget at LOD1', () => {
    for (const tier of ['low', 'medium', 'high'] as const) {
      const lod1 = 450;
      expect(CROWD_SETTINGS[tier].skinned * lod1).toBeLessThanOrEqual(
        CONFIG.quality[tier].layerTriangles.crowd,
      );
      expect(CROWD_SETTINGS[tier].farM).toBeLessThanOrEqual(250);
    }
  });
});

const CROWD_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'public',
  'assets',
  'models',
  'crowd',
);

describe.skipIf(!existsSync(join(CROWD_DIR, 'manifest.json')))('built crowd figures', () => {
  const index = existsSync(join(CROWD_DIR, 'manifest.json'))
    ? (JSON.parse(readFileSync(join(CROWD_DIR, 'manifest.json'), 'utf8')) as { figures: string[] })
    : { figures: [] };

  async function parse(file: string): Promise<GLTF> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const bytes = readFileSync(file);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    return loader.parseAsync(buffer as ArrayBuffer, '');
  }

  function skinned(root: Object3D): SkinnedMesh {
    let found: SkinnedMesh | null = null;
    root.traverse((child) => {
      if (!found && (child as SkinnedMesh).isSkinnedMesh) found = child as SkinnedMesh;
    });
    if (!found) throw new Error('no skinned mesh');
    return found;
  }

  /** Posed vertical extent of the skinned mesh at the start of a clip. */
  function posedHeights(gltf: GLTF, clip: string): [number, number] {
    const mixer = new AnimationMixer(gltf.scene);
    const action = gltf.animations.find((a) => a.name === clip);
    if (action) mixer.clipAction(action).play();
    mixer.update(0);
    gltf.scene.updateMatrixWorld(true);
    const mesh = skinned(gltf.scene);
    mesh.skeleton.update();
    const v = new Vector3();
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i += 1) {
      mesh.getVertexPosition(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      low = Math.min(low, v.y);
      high = Math.max(high, v.y);
    }
    return [low, high];
  }

  it('ship valid manifests within the triangle limits', () => {
    expect(index.figures.length).toBeGreaterThanOrEqual(8);
    for (const name of index.figures) {
      const m = checkFigureManifest(
        JSON.parse(readFileSync(join(CROWD_DIR, name, 'manifest.json'), 'utf8')),
      );
      expect(m.triangles.lod0).toBeLessThanOrEqual(1500);
      expect(m.triangles.lod1).toBeLessThanOrEqual(450);
      expect(m.license).toBe('CC0-1.0');
      for (const file of Object.keys(m.files)) {
        expect(existsSync(join(CROWD_DIR, name, file))).toBe(true);
      }
    }
  });

  it('load with meshopt, carry tint regions and stand on the origin', async () => {
    for (const name of index.figures) {
      const folder = join(CROWD_DIR, name);
      const m = checkFigureManifest(JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')));
      const near = await parse(join(folder, 'lod0.glb'));
      const far = await parse(join(folder, 'lod1.glb'));
      const clips = near.animations.map((clip) => clip.name).sort();
      expect(clips).toEqual(Object.keys(m.clips).sort());
      expect(far.animations.length).toBe(0);
      const nearMesh = skinned(near.scene);
      const farMesh = skinned(far.scene);
      for (const mesh of [nearMesh, farMesh]) {
        expect(mesh.geometry.getAttribute('_region')).toBeDefined();
        expect(mesh.geometry.getAttribute('color')).toBeDefined();
      }
      const joints = new Set(nearMesh.skeleton.bones.map((b) => b.name));
      for (const bone of farMesh.skeleton.bones) expect(joints.has(bone.name)).toBe(true);
      const [low, high] = posedHeights(near, 'idle');
      expect(Math.abs(low), name).toBeLessThan(0.04);
      expect(Math.abs(high - m.height_m), name).toBeLessThan(0.12);
      if (m.seat) {
        const [seatLow] = posedHeights(await parse(join(folder, 'lod0.glb')), 'sit');
        expect(Math.abs(seatLow), `${name} feet when sitting`).toBeLessThan(0.05);
      }
    }
  }, 120000);
});

describe.skipIf(!existsSync(join(REAL_WORLD_DIR, 'meta.json')))('crowd plan of the baked world', () => {
  it('fills streets and cafes within bounds and keeps the places clear', async () => {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    applyLandmarkSites(world);
    const grid = gridFromWorld(world);
    const occupancy = occupancyOf(world);
    const props = placeProps({
      grid,
      roads: world.roads,
      pois: world.features.pois,
      areas: world.features.areas,
      locations: world.locations,
      occupancy,
      residentialLamps: true,
      spacingScale: 1,
      seed: toSeed(`${CONFIG.world.seed}:props`),
    });
    const seats = [...chairSeats(props.items), ...landmarkSeats(world.locations)];
    const started = performance.now();
    const plan = planCrowd({
      grid,
      roads: world.roads,
      pois: world.features.pois,
      locations: world.locations,
      occupancy,
      seats,
      figures: Array.from({ length: 19 }, (_, i) => ({ canSit: true, canWave: i < 11 })),
      density: 1,
      seed: toSeed(`${CONFIG.world.seed}:crowd`),
    });
    const ms = performance.now() - started;
    expect(plan.walkers.length).toBeGreaterThan(2000);
    expect(plan.walkers.length).toBeLessThan(40000);
    expect(plan.sitters.length).toBeGreaterThan(200);
    expect(plan.standers.length).toBeGreaterThan(30);
    expect(ms).toBeLessThan(8000);
    for (const path of plan.paths) {
      for (let i = 0; i < path.points.length; i += 2) {
        for (const l of world.locations) {
          const d = Math.hypot(path.points[i] - l.x, path.points[i + 1] - l.z);
          expect(d).toBeGreaterThanOrEqual(PLACE_CLEARING_M - 1e-3);
        }
      }
    }
  }, 120000);
});
