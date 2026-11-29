/**
 * Distance level of detail, second part: far massing of buildings and the walls that face the
 * camera, the dithered cross-fade, straightened road ribbons, welded mid-range roads, the far
 * house and the road ring of the distant island, the view wedge of its clumps, the hand-over
 * of small plants, the figure threshold per tier, shadows from near levels only, and the
 * seams of the simplified terrain on the baked world.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Frustum, Matrix4, PerspectiveCamera, Sphere, Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG, type Quality } from '../src/config';
import { AVATAR } from '../src/player/avatar/settings';
import {
  currentDetailTier,
  distanceForPx,
  pixelsPerMetreAt1m,
  REFERENCE_VIEW,
  setDetailTier,
} from '../src/render/screenLod';
import { simplifierReady, simplifyToError } from '../src/render/simplify';
import {
  BUILD_SLICE_MS,
  defaultSliceMs,
  setBuildingLayers,
  SLICE_MS,
  yieldToBrowser,
} from '../src/render/slices';
import type { Building, Road, Vec2 } from '../src/world/format';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import {
  FAR_MASSING_BAND,
  FAR_MASSING_M,
  FAR_MASSING_MIN_PX,
  farMassingMinSizeM,
  isFarMassingShown,
} from '../src/world/layers/buildings';
import {
  applyBuildingTextures,
  createBuildingFadeMaterials,
  createBuildingMaterial,
  type BuildingTextures,
} from '../src/world/layers/buildings/material';
import {
  buildBuildingMesh,
  buildingSizeM,
  FAR_OUTLINE_TOLERANCE_M,
  planBuilding,
  type BuildingPlan,
} from '../src/world/layers/buildings/mesher';
import {
  facingSectors,
  ROOF_SEGMENT,
  sectorIndex,
  sectorRange,
  SEGMENT_ORDER,
  WALL_SECTORS,
} from '../src/world/layers/buildings/sectors';
import type { Zoning } from '../src/world/layers/buildings/style';
import {
  inWedge,
  WEDGE_MARGIN,
  WEDGE_NEAR_M,
  WEDGE_TURN,
  wedgeHolds,
} from '../src/world/layers/backdrop/clumps';
import {
  createHouseGeometry,
  createHouses,
  FAR_HOUSE_TRIANGLES,
  HOUSE,
  HOUSE_FAR_BAND,
  HOUSE_STRIDE,
  HOUSE_TRIANGLES,
  isFarHouseShown,
  splitHousesByCell,
  updateHouseLevels,
  type HouseLevels,
} from '../src/world/layers/backdrop/houses';
import { FAR_RIBBONS, MID_ERROR_M, midGeometry } from '../src/world/layers/roads';
import {
  BAY_TILE_CELLS,
  LOD_ERROR_PX,
  LOD_HYSTERESIS,
  LOD_TARGET_ERRORS_M,
  lodMaxDistances,
  LOD_COVER_PX,
  lodTolerancePx,
  seamSkirtDepth,
  SEAM_SKIRT_MAX_M,
  switchErrorM,
} from '../src/world/layers/terrain/lod';
import {
  HANDOVER_MIN_M,
  handoverM,
  VEGETATION_SETTINGS,
} from '../src/world/layers/vegetation/settings';
import { OCEAN_GRID, OCEAN_SECTORS, oceanSectorsInView } from '../src/world/layers/sea';
import { buildOceanGrid } from '../src/world/layers/sea/ocean';
import { loadWorld } from '../src/world/load';
import { ringIndex, ringRange } from '../src/world/mesh/geometry';
import { buildRoadArrays, keptCrossSections } from '../src/world/mesh/roads';
import {
  adaptiveTileLevels,
  buildTerrainTileArrays,
  terrainCare,
  terrainTileRects,
  type TileArrays,
  type TileLevel,
  type TileRect,
} from '../src/world/mesh/terrain';
import { createRandom, dirFetch, REAL_WORLD_DIR } from './helpers';

const TIERS: Quality[] = ['low', 'medium', 'high'];
const flat = (): number => 20;
const zoning: Zoning = {
  zones: {
    oldTown: [{ x: 4000, z: 0, radius: 380 }],
    centre: { x: 2000, z: 0, radius: 700 },
    harbour: { x: 0, z: 0, radius: 350 },
  },
  places: [],
  groundAt: flat,
  seaLevel: 0,
};

function plan(ring: Vec2[], id = 'h1', height = 6): BuildingPlan {
  const building: Building = { id, ring, height_m: height, kind: 'house' };
  const result = planBuilding(building, flat, 1.5, zoning, 1234);
  if (!result) throw new Error('no plan');
  return result;
}

function rectangle(x: number, z: number, w: number, d: number, angle = 0): Vec2[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const corners: Vec2[] = [[0, 0], [w, 0], [w, -d], [0, -d]];
  return corners.map(([px, pz]): Vec2 => [x + px * c - pz * s, z + px * s + pz * c]);
}

/** A small town of rectangles and one L-shaped house with a jog in a wall. */
function town(): BuildingPlan[] {
  const random = createRandom(7);
  const plans: BuildingPlan[] = [];
  for (let i = 0; i < 40; i += 1) {
    const x = (i % 8) * 30 + random() * 6;
    const z = Math.floor(i / 8) * 30 + random() * 6;
    plans.push(plan(rectangle(x, z, 8 + random() * 8, 7 + random() * 5, random() * 6), `r${i}`));
  }
  plans.push(
    plan(
      [[300, 0], [314, 0], [314, -6], [314.6, -6], [314.6, -12], [307, -12], [307, -18], [300, -18]],
      'jog',
    ),
  );
  return plans;
}

