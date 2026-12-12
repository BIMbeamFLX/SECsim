/**
 * The rental stand at the Lido gate (Felix, 2026-12-11: "build a stand in front of it"): its
 * placement against the Lido and the ticket office, the route and the doors, the step's ring
 * at its counter, its collider and its draw budget.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BoxGeometry, type InstancedMesh, type Mesh, type MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { OBJECTIVES } from '../src/objectives/data';
import { WALK_ROUTE } from '../src/walk/route';
import {
  COUNTER_GAP_M,
  counterCorners,
  counterDistanceM,
  RENTAL_COUNTER,
  rentalCounter,
  rentalSpots,
} from '../src/walk/rental';
import { RENTAL_ROW, WALK_CREW, type WalkPoint } from '../src/walk/walk.data';
import { createRentalRow, STAND, standGeometry } from '../src/world/walk/rental';
import { REAL_WORLD_DIR } from './helpers';

type Ring = readonly (readonly [number, number])[];

/** The Lido (way 1470235859, its corner at the gate) and the ticket office (way 404317118). */
const LIDO_CORNER: Ring = [
  [-1624.06, 2336.46], [-1655.34, 2346.77], [-1657.52, 2349.38], [-1658.66, 2350.85],
  [-1657.12, 2356.32], [-1654.78, 2355.54],
];
const TICKET_OFFICE: Ring = [
  [-1668.49, 2353.43], [-1662.76, 2351.74], [-1663.6, 2348.97], [-1669.32, 2350.65],
];
/** The Lido's doors by the gate: the NW door of Felix's shot and the double door west. */
const DOORS: readonly WalkPoint[] = [
  { x: -1656.5, z: 2348.2 },
  { x: -1658.3, z: 2353.5 },
];

