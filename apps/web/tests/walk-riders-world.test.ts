import type { Mesh, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import type { RidePose } from '../src/npc/system';
import { KICK } from '../src/vehicles/config';
import { KICK_RIDER_MESH } from '../src/vehicles/kick';
import { SCOOTER_NODES } from '../src/vehicles/model';
import { holdAsIs, returnRiders } from '../src/walk/crew';
import { RIDER_SLOTS, stepRiders } from '../src/walk/riders';
import { routeSide } from '../src/walk/route';
import {
  createRiderView,
  MOUNT_NEAR_M,
  RIDER_SHADOWS,
  type RiderNpcs,
  shadowCasters,
  sideOf,
} from '../src/world/walk/riders';
import { stageNpcs } from './stage-npcs';

/** A recording NPC system for the riders: figures stand where given, shown unless hidden. */
function riderNpcs(at: Record<string, { x: number; z: number; visible?: boolean }>) {
  const rides = new Map<string, { vehicle: Object3D; pose: RidePose }>();
  const off: string[] = [];
  const npcs: RiderNpcs = {
    list: () =>
      Object.entries(at).map(([id, spot]) => ({
        id,
        x: rides.get(id)?.pose.x ?? spot.x,
        z: rides.get(id)?.pose.z ?? spot.z,
        visible: spot.visible ?? true,
      })),
    ride(id, vehicle, pose) {
      if (!(id in at) || at[id].visible === false) return false;
      rides.set(id, { vehicle, pose });
      return true;
    },
    dismount(id) {
      if (!rides.delete(id)) return false;
      off.push(id);
      return true;
    },
  };
  return { npcs, rides, off };
}

describe('the riders in the world', () => {
  it('mounts a figure where it stands near its slot and glides it into file', () => {
    // On the straight past the ramp: the player at 100 m, Gigi's slot at 106 m.
    const near = routeSide(104, 2.5);
    const world = riderNpcs({ gigi: near, bitblitboi: { x: 0, z: 9999 }, shadrach: near });
    const view = createRiderView(world.npcs, () => 7);
    const state = view.start(100);
    const gigi = state.riders.find((rider) => rider.id === 'gigi');
    expect(gigi?.alongM).toBeCloseTo(104, 0);
    expect(gigi?.sideM).toBeCloseTo(2.5, 0);
    expect([gigi?.x, gigi?.z]).toEqual([near.x, near.z]);
    // Far from its slot (a jump): it starts on the slot instead.
    const bit = state.riders.find((rider) => rider.id === 'bitblitboi');
    expect(Math.hypot((bit?.x ?? 0) - 0, (bit?.z ?? 0) - 9999)).toBeGreaterThan(MOUNT_NEAR_M);
    // A second later Gigi rides near his slot, beside the line.
    for (let i = 0; i < 60; i += 1) stepRiders(state, 1 / 60, { playerM: 100 });
    expect(Math.abs((gigi?.sideM ?? 0) - RIDER_SLOTS[0].sideM)).toBeLessThan(0.6);
  });

  it('puts each rider on its own kick at the ground, leaning, with two shadows at most', () => {
    const world = riderNpcs({
      gigi: { x: 0, z: 0 },
      bitblitboi: { x: 0, z: 0 },
      shadrach: { x: 0, z: 0 },
    });
    const view = createRiderView(world.npcs, (_x, _z, hint) => (hint ?? 0) + 0.5);
    const state = view.start(0);
    const riders = stepRiders(state, 1 / 30, { playerM: 0 });
    view.show(riders, { x: riders[2].x, z: riders[2].z });
    expect(view.active).toBe(true);
    const kicks = new Set([...world.rides.values()].map((ride) => ride.vehicle));
    expect(kicks.size).toBe(RIDER_SLOTS.length);
    for (const { vehicle, pose } of world.rides.values()) {
      expect(vehicle.getObjectByName(SCOOTER_NODES.seat)).toBeDefined();
      expect(pose.bodyRad).toBe(KICK.stance.leanRad);
    }
    const shadows = [...world.rides.entries()].filter(([, ride]) => ride.pose.shadow);
    expect(shadows).toHaveLength(RIDER_SHADOWS);
    expect(world.rides.get('gigi')?.pose.shadow).toBe(false);
    // The ground follows the hint of the frame before: a deck keeps its height.
    const y = world.rides.get('shadrach')?.pose.y ?? 0;
    view.show(stepRiders(state, 1 / 30, { playerM: 0 }), { x: 0, z: 0 });
    expect(world.rides.get('shadrach')?.pose.y).toBeCloseTo(y + 0.5, 9);
  });

  it('draws each kick in one mesh, shades it as its rider, and takes every rider off', () => {
    const world = riderNpcs({ gigi: { x: 0, z: 0 }, bitblitboi: { x: 0, z: 0 } });
    const view = createRiderView(world.npcs, () => 0);
    const state = view.start(0);
    let playerM = 0;
    for (let i = 0; i < 30; i += 1) {
      playerM += 0.3;
      view.show(stepRiders(state, 1 / 30, { playerM }), { x: 0, z: 0 });
    }
    const kick = world.rides.get('gigi')?.vehicle;
    const meshes: Object3D[] = [];
    kick?.traverse((node) => {
      if ((node as Mesh).isMesh) meshes.push(node);
    });
    expect(meshes.map((mesh) => mesh.name)).toEqual([KICK_RIDER_MESH]);
    expect((meshes[0] as Mesh).castShadow).toBe(world.rides.get('gigi')?.pose.shadow);
    // The rig finds its grips, feet and seat on the one-mesh kick.
    const { gripLeft, gripRight, footLeft, footRight, seat } = SCOOTER_NODES;
    for (const name of [gripLeft, gripRight, footLeft, footRight, seat]) {
      expect(kick?.getObjectByName(name), name).toBeDefined();
    }
    // Shadrach is not in this world: the others ride.
    expect([...world.rides.keys()].sort()).toEqual(['bitblitboi', 'gigi']);
    expect(view.stop().sort()).toEqual(['bitblitboi', 'gigi']);
    expect(view.active).toBe(false);
    expect(view.stop()).toEqual([]);
    view.dispose();
  });

  it('casts shadows from the riders nearest the player, and finds the side of a point', () => {
    const riders = [
      { id: 'gigi', x: 0, z: 0 },
      { id: 'bitblitboi', x: 5, z: 0 },
      { id: 'shadrach', x: 50, z: 0 },
    ] as const;
    expect([...shadowCasters(riders, { x: 49, z: 0 })].sort()).toEqual(['bitblitboi', 'shadrach']);
    const right = routeSide(100, 2);
    expect(sideOf(right.x, right.z, 100)).toBeCloseTo(2, 6);
  });
});

describe("the riders' holds", () => {
  it('holds a jumped crew as it is and puts the riders back as they were', () => {
    const npcs = stageNpcs(['gigi', 'bitblitboi', 'shadrach']);
    const before = ['gigi', 'bitblitboi', 'shadrach'].map(npcs.at);
    const holds = new Map();
    holdAsIs(npcs.npcs, ['gigi', 'bitblitboi', 'shadrach'], holds);
    // BitBlitBoi was hidden: shown to ride.
    expect(npcs.at('bitblitboi').visible).toBe(true);
    npcs.npcs.moveTo('gigi', 300, 300);
    npcs.npcs.moveTo('bitblitboi', 310, 300);
    // Shadrach was taken off by another part: not among the riders the view took off.
    expect(returnRiders(npcs.npcs, holds, ['gigi', 'bitblitboi']).sort()).toEqual([
      'bitblitboi',
      'gigi',
    ]);
    expect(npcs.at('gigi')).toEqual(before[0]);
    expect(npcs.at('bitblitboi')).toEqual(before[1]);
    expect([...holds.keys()]).toEqual(['shadrach']);
    // Held already: kept as it was held.
    holdAsIs(npcs.npcs, ['shadrach'], holds);
    expect(holds.get('shadrach')?.before).toEqual({ ...before[2], seat: undefined });
  });
});