describe('far massing of buildings', () => {
  it('draws a rectangle with ten triangles instead of twelve to fourteen', () => {
    const pitched = town().filter(
      (p) => (p.roofKind === 'hip' || p.roofKind === 'gable') && p.outline.length === 4,
    );
    expect(pitched.length).toBeGreaterThan(5);
    for (const house of pitched) {
      expect(buildBuildingMesh([house], 3, flat).indices.length / 3).toBe(10);
      // A hip roof has four faces, six triangles; with a ridge too short, four.
      expect([12, 14]).toContain(buildBuildingMesh([house], 2, flat).indices.length / 3);
    }
  });

  it('straightens a jog below the tolerance and keeps real corners', () => {
    const plans = town();
    const jog = plans[plans.length - 1];
    const far = buildBuildingMesh([jog], 3, flat);
    const massing = buildBuildingMesh([jog], 2, flat);
    expect(far.indices.length).toBeLessThan(massing.indices.length);
    // The 0.6 m jog is gone (below the tolerance), the L stays: 6 walls and 4 roof triangles.
    expect(0.6).toBeLessThan(FAR_OUTLINE_TOLERANCE_M);
    expect(far.indices.length / 3).toBe(6 * 2 + 4);
  });

  it('keeps footprint and height: the far walls stand on the massing outline', () => {
    const house = plan(rectangle(5, 5, 12, 8, 0.4));
    const far = buildBuildingMesh([house], 3, flat);
    const massing = buildBuildingMesh([house], 2, flat);
    const box = (positions: Float32Array): number[] => {
      const out = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = 0; i < positions.length; i += 3) {
        for (let k = 0; k < 3; k += 1) {
          out[k] = Math.min(out[k], positions[i + k]);
          out[k + 3] = Math.max(out[k + 3], positions[i + k]);
        }
      }
      return out;
    };
    const a = box(far.positions);
    const b = box(massing.positions);
    // Ground plan within the eaves overhang, base equal, top between the eaves and the ridge.
    for (const k of [0, 2, 3, 5]) expect(Math.abs(a[k] - b[k])).toBeLessThan(0.8);
    expect(a[1]).toBeCloseTo(b[1], 5);
    expect(a[4]).toBeGreaterThanOrEqual(house.footprint.roofY);
    expect(a[4]).toBeLessThanOrEqual(b[4] + 1e-6);
  });

  it('lights the one roof plane like a slope of the roof it replaces', () => {
    const house = plan(rectangle(0, 0, 12, 8));
    const far = buildBuildingMesh([house], 3, flat);
    const count = far.positions.length / 3;
    // The last four vertices are the roof plane (no towers on a house).
    const ny = far.normals[(count - 1) * 3 + 1] / 127;
    if (house.roofKind === 'flat') expect(ny).toBeCloseTo(1, 1);
    else {
      expect(ny).toBeGreaterThan(0.5);
      expect(ny).toBeLessThan(0.999);
    }
  });

  it('leaves out only buildings of a few pixels and switches with a band', () => {
    const minSize = farMassingMinSizeM();
    // FAR_MASSING_MIN_PX pixels at the hand-over in the reference view.
    expect(distanceForPx(minSize, FAR_MASSING_MIN_PX, 1080, 50)).toBeCloseTo(FAR_MASSING_M, 3);
    expect(minSize).toBeLessThan(4);
    expect(buildingSizeM(plan(rectangle(0, 0, 12, 8)))).toBeGreaterThan(minSize);
    expect(isFarMassingShown(FAR_MASSING_M * 1.01, FAR_MASSING_M, false)).toBe(false);
    expect(isFarMassingShown(FAR_MASSING_M * (1 + FAR_MASSING_BAND) + 1, FAR_MASSING_M, false))
      .toBe(true);
    expect(isFarMassingShown(FAR_MASSING_M * 0.99, FAR_MASSING_M, true)).toBe(true);
    expect(isFarMassingShown(FAR_MASSING_M * (1 - FAR_MASSING_BAND) - 1, FAR_MASSING_M, true))
      .toBe(false);
  });
});

