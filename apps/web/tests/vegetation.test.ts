import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Frustum, InstancedMesh, MeshBasicMaterial, Vector3, type Texture } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { bankCuts } from '../src/world/channel-cut';
import { toSeed } from '../src/util/random';
import type { WorldData } from '../src/world/format';
import { gridFromWorld, heightAt, isSea, type HeightGrid } from '../src/world/heightfield';
import {
  REAL_LODS,
  parsePlantGlb,
  parseVegManifest,
  pickAtlas,
  prepareFoliageGeometry,
  swapRealModels,
  type RealPlant,
  type RealPlantInfo,
} from '../src/world/layers/vegetation/assets';
import {
  ATLAS_GRID,
  Tile,
  generateAtlasPixels,
  tileRect,
} from '../src/world/layers/vegetation/atlas';
import { clearTreeCrowns } from '../src/world/layers/vegetation/clearance';
import { MeshBuilder, rgb } from '../src/world/layers/vegetation/builder';
import {
  buildFlowerGeometry,
  buildTuftGeometry,
  createTuftField,
  tuftsAround,
} from '../src/world/layers/vegetation/grass';
import {
  countTallerThan,
  createImpostorGeometry,
  impostorFrame,
} from '../src/world/layers/vegetation/impostor';
import {
  Occ,
  Raster,
  Zone,
  buildOccupancy,
  occupancyOf,
} from '../src/world/layers/vegetation/occupancy';
import {
  BANANA_LINE_M,
  countBySpecies,
  groundClass,
  pickSpecies,
  placePlants,
  streetTreeWeights,
  treeWeights,
} from '../src/world/layers/vegetation/placement';
import {
  SPECIES,
  VARIANTS,
  buildPlantModels,
  modelIndex,
} from '../src/world/layers/vegetation/plants';
import { Scatter, pickLod, sortIntoCells } from '../src/world/layers/vegetation/scatter';
import { VEGETATION_SETTINGS } from '../src/world/layers/vegetation/settings';
import { loadWorld } from '../src/world/load';
import { REAL_WORLD_DIR, dirFetch, makeGrid } from './helpers';

function triangles(geometry: { index: { count: number } | null }): number {
  return (geometry.index?.count ?? 0) / 3;
}

describe('leaf atlas', () => {
  const tilePx = 32;
  const pixels = generateAtlasPixels(tilePx);

  function coverage(tile: number): number {
    const size = tilePx * ATLAS_GRID;
    const col = tile % ATLAS_GRID;
    const row = Math.floor(tile / ATLAS_GRID);
    let opaque = 0;
    for (let y = 0; y < tilePx; y += 1) {
      for (let x = 0; x < tilePx; x += 1) {
        if (pixels[((row * tilePx + y) * size + col * tilePx + x) * 4 + 3] > 127) opaque += 1;
      }
    }
    return opaque / (tilePx * tilePx);
  }

  it('has the expected size and is deterministic', () => {
    expect(pixels.length).toBe((tilePx * ATLAS_GRID) ** 2 * 4);
    expect(generateAtlasPixels(tilePx)).toEqual(pixels);
  });

  it('keeps bark opaque and leaf tiles partly transparent', () => {
    expect(coverage(Tile.Bark)).toBe(1);
    expect(coverage(Tile.PalmTrunk)).toBe(1);
    for (const tile of [Tile.PalmFrond, Tile.Broadleaf, Tile.Flowers, Tile.Grass, Tile.Dense]) {
      expect(coverage(tile)).toBeGreaterThan(0.12);
      expect(coverage(tile)).toBeLessThan(0.9);
    }
  });

  it('insets tile rectangles inside their cell', () => {
    const [u0, v0, u1, v1] = tileRect(Tile.Broadleaf);
    expect(u0).toBeGreaterThan(0.25);
    expect(u1).toBeLessThan(0.5);
    expect(v0).toBeGreaterThan(0.25);
    expect(v1).toBeLessThan(0.5);
  });
});

describe('mesh builder', () => {
  it('builds tubes, cards and boxes with all attributes', () => {
    const b = new MeshBuilder();
    b.setSway(4, 0.2);
    b.tube(
      [
        [0, 0, 0],
        [0, 4, 0],
      ],
      [0.2, 0.1],
      6,
      tileRect(Tile.Bark),
      rgb(0x808080),
    );
    b.card([0, 4, 0], [1, 0, 0], [0, 1, 0], tileRect(Tile.Broadleaf), [1, 1, 1], 0.1);
    b.box([-1, 0, -1], [1, 1, 1], tileRect(Tile.Solid), [1, 1, 1]);
    expect(b.triangles).toBe(12 + 2 + 12);
    const geometry = b.build();
    for (const name of ['position', 'normal', 'uv', 'color', 'aWind']) {
      expect(geometry.getAttribute(name)).toBeDefined();
    }
    const wind = geometry.getAttribute('aWind');
    expect(wind.getX(0)).toBe(0);
    expect(wind.getX(7)).toBeCloseTo(0.2, 5);
  });
});

