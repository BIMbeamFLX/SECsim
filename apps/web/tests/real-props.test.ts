import {
  BoxGeometry,
  Frustum,
  type InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { createPierIndex, planPiers } from '../src/world/mesh/piers';
import { heightAt } from '../src/world/heightfield';
import type { BoatPlacement } from '../src/world/layers/harbour/boats';
import { buildFlagGeometry, drawFlagTexture, FLAG } from '../src/world/layers/harbour/flag';
import { BOAT_PROPS, BoatFleet, pickBoatLevel } from '../src/world/layers/harbour/fleet';
import {
  BERTH_SEARCHES,
  berthDiscs,
  findQuayBerth,
  PROCEDURAL_SHIP_SHAPE,
  shipFlagAnchor,
} from '../src/world/layers/harbour/ship';
import {
  fitTextureSize,
  parsePropIndex,
  parsePropManifest,
  PROP_NAMES,
  PROP_TEXTURE_LIMIT,
  type PropAsset,
  type PropName,
} from '../src/world/layers/props/library';
import {
  buildPropModels,
  hiddenGeometry,
  LAMP_HEAD,
  lampProxy,
  Prop,
  TABLE_TENNIS,
} from '../src/world/layers/props/models';
import { placeProps } from '../src/world/layers/props/placement';
import { lampHeadsOf, REAL_PROPS, selectItems } from '../src/world/layers/props/real';
import { buildOccupancy } from '../src/world/layers/vegetation/occupancy';
import { makeGrid } from './helpers';

const MANIFEST = {
  name: 'street_lamp_b',
  title: 'Street Lamp',
  author: 'bez_glaza',
  source: 'https://example.org/lamp',
  license: 'CC-BY-4.0',
  size_m: { x: 0.4, y: 6, z: 0.9 },
  bounds: { min: [-0.2, 0, -0.15], max: [0.2, 6, 0.73] },
  triangles: { lod0: 2500, lod1: 400 },
  materials: ['lambert2'],
  alpha_materials: [],
  vertex_colours: false,
  glow: true,
  light: [0, 4.84, 0.53],
  apex: [0, 6, 0],
  paint: null,
};

describe('prop manifests', () => {
  it('parses a manifest written by the build', () => {
    const manifest = parsePropManifest(MANIFEST);
    expect(manifest).not.toBeNull();
    expect(manifest?.sizeM.y).toBe(6);
    expect(manifest?.triangles).toEqual([2500, 400]);
    expect(manifest?.light).toEqual([0, 4.84, 0.53]);
    expect(manifest?.paintLuminance).toBeNull();
    expect(parsePropManifest({ ...MANIFEST, paint: { luminance: 0.6 } })?.paintLuminance).toBe(0.6);
  });

  it('rejects broken manifests instead of throwing', () => {
    expect(parsePropManifest(null)).toBeNull();
    expect(parsePropManifest('<!doctype html>')).toBeNull();
    expect(parsePropManifest({ ...MANIFEST, size_m: { x: 0, y: 6, z: 1 } })).toBeNull();
    expect(parsePropManifest({ ...MANIFEST, triangles: { lod0: 10 } })).toBeNull();
    expect(parsePropManifest({ ...MANIFEST, apex: [0, Number.NaN, 0] })).toBeNull();
    expect(parsePropManifest({ ...MANIFEST, light: 'up' })?.light).toBeNull();
  });

  it('keeps only known names of the index', () => {
    expect(parsePropIndex({ version: 1, props: ['ship', 'virus', 'chair', 3] })).toEqual([
      'ship',
      'chair',
    ]);
    expect(parsePropIndex(null)).toEqual([]);
    expect(parsePropIndex({ props: 'ship' })).toEqual([]);
    expect(parsePropIndex({ props: [...PROP_NAMES] })).toEqual([...PROP_NAMES]);
  });

  it('shrinks textures to the tier limit and keeps the aspect ratio', () => {
    expect(fitTextureSize(1024, 1024, 2048)).toEqual({ width: 1024, height: 1024 });
    expect(fitTextureSize(2048, 2304, 1024)).toEqual({ width: 910, height: 1024 });
    expect(fitTextureSize(4096, 16, 512)).toEqual({ width: 512, height: 2 });
    expect(PROP_TEXTURE_LIMIT.low).toBeLessThan(PROP_TEXTURE_LIMIT.medium);
    expect(PROP_TEXTURE_LIMIT.medium).toBeLessThan(PROP_TEXTURE_LIMIT.high);
  });
});

function boat(x: number, z: number): BoatPlacement {
  return {
    type: 'fishing',
    x,
    z,
    yaw: 0.3,
    scale: 1,
    hull: '#1f6fb5',
    accent: '#ffffff',
    swell: 0.5,
  };
}

describe('boat fleet', () => {
  const camera = new PerspectiveCamera(60, 1.6, 0.1, 5000);
  camera.position.set(0, 3, 0);
  camera.lookAt(0, 0, 100);
  camera.updateMatrixWorld(true);
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const material = new MeshStandardMaterial();
  const levels = [
    { geometry: new BoxGeometry(2, 1, 5), material, triangles: 12 },
    { geometry: new BoxGeometry(2, 1, 5), material, triangles: 2 },
  ] as const;
  const boats = [boat(0, 10), boat(2, 20), boat(-3, 28), boat(0, 200), boat(0, 9000), boat(0, -50)];
  const fleet = new BoatFleet(boats, [levels[0], levels[1]], 0, () => 0.5, {
    name: 'test',
    nearM: 30,
    farM: 1000,
    radiusM: 6,
    maxFine: 2,
  });

  it('picks a level by distance', () => {
    expect(pickBoatLevel(10 * 10, 30, 1000)).toBe(0);
    expect(pickBoatLevel(31 * 31, 30, 1000)).toBe(1);
    expect(pickBoatLevel(1000 * 1000, 30, 1000)).toBe(-1);
  });

  it('draws the nearest boats in detail, the rest simplified, none out of range or view', () => {
    const triangles = fleet.update(camera.position, frustum, new Vector3(0, 0, 0), 0);
    expect(fleet.instances).toEqual([2, 2]);
    expect(triangles).toBe(2 * 12 + 2 * 2);
    const fine = fleet.object.children[0];
    expect(fine.visible).toBe(true);
    expect(levels[0].geometry.getAttribute('aHull').count).toBe(boats.length);
    expect(levels[0].geometry.getAttribute('aMotion').itemSize).toBe(4);
  });

  it('keeps near boats behind the camera for their shadows', () => {
    fleet.update(camera.position, frustum, new Vector3(0, 0, 0), 60);
    expect(fleet.instances[0] + fleet.instances[1]).toBe(4);
    fleet.update(new Vector3(0, 3, -60), frustum, new Vector3(0, 0, -50), 60);
    expect(fleet.instances[0]).toBeGreaterThanOrEqual(1);
  });

  it('uploads a boat slot again only when its occupant changes', () => {
    const fine = fleet.object.children[0] as InstancedMesh;
    const matrix = new Matrix4();
    fleet.update(camera.position, frustum, camera.position, 0);
    const first = fine.instanceMatrix.version;
    fleet.update(camera.position, frustum, camera.position, 0);
    expect(fine.instanceMatrix.version).toBe(first);
    fleet.update(new Vector3(0, 3, 26), frustum, camera.position, 0);
    expect(fine.count).toBe(2);
    expect(fine.instanceMatrix.version).toBe(first + 1);
    fine.getMatrixAt(0, matrix);
    expect(matrix.elements[14]).toBe(28);
  });

  it('maps every boat type to a prop set', () => {
    for (const name of Object.values(BOAT_PROPS)) expect(PROP_NAMES).toContain(name);
  });
});

describe('ship berth', () => {
  const grid = makeGrid(121, 121, 5, 5, (_x, z) => (z < -100 ? 3 : -8));
  const plans = planPiers(
    [
      {
        kind: 'pier',
        line: [
          [0, -110],
          [0, 120],
        ],
        width_m: 14,
      },
    ],
    grid,
  );
  const piers = createPierIndex(plans, (x, z) => heightAt(grid, x, z));
  const shape = PROCEDURAL_SHIP_SHAPE;

  it('lies alongside the quay, afloat and off the structure', () => {
    const search = { kinds: [plans[0].kind], gapM: 1.3, maxRadiusM: 400 };
    const berth = findQuayBerth(grid, piers, 30, 20, shape, search);
    expect(berth).not.toBeNull();
    if (!berth) return;
    expect(Math.abs(Math.sin(berth.yaw))).toBeLessThan(0.05);
    const side = Math.abs(berth.x) - 7;
    expect(side).toBeGreaterThan(shape.beamM / 2);
    expect(side).toBeLessThan(shape.beamM / 2 + 3);
    for (const disc of berthDiscs(berth, shape)) {
      expect(piers.contains(disc.x, disc.z)).toBe(false);
      expect(heightAt(grid, disc.x, disc.z)).toBeLessThan(-1);
    }
    expect(findQuayBerth(grid, piers, 30, 20, shape, search)).toEqual(berth);
  });

  it('returns null without a structure of the wanted kind or in reach', () => {
    const none = { kinds: [], gapM: 1.3, maxRadiusM: 400 };
    expect(findQuayBerth(grid, piers, 30, 20, shape, none)).toBeNull();
    const short = { kinds: [plans[0].kind], gapM: 1.3, maxRadiusM: 5 };
    expect(findQuayBerth(grid, piers, 200, 20, shape, short)).toBeNull();
    expect(BERTH_SEARCHES.length).toBeGreaterThan(1);
  });
});

describe('flag', () => {
  it('is a grid hanging from the hoist with uv along the fly', () => {
    const geometry = buildFlagGeometry(4, 2, 10, 4);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    expect(position.count).toBe(11 * 5);
    expect((geometry.index?.count ?? 0) / 3).toBe(10 * 4 * 2);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.min.toArray()).toEqual([0, -2, 0]);
    expect(geometry.boundingBox?.max.toArray()).toEqual([4, 0, 0]);
    expect(uv.getX(0)).toBe(0);
    expect(uv.getY(0)).toBe(1);
    expect(uv.getX(10)).toBe(1);
    expect(FLAG.widthM).toBeGreaterThan(FLAG.heightM);
  });

  it('has no texture without a canvas and flies above the masts', () => {
    expect(drawFlagTexture()).toBeNull();
    expect(shipFlagAnchor()[1]).toBeGreaterThan(25);
  });
});