describe('walls that face the camera', () => {
  const plans = town();
  const arrays = buildBuildingMesh(plans, 2, flat);
  const index = sectorIndex(arrays.positions, arrays.indices);
  const rect = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (let i = 0; i < arrays.positions.length; i += 3) {
    rect.minX = Math.min(rect.minX, arrays.positions[i]);
    rect.maxX = Math.max(rect.maxX, arrays.positions[i]);
    rect.minZ = Math.min(rect.minZ, arrays.positions[i + 2]);
    rect.maxZ = Math.max(rect.maxZ, arrays.positions[i + 2]);
  }
  const key = (a: number, b: number, c: number): string => [a, b, c].sort((x, y) => x - y).join(',');

  it('keeps every triangle: the first nine segments are the whole mesh once', () => {
    const all = new Set<string>();
    for (let i = 0; i < arrays.indices.length; i += 3) {
      all.add(key(arrays.indices[i], arrays.indices[i + 1], arrays.indices[i + 2]));
    }
    const once = new Set<string>();
    const end = index.offsets[WALL_SECTORS + 1];
    for (let i = 0; i < end; i += 3) {
      once.add(key(index.indices[i], index.indices[i + 1], index.indices[i + 2]));
    }
    expect(end).toBe(arrays.indices.length);
    expect(once).toEqual(all);
    expect(SEGMENT_ORDER.filter((segment) => segment === ROOF_SEGMENT)).toHaveLength(3);
  });

  it('draws every front-facing triangle from any camera position, in one range', () => {
    const random = createRandom(11);
    const p = arrays.positions;
    let saved = 0;
    for (let n = 0; n < 60; n += 1) {
      const angle = random() * Math.PI * 2;
      const distance = 400 + random() * 4000;
      const eye = new Vector3(
        (rect.minX + rect.maxX) / 2 + Math.cos(angle) * distance,
        30 + random() * 600,
        (rect.minZ + rect.maxZ) / 2 + Math.sin(angle) * distance,
      );
      const range = sectorRange(index, facingSectors(rect, eye.x, eye.z));
      const drawn = new Set<string>();
      for (let i = range.start; i < range.start + range.count; i += 3) {
        drawn.add(key(index.indices[i], index.indices[i + 1], index.indices[i + 2]));
      }
      for (let i = 0; i < arrays.indices.length; i += 3) {
        const [a, b, c] = [arrays.indices[i] * 3, arrays.indices[i + 1] * 3, arrays.indices[i + 2] * 3];
        const ux = p[b] - p[a];
        const uy = p[b + 1] - p[a + 1];
        const uz = p[b + 2] - p[a + 2];
        const vx = p[c] - p[a];
        const vy = p[c + 1] - p[a + 1];
        const vz = p[c + 2] - p[a + 2];
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const front = nx * (eye.x - p[a]) + ny * (eye.y - p[a + 1]) + nz * (eye.z - p[a + 2]) > 0;
        if (!front) continue;
        expect(drawn.has(key(arrays.indices[i], arrays.indices[i + 1], arrays.indices[i + 2])))
          .toBe(true);
      }
      saved += 1 - range.count / arrays.indices.length;
    }
    // On average a fifth of the mesh or more is left out.
    expect(saved / 60).toBeGreaterThan(0.2);
  });

  it('draws everything for a camera above the block', () => {
    const mask = facingSectors(rect, (rect.minX + rect.maxX) / 2, (rect.minZ + rect.maxZ) / 2);
    expect(mask).toBe((1 << WALL_SECTORS) - 1);
    expect(sectorRange(index, mask).count).toBe(arrays.indices.length);
  });
});

describe('cross-fade of the massing levels', () => {
  it('gives the two levels complementary sides of one dither, on one program', () => {
    const set = { map: null, normalMap: null, roughnessMap: null, repeatMeters: 2 };
    const sets = { wall: set, stone: set, roof: set, roofB: set } as unknown as BuildingTextures;
    const { material, uniforms } = createBuildingMaterial(sets);
    const fade = createBuildingFadeMaterials(material);
    expect(uniforms.uFade.value.y).toBe(0);
    fade.set(0.3);
    const sides: number[] = [];
    for (const side of [fade.appear, fade.leave]) {
      const shader = { uniforms: {} as Record<string, { value: { x: number; y: number } }>,
        vertexShader: '', fragmentShader: '' };
      try {
        side.onBeforeCompile(shader as never, null as never);
      } catch {
        // The chunks of a real shader are missing here; the uniforms are merged before.
      }
      expect(shader.uniforms.uFade.value.x).toBeCloseTo(0.3, 6);
      sides.push(shader.uniforms.uFade.value.y);
      expect(shader.uniforms.uLit).toBe(uniforms.uLit);
    }
    expect(sides).toEqual([1, -1]);
    expect(fade.appear.customProgramCacheKey()).toBe(material.customProgramCacheKey());
    expect(fade.leave.customProgramCacheKey()).toBe(material.customProgramCacheKey());
    material.dispose();
    fade.appear.dispose();
    fade.leave.dispose();
  });

  it('compiles both sides with the defines and normal map of the base on every tier', () => {
    const normalMap = new Texture();
    const set = { map: null, normalMap, roughnessMap: null, repeatMeters: 2 };
    const sets = { wall: set, stone: set, roof: set, roofB: set } as unknown as BuildingTextures;
    for (const lite of [false, true]) {
      const { material, uniforms } = createBuildingMaterial(sets, lite);
      const fade = createBuildingFadeMaterials(material);
      // A texture refresh (buildings layer update) must keep the pairing as well.
      for (const side of [material, fade.appear, fade.leave]) {
        applyBuildingTextures(side, uniforms, sets);
      }
      for (const side of [fade.appear, fade.leave]) {
        expect(side.defines).toEqual(material.defines);
        expect(side.defines).not.toBe(material.defines);
        expect(side.normalMap).toBe(material.normalMap);
        // The shader reads normalMap unless SEC_FACADE_LITE is set; three declares it only
        // with a normal map on the material.
        expect('SEC_FACADE_LITE' in (side.defines ?? {})).toBe(side.normalMap === null);
      }
      expect('SEC_FACADE_LITE' in (material.defines ?? {})).toBe(lite);
      material.dispose();
      fade.appear.dispose();
      fade.leave.dispose();
    }
  });
});

