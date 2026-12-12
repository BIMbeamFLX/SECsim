import { describe, expect, it } from 'vitest';
import { RIDEABLES } from '../src/vehicles/config';
import { LOCATE, locateWalk } from '../src/walk/locate';
import { createRabbit, RABBIT, stepRabbit } from '../src/walk/rabbit';
import {
  CUT_AT_M,
  HERD_AT_M,
  makeWalkRoute,
  PORTAL,
  PORTAL_MOUTH_M,
  routeHeading,
  routeLocate,
  routePoint,
  routeSide,
  SELFIE_AT_M,
  SUNBURN_AT_M,
  WALK_END,
  WALK_ROUTE,
  WALK_ROUTE_LENGTH_M,
  WALK_START,
  walkWidth,
} from '../src/walk/route';
import { createWalk, stepWalk } from '../src/walk/walk';
import { RENTAL_ROW, TURN_CALLS, WALK_CREW } from '../src/walk/walk.data';
import { rentalMiddle, rentalSpots } from '../src/walk/rental';

/** The bay world's west edge and its 4 m walkable margin (TECH-WALK section 2), x metres. */
const WEST_EDGE_X = -2343.05;
const WALKABLE_X = WEST_EDGE_X + 4;

/** Compass bearing of a heading (0 looks +z, south), degrees from north, clockwise. */
function bearingDeg(yaw: number): number {
  const deg = (Math.atan2(Math.sin(yaw), -Math.cos(yaw)) * 180) / Math.PI;
  return (deg + 360) % 360;
}

