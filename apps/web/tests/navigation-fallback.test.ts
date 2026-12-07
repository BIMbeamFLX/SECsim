import { describe, expect, it } from 'vitest';
import { buildRoadGraph, type NavRoad, snapToGraph } from '../src/navigation/graph';
import { chevronPose, GUIDE_LOOK } from '../src/navigation/guide';
import { createNavigator } from '../src/navigation/navigator';
import { findRoute, pointAt, ROUTE, uTurnCostM } from '../src/navigation/route';
import { manoeuvreIcon } from '../src/ui/hud';

/** A street from points; intermediate vertices every 50 m so crossings share nodes. */
function street(kind: string, from: [number, number], to: [number, number],
  extra: Partial<NavRoad> = {}): NavRoad {
  const points: [number, number][] = [];
  const steps = Math.max(Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 50), 1);
  for (let i = 0; i <= steps; i += 1) {
    points.push([from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]);
  }
  return { kind, points, ...extra };
}

/** 3 x 3 grid of residential streets, 200 m apart: x = 0, 200, 400 and z = 0, 200, 400. */
function grid(extra: NavRoad[] = []): NavRoad[] {
  const roads: NavRoad[] = [];
  for (const x of [0, 200, 400]) roads.push(street('residential', [x, 0], [x, 400], { name: `Avenue ${x}` }));
  for (const z of [0, 200, 400]) roads.push(street('residential', [0, z], [400, z], { name: `Street ${z}` }));
  return [...roads, ...extra];
}

describe('route fallbacks and costs', () => {
  it('ignores one-way marks only when no legal route exists, and says so', () => {
    // A one-way dead end: in along it, no legal way out.
    const graph = buildRoadGraph([
      street('residential', [0, 0], [200, 0]),
      street('residential', [200, 0], [200, 150], { oneway: 1 }),
    ]);
    const out = findRoute(graph, { from: { x: 200, z: 140 }, to: { x: 0, z: 0 }, mode: 'ride' });
    expect(out).not.toBeNull();
    expect(out?.ignoresOneway).toBe(true);
    const legal = findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 200, z: 140 }, mode: 'ride' });
    expect(legal).not.toBeNull();
    expect(legal?.ignoresOneway).toBeUndefined();
  });

  it('snaps to the main network when the nearest road is a small island', () => {
    // A mapped courtyard street 9 m off Street 0, not joined to it, and a goal next to it.
    const graph = buildRoadGraph(grid([street('service', [90, 9], [110, 9])]));
    const main = graph.mainNetwork('ride');
    const island = [...Array(graph.nodeCount).keys()].find(
      (n) => graph.x[n] === 90 && graph.z[n] === 9,
    ) as number;
    expect(main[island]).toBe(0);
    expect(snapToGraph(graph, 100, 8, 'ride', 60)?.distance).toBeCloseTo(1);
    expect(snapToGraph(graph, 100, 8, 'ride', 60, { mainOnly: true })?.distance).toBeCloseTo(8);
    const route = findRoute(graph, { from: { x: 400, z: 400 }, to: { x: 100, z: 8 }, mode: 'ride' });
    expect(route).not.toBeNull();
  });

  it('snaps the goal to the street that leads there, not only the nearest one', () => {
    // The goal lies by a one-way leading away (nearest) and a two-way street 12 m farther.
    const graph = buildRoadGraph([
      street('residential', [0, 0], [0, 400]),
      street('residential', [0, 400], [400, 400]),
      street('residential', [400, 400], [400, 0]),
      street('residential', [400, 0], [0, 0], { oneway: 1 }),
      street('residential', [0, 50], [300, 50]),
    ]);
    const route = findRoute(graph, { from: { x: 0, z: 10 }, to: { x: 200, z: 15 }, mode: 'ride' });
    expect(route).not.toBeNull();
    // Round the whole block is over 1 km; along z = 50 it is about 280 m.
    expect(route!.length).toBeLessThan(320);
  });

  it('gives the same route twice with reused search buffers', () => {
    const graph = buildRoadGraph(grid());
    const a = findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 400, z: 300 }, mode: 'ride' });
    findRoute(graph, { from: { x: 400, z: 0 }, to: { x: 0, z: 400 }, mode: 'foot' });
    const b = findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 400, z: 300 }, mode: 'ride' });
    expect(b?.points).toEqual(a?.points);
  });

  it('a U-turn costs more the faster the scooter goes', () => {
    expect(uTurnCostM(0)).toBe(ROUTE.uTurnM);
    expect(uTurnCostM(19)).toBeGreaterThan(180);
    expect(uTurnCostM(-19)).toBe(uTurnCostM(19));
  });

  it('routes round a street with a prop on the centre line where it can, on the scooter only', () => {
    const graph = buildRoadGraph(grid());
    const from = { x: 0, z: 100 };
    const to = { x: 200, z: 100 };
    // Block Avenue 0 from z = 100 to 200: the way round by Street 0 wins.
    const blocked: number[] = [];
    for (let s = 0; s < graph.segA.length; s += 1) {
      const mx = (graph.x[graph.segA[s]] + graph.x[graph.segB[s]]) / 2;
      const mz = (graph.z[graph.segA[s]] + graph.z[graph.segB[s]]) / 2;
      if (mx === 0 && mz > 100 && mz < 200) blocked.push(s);
    }
    graph.adjacency('ride');
    graph.penaliseRide(blocked, 400);
    const round = findRoute(graph, { from, to, mode: 'ride', heading: Math.PI });
    expect(round?.points.some((p) => p.z === 0)).toBe(true);
    expect(round?.points.some((p) => p.z === 200)).toBe(false);
    expect(graph.adjacency('foot').cost.every((c) => Number.isFinite(c))).toBe(true);
  });
});

