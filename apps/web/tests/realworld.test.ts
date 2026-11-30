/**
 * Contract check of the baked real world (apps/web/public/world). The world is generated
 * and not committed, so the whole suite is skipped when it is missing.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildRoadGraph } from '../src/navigation/graph';
import { findRoute } from '../src/navigation/route';
import { applyLandmarkSites } from '../src/world/layers/landmarks/sites';
import { planRoads } from '../src/world/layers/roads/network';
import { CONFIG } from '../src/config';
import { createFootprintIndex } from '../src/world/footprints';
import type { Vec2, WorldData } from '../src/world/format';
import { Landcover } from '../src/world/format';
import { gridFromWorld, heightAt, isWalkable, type HeightGrid } from '../src/world/heightfield';
import promenadeWalls from '../src/world/promenade-walls.json';
import { loadWorld } from '../src/world/load';
import { ringAreaFromAbove } from '../src/world/mesh/buildings';
import { lonLatToLocal } from '../src/world/projection';
import { markerGround, nearestWalkable, placeArrival } from '../src/player/shore';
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

  it('keeps the beach walk level and its pier and stair entrances open', () => {
    for (const [x, z] of [[993, 1126], [1009, 1126], [1093, 1126], [1205, 1126.4]]) {
      expect(Math.abs(heightAt(grid, x, z - 1.5) - heightAt(grid, x, z + 1.5))).toBeLessThan(0.15);
    }
    for (const x of [1046.7, 1131.14, 1142.68, 1154.11]) {
      expect(promenadeWalls.some(([ax, , bx]) => Math.min(ax, bx) < x + 1.8 &&
        Math.max(ax, bx) > x - 1.8)).toBe(false);
    }
  });

  it('keeps both sides of the marina ramp at the same grade', () => {
    for (const [x, z, nx, nz] of [
      [320.75, 1188.61, 0.657, 0.754], [319.18, 1200.09, 0.997, 0.073],
      [323.07, 1215.10, 0.891, -0.455], [329.84, 1229.60, 0.917, -0.399],
    ]) {
      expect(Math.abs(heightAt(grid, x - nx * 3, z - nz * 3) -
        heightAt(grid, x + nx * 3, z + nz * 3))).toBeLessThan(0.2);
    }
  });

  it('follows the regional elevation survey from the avenue up Silvestre Ribeiro', () => {
    // Two-metre DTM samples at the waterfront and on the climbing side street (metres).
    for (const [x, z, level] of [[405.23, 1145.07, 4.46], [400.77, 1157.01, 4.58],
      [321.05, 1161.65, 6.46], [296.59, 1101.73, 10.14]]) {
      expect(Math.abs(heightAt(grid, x, z) - level)).toBeLessThan(.35);
    }
  });

  it('keeps the east harbour quay flat at its cap under the regional survey', () => {
    // The survey lifted nodes on the quay 0.2 to 0.7 m above the 2.2 m cap.
    for (const [x, z] of [[536, 1201], [536, 1209], [544, 1241], [544, 1249], [540, 1245]]) {
      expect(heightAt(grid, x, z), `quay at ${x}, ${z}`).toBeLessThan(2.2 + 0.02);
    }
  });

  it('follows the Arriaga survey and preserves both São Paulo bridge landings', () => {
    expect(Math.abs(heightAt(grid, 441.36, 1013.71) - 12.064)).toBeLessThan(.35);
    // The bare-earth survey contains the stream bed below the playable bridge.
    for (const [x, z, deck] of [[-285.53, 860.08, 61.16], [-295.03, 869.76, 60.37]]) {
      expect(Math.abs(heightAt(grid, x, z) - deck)).toBeLessThan(.1);
    }
  });

  it('keeps the waterfront lanes level through the uphill turn to the flat', () => {
    // Survey stations on the avenue and junction, with unit vectors across the carriageway.
    for (const [x, z, nx, nz] of [
      [562.5, 1125.2, 0.151, 0.989], [528.9, 1130.3, 0.151, 0.989],
      [369.2, 1166.9, 0.380, 0.925], [354.6, 1173.3, 0.402, 0.915],
      [331.9, 1171.1, -0.486, 0.874],
    ]) {
      const left = heightAt(grid, x - 3 * nx, z - 3 * nz);
      const right = heightAt(grid, x + 3 * nx, z + 3 * nz);
      expect(Math.abs(left - right)).toBeLessThan(0.2);
    }
  });

  it('routes the scooter into the cowork courtyard with clearance around Santa Clara', () => {
    const access = world.roads.find(road => road.id === 'cowork-courtyard')!;
    const entrance = world.roads.find(road => road.id === 'w432996640')!.points[0];
    expect(access.points[0]).toEqual(entrance);
    const [x, z] = access.points[access.points.length - 1];
    const route = findRoute(buildRoadGraph(world.roads), {
      from: { x: 3.3, z: 891.3 }, to: { x, z }, mode: 'ride',
    });
    expect(route?.points.some(p => Math.hypot(p.x - x, p.z - z) < 3)).toBe(true);
    const site = { buildings: [...world.buildings], locations: world.locations };
    applyLandmarkSites(site);
    const walls = createFootprintIndex(site.buildings);
    for (let i = 1; i < access.points.length; i++) {
      const [ax, az] = access.points[i - 1], [bx, bz] = access.points[i];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az));
      for (let k = 0; k <= steps; k++) {
        expect(walls.blocks(ax + (bx - ax) * k / steps, az + (bz - az) * k / steps,
          access.width_m / 2 + 0.25)).toBe(false);
      }
    }
  });

  it('keeps the Via 25 de Abril bore underground below Rua das Cruzes', () => {
    const tunnel = world.roads.find(road => road.id === 'w110400116')!;
    const [plan] = planRoads([tunnel], (x, z) => heightAt(grid, x, z));
    expect(plan.mode).toBe('tunnel');
    expect([...plan.hidden].every(Boolean)).toBe(true);
    expect(plan.portals.map(portal => portal.at)).toEqual([0, plan.length]);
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
    const ground = markerGround(grid, world.buildings, world.features.trees);
    for (const location of world.locations) {
      // The arrival of teleport(n): next to the place marker (see tests/place-anchors.test.ts).
      const target = placeArrival(grid, world.roads, ground, location, blocked);
      expect(isWalkable(grid, target.x, target.z), location.name).toBe(true);
      expect(footprints.contains(target.x, target.z), location.name).toBe(false);
      expect(blocked(target.x, target.z), location.name).toBe(false);
      expect(Math.hypot(target.x - location.x, target.z - location.z)).toBeLessThan(
        SHORE_REACH_M,
      );
    }
  });
});