describe('Walk route', () => {
  it('runs 997 m within 5 m from the Lido gate to the west edge', () => {
    expect(Math.abs(WALK_ROUTE_LENGTH_M - 997)).toBeLessThanOrEqual(5);
    expect(WALK_START).toEqual({ x: -1657.5, z: 2349.5 });
    expect(Math.abs(WALK_END.x - WEST_EDGE_X)).toBeLessThan(1);
    expect(WALK_ROUTE.points).toHaveLength(106);
    expect(WALK_ROUTE.s[0]).toBe(0);
    expect(WALK_ROUTE.s[WALK_ROUTE.s.length - 1]).toBe(WALK_ROUTE_LENGTH_M);
  });

  it('puts the portal mouth at 989 m, inside the walkable margin', () => {
    expect(PORTAL_MOUTH_M).toBe(989);
    expect(PORTAL.alongM).toBe(PORTAL_MOUTH_M);
    expect(PORTAL.x).toBeCloseTo(-2335.2, 0);
    expect(PORTAL.z).toBeCloseTo(2462.9, 0);
    expect(PORTAL.x).toBeGreaterThan(WALKABLE_X);
    expect(PORTAL_MOUTH_M).toBeLessThan(WALK_ROUTE_LENGTH_M);
  });

  it('turns the portal opening east-south-east, back down the route', () => {
    const bearing = bearingDeg(PORTAL.yaw);
    expect(bearing).toBeGreaterThanOrEqual(101.25);
    expect(bearing).toBeLessThan(123.75);
    // The rider looks into the opening: the route runs the other way at the mouth.
    const travel = routeHeading(PORTAL_MOUTH_M);
    expect(Math.cos(travel - PORTAL.yaw)).toBeLessThan(-0.9);
  });

  it('stands the herd at 450 m on the flat, straight cliff top', () => {
    expect(HERD_AT_M).toBe(450);
    const at = routePoint(HERD_AT_M);
    expect(at.x).toBeCloseTo(-1963.6, 0);
    expect(at.z).toBeCloseTo(2220.8, 0);
    // Straight over the herd's 6 m and the run-up to it.
    const turn = routeHeading(HERD_AT_M + 3) - routeHeading(HERD_AT_M - 10);
    expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(0.1);
    expect(walkWidth(HERD_AT_M)).toBe(5);
    expect(SELFIE_AT_M).toBeGreaterThan(HERD_AT_M);
    expect(SUNBURN_AT_M).toBeGreaterThan(SELFIE_AT_M);
  });

  it('starts the cut at 981 m, 0.8 s before the mouth at the kick top speed', () => {
    expect(CUT_AT_M).toBe(981);
    const leadS = (PORTAL_MOUTH_M - CUT_AT_M) / RIDEABLES.kickScooter.maxSpeedMps;
    expect(leadS).toBeCloseTo(0.8, 5);
  });

  it("keeps the rabbit's lead at most 12 m, also when the player stops and goes on", () => {
    expect(RABBIT.leadM).toBe(12);
    const rabbit = createRabbit();
    const dt = 1 / 60;
    let playerM = 0;
    let speed = 0;
    let stopS = 3;
    let maxLead = -Infinity;
    let ridingLead = Infinity;
    for (let t = 0; t < 130; t += dt) {
      // Up to the kick's top speed, a 3 s stop at 300 m, then on to the portal.
      const stopped = playerM >= 300 && stopS > 0;
      if (stopped) stopS -= dt;
      speed = stopped ? 0 : Math.min(speed + 3 * dt, RIDEABLES.kickScooter.maxSpeedMps);
      playerM = Math.min(playerM + speed * dt, WALK_ROUTE_LENGTH_M);
      const at = routePoint(playerM);
      if (!stepRabbit(rabbit, dt, { playerM, playerX: at.x, playerZ: at.z }).visible) break;
      maxLead = Math.max(maxLead, rabbit.alongM - playerM);
      // Up to the last sharp bend, where it slows on purpose (RABBIT.slow).
      const open = playerM > 100 && playerM < RABBIT.slow.fromM - RABBIT.leadM;
      if (speed === 10 && open) ridingLead = Math.min(ridingLead, rabbit.alongM - playerM);
    }
    expect(maxLead).toBeLessThanOrEqual(12 + 1e-9);
    // It leads: at full speed it stays well ahead of the player, before the bend.
    expect(ridingLead).toBeGreaterThan(9);
    expect(rabbit.mode).toBe('gone');
  });

  it('clamps points to the ends and offsets them to the right of travel', () => {
    expect(routePoint(-5)).toEqual(WALK_START);
    expect(routePoint(WALK_ROUTE_LENGTH_M + 5)).toEqual(WALK_END);
    const at = routePoint(HERD_AT_M);
    const right = routeSide(HERD_AT_M, 2);
    const left = routeSide(HERD_AT_M, -2);
    expect(Math.hypot(right.x - at.x, right.z - at.z)).toBeCloseTo(2, 5);
    // Riding west on the cliff top, the right of travel is the inland north (-z).
    expect(right.z).toBeLessThan(at.z);
    expect(left.z).toBeGreaterThan(at.z);
    const yaw = routeHeading(HERD_AT_M);
    expect((right.x - at.x) * Math.sin(yaw) + (right.z - at.z) * Math.cos(yaw)).toBeCloseTo(0, 5);
  });

  it('keeps the heading defined at both ends', () => {
    expect(Number.isFinite(routeHeading(0))).toBe(true);
    expect(Number.isFinite(routeHeading(WALK_ROUTE_LENGTH_M))).toBe(true);
    // The last metres head west-north-west, to the edge.
    const last = bearingDeg(routeHeading(WALK_ROUTE_LENGTH_M));
    expect(last).toBeGreaterThan(281.25);
    expect(last).toBeLessThan(303.75);
  });

  it('locates a point on its leg of the hairpin ramp at the gate', () => {
    // Between the two legs of the ramp, 1 m from each.
    const firstLeg = routeLocate(-1670, 2346.6, WALK_ROUTE, 0, 22);
    const returnLeg = routeLocate(-1670, 2346.6, WALK_ROUTE, 22);
    expect(firstLeg.alongM).toBeLessThan(22);
    expect(returnLeg.alongM).toBeGreaterThan(22);
    expect(firstLeg.offsetM).toBeLessThan(1.2);
    expect(returnLeg.offsetM).toBeLessThan(1.2);
    const herd = routePoint(HERD_AT_M);
    const fix = routeLocate(herd.x, herd.z);
    expect(fix.alongM).toBeCloseTo(HERD_AT_M, 3);
    expect(fix.offsetM).toBeCloseTo(0, 3);
  });

  it('knows the narrow footways under the route', () => {
    expect(walkWidth(0)).toBe(2);
    expect(walkWidth(100)).toBe(5);
    expect(walkWidth(250)).toBe(2);
    expect(walkWidth(800)).toBe(2);
    expect(walkWidth(WALK_ROUTE_LENGTH_M)).toBe(2.5);
  });

  it('builds any route from points', () => {
    const route = makeWalkRoute([[0, 0], [3, 4], [3, 10]]);
    expect(route.length).toBe(11);
    expect(route.s).toEqual([0, 5, 11]);
    expect(routePoint(8, route)).toEqual({ x: 3, z: 7 });
    expect(routeHeading(8, route)).toBeCloseTo(0, 5);
  });
});

