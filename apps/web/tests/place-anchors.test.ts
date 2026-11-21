/**
 * Where places are marked and entered: markers and arrival points stand on open ground, never
 * in or on a building and never in the water, and loose armour on the rubble mounds lies only
 * where nobody walks. Pure cases on hand-built grids; the baked world when it is present.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import {
  distanceToRect,
  MARKER_TREE_M,
  markerGround,
  placeArrival,
} from '../src/player/shore';
import { createRng } from '../src/util/random';
import { createFootprintIndex, pointInRing, type FootprintIndex } from '../src/world/footprints';
import type { Building, Vec2, WorldData, WorldLocation } from '../src/world/format';
import { gridFromWorld, heightAt, isWalkable, type HeightGrid } from '../src/world/heightfield';
import { orientedBox } from '../src/world/layers/buildings/roof';
import {
  ARMOUR_CLEAR_M,
  armourSpotFree,
  planArmour,
  walkableStructures,
} from '../src/world/layers/harbour/armour';
import {
  arrivalSeed,
  MARKER_CLEARANCE_M,
  PLACE_ANCHORS,
  placeLook,
  placeMarker,
} from '../src/world/layers/landmarks/places';
import { applyLandmarkSites } from '../src/world/layers/landmarks/sites';
import { parseFeatureExtras } from '../src/world/layers/sea/extras';
import { loadWorld } from '../src/world/load';
import { type PierInput, type PierPlan, planPiers } from '../src/world/mesh/piers';
import { dirFetch, makeGrid, REAL_WORLD_DIR } from './helpers';

const BASE = 'real:/';
const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));
/** Farthest a marker may stand from the OSM point of its place, metres. */
const MARKER_REACH_M = 60;
/** Farthest an arrival point may lie from the marker, metres. */
const ARRIVAL_REACH_M = 15;
/** Armour keeps this far from every marker and arrival point, metres. */
const ARMOUR_TO_PLACE_M = 8;
/** Number of the marina place. */
const MARINA_NR = 4;

function location(nr: number, x: number, z: number): WorldLocation {
  return { nr, name: `place ${nr}`, purpose: '', lat: 0, lon: 0, x, z, verified: false };
}

function square(x0: number, z0: number, size: number): Vec2[] {
  return [
    [x0 + size, z0],
    [x0, z0],
    [x0, z0 + size],
    [x0 + size, z0 + size],
  ];
}

function building(id: string, ring: Vec2[]): Building {
  return { id, ring, height_m: 10, kind: 'yes' };
}

/** Level land north of z = 0, sea south of it. */
const coast = makeGrid(81, 81, 4, 4, (_x, z) => (z < 0 ? 3 : -4));

describe('place markers (pure)', () => {
  it('keeps an OSM point on open ground and moves one inside a building', () => {
    const house = building('house', square(-10, -40, 20));
    const ground = markerGround(coast, [house]);
    const outside = location(90, -60, -60);
    expect(placeMarker(outside, ground)).toEqual({ x: -60, z: -60 });
    const inside = location(91, 0, -30);
    const moved = placeMarker(inside, ground);
    expect(pointInRing(house.ring, moved.x, moved.z)).toBe(false);
    expect(distanceToRect(orientedBox(house.ring), moved.x, moved.z)).toBeGreaterThanOrEqual(
      MARKER_CLEARANCE_M,
    );
    expect(Math.hypot(moved.x - inside.x, moved.z - inside.z)).toBeLessThan(20);
  });

  it('moves a point in the water onto land and keeps mapped trees out of the ring', () => {
    const trees: Vec2[] = [[0, -2]];
    const ground = markerGround(coast, [], trees);
    const moved = placeMarker(location(92, 0, 12), ground);
    expect(isWalkable(coast, moved.x, moved.z)).toBe(true);
    expect(Math.hypot(moved.x - trees[0][0], moved.z - trees[0][1])).toBeGreaterThanOrEqual(
      MARKER_TREE_M,
    );
  });

  it('uses the hand-picked spots and views as offsets from the OSM point', () => {
    const ground = markerGround(coast, []);
    for (const [nr, anchor] of Object.entries(PLACE_ANCHORS)) {
      const place = location(Number(nr), 100, 200);
      const marker = placeMarker(place, ground);
      expect(marker).toEqual({ x: 100 + anchor.marker[0], z: 200 + anchor.marker[1] });
      const look = placeLook(place, marker);
      if (anchor.look) expect(look).toEqual({ x: 100 + anchor.look[0], z: 200 + anchor.look[1] });
      else expect(look).toEqual(marker);
      expect(anchor.note.length).toBeGreaterThan(10);
    }
  });

  it('arrives past a moved marker, away from the place, or south of one that stayed', () => {
    const place = location(93, 0, 0);
    expect(arrivalSeed(place, { x: 0, z: 0 }, 5)).toEqual({ x: 0, z: 5 });
    const seed = arrivalSeed(place, { x: -6, z: -8 }, 5);
    expect(seed.x).toBeCloseTo(-9, 6);
    expect(seed.z).toBeCloseTo(-12, 6);
  });
});

