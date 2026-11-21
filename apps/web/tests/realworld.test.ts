/**
 * Contract check of the baked real world (apps/web/public/world). The world is generated
 * and not committed, so the whole suite is skipped when it is missing.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { createFootprintIndex } from '../src/world/footprints';
import type { Vec2, WorldData } from '../src/world/format';
import { Landcover } from '../src/world/format';
import { gridFromWorld, heightAt, isWalkable, type HeightGrid } from '../src/world/heightfield';
import { loadWorld } from '../src/world/load';
import { ringAreaFromAbove } from '../src/world/mesh/buildings';
import { resampleLine } from '../src/world/mesh/roads';
import { lonLatToLocal } from '../src/world/projection';
import { nearestWalkable, resolveArrival } from '../src/player/shore';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const BASE = 'real:/';
const CONTRACT_BBOX = { west: -16.94, south: 32.63, east: -16.89, north: 32.684 };
const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));
/** Farthest a place or its arrival point may lie from walkable land, metres. */
const SHORE_REACH_M = 70;

function isClosed(ring: readonly Vec2[]): boolean {
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first[0] === last[0] && first[1] === last[1];
}

describe.skipIf(!hasWorld)('baked real world', () => {
  let world: WorldData;
  let grid: HeightGrid;

  beforeAll(async () => {
    world = await loadWorld(BASE, dirFetch(REAL_WORLD_DIR, BASE));
    grid = gridFromWorld(world);
  });

  it('covers the contract bbox at about 8 m per cell', () => {
    expect(world.meta.bbox).toEqual(CONTRACT_BBOX);
    expect(world.meta.origin.lon).toBeCloseTo((CONTRACT_BBOX.west + CONTRACT_BBOX.east) / 2, 9);
    expect(world.meta.origin.lat).toBeCloseTo((CONTRACT_BBOX.south + CONTRACT_BBOX.north) / 2, 9);
    expect(world.meta.grid.cell_x_m).toBeGreaterThan(7);
    expect(world.meta.grid.cell_x_m).toBeLessThan(9);
    expect(world.meta.grid.cell_z_m).toBeGreaterThan(7);
    expect(world.meta.grid.cell_z_m).toBeLessThan(9);
    const [xEast, zNorth] = lonLatToLocal(
      world.meta.origin,
      CONTRACT_BBOX.east,
      CONTRACT_BBOX.north,
    );
    expect(xEast * 2).toBeCloseTo(world.meta.size_m.x, 2);
    expect(-zNorth * 2).toBeCloseTo(world.meta.size_m.z, 2);
  });

  it('keeps sea below 0 and land at 0.5 m or higher, with no unknown class ids', () => {
    let wrongSea = 0;
    let wrongLand = 0;
    let unknownClass = 0;
    world.heights.forEach((h, i) => {
      const cls = world.landcover[i];
      if (cls > Landcover.Scrub) unknownClass += 1;
      if (cls === Landcover.Sea && !(h < 0)) wrongSea += 1;
      if (cls !== Landcover.Sea && h < 0.5 - 1e-4) wrongLand += 1;
    });
    expect({ wrongSea, wrongLand, unknownClass }).toEqual({
      wrongSea: 0,
      wrongLand: 0,
      unknownClass: 0,
    });
  });

  it('has building rings counter-clockwise from above, open, with clockwise holes', () => {
    let clockwise = 0;
    let closed = 0;
    let holesWrong = 0;
    for (const building of world.buildings) {
      if (ringAreaFromAbove(building.ring) <= 0) clockwise += 1;
      if (isClosed(building.ring)) closed += 1;
      for (const hole of building.holes ?? []) {
        if (ringAreaFromAbove(hole) >= 0 || isClosed(hole)) holesWrong += 1;
      }
    }
    expect(world.buildings.length).toBeGreaterThan(1000);
    expect({ clockwise, closed, holesWrong }).toEqual({ clockwise: 0, closed: 0, holesWrong: 0 });
  });

  it('keeps road, tree and poi coordinates inside the world extent', () => {
    const halfX = world.meta.size_m.x / 2 + 0.5;
    const halfZ = world.meta.size_m.z / 2 + 0.5;
    const inside = ([x, z]: Vec2): boolean => Math.abs(x) <= halfX && Math.abs(z) <= halfZ;
    expect(world.roads.length).toBeGreaterThan(100);
    expect(world.roads.filter((road) => !road.points.every(inside))).toHaveLength(0);
    expect(world.features.trees.filter((tree) => !inside(tree))).toHaveLength(0);
    expect(world.features.pois.filter((poi) => !inside([poi.x, poi.z]))).toHaveLength(0);
  });

  it('lists locations at their projected position, on land or at the shore', () => {
    expect(world.locations.length).toBeGreaterThan(0);
    for (const location of world.locations) {
      const [x, z] = lonLatToLocal(world.meta.origin, location.lon, location.lat);
      expect(Math.abs(x - location.x)).toBeLessThan(0.05);
      expect(Math.abs(z - location.z)).toBeLessThan(0.05);
      expect(location.verified).toBe(false);
      if (isWalkable(grid, location.x, location.z)) {
        expect(heightAt(grid, location.x, location.z)).toBeGreaterThanOrEqual(0.5 - 1e-3);
        continue;
      }
      // An OSM-verified place may lie over water (the marina basin): land must be close.
      const shore = nearestWalkable(grid, location.x, location.z);
      expect(shore, location.name).not.toBeNull();
      if (!shore) continue;
      const toShore = Math.hypot(shore.x - location.x, shore.z - location.z);
      expect(toShore, location.name).toBeLessThan(SHORE_REACH_M);
    }
  });

  it('resolves spawn and every teleport target to free ground close to the location', () => {
    const footprints = createFootprintIndex(world.buildings);
    const clearance = CONFIG.player.radiusM * 2;
    const blocked = (x: number, z: number): boolean => footprints.blocks(x, z, clearance);
    const roadPoints = world.roads
      .filter((road) => !road.tunnel)
      .flatMap((road) => resampleLine(road.points, 2));
    for (const location of world.locations) {
      const x = location.x;
      const z = location.z + CONFIG.player.spawnOffsetM;
      const wasFree = isWalkable(grid, x, z) && !blocked(x, z);
      const target = resolveArrival(
        grid,
        world.roads,
        x,
        z,
        CONFIG.player.arrivalRoadRadiusM,
        blocked,
      );
      expect(target, location.name).not.toBeNull();
      if (!target) continue;
      expect(isWalkable(grid, target.x, target.z)).toBe(true);
      expect(footprints.contains(target.x, target.z)).toBe(false);
      expect(Math.hypot(target.x - location.x, target.z - location.z)).toBeLessThan(
        SHORE_REACH_M,
      );
      if (wasFree) continue;
      const toRoad = roadPoints.reduce(
        (best, [px, pz]) => Math.min(best, Math.hypot(px - target.x, pz - target.z)),
        Infinity,
      );
      expect(toRoad, `${location.name} arrives on a road`).toBeLessThan(0.01);
    }
  });
});