describe('straightened far ribbons', () => {
  const road = (points: Vec2[]): Road => ({ id: 'r', kind: 'residential', points, width_m: 6 } as Road);
  const options = { ...FAR_RIBBONS.medium };
  const plain = { ...options, straighten: undefined };

  it('turns a straight, evenly graded road into a few long quads', () => {
    const ramp = (x: number): number => 10 + x * 0.05;
    const straight = road([[0, 0], [600, 0]]);
    const dense = buildRoadArrays([straight], ramp, plain);
    const sparse = buildRoadArrays([straight], ramp, options);
    expect(dense.indices.length / 3).toBe(120);
    expect(sparse.indices.length / 3).toBeLessThanOrEqual(12);
    expect(sparse.positions[0]).toBeCloseTo(dense.positions[0], 6);
  });

  it('keeps bends and never sinks under the ground it was sampled on', () => {
    const ground = (x: number, z: number): number => 10 + 6 * Math.sin(x / 40) + z * 0.02;
    const bend: Vec2[] = [];
    for (let i = 0; i <= 40; i += 1) bend.push([i * 15, 60 * Math.sin(i / 6)]);
    const line = road(bend);
    const dense = buildRoadArrays([line], ground, plain);
    const sparse = buildRoadArrays([line], ground, options);
    expect(sparse.indices.length).toBeLessThan(dense.indices.length);
    const tolerance = options.straighten;
    expect(tolerance).toBeDefined();
    if (!tolerance) return;
    expect(tolerance.underM).toBeLessThan(options.liftM);
    // Every sampled cross-section lies at most underM above the simplified ribbon: the lift
    // of the dense ribbon over the ground is larger, so the sparse one stays above it.
    const rowsOf = (arrays: { positions: Float32Array }): number[][] => {
      const rows: number[][] = [];
      for (let i = 0; i < arrays.positions.length; i += 6) {
        rows.push([...arrays.positions.subarray(i, i + 6)]);
      }
      return rows;
    };
    const kept = rowsOf(sparse);
    let cursor = 0;
    for (const row of rowsOf(dense)) {
      while (
        cursor + 1 < kept.length - 1 &&
        Math.hypot(kept[cursor + 1][0] - row[0], kept[cursor + 1][2] - row[2]) < 1e-4
      ) {
        cursor += 1;
      }
      const a = kept[cursor];
      const b = kept[Math.min(cursor + 1, kept.length - 1)];
      const length = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      const t = Math.min(
        Math.max(((row[0] - a[0]) * (b[0] - a[0]) + (row[2] - a[2]) * (b[2] - a[2])) / length ** 2, 0),
        1,
      );
      const chord = a[1] + t * (b[1] - a[1]);
      expect(row[1] - chord).toBeLessThanOrEqual(tolerance.underM + 0.02);
    }
  });

  it('keeps a hump that a chord would cut through', () => {
    const line: Vec2[] = Array.from({ length: 11 }, (_, i): Vec2 => [i * 10, 0]);
    const rows: number[] = [];
    line.forEach(([x], i) => rows.push(x, i === 5 ? 2 : 0, -3, x, i === 5 ? 2 : 0, 3));
    const kept = keptCrossSections(line, rows, 2, { planM: 0.3, overM: 0.6, underM: 0.3, maxRun: 12 });
    expect(kept).toContain(5);
    expect(kept.length).toBeLessThan(11);
  });
});

describe('mid-range road surfaces', () => {
  it('keeps the first position in a weld cell and preserves signed road seams', async () => {
    await simplifierReady();
    const positions = new Float32Array([
      -2, 0, 0, 0, 0, 4, 3, 0, 0, -2.0008, 0, 0, -2.0012, 0, 0, -2, 0, 0,
    ]);
    const road = new Int16Array(24);
    road[5 * 4] = -1;
    const geometry = midGeometry(positions, new Int16Array(18), road,
      new Uint32Array([0, 1, 2, 3, 1, 2, 4, 1, 2, 5, 1, 2]), new Sphere());
    expect(Array.from(geometry.getAttribute('position').array)).toEqual([
      ...positions.slice(0, 9), ...positions.slice(12),
    ]);
    expect(geometry.getAttribute('aRoad').getX(4)).toBe(-1);
    geometry.dispose();
  });

  it('merges the pieces cut along the terrain where the surface is even', async () => {
    await simplifierReady();
    // A flat ribbon of 20 pieces, each a quad with its own four vertices, as the cutter makes.
    const positions: number[] = [];
    const road: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const base = positions.length / 3;
      positions.push(i, 5, 0, i + 1, 5, 0, i + 1, 5, 4, i, 5, 4);
      for (let k = 0; k < 4; k += 1) road.push(0, 0, 8, 0);
      indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    const geometry = midGeometry(
      new Float32Array(positions),
      new Int16Array(positions.length),
      new Int16Array(road),
      new Uint32Array(indices),
      new Sphere(),
    );
    expect(MID_ERROR_M).toBeLessThan(0.2);
    expect(geometry.getAttribute('position').count).toBe(42);
    expect((geometry.getIndex()?.count ?? 0) / 3).toBeLessThanOrEqual(8);
    // A second road with other road data on the same ground keeps its own vertices.
    const two = midGeometry(
      new Float32Array([...positions, ...positions]),
      new Int16Array(positions.length * 2),
      new Int16Array([...road, ...road.map((value, i) => (i % 4 === 2 ? 72 : value))]),
      new Uint32Array([...indices, ...indices.map((v) => v + positions.length / 3)]),
      new Sphere(),
    );
    expect(two.getAttribute('position').count).toBe(84);
  });
});

