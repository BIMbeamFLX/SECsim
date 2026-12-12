import { describe, expect, it } from 'vitest';
import { RIDEABLES } from '../src/vehicles/config';
import { HERD_FRONT_M } from '../src/walk/herd';
import {
  createRiders,
  type Rider,
  RIDER_SLOTS,
  RIDERS,
  type RidersState,
  stepRiders,
} from '../src/walk/riders';
import {
  routeHeading,
  routeLocate,
  routeSide,
  WALK_ROUTE_LENGTH_M,
  walkWidth,
} from '../src/walk/route';

const DT = 1 / 60;

/** Ride the player along at a speed from a progress for a while; returns where it ends. */
function ride(s: RidersState, fromM: number, speed: number, seconds: number): number {
  let playerM = fromM;
  for (let t = 0; t < seconds; t += DT) {
    playerM = Math.min(playerM + speed * DT, WALK_ROUTE_LENGTH_M);
    stepRiders(s, DT, { playerM });
  }
  return playerM;
}

/** Shortest signed angle from a to b, radians. */
function turn(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

describe('cohort riders', () => {
  it('rides Gigi, BitBlitBoi and Shadrach by their NPC ids, Gigi ahead', () => {
    expect(RIDER_SLOTS.map((r) => r.id)).toEqual(['gigi', 'bitblitboi', 'shadrach']);
    expect(RIDER_SLOTS.map((r) => r.slotM)).toEqual([6, -4, -8]);
    expect(RIDER_SLOTS.every((r) => Math.abs(r.sideM) === 1.2)).toBe(true);
    expect(RIDERS.maxSpeedMps).toBe(RIDEABLES.kickScooter.maxSpeedMps + 2);
  });

  it('holds its slots at the kick top speed, 1.2 m beside the line on the wide Passeio', () => {
    const s = createRiders();
    const playerM = ride(s, 0, 10, 17);
    expect(walkWidth(playerM)).toBe(5);
    for (const [i, rider] of s.riders.entries()) {
      const slot = RIDER_SLOTS[i];
      expect(rider.alongM).toBeCloseTo(playerM + slot.slotM, 0);
      expect(rider.sideM).toBeCloseTo(slot.sideM, 2);
      expect(rider.speed).toBeCloseTo(10, 0);
      const at = routeSide(rider.alongM, rider.sideM);
      expect(rider.x).toBeCloseTo(at.x, 6);
      expect(rider.z).toBeCloseTo(at.z, 6);
      expect(Math.cos(rider.yaw - routeHeading(rider.alongM))).toBeGreaterThan(0.95);
    }
  });

  it('keeps inside the way, narrowing in before the 2 m footways', () => {
    const s = createRiders();
    for (const rider of s.riders) {
      expect(Math.abs(rider.sideM)).toBeLessThanOrEqual(walkWidth(rider.alongM) / 2 - RIDERS.edgeM);
    }
    let playerM = 0;
    let narrowest = Infinity;
    for (let t = 0; t < 110 && playerM < 980; t += DT) {
      playerM += 10 * DT;
      for (const rider of stepRiders(s, DT, { playerM })) {
        narrowest = Math.min(narrowest, walkWidth(rider.alongM) / 2 - Math.abs(rider.sideM));
      }
    }
    // At least 0.25 m from the edge of the way at all times, as a rider is about 0.5 m wide.
    expect(narrowest).toBeGreaterThan(0.25);
  });

  it('keeps the riders apart at the Lido gate, where no route lies behind the player', () => {
    // Never on one spot: spaced along the route and over 1 m apart on the ground.
    const apart = (riders: readonly Rider[]): void => {
      for (let i = 1; i < riders.length; i += 1) {
        const [ahead, behind] = [riders[i - 1], riders[i]];
        expect(ahead.alongM - behind.alongM).toBeGreaterThanOrEqual(RIDERS.spacingM - 1e-9);
        expect(Math.hypot(ahead.x - behind.x, ahead.z - behind.z)).toBeGreaterThan(1);
      }
    };
    // The Walk starts at 0 m: the flatmates wait in file on the way, not side by side.
    const s = createRiders();
    const startM = s.riders.map((r) => r.alongM);
    expect(startM).toEqual([RIDER_SLOTS[0].slotM, RIDERS.spacingM, 0]);
    apart(s.riders);
    // The player pulls away at the kick's acceleration; they wait, then fall in behind.
    const kick = RIDEABLES.kickScooter;
    let playerM = 0;
    let speed = 0;
    for (let t = 0; t < 5; t += DT) {
      speed = Math.min(speed + kick.accelMps2 * DT, kick.maxSpeedMps);
      playerM += speed * DT;
      const riders = stepRiders(s, DT, { playerM });
      apart(riders);
      for (const rider of riders) expect(rider.speed).toBeGreaterThanOrEqual(-1e-9);
    }
    for (const [i, rider] of s.riders.entries()) {
      expect(rider.alongM).toBeCloseTo(playerM + RIDER_SLOTS[i].slotM, 0);
    }
    // The player turns round and stops at the gate: the same file as at the start.
    for (let t = 0; t < 8; t += DT) {
      playerM = Math.max(playerM - 10 * DT, 0);
      apart(stepRiders(s, DT, { playerM }));
    }
    for (const [i, rider] of s.riders.entries()) expect(rider.alongM).toBeCloseTo(startM[i], 2);
  });

  it('stays 2 m behind a blocking herd, kept apart and in order', () => {
    // The herd blocks from 370 m: the player rides up to its front and waits there.
    const s = createRiders({ playerM: 400 });
    const capM = HERD_FRONT_M;
    let playerM = 400;
    for (let t = 0; t < 10; t += DT) {
      playerM = Math.min(playerM + 8 * DT, capM);
      stepRiders(s, DT, { playerM, capM });
      expect(s.riders[0].alongM).toBeLessThanOrEqual(capM - RIDERS.herdGapM + 1e-9);
    }
    const [gigi, bitblitboi, shadrach] = s.riders;
    expect(gigi.alongM).toBeGreaterThan(capM - RIDERS.herdGapM - 0.05);
    expect(gigi.alongM - bitblitboi.alongM).toBeGreaterThanOrEqual(RIDERS.spacingM - 0.05);
    expect(bitblitboi.alongM - shadrach.alongM).toBeGreaterThanOrEqual(RIDERS.spacingM - 0.05);
    // The parted herd reports the route's end as its cap: that holds nobody.
    for (let t = 0; t < 3; t += DT) stepRiders(s, DT, { playerM, capM: WALK_ROUTE_LENGTH_M });
    expect(gigi.alongM).toBeCloseTo(playerM + RIDER_SLOTS[0].slotM, 1);
  });

  it('holds at the best progress while the player strays', () => {
    const s = createRiders();
    const playerM = ride(s, 0, 10, 30);
    for (let t = 0; t < 4; t += DT) stepRiders(s, DT, { playerM: playerM - 50, astray: true });
    expect(s.bestM).toBeCloseTo(playerM, 5);
    for (const [i, rider] of s.riders.entries()) {
      expect(rider.alongM).toBeCloseTo(playerM + RIDER_SLOTS[i].slotM, 0);
      expect(Math.abs(rider.speed)).toBeLessThan(0.1);
    }
  });

  it('never rides faster than the kick top speed plus 2 m/s', () => {
    const s = createRiders();
    const last = s.riders.map((r) => r.alongM);
    const reach = RIDERS.maxSpeedMps * DT + 1e-9;
    for (let i = 0; i < 120; i += 1) {
      stepRiders(s, DT, { playerM: 200 });
      s.riders.forEach((rider, j) => {
        expect(Math.abs(rider.alongM - last[j])).toBeLessThanOrEqual(reach);
        last[j] = rider.alongM;
      });
    }
  });

  it('leans into the switchbacks, at most 12 degrees', () => {
    const s = createRiders({ playerM: 180 });
    let playerM = 180;
    const yaw = s.riders.map((r) => r.yaw);
    let maxLean = 0;
    let into = 0;
    for (let t = 0; t < 30 && playerM < 380; t += DT) {
      playerM += 7 * DT;
      stepRiders(s, DT, { playerM });
      s.riders.forEach((rider, j) => {
        const rate = turn(yaw[j], rider.yaw) / DT;
        yaw[j] = rider.yaw;
        maxLean = Math.max(maxLean, Math.abs(rider.lean));
        into += -rider.lean * rate;
      });
    }
    expect(maxLean).toBeLessThanOrEqual(RIDERS.leanMaxRad + 1e-9);
    expect(maxLean).toBeGreaterThan((3 * Math.PI) / 180);
    // Leaning left (negative) in left turns (yaw rate positive), and the other way round.
    expect(into).toBeGreaterThan(0);
  });

  it('faces back while riding back after a player who turned round', () => {
    // On the straight cliff top, far from the herd's cap.
    const s = createRiders({ playerM: 560 });
    const playerM = ride(s, 560, 10, 5);
    for (let t = 0; t < 1; t += DT) stepRiders(s, DT, { playerM: playerM - 60 });
    for (const rider of s.riders) {
      expect(rider.speed).toBeLessThan(-RIDERS.backMps);
      expect(Math.cos(rider.yaw - routeHeading(rider.alongM))).toBeLessThan(-0.9);
      const fix = routeLocate(rider.x, rider.z, undefined, rider.alongM - 5, rider.alongM + 5);
      expect(fix.offsetM).toBeLessThan(Math.abs(rider.sideM) + 0.05);
    }
  });
});