describe('plant models', () => {
  const models = buildPlantModels();

  it('provides three variants of every species in modelIndex order', () => {
    expect(models.length).toBe(SPECIES.length * VARIANTS);
    expect(models[modelIndex('jacaranda', 2)].species).toBe('jacaranda');
    expect(models[modelIndex('jacaranda', 2)].variant).toBe(2);
    expect(modelIndex('palm', 4)).toBe(1);
  });

  it('keeps wall vines within the existing pavement clearance at both detail levels', () => {
    // Wall plants are anchored 1.2 m off the facade. Local +z points towards the lane.
    for (let i = 0; i < VARIANTS; i++) {
      const vine = models[modelIndex('bougainvillea', i)];
      for (const [lod, geometry] of vine.lods.entries()) {
        const box = geometry.boundingBox!;
        expect(box.min.y).toBeLessThanOrEqual(0);
        expect(box.max.y).toBeLessThanOrEqual(vine.height);
        expect(box.max.z * 1.3).toBeLessThan(0.7); // Widest placement in the 1 m buffer.
        expect(triangles(geometry)).toBeLessThanOrEqual(lod === 0 ? 236 : 96);
      }
    }
  });

  it('keeps the jacaranda canopy open to the sky at both detail levels', () => {
    for (const model of models.filter((plant) => plant.species === 'jacaranda')) {
      for (const geometry of model.lods) {
        const uv = geometry.getAttribute('uv');
        const tiles = new Set<number>();
        for (let i = 0; i < uv.count; i++) {
          tiles.add(Math.floor(uv.getY(i) * ATLAS_GRID) * ATLAS_GRID + Math.floor(uv.getX(i) * ATLAS_GRID));
        }
        expect(tiles.has(Tile.Solid)).toBe(false);
        expect(tiles.has(Tile.Flowers)).toBe(true);
      }
    }
  });

  it('keeps both detail levels inside their triangle budgets', () => {
    for (const model of models) {
      const near = triangles(model.lods[0]);
      const far = triangles(model.lods[1]);
      expect(near, `${model.species} near`).toBeLessThanOrEqual(1400);
      expect(far, `${model.species} far`).toBeLessThanOrEqual(260);
      expect(far, `${model.species} far < near`).toBeLessThan(near);
      expect(near).toBeGreaterThan(8);
    }
  });

  it('stands on the ground with a plausible size', () => {
    for (const model of models) {
      const frame = impostorFrame(model.lods[0]);
      expect(frame.height, model.species).toBeGreaterThan(0.5);
      expect(frame.height, model.species).toBeLessThan(32);
      expect(frame.width, model.species).toBeLessThan(16);
      const position = model.lods[0].getAttribute('position');
      for (let i = 0; i < position.count; i += 1) {
        expect(Number.isFinite(position.getX(i) + position.getY(i) + position.getZ(i))).toBe(true);
      }
    }
  });

  it('is deterministic', () => {
    const again = buildPlantModels();
    const a = models[modelIndex('laurel', 0)].lods[0].getAttribute('position').array;
    const b = again[modelIndex('laurel', 0)].lods[0].getAttribute('position').array;
    expect(Array.from(b)).toEqual(Array.from(a));
  });
});

describe('occupancy rasters', () => {
  it('stamps discs and fills polygons', () => {
    const raster = new Raster(-10, -10, 20, 20, 2);
    raster.stamp(0, 0, 3, 1);
    expect(raster.at(0.5, 0.5)).toBe(1);
    expect(raster.at(8, 8)).toBe(0);
    raster.fill(
      [
        [4, 4],
        [10, 4],
        [10, 10],
        [4, 10],
      ],
      4,
    );
    expect(raster.at(7, 7)).toBe(4);
    expect(raster.at(-7, 7)).toBe(0);
    expect(raster.at(100, 0)).toBe(0);
  });

  it('marks roads, paths, buildings and zones', () => {
    const occupancy = buildOccupancy({
      sizeX: 200,
      sizeZ: 200,
      roads: [
        {
          id: 1,
          kind: 'secondary',
          width_m: 6,
          bridge: false,
          tunnel: false,
          points: [
            [-80, 0],
            [80, 0],
          ],
        },
        {
          id: 2,
          kind: 'footway',
          width_m: 2,
          bridge: false,
          tunnel: false,
          points: [
            [0, 20],
            [0, 80],
          ],
        },
        {
          id: 3,
          kind: 'secondary',
          width_m: 6,
          bridge: false,
          tunnel: true,
          points: [
            [-80, -60],
            [80, -60],
          ],
        },
      ],
      buildings: [
        {
          id: 'b',
          kind: 'yes',
          height_m: 6,
          ring: [
            [20, 20],
            [40, 20],
            [40, 40],
            [20, 40],
          ],
        },
      ],
      areas: [
        {
          kind: 'park',
          ring: [
            [-90, 50],
            [-40, 50],
            [-40, 90],
            [-90, 90],
          ],
        },
        {
          kind: 'pitch',
          ring: [
            [-80, 60],
            [-60, 60],
            [-60, 80],
            [-80, 80],
          ],
        },
      ],
    });
    expect(occupancy.at(10, 1) & Occ.Road).toBeTruthy();
    expect(occupancy.at(10, 12)).toBe(0);
    expect(occupancy.at(0, 50) & Occ.Path).toBeTruthy();
    expect(occupancy.at(30, 30) & Occ.Building).toBeTruthy();
    expect(occupancy.at(0, -60)).toBe(0);
    expect(occupancy.blocked(10, 6, Occ.Road, 4)).toBe(true);
    expect(occupancy.blocked(10, 20, Occ.Road, 4)).toBe(false);
    expect(occupancy.roadNear(10, 6)).toBe(0);
    expect(occupancy.roadNear(-90, -90)).toBe(-1);
    expect(occupancy.zoneAt(-50, 55)).toBe(Zone.Park);
    expect(occupancy.zoneAt(-70, 70)).toBe(Zone.Bare);
    const wall = occupancy.wallNormal(17, 30, 4);
    expect(wall).not.toBeNull();
    expect(wall?.x).toBeCloseTo(-1, 5);
    expect(occupancy.wallNormal(-50, -20, 4)).toBeNull();
  });
});