describe('turning around', () => {
  const graph = buildRoadGraph(grid());
  const goal = { x: 200, z: 300 };

  it('a route that starts behind the scooter says turn around, no turn calls until then', () => {
    const nav = createNavigator(graph);
    // On Street 0 heading east at x = 20; the goal is back west and down Avenue 0.
    const target = { x: 0, z: 150 };
    const east = { x: 20, z: 0, heading: Math.PI / 2, speed: 2, mode: 'ride' as const };
    const events = nav.update(0.1, east, target).map((e) => e.type);
    expect(events).toContain('turn-around');
    expect(nav.guidance().turnAround).toBe(true);
    const later: string[] = [];
    for (let i = 0; i < 20; i += 1) later.push(...nav.update(0.1, east, target).map((e) => e.type));
    expect(later).not.toContain('call');
    nav.update(0.1, { ...east, heading: -Math.PI / 2 }, target);
    expect(nav.guidance().turnAround).toBe(false);
  });

  it('riding the wrong way turns the guidance round too', () => {
    const nav = createNavigator(graph);
    nav.update(0.1, { x: 100, z: 0, heading: Math.PI / 2, speed: 0, mode: 'ride' }, goal);
    const route = nav.guidance().route!;
    const at = pointAt(route, 30);
    const ahead = pointAt(route, 40);
    const heading = Math.atan2(at.x - ahead.x, at.z - ahead.z);
    for (let i = 0; i < 150; i += 1) nav.update(0.1, { ...at, heading, speed: 6, mode: 'ride' }, goal);
    expect(nav.guidance().turnAround).toBe(true);
    // Turned round after a long wrong-way ride: back to normal at once, and it stays so.
    const forward = heading + Math.PI;
    for (let i = 0; i < 20; i += 1) {
      nav.update(0.1, { ...at, heading: forward, speed: 6, mode: 'ride' }, goal);
      expect(nav.guidance().turnAround).toBe(false);
    }
  });

  it('counts route versions and replans quietly when asked', () => {
    const nav = createNavigator(graph);
    nav.update(0.1, { x: 0, z: 0, heading: Math.PI / 2, speed: 0, mode: 'ride' }, goal);
    const v = nav.guidance().version;
    nav.replan();
    const events = nav.update(0.1, { x: 1, z: 0, heading: Math.PI / 2, speed: 5, mode: 'ride' }, goal);
    expect(events).toEqual([{ type: 'route', reason: 'better' }]);
    expect(nav.guidance().version).toBe(v + 1);
  });

  it('the chip icon of a U-turn', () => {
    expect(manoeuvreIcon('u-turn')).toBe('u-turn');
  });
});

describe('chevron pose', () => {
  // East along z = 0, then a right turn (south, +z) at x = 100.
  const route = { points: [{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100, z: 100 }], s: [0, 100, 200],
    length: 200 };
  const next = { kind: 'right' as const, s: 100, x: 100, z: 0, angleDeg: 90 };
  const east = Math.PI / 2;

  it('leans into the turn well before the corner', () => {
    const far = chevronPose(route, { progressM: 30, mode: 'ride', next, speed: 16 });
    expect(far.heading).toBeCloseTo(east, 1);
    // 25 m before the corner at about 60 km/h: already clearly turning right (towards 0).
    const near = chevronPose(route, { progressM: 75, mode: 'ride', next, speed: 16 });
    expect(near.heading).toBeLessThan(east - 0.5);
  });

  it('turning around: floats ahead of the rider and points back', () => {
    const pose = chevronPose(route, { progressM: 50, mode: 'ride', x: 50, z: 0, heading: -east,
      speed: 10, turnAround: true });
    expect(pose.x).toBeLessThan(50 - GUIDE_LOOK.aheadM.ride + 0.1);
    expect(Math.cos(pose.heading - east)).toBeGreaterThan(0.9);
  });

  it('never sits on the rider', () => {
    // The route bends back right in front: the chevron moves ahead of the scooter.
    const back = { points: [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: -1 }, { x: -50, z: -1 }],
      s: [0, 4, 5, 59], length: 59 };
    const pose = chevronPose(back, { progressM: 0, mode: 'ride', x: 0, z: 0, heading: east,
      speed: 8 });
    expect(Math.hypot(pose.x, pose.z)).toBeGreaterThanOrEqual(GUIDE_LOOK.clearAheadM);
    expect(pose.x).toBeGreaterThan(0);
  });
});