/** Breakwater from the land into the sea, a deck beside it, and the plans of both. */
function moleScene(): { grid: HeightGrid; plans: PierPlan[] } {
  const grid = makeGrid(81, 81, 4, 4, (_x, z) => (z < 0 ? 2.5 : -5));
  const piers: PierInput[] = [
    {
      kind: 'breakwater',
      ring: [
        [10, -20],
        [-10, -20],
        [-10, 80],
        [10, 80],
      ],
    },
    {
      kind: 'pier',
      ring: [
        [40, -4],
        [20, -4],
        [20, 30],
        [40, 30],
      ],
    },
  ];
  return { grid, plans: planPiers(piers, grid) };
}

describe('harbour armour (pure)', () => {
  it('lies only on rubble over water, never on land or a deck', () => {
    const { grid, plans } = moleScene();
    const groundAt = (x: number, z: number): number => heightAt(grid, x, z);
    const sets = planArmour(plans, grid, groundAt, { rocks: 400, tetrapods: 200 }, createRng(7));
    const structures = walkableStructures(plans, groundAt);
    const pieces = sets.flatMap((set) => set.pieces);
    expect(pieces.length).toBeGreaterThan(50);
    for (const piece of pieces) {
      expect(isWalkable(grid, piece.x, piece.z)).toBe(false);
      expect(structures.contains(piece.x, piece.z)).toBe(false);
      expect(armourSpotFree(grid, structures, piece.x, piece.z)).toBe(true);
    }
    // The landward part of the mole is walkable ground: nothing lies on it.
    const onLand = pieces.filter((piece) => piece.z < -ARMOUR_CLEAR_M);
    expect(onLand).toEqual([]);
  });

  it('rejects spots whose footprint reaches onto land', () => {
    const { grid, plans } = moleScene();
    const structures = walkableStructures(plans, (x, z) => heightAt(grid, x, z));
    expect(armourSpotFree(grid, structures, 0, -1.5)).toBe(false);
    expect(armourSpotFree(grid, structures, 0, 20)).toBe(true);
    expect(armourSpotFree(grid, structures, 30, 20)).toBe(false);
  });
});