describe('Walk route, wired to the ride', () => {
  it('follows a rider on the right leg of the ramp and round every bend, never jumping', () => {
    const dt = 1 / 60;
    let fixM = 0;
    let worst = 0;
    let fastest = 0;
    for (let alongM = 0; alongM <= WALK_ROUTE_LENGTH_M; alongM += 10 * dt) {
      // Up to 0.5 m beside the line, as a rider wobbles: the ramp's legs are 2 m apart.
      const at = routeSide(alongM, 0.5 * Math.sin(alongM * 0.7));
      const fix = locateWalk(at.x, at.z, fixM);
      worst = Math.max(worst, Math.abs(fix.alongM - alongM));
      fastest = Math.max(fastest, fix.alongM - fixM);
      fixM = fix.alongM;
    }
    expect(worst).toBeLessThan(1.5);
    // At 10 m/s a frame moves 0.17 m: the fix never leaps to the other leg.
    expect(fastest).toBeLessThan(1);
    expect(LOCATE.aheadM).toBeGreaterThan(10 * 0.5);
  });

  it('finds a player far off its window anywhere on the route', () => {
    const herd = routePoint(HERD_AT_M);
    const fix = locateWalk(herd.x, herd.z, 0);
    expect(fix.alongM).toBeCloseTo(HERD_AT_M, 3);
    expect(fix.offsetM).toBeCloseTo(0, 3);
    // Beside the route the fix stays near the last one.
    const near = routeSide(40, 8);
    expect(Math.abs(locateWalk(near.x, near.z, 38).alongM - 40)).toBeLessThan(1);
  });

  it('rides gate to rock: the calls in order, the rabbit 12 m ahead, the cut once at 981 m', () => {
    const dt = 1 / 60;
    const walk = createWalk(0);
    const rabbit = createRabbit({ playerM: 0 });
    const said: string[] = [];
    const cuts: number[] = [];
    let fixM = 0;
    let speed = 0;
    let maxLead = -Infinity;
    let goneAtM = Infinity;
    for (let t = 0, alongM = 0; t < 140 && alongM < WALK_ROUTE_LENGTH_M; t += dt) {
      speed = Math.min(speed + 4 * dt, RIDEABLES.kickScooter.maxSpeedMps);
      alongM = Math.min(alongM + speed * dt, WALK_ROUTE_LENGTH_M);
      const at = routeSide(alongM, 0.4 * Math.sin(t));
      const fix = locateWalk(at.x, at.z, fixM);
      fixM = fix.alongM;
      const out = stepWalk(walk, { alongM: fix.alongM, offsetM: fix.offsetM });
      said.push(...out.lines.map((line) => line.text));
      if (out.enterTunnel) cuts.push(fix.alongM);
      const pose = stepRabbit(rabbit, dt, {
        playerM: out.alongM,
        playerX: at.x,
        playerZ: at.z,
        astray: out.astray,
      });
      if (pose.visible) maxLead = Math.max(maxLead, rabbit.alongM - walk.bestM);
      else goneAtM = Math.min(goneAtM, fix.alongM);
    }
    expect(said.filter((text) => TURN_CALLS.some((call) => call.text === text))).toEqual(
      TURN_CALLS.map((call) => call.text),
    );
    // Nobody strays on the line: the leash stays quiet.
    expect(said.some((text) => /rabbit went the other way|Wrong way|Fish are west/.test(text)))
      .toBe(false);
    expect(maxLead).toBeLessThanOrEqual(RABBIT.leadM + 1e-9);
    expect(cuts).toHaveLength(1);
    expect(cuts[0]).toBeGreaterThanOrEqual(CUT_AT_M);
    expect(cuts[0]).toBeLessThan(PORTAL_MOUTH_M);
    // Into the hole about a second ahead of the player.
    expect(goneAtM).toBeLessThan(PORTAL_MOUTH_M);
    expect(goneAtM).toBeGreaterThan(PORTAL_MOUTH_M - 2 * RIDEABLES.kickScooter.maxSpeedMps);
  });

  it('parks the rental row and the crew beside the ramp at the gate, off the line', () => {
    const spots = [...rentalSpots(), RENTAL_ROW.stand, ...WALK_CREW.map((member) => member.at)];
    expect(rentalSpots()).toHaveLength(RENTAL_ROW.count);
    for (const spot of spots) {
      expect(Math.hypot(spot.x - WALK_START.x, spot.z - WALK_START.z)).toBeLessThan(6);
      expect(routeLocate(spot.x, spot.z, WALK_ROUTE, 0, 40).offsetM).toBeGreaterThan(1.5);
    }
    // The cut lands the player at the gate, within reach of the first kick.
    const first = rentalSpots()[0];
    expect(Math.hypot(first.x - WALK_START.x, first.z - WALK_START.z)).toBeLessThan(
      RENTAL_ROW.reachM,
    );
    expect(WALK_CREW.map((member) => member.id).sort()).toEqual(
      ['bitblitboi', 'gigi', 'shadrach'],
    );
    // From the gate the rabbit waiting down the ramp shows: no figure stands in the line.
    const rabbit = routePoint(RABBIT.leadM);
    const view = { x: rabbit.x - WALK_START.x, z: rabbit.z - WALK_START.z };
    const length = Math.hypot(view.x, view.z);
    for (const { at } of WALK_CREW) {
      const rel = { x: at.x - WALK_START.x, z: at.z - WALK_START.z };
      const across = Math.abs(rel.x * view.z - rel.z * view.x) / length;
      expect(across).toBeGreaterThan(0.8);
    }
    // The step's beacon rings the middle of the row.
    const middle = rentalMiddle();
    const spread = rentalSpots().map((spot) => Math.hypot(spot.x - middle.x, spot.z - middle.z));
    expect(Math.max(...spread)).toBeCloseTo((RENTAL_ROW.spacingM * (RENTAL_ROW.count - 1)) / 2, 9);
  });
});