function fakeAsset(light: [number, number, number] | null): PropAsset {
  const manifest = parsePropManifest({ ...MANIFEST, light });
  if (!manifest) throw new Error('fixture manifest is invalid');
  return { manifest, lods: [[], []], dispose: () => undefined };
}

describe('real props', () => {
  it('covers each slot once with sane distances', () => {
    const slots = REAL_PROPS.map((real) => real.slot);
    expect(new Set(slots).size).toBe(slots.length);
    for (const real of REAL_PROPS) {
      expect(PROP_NAMES).toContain(real.prop);
      expect(real.farM).toBeGreaterThan(real.nearM);
    }
  });

  it('takes lamp heads from manifests and falls back to the procedural lamps', () => {
    expect(lampHeadsOf(new Map())).toEqual(LAMP_HEAD);
    const assets = new Map<PropName, PropAsset>([['street_lamp_b', fakeAsset([0, 4.84, 0.53])]]);
    const heads = lampHeadsOf(assets);
    expect(heads.modern).toEqual({ up: 4.84, out: 0.53 });
    expect(heads.historic).toEqual(LAMP_HEAD.historic);
  });

  it('builds far stand-ins and a hidden level', () => {
    const proxy = lampProxy(6, { up: 4.8, out: 0.5 });
    expect((proxy.index?.count ?? 0) / 3).toBeLessThanOrEqual(80);
    const glow = proxy.getAttribute('aWind');
    let lit = 0;
    for (let i = 0; i < glow.count; i += 1) if (glow.getY(i) > 0.5) lit += 1;
    expect(lit).toBeGreaterThan(3);
    proxy.computeBoundingBox();
    expect(proxy.boundingBox?.max.y).toBeCloseTo(6, 1);
    const hidden = hiddenGeometry();
    expect(hidden.index?.count).toBe(3);
    expect(Array.from(hidden.getAttribute('position').array).every((v) => v === 0)).toBe(true);
  });

  it('models the table tennis table to regulation size', () => {
    const table = buildPropModels()[Prop.TableTennis].lods[0];
    table.computeBoundingBox();
    const box = table.boundingBox;
    expect(box).not.toBeNull();
    if (!box) return;
    expect(box.max.x - box.min.x).toBeCloseTo(TABLE_TENNIS.lengthM, 2);
    expect(box.max.y).toBeCloseTo(TABLE_TENNIS.heightM + TABLE_TENNIS.netM, 2);
    expect(TABLE_TENNIS.widthM).toBe(1.525);
  });
});