describe('species selection', () => {
  it('maps zones before land cover', () => {
    expect(groundClass(Zone.Park, 2)).toBe('park');
    expect(groundClass(Zone.Bare, 3)).toBe('none');
    expect(groundClass(Zone.None, 3)).toBe('forest');
    expect(groundClass(Zone.None, 1)).toBe('none');
  });

  it('prefers palms on the coast and never returns a weightless species', () => {
    expect(pickSpecies(streetTreeWeights(5), 0.1)).toBe('palm');
    expect(pickSpecies({}, 0.5)).toBeNull();
    for (let i = 0; i < 50; i += 1) {
      const species = pickSpecies(treeWeights('forest', 900), i / 50);
      expect(['laurel', 'pine', 'eucalyptus']).toContain(species);
    }
    expect(treeWeights('forest', 500).eucalyptus).toBeGreaterThan(
      treeWeights('forest', 500).laurel ?? 0,
    );
  });
});

describe('scatter helpers', () => {
  it('reuses packed slots until the visible or shadow member actually changes', () => {
    const geometry = new BoxGeometry();
    const material = new MeshBasicMaterial();
    const scatter = new Scatter({
      count: 2, x: new Float32Array([0, 20]), y: new Float32Array(2), z: new Float32Array(2),
      model: new Uint16Array(2), scale: new Float32Array([1, 2]), scaleY: new Float32Array([1, 1]),
      rot: new Float32Array(2), tint: new Float32Array([1, 0, 0, 0, 1, 0]),
    }, [{ lods: [geometry, geometry], nearM: 8, farM: 35, nearShadowGeometry: geometry }], material,
    { name: 'fixture', cellSize: 32, capacity: [2], castShadow: true, marginM: 0 });
    const [near, far] = scatter.object.children as InstancedMesh[];
    const caster = near.children[0] as InstancedMesh;
    expect(caster.instanceMatrix).toBe(near.instanceMatrix);
    expect(caster.castShadow).toBe(true);
    expect(caster.layers.isEnabled(0)).toBe(false);
    expect(near.castShadow).toBe(false);
    const view = { camera: new Vector3(), focus: new Vector3(), frustum: new Frustum(),
      shadowRadiusM: 5, lodScale: 1 };
    // Show both trees in different LOD pools.
    view.frustum.planes.forEach(plane => plane.constant = 100);
    scatter.update(view);
    const versions = () => [near.instanceMatrix.version, near.instanceColor!.version,
      far.instanceMatrix.version, far.instanceColor!.version];
    expect(versions()).toEqual([1, 1, 1, 1]);
    view.lodScale = 0.4;
    scatter.update(view);
    expect([near.count, far.count]).toEqual([1, 0]);
    view.lodScale = 1;
    scatter.update(view);
    expect([near.count, far.count]).toEqual([1, 1]);
    view.camera.x = 1;
    scatter.update(view);
    expect(versions()).toEqual([1, 1, 1, 1]);
    // The counts stay equal while the two trees exchange pools.
    view.camera.x = 20;
    scatter.update(view);
    expect(versions()).toEqual([2, 2, 2, 2]);
    expect(near.instanceMatrix.array[12]).toBe(20);
    expect(Array.from(near.instanceColor!.array.slice(0, 3))).toEqual([0, 1, 0]);
    // Offscreen focus keeps only its shadow caster; hiding/reusing a slot needs no upload.
    view.frustum.planes[0].constant = -100;
    view.focus.x = 20;
    scatter.update(view);
    expect([near.count, far.count]).toEqual([1, 0]);
    view.shadowRadiusM = 0;
    view.focus.x = 19;
    scatter.update(view);
    expect(near.visible).toBe(false);
    view.shadowRadiusM = 5;
    scatter.update(view);
    expect(near.visible).toBe(true);
    view.focus.x = 100;
    scatter.update(view);
    expect(near.visible).toBe(false);
    view.focus.x = 20;
    scatter.update(view);
    expect(near.visible).toBe(true);
    expect(versions()).toEqual([2, 2, 2, 2]);
    // One cell straddles the view edge. Its hidden tree only stays for a nearby shadow.
    view.frustum.planes[0].set(new Vector3(1, 0, 0), -8);
    view.camera.x = 0;
    scatter.update(view);
    expect([near.count, far.count]).toEqual([0, 1]);
    expect(caster.count).toBe(0);
    view.focus.x = 0;
    scatter.update(view);
    expect([near.count, far.count]).toEqual([1, 1]);
    expect(caster.count).toBe(1);
    scatter.dispose();
    geometry.dispose();
    material.dispose();
  });

  it('sorts items into cells and keeps every item', () => {
    const count = 200;
    const items = {
      count,
      x: new Float32Array(count),
      y: new Float32Array(count),
      z: new Float32Array(count),
      model: new Uint16Array(count),
      scale: new Float32Array(count).fill(1),
      scaleY: new Float32Array(count).fill(1),
      rot: new Float32Array(count),
      tint: new Float32Array(count * 3).fill(1),
    };
    for (let i = 0; i < count; i += 1) {
      items.x[i] = ((i * 37) % 200) - 100;
      items.z[i] = ((i * 91) % 300) - 150;
      items.y[i] = i;
      items.model[i] = i % 5;
    }
    const { items: sorted, index } = sortIntoCells(items, 64);
    expect(sorted.count).toBe(count);
    expect(index.start[index.cols * index.rows]).toBe(count);
    expect(Array.from(sorted.y).sort((a, b) => a - b)).toEqual(Array.from(items.y));
    for (let cell = 0; cell < index.cols * index.rows; cell += 1) {
      for (let i = index.start[cell]; i < index.start[cell + 1]; i += 1) {
        const col = Math.floor((sorted.x[i] - index.minX) / 64);
        const row = Math.floor((sorted.z[i] - index.minZ) / 64);
        expect(row * index.cols + col).toBe(cell);
        expect(sorted.y[i]).toBeLessThanOrEqual(index.maxY[cell]);
      }
    }
  });

  it('picks the detail level by distance', () => {
    expect(pickLod(10 * 10, 50, 200, 2)).toBe(0);
    expect(pickLod(100 * 100, 50, 200, 2)).toBe(1);
    expect(pickLod(300 * 300, 50, 200, 2)).toBe(-1);
    expect(pickLod(100 * 100, 50, 200, 1)).toBe(0);
  });

  it('picks among three detail levels with a middle distance', () => {
    expect(pickLod(10 * 10, 24, 270, 3, 70)).toBe(0);
    expect(pickLod(50 * 50, 24, 270, 3, 70)).toBe(1);
    expect(pickLod(100 * 100, 24, 270, 3, 70)).toBe(2);
    expect(pickLod(300 * 300, 24, 270, 3, 70)).toBe(-1);
    expect(pickLod(100 * 100, 24, 270, 2, 70)).toBe(1);
  });

  it('cuts billboards by height', () => {
    const heights = new Float32Array([20, 12, 8, 3, 1]);
    expect(countTallerThan(heights, 0)).toBe(5);
    expect(countTallerThan(heights, 8)).toBe(3);
    expect(countTallerThan(heights, 50)).toBe(0);
    expect(createImpostorGeometry(128).index?.count).toBe(12);
  });
});