describe('houses of the distant island', () => {
  const houses = new Float32Array(6 * HOUSE_STRIDE);
  [[100, 100], [300, 200], [5000, 100], [5200, 300], [-9000, -200], [-9100, -100]].forEach(
    ([x, z], i) => {
      const o = i * HOUSE_STRIDE;
      houses[o + HOUSE.x] = x;
      houses[o + HOUSE.z] = z;
      houses[o + HOUSE.y] = 50;
      houses[o + HOUSE.width] = 10;
      houses[o + HOUSE.depth] = 8;
      houses[o + HOUSE.height] = 6;
    },
  );

  it('seats every distant roof face on the wall top and shares its peak', () => {
    expect(createHouseGeometry().getAttribute('position').count).toBe(HOUSE_TRIANGLES * 3);
    const far = createHouseGeometry(true);
    expect(far.getAttribute('position').count).toBe(FAR_HOUSE_TRIANGLES * 3);
    const position = far.getAttribute('position');
    const part = far.getAttribute('aPart');
    for (let i = 0; i < position.count; i += 3) {
      if (!part.getX(i)) continue;
      const corners = [i, i + 1, i + 2];
      expect(corners.filter(j => position.getY(j) === 1)).toHaveLength(2);
      const peak = corners.find(j => position.getY(j) > 1)!;
      expect([position.getX(peak), position.getZ(peak)]).toEqual([0, 0]);
    }
  });

  it('groups the houses by ground cell and loses none', () => {
    const cells = splitHousesByCell(houses);
    expect(cells).toHaveLength(3);
    expect(cells.reduce((sum, cell) => sum + cell.length, 0)).toBe(houses.length);
  });

  it('matches the far roof once both detailed ridge ends meet at its peak', () => {
    function triangles(far: boolean): string[] {
      const geometry = createHouseGeometry(far);
      const position = geometry.getAttribute('position');
      const result: string[] = [];
      for (let i = 0; i < position.count; i += 3) {
        const face = [i, i + 1, i + 2].map(j => {
          const y = position.getY(j);
          return [y > 1 ? 0 : position.getX(j), y, position.getZ(j)].join(',');
        });
        if (new Set(face).size === 3) result.push(face.sort().join('|'));
      }
      geometry.dispose();
      return result.sort();
    }
    expect(triangles(false)).toEqual(triangles(true));
  });

  it('gives far cells the far house and near cells the full one, with a band', () => {
    const meshes = createHouses(houses, { value: 0 });
    expect(meshes).toHaveLength(3);
    const eye = new Vector3(200, 60, 150);
    updateHouseLevels(meshes, eye, 1500);
    const drawn = meshes.map((mesh) => mesh.geometry.getAttribute('position').count / 3);
    expect(drawn.filter((count) => count === HOUSE_TRIANGLES)).toHaveLength(1);
    expect(drawn.filter((count) => count === FAR_HOUSE_TRIANGLES)).toHaveLength(2);
    for (const mesh of meshes) {
      const levels = mesh.userData.levels as HouseLevels;
      // Both levels read the same instance data.
      expect(levels.far.getAttribute('aRoof')).toBeDefined();
      expect(levels.far.getAttribute('aShape').count).toBe(levels.full.getAttribute('aShape').count);
    }
    expect(isFarHouseShown(1500 * (1 + HOUSE_FAR_BAND) - 1, 1500, false)).toBe(false);
    expect(isFarHouseShown(1500 * (1 - HOUSE_FAR_BAND) + 1, 1500, true)).toBe(true);
    for (const mesh of meshes) {
      const levels = mesh.userData.levels as HouseLevels;
      levels.full.dispose();
      levels.far.dispose();
      mesh.dispose();
    }
  });
});

describe('roads of the distant island by compass sector', () => {
  // One triangle per 10 degrees on a ring of 5 km.
  const positions: number[] = [];
  const indices: number[] = [];
  for (let k = 0; k < 36; k += 1) {
    const a = ((k * 10 + 5) * Math.PI) / 180;
    const x = Math.cos(a) * 5000;
    const z = Math.sin(a) * 5000;
    positions.push(x, 0, z, x + 20, 0, z, x, 0, z + 20);
    indices.push(k * 3, k * 3 + 1, k * 3 + 2);
  }
  const ring = ringIndex(new Float32Array(positions), new Uint32Array(indices), 12);

  it('stores every triangle twice, sector by sector', () => {
    expect(ring.indices.length).toBe(indices.length * 2);
    expect(ring.offsets).toHaveLength(25);
    expect(ring.offsets[12]).toBe(indices.length);
    expect(ring.boxes.every((box) => box !== null)).toBe(true);
  });

  it('draws the visible sectors in one range, also across north', () => {
    const visible = new Array<boolean>(12).fill(false);
    visible[11] = true;
    visible[0] = true;
    visible[1] = true;
    const range = ringRange(ring.offsets, visible);
    expect(range).not.toBeNull();
    if (!range) return;
    expect(range.count).toBe(27);
    const drawn = new Set<number>();
    for (let i = range.start; i < range.start + range.count; i += 3) {
      drawn.add(ring.indices[i] / 3);
    }
    expect([...drawn].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 33, 34, 35]);
    expect(ringRange(ring.offsets, new Array<boolean>(12).fill(false))).toBeNull();
    expect(ringRange(ring.offsets, new Array<boolean>(12).fill(true))?.count).toBe(indices.length);
  });
});