describe('cafe seating and table tennis placement', () => {
  const grid = makeGrid(101, 101, 8, 8, () => 5);
  const occupancy = buildOccupancy({
    sizeX: grid.sizeX,
    sizeZ: grid.sizeZ,
    roads: [],
    buildings: [
      {
        id: 'coworking',
        kind: 'yes',
        height_m: 9,
        ring: [
          [-12, -12],
          [12, -12],
          [12, 12],
          [-12, 12],
        ],
      },
    ],
    areas: [],
  });
  const input = {
    grid,
    roads: [],
    pois: [{ name: 'Cafe', kind: 'cafe', x: 150, z: 150 }],
    areas: [
      {
        kind: 'outdoor_seating',
        ring: [
          [-210, -210],
          [-190, -210],
          [-190, -190],
          [-210, -190],
        ] as [number, number][],
      },
    ],
    locations: [
      { nr: 2, name: 'Coworking', purpose: '', lat: 0, lon: 0, x: 0, z: 0, verified: false },
    ],
    occupancy,
    residentialLamps: true,
    spacingScale: 1,
    seed: 11,
  };
  const placement = placeProps(input);

  it('puts the table tennis table on free ground outside the building', () => {
    const table = placement.tableTennis;
    expect(table).not.toBeNull();
    if (!table) return;
    expect(Math.max(Math.abs(table.x), Math.abs(table.z))).toBeGreaterThan(12 + 1.3);
    expect(Math.hypot(table.x, table.z)).toBeLessThan(45);
    expect(table.y).toBeCloseTo(5, 5);
    expect(placement.counts[Prop.TableTennis]).toBe(1);
    expect(placeProps(input).tableTennis).toEqual(table);
  });

  it('has no table tennis table without the coworking location', () => {
    const none = placeProps({ ...input, locations: [] });
    expect(none.tableTennis).toBeNull();
    expect(none.counts[Prop.TableTennis] ?? 0).toBe(0);
  });

  it('seats two to four chairs at every table, facing it, in one colour per cafe', () => {
    const { items } = placement;
    const tables: number[] = [];
    const chairs: number[] = [];
    for (let i = 0; i < items.count; i += 1) {
      if (items.model[i] >= Prop.ParasolCream && items.model[i] <= Prop.ParasolGreen) {
        tables.push(i);
      }
      if (items.model[i] === Prop.Chair) chairs.push(i);
    }
    expect(tables.length).toBeGreaterThan(3);
    expect(chairs.length).toBeGreaterThanOrEqual(tables.length * 2);
    expect(chairs.length).toBeLessThanOrEqual(tables.length * 4);
    for (const chair of chairs) {
      let nearest = Infinity;
      let owner = -1;
      for (const table of tables) {
        const d = Math.hypot(items.x[chair] - items.x[table], items.z[chair] - items.z[table]);
        if (d < nearest) {
          nearest = d;
          owner = table;
        }
      }
      expect(nearest).toBeGreaterThan(0.7);
      expect(nearest).toBeLessThan(1.2);
      const toTable = [items.x[owner] - items.x[chair], items.z[owner] - items.z[chair]];
      const facing = [Math.sin(items.rot[chair]), Math.cos(items.rot[chair])];
      const dot = (toTable[0] * facing[0] + toTable[1] * facing[1]) / nearest;
      expect(dot).toBeGreaterThan(0.9);
      expect(items.tint[chair * 3]).toBeGreaterThan(0);
    }
  });

  it('splits the items of one slot off for a real model', () => {
    const chairs = selectItems(placement.items, Prop.Chair);
    expect(chairs.count).toBe(placement.counts[Prop.Chair]);
    expect(Array.from(chairs.model).every((model) => model === 0)).toBe(true);
    expect(chairs.tint.length).toBe(chairs.count * 3);
    expect(selectItems(placement.items, 99).count).toBe(0);
  });
});
