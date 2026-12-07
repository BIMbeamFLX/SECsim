import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { availableEntrance, locateInteriorDoors } from '../src/interiors/doors';
import { INTERIORS } from '../src/interiors/rooms';
import { nearestWallSpot } from '../src/objectives/logic';
import { createFootprintIndex } from '../src/world/footprints';
import { gridFromWorld, isWalkable } from '../src/world/heightfield';
import { applyLandmarkSites } from '../src/world/layers/landmarks/sites';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

describe('physical room doors', () => {
  it('offers completed chapters and the current one through the flat doorway', () => {
    const wall = {x: 10, z: 20, yaw: 0, distance: 0};
    const list = locateInteriorDoors([], wall, () => true);
    expect(availableEntrance(list, list[0].at, 0)?.ids).toEqual(['old-town-flat', 'friday-bedroom']);
    expect(availableEntrance(list, list[0].at, 2)?.ids).toEqual(['old-town-flat', 'friday-bedroom', 'bare-flat']);
    expect(availableEntrance(list, {x: 0, z: 0}, 6)).toBeNull();
    expect(locateInteriorDoors([], wall, () => false)).toEqual([]);
  });

  it.skipIf(!existsSync(join(REAL_WORLD_DIR, 'meta.json')))('reaches every room from an open Funchal facade', async () => {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    applyLandmarkSites(world);
    const grid = gridFromWorld(world), index = createFootprintIndex(world.buildings);
    const flat = world.locations.find(l => l.nr === 3)!;
    const wall = nearestWallSpot(world.buildings.map(b => b.ring), flat.x, flat.z + 5, 20);
    const clear = (x: number, z: number) => isWalkable(grid, x, z) &&
      !index.blocks(x, z, CONFIG.player.radiusM * 2);
    const doors = locateInteriorDoors(world.buildings, wall, clear);
    expect(doors.map(d => d.name)).toEqual(['Old Town flat', 'Cowork annex', 'Harbour flat',
      'Harbour bar', 'Avó’s house', 'Civil registry', 'Lido courier hatch']);
    expect(doors.flatMap(d => d.ids).sort()).toEqual(INTERIORS.map(r => r.id).sort());
    for (const door of doors) expect(availableEntrance(doors, door.at, 6)?.name).toBe(door.name);
  });
});