describe('placement on a synthetic slope', () => {
  const grid = makeGrid(101, 101, 8, 8, (_x, z) => (z > 300 ? -5 : 2 + (300 - z) * 0.4));
  const occupancy = buildOccupancy({
    sizeX: grid.sizeX,
    sizeZ: grid.sizeZ,
    roads: [
      {
        id: 1,
        kind: 'secondary',
        width_m: 8,
        bridge: false,
        tunnel: false,
        points: [
          [-390, 0],
          [390, 0],
        ],
      },
    ],
    buildings: [
      {
        id: 'b',
        kind: 'yes',
        height_m: 6,
        ring: [
          [-100, 100],
          [-60, 100],
          [-60, 140],
          [-100, 140],
        ],
      },
    ],
    areas: [],
  });
  const input = {
    grid,
    trees: [
      [0, 8],
      [-80, 120],
      [0, 350],
    ] as [number, number][],
    occupancy,
    density: 1,
    maxPlants: 100000,
    seed: 7,
  };
  const plants = placePlants(input);

  it('is deterministic', () => {
    const again = placePlants(input);
    expect(again.count).toBe(plants.count);
    expect(Array.from(again.x)).toEqual(Array.from(plants.x));
    expect(Array.from(again.model)).toEqual(Array.from(plants.model));
  });

  it('keeps plants off roads, out of buildings and out of the sea', () => {
    expect(plants.count).toBeGreaterThan(50);
    let onRoad = 0;
    for (let i = 0; i < plants.count; i += 1) {
      const x = plants.x[i];
      const z = plants.z[i];
      expect(isSea(grid, x, z)).toBe(false);
      expect(occupancy.at(x, z) & Occ.Building).toBe(0);
      if (occupancy.at(x, z) & Occ.Road) onRoad += 1;
      expect(plants.y[i]).toBeLessThan(heightAt(grid, x, z));
      expect(plants.scale[i]).toBeGreaterThan(0.5);
    }
    expect(onRoad).toBeLessThanOrEqual(1);
  });

  it('uploads only occupied ground-cover slots when the field moves', () => {
    const geometry = buildTuftGeometry(7);
    const material = new MeshBasicMaterial();
    const field = createTuftField(grid, occupancy, {
      grass: [geometry, geometry], grassMaterial: material, flower: geometry, flowerMaterial: material, ferns: [],
    }, 30, 1, 3);
    field.update(0, 20);
    const far = field.object.getObjectByName('tufts-grass-far') as InstancedMesh;
    expect(far.count).toBeGreaterThan(0);
    expect(far.count).toBeLessThan(far.instanceMatrix.count);
    for (const attr of [far.instanceMatrix, far.instanceColor!]) {
      expect(attr.updateRanges).toEqual([{ start: 0, count: far.count * attr.itemSize }]);
    }
    const version = far.instanceMatrix.version;
    field.update(2000, 2000);
    expect(far.count).toBe(0);
    expect(far.instanceMatrix.version).toBe(version);
    field.dispose();
    geometry.dispose();
    material.dispose();
  });

  it('reuses planted rows on a short move and reproduces the same field after a teleport', () => {
    const geometry = buildTuftGeometry(7);
    const material = new MeshBasicMaterial();
    let samples = 0;
    const field = createTuftField(grid, occupancy, {
      grass: [geometry, geometry], grassMaterial: material,
      flower: geometry, flowerMaterial: material, ferns: [],
    }, 30, 1, 3, () => { samples++; return 0; });
    const snapshot = () => field.object.children.map(child => {
      const mesh = child as InstancedMesh;
      return [mesh.instanceMatrix, mesh.instanceColor!].map(attr =>
        attr.array.slice(0, mesh.count * attr.itemSize));
    });
    field.update(0, 20);
    const coldSamples = samples;
    expect(coldSamples).toBeGreaterThan(0);
    samples = 0;
    field.update(4, 23);
    expect(samples).toBeLessThan(coldSamples);
    const warm = snapshot();
    field.update(2000, 2000);
    field.update(4, 23);
    expect(snapshot()).toEqual(warm);
    field.dispose();
    geometry.dispose();
    material.dispose();
  });

  it('clears roots inside diagonal river banks while keeping plants on adjacent land', () => {
    const channelGrid = { ...grid, channelCuts: bankCuts([[-30, -35, -30, -25], [30, 25, 30, 35]]) };
    const trees: [number, number][] = [[15, 15], [15, 25]];
    const baseline = placePlants({ ...input, trees });
    const placed = placePlants({ ...input, grid: channelGrid, trees });
    const has = (set: typeof placed, x: number, z: number) =>
      Array.from(set.x).some((v, i) => v === x && set.z[i] === z);
    expect(has(baseline, 15, 15)).toBe(true);
    expect(has(placed, 15, 15)).toBe(false);
    expect(has(placed, 15, 25)).toBe(true);
    const inBed = ({ x, z }: { x: number; z: number }) =>
      Math.abs(x) < 30 && Math.abs(z - x) < 5;
    expect(tuftsAround(grid, occupancy, 0, 10, 50, 0.6, 3, 50000).some(inBed)).toBe(true);
    expect(tuftsAround(channelGrid, occupancy, 0, 10, 50, 0.6, 3, 50000).some(inBed)).toBe(false);
  });

  it('keeps clearings free of scattered plants but keeps mapped trees there', () => {
    const all = Array.from(plants.x, (x, i) => [x, plants.z[i]] as const);
    const centre = all[Math.floor(all.length / 2)];
    const clearing = { x: centre[0], z: centre[1], radiusM: 15 };
    const cleared = placePlants({ ...input, clearings: [clearing] });
    const inside = (set: typeof plants): number => {
      let n = 0;
      for (let i = 0; i < set.count; i += 1) {
        if (Math.hypot(set.x[i] - clearing.x, set.z[i] - clearing.z) < clearing.radiusM) n += 1;
      }
      return n;
    };
    const mappedInside = input.trees.filter(
      ([x, z]) => Math.hypot(x - clearing.x, z - clearing.z) < clearing.radiusM,
    ).length;
    expect(inside(plants)).toBeGreaterThan(mappedInside);
    expect(inside(cleared)).toBeLessThanOrEqual(mappedInside);
  });

  it('thins scattered plants to the cap but keeps mapped trees', () => {
    const capped = placePlants({ ...input, maxPlants: 20 });
    expect(capped.count).toBeLessThanOrEqual(40);
    expect(capped.count).toBeGreaterThanOrEqual(1);
  });

  it('finds tufts only off the road and stays deterministic', () => {
    const a = tuftsAround(grid, occupancy, 0, 20, 30, 1.2, 3, 5000);
    const b = tuftsAround(grid, occupancy, 0, 20, 30, 1.2, 3, 5000);
    expect(a.length).toBeGreaterThan(100);
    expect(b).toEqual(a);
    for (const tuft of a) expect(occupancy.at(tuft.x, tuft.z) & Occ.Road).toBe(0);
  });

  it('finds no tufts past the grid edge, where heights clamp and tufts would float', () => {
    const half = grid.sizeX / 2;
    const edge = tuftsAround(grid, occupancy, half - 10, 20, 30, 1.2, 3, 5000);
    expect(edge.length).toBeGreaterThan(0);
    for (const tuft of edge) expect(tuft.x).toBeLessThanOrEqual(half);
    expect(tuftsAround(grid, occupancy, half + 200, 20, 30, 1.2, 3, 5000)).toHaveLength(0);
  });

  it('mixes grass with blossoms and replaces ferns by grass on request', () => {
    const all = tuftsAround(grid, occupancy, 0, 20, 60, 0.6, 3, 50000);
    const kinds = new Set(all.map((tuft) => tuft.kind));
    expect(kinds.has('grass')).toBe(true);
    expect(kinds.has('flower')).toBe(true);
    const plain = tuftsAround(grid, occupancy, 0, 20, 60, 0.6, 3, 50000, false);
    expect(plain.length).toBe(all.length);
    expect(plain.some((tuft) => tuft.kind === 'fern')).toBe(false);
    for (const tuft of all) {
      expect(tuft.scale).toBeGreaterThan(0.5);
      expect(tuft.colour.every((c) => c >= 0 && c < 1.6)).toBe(true);
    }
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasWorld)('placement in the baked world', () => {
  let world: WorldData;
  let grid: HeightGrid;

  beforeAll(async () => {
    world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    grid = gridFromWorld(world);
  });

  it('keeps the surveyed working quay in front of Forte do Ilhéu bare', () => {
    const occupancy = occupancyOf(world);
    for (const [x, z] of [[-76, 1741], [-9, 1730], [46, 1720]]) {
      expect(occupancy.zoneAt(x, z)).toBe(Zone.Bare);
    }
  });

  it('places a plausible mix inside the medium budget', () => {
    const settings = VEGETATION_SETTINGS.medium;
    const occupancy = occupancyOf(world);
    const plants = placePlants({
      grid,
      trees: world.features.trees,
      occupancy,
      density: settings.density,
      maxPlants: settings.maxPlants,
      seed: toSeed('funchal-1:vegetation'),
    });
    const counts = countBySpecies(plants);
    expect(plants.count).toBeLessThanOrEqual(settings.maxPlants);
    expect(plants.count).toBeGreaterThan(40000);
    const expected = ['palm', 'jacaranda', 'laurel', 'eucalyptus', 'banana', 'agave'] as const;
    for (const species of expected) {
      expect(counts[species], species).toBeGreaterThan(200);
    }
    let bananaTooHigh = 0;
    for (let i = 0; i < plants.count; i += 1) {
      expect(occupancy.at(plants.x[i], plants.z[i]) & Occ.Building).toBe(0);
      const isBanana = Math.floor(plants.model[i] / VARIANTS) === SPECIES.indexOf('banana');
      if (isBanana && heightAt(grid, plants.x[i], plants.z[i]) > BANANA_LINE_M + 160) {
        bananaTooHigh += 1;
      }
    }
    expect(bananaTooHigh).toBe(0);
  });
});

describe('ground cover meshes', () => {
  it('builds blade tufts in two densities and a blossom mesh', () => {
    const near = buildTuftGeometry(18);
    const far = buildTuftGeometry(7);
    expect(triangles(near)).toBe(18 * 3);
    expect(triangles(far)).toBe(7);
    expect(triangles(buildFlowerGeometry())).toBe(8);
    const position = near.getAttribute('position');
    const wind = near.getAttribute('aWind');
    const colour = near.getAttribute('color');
    for (let i = 0; i < position.count; i += 1) {
      expect(position.getY(i)).toBeGreaterThanOrEqual(0);
      expect(position.getY(i)).toBeLessThan(0.7);
      if (position.getY(i) === 0) expect(wind.getY(i)).toBe(0);
      expect(colour.getY(i)).toBeGreaterThan(0.2);
    }
    expect(Array.from(buildTuftGeometry(18).getAttribute('position').array)).toEqual(
      Array.from(position.array),
    );
  });
});

function plantInfo(patch: Partial<RealPlantInfo> = {}): RealPlantInfo {
  return {
    name: 'canary_palm',
    species: 'palm',
    height: 10,
    radius: 4,
    crown: 7,
    lods: [0, 1, 2].map((lod) => ({ file: `canary_palm/lod${lod}.glb`, triangles: 10 })),
    atlas: { '1024': 'canary_palm/atlas_1024.png', '512': 'canary_palm/atlas_512.png' },
    alphaTest: 0,
    colour: [0.3, 0.4, 0.2],
    wind: { sway: 0.2, flutter: 0.1 },
    source: 'https://example.org',
    license: 'CC-BY-4.0',
    author: 'someone',
    ...patch,
  };
}

describe('real plant sets', () => {
  it('parses a manifest and drops broken or unsafe entries', () => {
    const good = plantInfo();
    const parsed = parseVegManifest({
      version: 1,
      plants: [
        good,
        { ...good, name: 'two_lods', lods: good.lods.slice(0, 2) },
        { ...good, name: 'escape', lods: good.lods.map((l) => ({ ...l, file: '../x.glb' })) },
        { ...good, name: 'no_atlas', atlas: {} },
        { ...good, name: 'flat', height: 0 },
        'nonsense',
      ],
    });
    expect(parsed.map((plant) => plant.name)).toEqual(['canary_palm']);
    expect(parsed[0].lods.length).toBe(REAL_LODS);
    expect(parseVegManifest(null)).toEqual([]);
    expect(parseVegManifest({ plants: 'x' })).toEqual([]);
    expect(parseVegManifest('<!doctype html>')).toEqual([]);
  });

  it('picks the atlas size by quality', () => {
    const atlas = { '1024': 'a/atlas_1024.png', '512': 'a/atlas_512.png' };
    expect(pickAtlas(atlas, 'low')).toBe('a/atlas_512.png');
    expect(pickAtlas(atlas, 'medium')).toBe('a/atlas_1024.png');
    expect(pickAtlas(atlas, 'high')).toBe('a/atlas_1024.png');
    expect(pickAtlas({ '2048': 'a/big.png' }, 'low')).toBe('a/big.png');
  });

  it('prepares wind, shading and unit normals for the foliage shader', () => {
    const source = new BufferGeometry();
    const points = [0.1, 0, 0, 0.1, 5, 0, 4, 8, 0, 0, 9, -3];
    const normals = [1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1, 0];
    source.setAttribute('position', new Float32BufferAttribute(points, 3));
    source.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    source.setAttribute('uv', new Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2));
    source.setIndex([0, 1, 2, 1, 2, 3]);
    const geometry = prepareFoliageGeometry(source, plantInfo());
    const wind = geometry.getAttribute('aWind');
    const normal = geometry.getAttribute('normal');
    const colour = geometry.getAttribute('color');
    expect(normal.array).toBeInstanceOf(Int16Array);
    expect(colour.array).toBeInstanceOf(Uint8Array);
    expect(geometry.index?.count).toBe(6);
    expect(wind.getX(0)).toBe(0);
    expect(wind.getY(0)).toBe(0);
    expect(wind.getY(1)).toBe(0);
    expect(wind.getX(1)).toBeGreaterThan(0);
    expect(wind.getY(2)).toBeCloseTo(0.1, 5);
    expect(wind.getX(2)).toBeLessThanOrEqual(0.2 * 1.3 ** 1.6);
    expect(normal.getX(0)).toBeCloseTo(1, 5);
    expect(normal.getY(2)).toBeGreaterThan(0);
    for (let i = 0; i < normal.count; i += 1) {
      const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
      expect(Math.abs(length - 1)).toBeLessThanOrEqual(Math.sqrt(3) / (2 * 32767));
      expect(colour.getX(i)).toBeGreaterThan(0.6);
      expect(colour.getX(i)).toBeLessThanOrEqual(1);
    }
    expect(geometry.getAttribute('uv').getX(2)).toBe(1);
    expect(geometry.boundingBox?.max.y).toBe(9);
  });

  it('swaps real sets in and lets variants share one pool', () => {
    const models = buildPlantModels();
    const lods = [new BufferGeometry(), new BufferGeometry(), new BufferGeometry()];
    const real: RealPlant[] = [{ info: plantInfo(), lods, map: {} as Texture }];
    const swap = swapRealModels(models, real, modelIndex);
    const tall = modelIndex('palm', 0);
    const second = modelIndex('palm', 1);
    const young = modelIndex('palm', 2);
    expect(swap.replaced).toBe(2);
    expect(models[tall].lods).toBe(lods);
    expect(models[tall].real).toBe(real[0]);
    expect(models[second].lods).toEqual([]);
    expect(swap.canonical[second]).toBe(tall);
    expect(swap.scale[second]).toBeLessThan(1);
    expect(models[second].height).toBeCloseTo(10 * swap.scale[second], 5);
    expect(swap.canonical[young]).toBe(young);
    expect(models[young].real).toBeUndefined();
    expect(models[young].lods.length).toBe(2);
    const banana = modelIndex('banana', 1);
    expect(swap.canonical[banana]).toBe(banana);
    expect(swapRealModels(buildPlantModels(), [], modelIndex).replaced).toBe(0);
  });
});

const VEG_DIR = join(REAL_WORLD_DIR, '..', 'assets', 'models', 'veg');
const hasVeg = existsSync(join(VEG_DIR, 'manifest.json'));

describe.skipIf(!hasVeg)('built plant sets on disk', () => {
  const infos = hasVeg
    ? parseVegManifest(JSON.parse(readFileSync(join(VEG_DIR, 'manifest.json'), 'utf8')))
    : [];

  it('lists palms, bananas and ferns with credits', () => {
    const names = infos.map((info) => info.name);
    for (const name of ['canary_palm', 'canary_palm_young', 'banana', 'fern_large']) {
      expect(names).toContain(name);
    }
    for (const info of infos) {
      expect(info.license, info.name).toMatch(/^CC/);
      expect(info.author.length, info.name).toBeGreaterThan(0);
      expect(info.source, info.name).toMatch(/^https:/);
      for (const file of Object.values(info.atlas)) {
        expect(existsSync(join(VEG_DIR, file)), file).toBe(true);
      }
    }
  });

  it('loads every detail level with the size the manifest states', async () => {
    for (const info of infos) {
      let previous = Infinity;
      for (const lod of info.lods) {
        const bytes = readFileSync(join(VEG_DIR, lod.file));
        const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        const geometry = await parsePlantGlb(data as ArrayBuffer, info);
        const count = triangles(geometry);
        expect(count, lod.file).toBeGreaterThan(20);
        expect(count, lod.file).toBeLessThanOrEqual(lod.triangles);
        expect(count, lod.file).toBeLessThan(previous);
        previous = count;
        const box = geometry.boundingBox;
        expect(box?.max.y ?? 0, lod.file).toBeGreaterThan(info.height * 0.8);
        expect(box?.max.y ?? 0, lod.file).toBeLessThan(info.height * 1.05);
        expect(box?.min.y ?? 0, lod.file).toBeGreaterThan(-0.8);
        expect(geometry.getAttribute('aWind').count).toBe(geometry.getAttribute('position').count);
      }
    }
  });

  it('keeps real sets inside the triangle targets', () => {
    const limits: Record<string, number[]> = {
      palm: [8500, 2900, 900],
      banana: [3200, 1100, 320],
      fern: [720, 260, 90],
    };
    for (const info of infos) {
      const limit = limits[info.species];
      expect(limit, info.name).toBeDefined();
      info.lods.forEach((lod, n) => expect(lod.triangles, lod.file).toBeLessThanOrEqual(limit[n]));
    }
  });
});

it('moves an overhanging crown to free ground and leaves a clear tree in place', () => {
  const grid = makeGrid(101, 101, 1, 1, () => 8);
  const data: Pick<WorldData, 'buildings' | 'locations' | 'roads'> = {
    roads: [],
    buildings: [{ id: 'wall', kind: 'house', height_m: 12, ring: [[0,-8],[8,-8],[8,8],[0,8]] }],
    locations: [],
  };
  const occupancy = buildOccupancy({ ...grid, ...data, roads: [], areas: [] });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0,0,0, 5,7,0], 3));
  const plants = {
    count: 2, x: Float32Array.of(-2,-22), y: Float32Array.of(8,8), z: Float32Array.of(0,0),
    model: new Uint16Array(2), scale: Float32Array.of(1,1), scaleY: Float32Array.of(1,1),
    rot: new Float32Array(2), tint: new Float32Array(6),
  };
  clearTreeCrowns(plants, [{ species: 'pine', variant: 0, height: 8, radius: 2, lods: [geometry] }],
    data, grid, occupancy);
  expect(plants.x[0]).toBeLessThan(-5);
  expect(plants.x[1]).toBe(-22);
  geometry.dispose();
});