describe.skipIf(!hasWorld)('places in the baked world', () => {
  let world: WorldData;
  let grid: HeightGrid;
  let footprints: FootprintIndex;

  beforeAll(async () => {
    world = await loadWorld(BASE, dirFetch(REAL_WORLD_DIR, BASE));
    applyLandmarkSites(world);
    grid = gridFromWorld(world);
    footprints = createFootprintIndex(world.buildings);
  });

  /** Marker and arrival of every place as the game computes them. */
  function places(): {
    place: WorldLocation;
    marker: { x: number; z: number };
    arrival: { x: number; z: number };
  }[] {
    const ground = markerGround(grid, world.buildings, world.features.trees);
    const blocked = (x: number, z: number): boolean =>
      footprints.blocks(x, z, CONFIG.player.radiusM * 2);
    return world.locations.map((place) => ({
      place,
      marker: placeMarker(place, ground),
      arrival: placeArrival(grid, world.roads, ground, place, blocked),
    }));
  }

  it('stands every marker on open land, clear of walls and mapped trees', () => {
    expect(world.locations.length).toBeGreaterThanOrEqual(8);
    for (const { place, marker } of places()) {
      const name = `${place.nr} ${place.name}`;
      expect(isWalkable(grid, marker.x, marker.z), `${name} marker on land`).toBe(true);
      expect(footprints.contains(marker.x, marker.z), `${name} marker in a building`).toBe(false);
      // The ring around the axis stays off every wall.
      const ring = CONFIG.markers.ringRadiusM + CONFIG.markers.ringWidthM / 2;
      expect(footprints.blocks(marker.x, marker.z, ring), `${name} ring on a wall`).toBe(false);
      const moved = Math.hypot(marker.x - place.x, marker.z - place.z);
      expect(moved, `${name} marker distance`).toBeLessThan(MARKER_REACH_M);
      if (moved > 0.5) {
        expect(footprints.blocks(marker.x, marker.z, MARKER_CLEARANCE_M), name).toBe(false);
        for (const [tx, tz] of world.features.trees) {
          expect(Math.hypot(tx - marker.x, tz - marker.z), `${name} tree`).toBeGreaterThan(ring);
        }
      }
    }
  });

  /** True if (x, z) or a point of a circle of radius r around it lies in inland water. */
  function inWater(x: number, z: number, r = 0): boolean {
    const steps = r > 0 ? 16 : 0;
    for (let i = 0; i <= steps; i += 1) {
      const angle = (i / 16) * Math.PI * 2;
      const px = i === steps ? x : x + Math.cos(angle) * r;
      const pz = i === steps ? z : z + Math.sin(angle) * r;
      if (world.features.water.some((water) => pointInRing(water.ring, px, pz))) return true;
    }
    return false;
  }

  it('keeps every marker ring and arrival out of pools and other inland water', () => {
    const ring = CONFIG.markers.ringRadiusM + CONFIG.markers.ringWidthM / 2;
    for (const { place, marker, arrival } of places()) {
      const name = `${place.nr} ${place.name}`;
      expect(inWater(marker.x, marker.z, ring), `${name} marker ring in water`).toBe(false);
      expect(inWater(arrival.x, arrival.z, CONFIG.player.radiusM), `${name} arrival`).toBe(false);
    }
  });

  it('puts every arrival point on free land next to its marker', () => {
    for (const { place, marker, arrival } of places()) {
      const name = `${place.nr} ${place.name}`;
      expect(isWalkable(grid, arrival.x, arrival.z), `${name} arrival on land`).toBe(true);
      expect(footprints.contains(arrival.x, arrival.z), `${name} arrival in a building`).toBe(
        false,
      );
      expect(footprints.blocks(arrival.x, arrival.z, CONFIG.player.radiusM * 2), name).toBe(false);
      const toMarker = Math.hypot(arrival.x - marker.x, arrival.z - marker.z);
      expect(toMarker, `${name} arrival to marker`).toBeLessThan(ARRIVAL_REACH_M);
    }
  });

  it('keeps loose armour off walkable ground and away from every place', () => {
    const extras = parseFeatureExtras(world.features);
    const piers: PierInput[] = world.features.piers.map((pier, i) => ({
      ...pier,
      kind: (pier as PierInput).kind ?? extras.pierKinds[i],
    }));
    const plans = planPiers(piers, grid);
    const groundAt = (x: number, z: number): number => heightAt(grid, x, z);
    const structures = walkableStructures(plans, groundAt);
    const sets = planArmour(plans, grid, groundAt, { rocks: 1800, tetrapods: 700 }, createRng(1));
    const pieces = sets.flatMap((set) => set.pieces);
    expect(pieces.length).toBeGreaterThan(100);
    const spots = places().flatMap(({ marker, arrival }) => [marker, arrival]);
    for (const piece of pieces) {
      expect(isWalkable(grid, piece.x, piece.z)).toBe(false);
      expect(structures.contains(piece.x, piece.z)).toBe(false);
      for (const spot of spots) {
        expect(Math.hypot(piece.x - spot.x, piece.z - spot.z)).toBeGreaterThan(ARMOUR_TO_PLACE_M);
      }
    }
  });

  it('arrives at the marina on the mole walkway, not in the basin', () => {
    const marina = places().find(({ place }) => place.nr === MARINA_NR);
    expect(marina).toBeDefined();
    if (!marina) return;
    const { place, arrival } = marina;
    expect(isWalkable(grid, place.x, place.z)).toBe(false);
    expect(isWalkable(grid, arrival.x, arrival.z)).toBe(true);
    expect(heightAt(grid, arrival.x, arrival.z)).toBeGreaterThan(grid.seaLevel);
  });
});
