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
    const all = () => true;
    // The Friday room opens only once the story reached its step, the messages at the bedside.
    expect(availableEntrance(list, list[0].at, 0, () => false)?.ids).toEqual(['old-town-flat']);
    const friday = (step: string) => step === 'bedside-notes';
    expect(availableEntrance(list, list[0].at, 0, friday)?.ids)
      .toEqual(['old-town-flat', 'friday-bedroom']);
    expect(availableEntrance(list, list[0].at, 2, all)?.ids)
      .toEqual(['old-town-flat', 'friday-bedroom', 'bare-flat']);
    expect(availableEntrance(list, {x: 0, z: 0}, 6, all)).toBeNull();
    // Each built room of week 1 that belongs to a day names its step.
    expect(INTERIORS.filter(room => room.step).map(room => [room.id, room.step])).toEqual([
      ['dawn-courtyard', 'notices-0600'],
      ['fiat-bank', 'bank-ticket'],
      ['friday-bedroom', 'bedside-notes'],
    ]);
    expect(locateInteriorDoors([], wall, () => false)).toEqual([]);
  });

  it('opens the FIAT LUX branch on Thursday, the day of its number, and every day after', () => {
    // A square shop house whose north front faces the approach, 3.9 m from it.
    const [x, z] = [574.6, 1104.35];
    const ring: [number, number][] = [[x - 6, z - 3.9], [x - 6, z - 15.9], [x + 6, z - 15.9],
      [x + 6, z - 3.9]];
    const house = { id: 'w167023087', ring, height_m: 12, kind: 'retail' };
    const doors = locateInteriorDoors([house], null, () => true);
    expect(doors.map(d => [d.name, d.ids])).toEqual([['FIAT LUX', ['fiat-bank']]]);
    const at = doors[0].at;
    expect(Math.hypot(at.x - x, at.z - z)).toBeLessThan(3);
    const reached = (passed: readonly string[]) => (step: string) => passed.includes(step);
    expect(availableEntrance(doors, at, 0, reached(['sleep-wed']))).toBeNull();
    expect(availableEntrance(doors, at, 0, reached(['bank-ticket']))?.ids).toEqual(['fiat-bank']);
    expect(availableEntrance(doors, at, 3, () => true)?.name).toBe('FIAT LUX');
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
      'Harbour bar', 'Avó’s house', 'Civil registry', 'FIAT LUX', 'Lido courier hatch']);
    expect(doors.flatMap(d => d.ids).sort()).toEqual(INTERIORS.map(r => r.id).sort());
    for (const door of doors) {
      expect(availableEntrance(doors, door.at, 6, () => true)?.name).toBe(door.name);
    }
    // Thursday's door is the branch front at the bank's approach, not a wall around the block.
    const bank = doors.find(d => d.name === 'FIAT LUX')!;
    expect(Math.hypot(bank.at.x - 574.6, bank.at.z - 1104.35)).toBeLessThan(3);
  });
});