it.each([
  ['w166623143', 3],
  ['w26737163', 2],
  ['w410367785', 2], // Passeio Público Marítimo behind the Lido.
] as const)('clears low branches on %s while keeping high shade', (roadId, branchHeight) => {
  const grid = makeGrid(101, 101, 1, 1, () => 8);
  const data: Pick<WorldData, 'buildings' | 'locations' | 'roads'> = {
    roads: [{ id: roadId, kind: 'secondary', width_m: 6, bridge: false, tunnel: false,
      points: [[0, -30], [0, 30]] }],
    buildings: [], locations: [],
  };
  const occupancy = buildOccupancy({ ...grid, ...data, areas: [] });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 4, branchHeight, 0], 3));
  const plants = {
    count: 2, x: Float32Array.of(5, 5), y: Float32Array.of(8, 8), z: Float32Array.of(-12, 12),
    model: new Uint16Array(2), scale: Float32Array.of(1, 1), scaleY: Float32Array.of(1, 2),
    rot: new Float32Array(2), tint: new Float32Array(6),
  };
  clearTreeCrowns(plants, [{ species: 'pine', variant: 0, height: 8, radius: 4, lods: [geometry] }],
    data, grid, occupancy);
  expect(Math.abs(plants.x[0])).toBeGreaterThan(7.4);
  expect([plants.x[1], plants.z[1]]).toEqual([5, 12]);
  geometry.dispose();
});