/** Distance from p to the segment a-b. */
function segmentM(p: WalkPoint, a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.min(Math.max(((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz), 0), 1);
  return Math.hypot(p.x - a[0] - t * dx, p.z - a[1] - t * dz);
}

/** Distance from p to the walls of a ring (closed unless open). */
function ringM(p: WalkPoint, ring: Ring, open = false): number {
  let best = Infinity;
  const n = open ? ring.length - 1 : ring.length;
  for (let i = 0; i < n; i += 1) best = Math.min(best, segmentM(p, ring[i], ring[(i + 1) % ring.length]));
  return best;
}

/** Whether p lies inside a closed ring. */
function inside(p: WalkPoint, ring: Ring): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > p.z !== zj > p.z && p.x < ((xj - xi) * (p.z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

/** Points along the outline of a box in the stand's frame (across, out), every 10 cm. */
function outline(halfW: number, back: number, front: number): WalkPoint[] {
  const { x, z, yaw } = RENTAL_ROW.stand;
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const at = (across: number, out: number): WalkPoint => ({
    x: x + s * out + c * across,
    z: z + c * out - s * across,
  });
  const points: WalkPoint[] = [];
  for (let a = -halfW; a <= halfW + 1e-9; a += 0.1) points.push(at(a, back), at(a, front));
  for (let o = back; o <= front + 1e-9; o += 0.1) points.push(at(-halfW, o), at(halfW, o));
  return points;
}

const COUNTER = outline(RENTAL_COUNTER.halfWidthM, -RENTAL_COUNTER.halfDepthM, RENTAL_COUNTER.halfDepthM);
const CANOPY = outline(
  STAND.canopy.widthM / 2,
  STAND.canopy.outM - STAND.canopy.depthM / 2,
  STAND.canopy.outM + STAND.canopy.depthM / 2,
);
const ROUTE: Ring = WALK_ROUTE.points.slice(0, 8).map((p) => [p.x, p.z] as const);
const rentKick = OBJECTIVES.find((def) => def.id === 'rent-kick');

describe('the rental stand at the Lido gate', () => {
  it('stands clear of the Lido, the ticket office, the route and both doors', () => {
    for (const p of COUNTER) {
      expect(inside(p, TICKET_OFFICE)).toBe(false);
      expect(ringM(p, LIDO_CORNER, true)).toBeGreaterThanOrEqual(2);
      expect(ringM(p, TICKET_OFFICE)).toBeGreaterThanOrEqual(1);
      expect(ringM(p, ROUTE, true)).toBeGreaterThanOrEqual(1.2);
      for (const door of DOORS) expect(Math.hypot(p.x - door.x, p.z - door.z)).toBeGreaterThan(3);
    }
    // The canopy (2.3 m up) keeps off the walls too.
    for (const p of CANOPY) {
      expect(ringM(p, LIDO_CORNER, true)).toBeGreaterThanOrEqual(1.5);
      expect(ringM(p, TICKET_OFFICE)).toBeGreaterThanOrEqual(0.8);
    }
    // The kicks park beside it, none under the counter.
    for (const spot of rentalSpots()) expect(counterDistanceM(spot.x, spot.z)).toBeGreaterThan(0.5);
    // The crew stands behind and beside it, none inside it.
    for (const { at } of WALK_CREW) expect(counterDistanceM(at.x, at.z)).toBeGreaterThan(0.4);
  });

  it("rings the counter's front, off every wall, with E in reach there", () => {
    const counter = rentalCounter();
    expect(counterDistanceM(counter.x, counter.z)).toBeCloseTo(COUNTER_GAP_M, 9);
    expect(rentKick?.target).toEqual({ kind: 'point', x: counter.x, z: counter.z });
    const radius = rentKick?.ringM ?? Infinity;
    expect(inside(counter, TICKET_OFFICE)).toBe(false);
    expect(ringM(counter, LIDO_CORNER, true)).toBeGreaterThan(radius + 1);
    expect(ringM(counter, TICKET_OFFICE)).toBeGreaterThan(radius + 0.5);
    // The ring lies outside the counter: the player stands in front of it, not in it.
    expect(counterDistanceM(counter.x, counter.z)).toBeGreaterThan(radius * 0.5);
    // A jump to the step stands the player in the ring, looking at the stand.
    const start = rentKick?.startAt;
    expect([start?.x, start?.z]).toEqual([counter.x, counter.z]);
    const look = { x: -Math.sin(start?.yaw ?? 0), z: -Math.cos(start?.yaw ?? 0) };
    const toStand = { x: RENTAL_ROW.stand.x - counter.x, z: RENTAL_ROW.stand.z - counter.z };
    expect(look.x * toStand.x + look.z * toStand.z).toBeGreaterThan(0);
  });

  it('measures the counter as a box: 0 inside, the gap in front, the corner diagonally', () => {
    const { x, z } = RENTAL_ROW.stand;
    expect(counterDistanceM(x, z)).toBe(0);
    const corners = counterCorners();
    expect(corners).toHaveLength(4);
    for (const corner of corners) expect(counterDistanceM(corner.x, corner.z)).toBeCloseTo(0, 9);
    const across = Math.hypot(corners[0].x - corners[1].x, corners[0].z - corners[1].z);
    const deep = Math.hypot(corners[1].x - corners[2].x, corners[1].z - corners[2].z);
    expect(across).toBeCloseTo(RENTAL_COUNTER.halfWidthM * 2, 9);
    expect(deep).toBeCloseTo(RENTAL_COUNTER.halfDepthM * 2, 9);
    // Facing north (yaw pi): the front is at smaller z.
    expect(rentalCounter().z).toBeLessThan(z);
  });

  it('builds the kiosk as one draw, its collider the counter, the plate on the canopy', () => {
    const row = createRentalRow(() => 14);
    expect(row.solids).toHaveLength(1);
    const [box] = row.solids;
    expect(box.centre).toEqual([RENTAL_ROW.stand.x, 14 + RENTAL_COUNTER.topM / 2, RENTAL_ROW.stand.z]);
    expect(box.half).toEqual([RENTAL_COUNTER.halfWidthM, RENTAL_COUNTER.topM / 2, RENTAL_COUNTER.halfDepthM]);
    expect(box.yaw).toBe(RENTAL_ROW.stand.yaw);
    const meshes: Mesh[] = [];
    row.object.traverse((child) => {
      if ((child as Mesh).isMesh) meshes.push(child as Mesh);
    });
    // Kicks, kiosk, plate, lamp: four draws for the whole rental; no pole any more.
    expect(meshes.map((mesh) => mesh.name).sort()).toEqual([
      'walk:rental-kicks',
      'walk:rental-lamp',
      'walk:rental-plate',
      'walk:rental-stand',
    ]);
    expect((row.object.getObjectByName('walk:rental-kicks') as InstancedMesh).count).toBe(
      RENTAL_ROW.count,
    );
    const kiosk = row.object.getObjectByName('walk:rental-stand') as Mesh;
    expect(kiosk.position.toArray()).toEqual([RENTAL_ROW.stand.x, 14, RENTAL_ROW.stand.z]);
    expect((kiosk.material as MeshStandardMaterial).vertexColors).toBe(true);
    const plate = row.object.getObjectByName('walk:rental-plate') as Mesh;
    expect(plate.parent).toBe(kiosk);
    expect(plate.position.y).toBeGreaterThan(STAND.canopy.atM);
    // The lamp strip glows: readable at night without a real light.
    const lamp = row.object.getObjectByName('walk:rental-lamp') as Mesh;
    expect((lamp.material as MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(1);
    row.dispose();
  });

  it('keeps the kiosk cheap: a few hundred triangles', () => {
    const geometry = standGeometry();
    const triangles = (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
    const box = new BoxGeometry();
    const perBox = (box.index?.count ?? 0) / 3;
    box.dispose();
    expect(triangles).toBeLessThanOrEqual(perBox * 24);
    geometry.computeBoundingBox();
    const size = geometry.boundingBox?.max.clone().sub(geometry.boundingBox.min);
    expect(size?.x).toBeCloseTo(STAND.canopy.widthM + 0.02, 1);
    expect(size?.y).toBeLessThan(2.5);
    geometry.dispose();
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'buildings.json'));

describe.skipIf(!hasWorld)('the rental in the baked world', () => {
  it('puts the ring and the counter off every building', () => {
    const { buildings } = JSON.parse(
      readFileSync(join(REAL_WORLD_DIR, 'buildings.json'), 'utf8'),
    ) as { buildings: { id: string; ring: [number, number][] }[] };
    const counter = rentalCounter();
    const near = buildings.filter((b) => b.ring.some(([x, z]) => Math.hypot(x - counter.x, z - counter.z) < 60));
    expect(near.map((b) => b.id)).toEqual(expect.arrayContaining(['w1470235859', 'w404317118']));
    for (const b of near) {
      expect(inside(counter, b.ring), b.id).toBe(false);
      expect(ringM(counter, b.ring), b.id).toBeGreaterThan(rentKick?.ringM ?? Infinity);
      for (const p of COUNTER) {
        expect(inside(p, b.ring), b.id).toBe(false);
        expect(ringM(p, b.ring), b.id).toBeGreaterThanOrEqual(1);
      }
    }
  });
});
