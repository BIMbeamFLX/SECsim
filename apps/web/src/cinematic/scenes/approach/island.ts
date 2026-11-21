/**
 * The island switch of the intro (Felix 2026-11-20): the approach flies over the real island
 * (backdrop.json) and, in the banking turn onto final, the view switches to the compact collage
 * island the game is played on. From then on the airport patch, the plane and the cameras lie
 * at the airport's collage position (patches.json offset of 'airport', -5875 / +3225 m).
 *
 * Why the cut does not show: the switch falls on the cut from shot 15 (long lens over the sea,
 * real island) to shot 16, a cabin shot on the studio stage, while the plane banks through the
 * base turn. The world is not drawn during shot 16, and the next world shot (17, under the
 * runway) looks at the airport and Machico, which are the same real 1:1 terrain in both islands.
 */
import type { Scene } from 'three';
import { islandControl } from '../../../world/layers/backdrop/switch';
import type { AirportPatch } from './airport';

/** First shot after the switch; every approach shot from it on is in the collage frame. */
export const ISLAND_SWITCH_SHOT = 's16';
/** Patch of patches.json the airport and the runway move with. */
export const AIRPORT_PATCH = 'airport';
/** Shots of the approach and cabin sets in story order (shots.ts). */
const ACT3_ORDER = ['s12', 's13', 's14', 's15', 's16', 's17', 's18', 's19'] as const;

/** Whether a shot of act 3 or later lies after the switch to the collage island. */
export function afterIslandSwitch(shotId: string): boolean {
  const index = (ACT3_ORDER as readonly string[]).indexOf(shotId);
  if (index >= 0) return index >= ACT3_ORDER.indexOf(ISLAND_SWITCH_SHOT);
  // Act 4 and later (s20 ...) play on the collage; acts 1 and 2 never reach the world.
  return /^s(\d+)/.test(shotId) && Number(/^s(\d+)/.exec(shotId)?.[1]) >= 20;
}

/**
 * The airport patch seen from the collage frame: the same object (moved by the approach set at
 * the switch), with ground, pavement, bounds and pillars shifted by the offset. The arrival set
 * places the forecourt with it.
 */
export function shiftedPatch(patch: AirportPatch, dx: number, dz: number): AirportPatch {
  if (dx === 0 && dz === 0) return patch;
  const [west, north, east, south] = patch.bounds;
  return {
    object: patch.object,
    data: patch.data,
    runway: {
      ...patch.runway,
      start: [patch.runway.start[0] + dx, patch.runway.start[1] + dz],
      end: [patch.runway.end[0] + dx, patch.runway.end[1] + dz],
    },
    bounds: [west + dx, north + dz, east + dx, south + dz],
    groundAt: (x, z) => patch.groundAt(x - dx, z - dz),
    pavementAt: (x, z) => patch.pavementAt(x - dx, z - dz),
    pillars: () => patch.pillars().map((p) => ({ ...p, x: p.x + dx, z: p.z + dz })),
    place: (x, z) => patch.place(x, z),
    triangles: () => patch.triangles(),
    dispose: () => patch.dispose(),
  };
}

/** Patch the coast road of the arrival montage stands in (the cliffs at Caniço, Garajau). */
export const COAST_PATCH = 'garajau';

/** Where the arrival sets stand on the island the game is played on. */
export interface ArrivalIsland {
  /** Offset of the forecourt from its real position (the airport patch). */
  forecourt: [number, number];
  /** Offset of the coast road from its real position (the Garajau patch). */
  coast: [number, number];
  /** Ground of the collage island; null without one (the sets keep the real backdrop). */
  groundAt: ((x: number, z: number) => number) | null;
}

/** Offsets and ground for the arrival sets from the backdrop of a scene. */
export function arrivalIsland(scene: Scene): ArrivalIsland {
  const control = islandControl(scene);
  if (!control?.kinds.includes('collage')) {
    return { forecourt: [0, 0], coast: [0, 0], groundAt: null };
  }
  return {
    forecourt: control.patchOffset(AIRPORT_PATCH),
    coast: control.patchOffset(COAST_PATCH),
    groundAt: (x, z) => control.groundAt('collage', x, z) ?? 0,
  };
}