describe('ocean sectors in view', () => {
  it('draws every triangle of the disc a camera can see on the water plane', () => {
    const { positions, indices } = buildOceanGrid(OCEAN_GRID.low);
    const ring = ringIndex(positions, indices, OCEAN_SECTORS);
    const random = createRandom(5);
    let share = 0;
    for (let n = 0; n < 40; n += 1) {
      const camera = new PerspectiveCamera(40 + random() * 40, 1.2 + random(), 0.3, 40000);
      camera.position.set(0, 2 + random() * 400, 0);
      const yaw = random() * Math.PI * 2;
      const pitch = -0.6 + random() * 0.9;
      camera.lookAt(Math.cos(yaw) * 100, camera.position.y + Math.tan(pitch) * 100, Math.sin(yaw) * 100);
      camera.updateMatrixWorld();
      const dir = camera.getWorldDirection(new Vector3());
      const visible = oceanSectorsInView(
        dir.x,
        dir.y,
        dir.z,
        Math.tan((camera.fov * Math.PI) / 360),
        camera.aspect,
      );
      const range = ringRange(ring.offsets, visible);
      const drawn = new Set<number>();
      if (range) {
        for (let i = range.start; i < range.start + range.count; i += 3) {
          drawn.add(ring.indices[i] * 1e6 + ring.indices[i + 1]);
        }
      }
      const frustum = new Frustum().setFromProjectionMatrix(
        new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      const point = new Vector3();
      for (let i = 0; i < indices.length; i += 3) {
        let x = 0;
        let z = 0;
        for (let k = 0; k < 3; k += 1) {
          x += positions[indices[i + k] * 3] / 3;
          z += positions[indices[i + k] * 3 + 2] / 3;
        }
        if (!frustum.containsPoint(point.set(x, 0, z))) continue;
        expect(drawn.has(indices[i] * 1e6 + indices[i + 1])).toBe(true);
      }
      share += (range?.count ?? 0) / indices.length;
    }
    // Less than two thirds of the disc on average.
    expect(share / 40).toBeLessThan(0.67);
  });

  it('draws the whole disc when the camera looks steeply down', () => {
    expect(oceanSectorsInView(0.2, -0.98, 0, Math.tan(0.44), 1.3).every((v) => v)).toBe(true);
  });
});

describe('view wedge of the clumps', () => {
  it('holds every clump the turned camera can see until the wedge is laid out again', () => {
    const random = createRandom(3);
    for (let n = 0; n < 400; n += 1) {
      const yaw = random() * Math.PI * 2;
      const half = 0.3 + random() * 0.6;
      const filled = { dirX: Math.cos(yaw), dirZ: Math.sin(yaw), halfAngle: half };
      const turn = (random() * 2 - 1) * WEDGE_TURN * 1.5;
      const now = { dirX: Math.cos(yaw + turn), dirZ: Math.sin(yaw + turn), halfAngle: half };
      if (!wedgeHolds(filled, now)) {
        expect(Math.abs(turn)).toBeGreaterThan(WEDGE_TURN - 1e-9);
        continue;
      }
      // A clump on the edge of the picture, with a crown 10 m wide at 60 m beside it.
      const edge = yaw + turn + (random() < 0.5 ? -1 : 1) * (half + Math.atan(10 / 60));
      expect(inWedge(Math.cos(edge) * 60, Math.sin(edge) * 60, filled)).toBe(true);
    }
    expect(WEDGE_MARGIN - WEDGE_TURN).toBeGreaterThan(Math.atan(10 / 60));
  });

  it('leaves out what is behind the camera and keeps what stands around it', () => {
    const view = { dirX: 1, dirZ: 0, halfAngle: 0.6 };
    expect(inWedge(-100, 5, view)).toBe(false);
    expect(inWedge(100, 5, view)).toBe(true);
    expect(inWedge(-WEDGE_NEAR_M + 1, 0, view)).toBe(true);
    expect(inWedge(-100, 0, { ...view, halfAngle: Math.PI })).toBe(true);
  });
});

describe('hand-over of small plants to their billboards', () => {
  it('keeps the mesh of a tree as far as before and hands a shrub over earlier', () => {
    for (const tier of TIERS) {
      const { midM } = VEGETATION_SETTINGS[tier];
      expect(handoverM(12, midM)).toBe(Math.min(midM, 360));
      expect(handoverM(40, midM)).toBe(midM);
      expect(handoverM(1, midM)).toBe(Math.min(midM, HANDOVER_MIN_M));
      expect(handoverM(4, midM)).toBeLessThanOrEqual(handoverM(8, midM));
    }
    // A shrub of 4 m is still about 40 px tall in the reference view when it hands over.
    expect(distanceForPx(4, 38, 1080, 50)).toBeGreaterThan(handoverM(4, 270));
  });
});

describe('figure level by tier', () => {
  it('keeps the full figure within 50 m of the camera on high', () => {
    const { belowPx } = AVATAR.simple;
    const height = CONFIG.player.heightM;
    // Felix's canvas: 1299 px high, 50 degree lens.
    expect(distanceForPx(height, belowPx.high * 0.88, 1299, CONFIG.camera.fovDeg)).toBeGreaterThan(50);
    expect(distanceForPx(height, belowPx.medium, 1299, CONFIG.camera.fovDeg)).toBeLessThan(40);
    expect(belowPx.low).toBeGreaterThanOrEqual(belowPx.medium);
    expect(belowPx.medium).toBeGreaterThan(belowPx.high);
    const before = currentDetailTier();
    setDetailTier('high');
    expect(AVATAR.simple.belowPx[currentDetailTier()]).toBe(belowPx.high);
    setDetailTier(before);
  });
});

describe('shadows come from near levels only', () => {
  it('starts the simplified building level beyond the shadow range on every tier', () => {
    for (const tier of TIERS) {
      const settings = CONFIG.quality[tier];
      // ChunkGroup holds a level 6 % inside its distance; the level casts no shadow.
      expect(settings.lod.nearM * 0.94).toBeGreaterThan(settings.shadowRangeM);
    }
  });
});

const ready = existsSync(join(REAL_WORLD_DIR, 'meta.json'));
const BASE = 'real:/';

describe.skipIf(!ready)('seams of the simplified terrain on the baked world', () => {
  /** Height of a tile level along one of its edges at grid node `along` (0..cells). */
  function edgeProfile(
    grid: ReturnType<typeof gridFromWorld>,
    rect: TileRect,
    base: TileArrays,
    level: TileLevel,
    side: 'east' | 'west',
  ): Float64Array {
    const x = -grid.sizeX / 2 + (side === 'east' ? rect.col0 + rect.cols : rect.col0) * grid.cellX;
    const points: [number, number][] = [];
    const seen = new Set<number>();
    for (const vertex of level.surface) {
      if (seen.has(vertex)) continue;
      seen.add(vertex);
      if (Math.abs(base.positions[vertex * 3] - x) > 1e-3) continue;
      const row = (base.positions[vertex * 3 + 2] + grid.sizeZ / 2) / grid.cellZ - rect.row0;
      points.push([row, base.positions[vertex * 3 + 1]]);
    }
    points.sort((a, b) => a[0] - b[0]);
    const out = new Float64Array(rect.rows + 1);
    let k = 0;
    for (let row = 0; row <= rect.rows; row += 1) {
      while (k + 1 < points.length - 1 && points[k + 1][0] <= row) k += 1;
      const [r0, h0] = points[k];
      const [r1, h1] = points[Math.min(k + 1, points.length - 1)];
      out[row] = r1 > r0 ? h0 + ((row - r0) / (r1 - r0)) * (h1 - h0) : h0;
    }
    return out;
  }

  it('hangs every skirt deeper than the widest gap any pair of levels can open', async () => {
    const world = await loadWorld(BASE, dirFetch(REAL_WORLD_DIR, BASE));
    const grid = gridFromWorld(world);
    await simplifierReady();
    const stride = CONFIG.quality.medium.terrainStride;
    const rects = terrainTileRects(grid, BAY_TILE_CELLS);
    const byKey = new Map<string, number>();
    rects.forEach((rect, index) => byKey.set(`${rect.col0},${rect.row0}`, index));
    const planned = new Map<number, { base: TileArrays; levels: TileLevel[] }>();
    const tile = (index: number): { base: TileArrays; levels: TileLevel[] } => {
      let entry = planned.get(index);
      if (!entry) {
        const base = buildTerrainTileArrays(grid, rects[index], stride, 0);
        entry = {
          base,
          levels: adaptiveTileLevels(
            grid,
            rects[index],
            base,
            stride,
            LOD_TARGET_ERRORS_M,
            simplifyToError,
          ),
        };
        planned.set(index, entry);
      }
      return entry;
    };
    // Every seventh tile and its eastern neighbour: steep, flat and coastal ones alike.
    let worldErrorM = 0;
    let widest = 0;
    let pairs = 0;
    const seams: { gap: number; errors: [number, number] }[] = [];
    for (let index = 0; index < rects.length; index += 7) {
      const rect = rects[index];
      const east = byKey.get(`${rect.col0 + rect.cols},${rect.row0}`);
      if (east === undefined || rects[east].rows !== rect.rows) continue;
      const a = tile(index);
      const b = tile(east);
      for (const levelA of a.levels) {
        const profileA = edgeProfile(grid, rect, a.base, levelA, 'east');
        for (const levelB of b.levels) {
          const profileB = edgeProfile(grid, rects[east], b.base, levelB, 'west');
          let gap = 0;
          for (let row = 0; row <= rect.rows; row += 1) {
            gap = Math.max(gap, Math.abs(profileA[row] - profileB[row]));
          }
          worldErrorM = Math.max(worldErrorM, levelA.errorM, levelB.errorM);
          widest = Math.max(widest, gap);
          seams.push({ gap, errors: [levelA.errorM, levelB.errorM] });
          pairs += 1;
        }
      }
    }
    expect(pairs).toBeGreaterThan(200);
    for (const seam of seams) {
      // The gap is bounded by the two measured errors, and each skirt covers it alone.
      expect(seam.gap).toBeLessThanOrEqual(seam.errors[0] + seam.errors[1] + 1e-3);
      for (const error of seam.errors) {
        expect(seamSkirtDepth(error, worldErrorM)).toBeGreaterThan(seam.gap);
      }
    }
    // Neighbours do open gaps of metres (so the skirts matter), and no skirt is cut short.
    console.info(`terrain seams: ${pairs} pairs of levels, widest gap ${widest.toFixed(1)} m, ` +
      `largest level error ${worldErrorM.toFixed(1)} m`);
    expect(widest).toBeGreaterThan(0.5);
    expect(0.5 + 2 * worldErrorM).toBeLessThanOrEqual(SEAM_SKIRT_MAX_M);
  }, 180000);
});

describe.skipIf(!ready)('roads and buildings on the simplified terrain of the baked world', () => {
  /**
   * Roads and building bases stand on the true ground, the terrain levels within their error
   * of it. Where a level lies above the true ground it can cover a road; where it lies below,
   * a building shows its foundation. Both are measured in pixels at the nearest distance a
   * level is shown on medium (its switch distance less the hysteresis band, reference view).
   */
  it('covers no road and bares no foundation by more than LOD_COVER_PX, bar a few samples', async () => {
    const world = await loadWorld(BASE, dirFetch(REAL_WORLD_DIR, BASE));
    const grid = gridFromWorld(world);
    await simplifierReady();
    const stride = CONFIG.quality.medium.terrainStride;
    const rects = terrainTileRects(grid, BAY_TILE_CELLS);
    const tolerance = lodTolerancePx(LOD_ERROR_PX.medium);
    const ppm = pixelsPerMetreAt1m(REFERENCE_VIEW.heightPx, REFERENCE_VIEW.fovDeg);
    const x0 = -grid.sizeX / 2;
    const z0 = -grid.sizeZ / 2;
    const tileOf = (x: number, z: number): string =>
      `${Math.floor((x - x0) / grid.cellX / BAY_TILE_CELLS)},${Math.floor((z - z0) / grid.cellZ / BAY_TILE_CELLS)}`;
    // Road samples every 4 m and building corners, bucketed by tile.
    const samples = new Map<string, { x: number; z: number; road: boolean }[]>();
    const add = (x: number, z: number, road: boolean): void => {
      const key = tileOf(x, z);
      const list = samples.get(key) ?? [];
      list.push({ x, z, road });
      samples.set(key, list);
    };
    for (const road of world.roads) {
      if (road.bridge || road.tunnel) continue;
      for (let i = 1; i < road.points.length; i += 1) {
        const [ax, az] = road.points[i - 1];
        const [bx, bz] = road.points[i];
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
        for (let k = 0; k < steps; k += 1) add(ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps, true);
      }
    }
    for (const building of world.buildings) for (const [x, z] of building.ring) add(x, z, false);
    const foundationM = CONFIG.physics.foundationM;
    const care = terrainCare(
      grid,
      world.roads.filter((road) => !road.bridge && !road.tunnel).map((road) => road.points),
      world.buildings.map((building) => building.ring),
      foundationM,
    );
    /** Samples, those over 1 px and over LOD_COVER_PX, and the worst, for roads and bases. */
    const tally = (): { road: number[]; base: number[] } => ({ road: [0, 0, 0, 0], base: [0, 0, 0, 0] });
    const withCare = tally();
    const plainTally = tally();
    const cost: Record<number, [number, number]> = { 600: [0, 0], 1200: [0, 0], 2400: [0, 0] };
    let tilesSeen = 0;
    const measure = (
      list: { x: number; z: number; road: boolean }[],
      truth: number[],
      positions: Float32Array,
      levels: TileLevel[],
      distances: number[],
      into: { road: number[]; base: number[] },
    ): void => {
      const p = positions;
      for (let level = 1; level < levels.length; level += 1) {
        const nearestM = distances[level - 1] * (1 - LOD_HYSTERESIS);
        const surface = levels[level].surface;
        list.forEach(({ x, z, road }, i) => {
          for (let t = 0; t < surface.length; t += 3) {
            const a = surface[t] * 3;
            const b = surface[t + 1] * 3;
            const c = surface[t + 2] * 3;
            const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]);
            if (Math.abs(d) < 1e-9) continue;
            const u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d;
            const v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d;
            if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
            const y = u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1];
            const gapM = road ? y - truth[i] : truth[i] - foundationM - y;
            const px = (Math.max(0, gapM) * ppm) / nearestM;
            const row = road ? into.road : into.base;
            row[0] += 1;
            if (px > 1) row[1] += 1;
            if (px > LOD_COVER_PX) row[2] += 1;
            row[3] = Math.max(row[3], px);
            break;
          }
        });
      }
    };
    for (let index = 0; index < rects.length; index += 3) {
      const rect = rects[index];
      const list = samples.get(`${rect.col0 / BAY_TILE_CELLS},${rect.row0 / BAY_TILE_CELLS}`);
      if (!list) continue;
      tilesSeen += 1;
      const base = buildTerrainTileArrays(grid, rect, stride, 0);
      const truth = list.map(({ x, z }) => heightAt(grid, x, z));
      const levels = adaptiveTileLevels(
        grid,
        rect,
        base,
        stride,
        LOD_TARGET_ERRORS_M,
        simplifyToError,
        care,
      );
      const distances = lodMaxDistances(
        levels.map((level) => switchErrorM(level, LOD_ERROR_PX.medium)),
        tolerance,
      );
      // Without the care mask, as before: what it fixes and what it costs.
      const plain = adaptiveTileLevels(grid, rect, base, stride, LOD_TARGET_ERRORS_M, simplifyToError);
      const plainDistances = lodMaxDistances(plain.map((level) => level.errorM), tolerance);
      measure(list, truth, base.positions, levels, distances, withCare);
      measure(list, truth, base.positions, plain, plainDistances, plainTally);
      for (const at of [600, 1200, 2400]) {
        const pick = (d: number[]): number => d.findIndex((m) => at <= m);
        cost[at][0] += plain[pick(plainDistances)].surface.length / 3;
        cost[at][1] += levels[pick(distances)].surface.length / 3;
      }
    }
    const share = (row: number[], k: number): string => `${((100 * row[k]) / Math.max(1, row[0])).toFixed(2)} %`;
    const line = (name: string, t: { road: number[]; base: number[] }): string =>
      `${name}: roads ${share(t.road, 1)} over 1 px, ${share(t.road, 2)} over ${LOD_COVER_PX} px, ` +
      `worst ${t.road[3].toFixed(1)} px; foundations ${share(t.base, 1)} / ${share(t.base, 2)}, ` +
      `worst ${t.base[3].toFixed(1)} px`;
    console.info(
      `terrain over roads and under buildings, ${withCare.road[0]} road and ${withCare.base[0]} ` +
        `corner samples on ${tilesSeen} tiles
  ${line('plain', plainTally)}
  ${line('care', withCare)}` +
        `
  triangles of these tiles at ` +
        Object.entries(cost).map(([at, [a, b]]) => `${at} m ${a} -> ${b}`).join(', '),
    );
    expect(withCare.road[0]).toBeGreaterThan(5000);
    // Bounded at grid nodes; between nodes a long triangle may still reach a little further.
    expect(withCare.road[2] / withCare.road[0]).toBeLessThan(0.01);
    expect(withCare.base[2] / withCare.base[0]).toBeLessThan(0.002);
    // Without the mask twenty times as many samples were hidden beyond the bound.
    expect(withCare.road[2]).toBeLessThan(plainTally.road[2] / 10);
    expect(withCare.base[2]).toBeLessThan(plainTally.base[2] / 10);
  }, 300000);
});

describe('slices of the tile plan at load', () => {
  it('runs long slices while the layers are built and short ones while the world is drawn', () => {
    expect(defaultSliceMs()).toBe(SLICE_MS);
    setBuildingLayers(true);
    setBuildingLayers(true);
    expect(defaultSliceMs()).toBe(BUILD_SLICE_MS);
    setBuildingLayers(false);
    expect(defaultSliceMs()).toBe(BUILD_SLICE_MS);
    setBuildingLayers(false);
    setBuildingLayers(false);
    expect(defaultSliceMs()).toBe(SLICE_MS);
  });

  it('hands the thread back without the clamp of nested timeouts', async () => {
    const start = performance.now();
    for (let i = 0; i < 200; i += 1) await yieldToBrowser();
    // 200 nested timeouts take at least 4 ms each in a browser; message tasks take far less.
    expect(performance.now() - start).toBeLessThan(400);
  });
});
