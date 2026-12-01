import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildRoadGraph, type NavRoad, snapToGraph } from '../src/navigation/graph';
import {
  buildChevronGeometry,
  buildLineTexture,
  guideBrightness,
  LINE_SAMPLES,
  lineStrip,
} from '../src/navigation/guide';
import { chipLine } from '../src/navigation/index';
import { callDistanceM, createNavigator, locateOnRoute, NAV } from '../src/navigation/navigator';
import { findRoute, pointAt, turnAngleDeg, turnKind } from '../src/navigation/route';
import { goalChip, manoeuvreIcon } from '../src/ui/hud';
import { loadWorld, validateRoads } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

/** A street from points; intermediate vertices every 50 m so crossings share nodes. */
function street(kind: string, from: [number, number], to: [number, number], extra: Partial<NavRoad> = {}): NavRoad {
  const points: [number, number][] = [];
  const steps = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 50);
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

describe('road graph', () => {
  it('merges shared vertices into junctions', () => {
    const graph = buildRoadGraph(grid());
    // 9 x 9 vertices every 50 m on the lines, crossings shared: 3 * 9 + 3 * 9 - 9.
    expect(graph.nodeCount).toBe(45);
    const ride = graph.adjacency('ride');
    const centre = [...Array(graph.nodeCount).keys()].find(
      (n) => graph.x[n] === 200 && graph.z[n] === 200,
    ) as number;
    expect(ride.degree[centre]).toBe(4);
    const corner = [...Array(graph.nodeCount).keys()].find(
      (n) => graph.x[n] === 0 && graph.z[n] === 0,
    ) as number;
    expect(ride.degree[corner]).toBe(2);
  });

  it('closes footways and steps to the scooter, tunnels to everyone', () => {
    const graph = buildRoadGraph([
      street('footway', [0, 0], [100, 0]),
      street('steps', [100, 0], [150, 0]),
      street('residential', [150, 0], [250, 0], { tunnel: true }),
    ]);
    expect(snapToGraph(graph, 50, 2, 'ride', 30)).toBeNull();
    expect(snapToGraph(graph, 50, 2, 'foot', 30)?.distance).toBeCloseTo(2);
    expect(snapToGraph(graph, 200, 2, 'foot', 30)).toBeNull();
  });
});

describe('A* routes', () => {
  it('finds the shortest drivable path and its length', () => {
    const graph = buildRoadGraph(grid());
    const route = findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 400, z: 400 }, mode: 'ride' });
    expect(route).not.toBeNull();
    expect(route?.length).toBeCloseTo(800, 0);
    expect(route?.points[0]).toEqual({ x: 0, z: 0 });
    expect(route?.points.at(-1)).toEqual({ x: 400, z: 400 });
  });

  it('prefers the main road over a pedestrian shortcut on the scooter, not on foot', () => {
    const graph = buildRoadGraph([
      street('pedestrian', [0, 0], [200, 0]),
      street('secondary', [0, 0], [0, 50]),
      street('secondary', [0, 50], [200, 50]),
      street('secondary', [200, 50], [200, 0]),
    ]);
    const ride = findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 200, z: 0 }, mode: 'ride' });
    const foot = findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 200, z: 0 }, mode: 'foot' });
    expect(ride?.length).toBeCloseTo(300, 0);
    expect(foot?.length).toBeCloseTo(200, 0);
  });

  it('respects one-way streets on the scooter only', () => {
    const roads = [
      street('residential', [0, 0], [200, 0], { oneway: -1 }),
      street('residential', [0, 0], [0, 100]),
      street('residential', [0, 100], [200, 100]),
      street('residential', [200, 100], [200, 0]),
    ];
    const graph = buildRoadGraph(roads);
    const ride = findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 200, z: 0 }, mode: 'ride' });
    const back = findRoute(graph, { from: { x: 200, z: 0 }, to: { x: 0, z: 0 }, mode: 'ride' });
    const foot = findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 200, z: 0 }, mode: 'foot' });
    expect(ride?.length).toBeCloseTo(400, 0);
    expect(back?.length).toBeCloseTo(200, 0);
    expect(foot?.length).toBeCloseTo(200, 0);
    // The degree counts the one-way street in both directions.
    const corner = [...Array(graph.nodeCount).keys()].find(
      (n) => graph.x[n] === 0 && graph.z[n] === 0,
    ) as number;
    expect(graph.adjacency('ride').degree[corner]).toBe(2);
  });

  it('keeps the one-way mark of roads.json through validation', () => {
    const base = { kind: 'residential', width_m: 5, bridge: false, tunnel: false,
      points: [[0, 0], [10, 0]] };
    const roads = validateRoads({ roads: [
      { ...base, id: 'a', oneway: 1 },
      { ...base, id: 'b', oneway: -1 },
      { ...base, id: 'c', oneway: 'yes' },
      { ...base, id: 'd' },
    ] });
    expect(roads.map((r) => r.oneway)).toEqual([1, -1, undefined, undefined]);
    expect('oneway' in roads[3]).toBe(false);
  });

  it('returns null without a road near or without a connection', () => {
    const graph = buildRoadGraph([street('residential', [0, 0], [100, 0]),
      street('residential', [500, 0], [600, 0])]);
    expect(findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 550, z: 0 }, mode: 'ride' })).toBeNull();
    expect(findRoute(graph, { from: { x: 0, z: 300 }, to: { x: 50, z: 0 }, mode: 'ride' })).toBeNull();
  });

  it('routes along one segment without a search', () => {
    const graph = buildRoadGraph([street('residential', [0, 0], [50, 0])]);
    const route = findRoute(graph, { from: { x: 10, z: 1 }, to: { x: 40, z: 1 }, mode: 'ride' });
    expect(route?.length).toBeCloseTo(32, 0);
  });

  it('charges a U-turn when the start heading points away', () => {
    // A block: west round to the goal is 270 m, east round 330 m.
    const graph = buildRoadGraph([
      street('residential', [-100, 0], [100, 0]),
      street('residential', [-100, 0], [-100, -100]),
      street('residential', [100, 0], [100, -100]),
      street('residential', [-100, -100], [100, -100]),
    ]);
    const goal = { x: -30, z: -100 };
    // Heading +x (PI / 2): going back west costs the U-turn, so the route goes east round.
    const east = findRoute(graph, { from: { x: 0, z: 0 }, to: goal, mode: 'ride', heading: Math.PI / 2 });
    const west = findRoute(graph, { from: { x: 0, z: 0 }, to: goal, mode: 'ride', heading: -Math.PI / 2 });
    const foot = findRoute(graph, { from: { x: 0, z: 0 }, to: goal, mode: 'foot', heading: Math.PI / 2 });
    expect(west?.length).toBeCloseTo(270, 0);
    expect(east?.length).toBeCloseTo(330, 0);
    expect(foot?.length).toBeCloseTo(270, 0);
  });
});

describe('manoeuvres', () => {
  it('detects the turn at a junction with side, kind and street', () => {
    const graph = buildRoadGraph(grid());
    // From the north-west corner to a goal that every shortest path reaches through a junction.
    const route = findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 200, z: 300 }, mode: 'ride' });
    const turns = route?.manoeuvres ?? [];
    expect(turns.at(-1)?.kind).toBe('arrive');
    const first = turns[0];
    expect(['left', 'right']).toContain(first.kind);
    // Whichever way A* picked, the side must match the geometry.
    const before = pointAt(route!, first.s - 20);
    const after = pointAt(route!, first.s + 20);
    const angle = turnAngleDeg(
      { x: first.x - before.x, z: first.z - before.z },
      { x: after.x - first.x, z: after.z - first.z },
    );
    expect(first.kind).toBe(angle > 0 ? 'right' : 'left');
    expect(first.street).toMatch(/Avenue|Street/);
  });

  it('turns right when facing east and turning south (x east, z south)', () => {
    expect(turnAngleDeg({ x: 1, z: 0 }, { x: 0, z: 1 })).toBeCloseTo(90);
    expect(turnKind(90)).toBe('right');
    expect(turnKind(-90)).toBe('left');
    expect(turnKind(-45)).toBe('slight-left');
    expect(turnKind(150)).toBe('sharp-right');
    expect(turnKind(20)).toBeNull();
  });

  it('ignores bends that are not junctions', () => {
    const graph = buildRoadGraph([{ kind: 'residential', points: [[0, 0], [100, 0], [100, 100]] }]);
    const route = findRoute(graph, { from: { x: 0, z: 0 }, to: { x: 100, z: 100 }, mode: 'ride' });
    expect(route?.manoeuvres.map((m) => m.kind)).toEqual(['arrive']);
  });

  it('locates the player along the route with distance and offset', () => {
    const route = { points: [{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100, z: 100 }], s: [0, 100, 200] };
    const hit = locateOnRoute(route, 100 + 3, 40, 0, 1e9);
    expect(hit.s).toBeCloseTo(140);
    expect(hit.offset).toBeCloseTo(3);
    expect(pointAt(route, 150)).toEqual({ x: 100, z: 50 });
  });
});

describe('navigator', () => {
  const graph = buildRoadGraph(grid());
  // Mid-block on x = 200: every shortest path turns at a junction (not only at a corner).
  const goal = { x: 200, z: 300 };

  function drive(nav: ReturnType<typeof createNavigator>, path: [number, number][], speed = 10,
    mode: 'ride' | 'foot' = 'ride') {
    const events: string[] = [];
    const callsAt: number[] = [];
    for (let i = 0; i + 1 < path.length; i += 1) {
      const [ax, az] = path[i];
      const [bx, bz] = path[i + 1];
      const length = Math.hypot(bx - ax, bz - az);
      const heading = Math.atan2(bx - ax, bz - az);
      for (let d = 0; d < length; d += speed * 0.1) {
        const p = { x: ax + ((bx - ax) * d) / length, z: az + ((bz - az) * d) / length };
        for (const e of nav.update(0.1, { ...p, heading, speed, mode }, goal)) {
          events.push(e.type);
          if (e.type === 'call') callsAt.push(e.distanceM);
        }
      }
    }
    return { events, callsAt };
  }

  it('calls each turn once, 60 to 120 m ahead, then the arrival', () => {
    const nav = createNavigator(graph);
    nav.update(0.1, { x: 0, z: 0, heading: Math.PI / 2, speed: 0, mode: 'ride' }, goal);
    const route = nav.guidance().route!;
    const turn = route.manoeuvres[0];
    const path: [number, number][] = route.points.map((p) => [p.x, p.z]);
    const { events, callsAt } = drive(nav, path, 10);
    expect(events.filter((e) => e === 'call')).toHaveLength(route.manoeuvres.length - 1);
    for (const at of callsAt) {
      expect(at).toBeGreaterThanOrEqual(NAV.callMinM - 2);
      expect(at).toBeLessThanOrEqual(NAV.callMaxM + 1);
    }
    expect(events).toContain('arrive');
    expect(events).not.toContain('recalc');
    expect(turn.kind).not.toBe('arrive');
  });

  it('the call distance grows with speed, within 60 to 120 m', () => {
    expect(callDistanceM(2)).toBe(60);
    expect(callDistanceM(12)).toBe(84);
    expect(callDistanceM(40)).toBe(120);
  });

  it('reports the next manoeuvre and the distance to it', () => {
    const nav = createNavigator(graph);
    nav.update(0.1, { x: 0, z: 0, heading: Math.PI / 2, speed: 0, mode: 'ride' }, goal);
    const on = pointAt(nav.guidance().route!, 50);
    nav.update(0.1, { ...on, heading: Math.PI / 2, speed: 5, mode: 'ride' }, goal);
    const g = nav.guidance();
    expect(g.progressM).toBeCloseTo(50, 0);
    expect(g.next?.kind).toMatch(/left|right/);
    expect(g.nextM).toBeCloseTo((g.next?.s ?? 0) - 50, 0);
    expect(chipLine(g.next!.kind, 150)).toMatch(/^(Left|Right) in 150 m$/);
  });

  it('a missed turn reroutes with hysteresis', () => {
    const nav = createNavigator(graph);
    nav.update(0.1, { x: 0, z: 0, heading: Math.PI / 2, speed: 0, mode: 'ride' }, goal);
    const route = nav.guidance().route!;
    const turn = route.manoeuvres[0];
    // Ride to the turn and on straight past it, the way we came.
    const before = pointAt(route, turn.s - 80);
    const dx = turn.x - before.x;
    const dz = turn.z - before.z;
    const len = Math.hypot(dx, dz);
    const past: [number, number] = [turn.x + (dx / len) * 60, turn.z + (dz / len) * 60];
    const { events } = drive(nav, [[before.x, before.z], [turn.x, turn.z], past], 10);
    // A short wobble does not reroute: the first off-route event comes after the hold.
    expect(events.filter((e) => e === 'missed')).toHaveLength(1);
    // The first off-route event is the missed turn; riding on afterwards is only a recalc.
    expect(events.find((e) => e === 'missed' || e === 'recalc')).toBe('missed');
    expect(nav.guidance().route).not.toBeNull();
  });

  it('a short wobble off the route does nothing', () => {
    const nav = createNavigator(graph);
    nav.update(0.1, { x: 0, z: 0, heading: Math.PI / 2, speed: 0, mode: 'ride' }, goal);
    const first = nav.guidance().route;
    const events: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      events.push(...nav.update(0.1, { x: 20, z: 25, heading: Math.PI / 2, speed: 5, mode: 'ride' },
        goal).map((e) => e.type));
    }
    expect(events).toEqual([]);
    expect(nav.guidance().route).toBe(first);
  });

  it('notices riding the wrong way once', () => {
    const nav = createNavigator(graph);
    nav.update(0.1, { x: 100, z: 0, heading: Math.PI / 2, speed: 0, mode: 'ride' }, goal);
    const route = nav.guidance().route!;
    // Ride backwards along the first stretch for 3 s.
    const events: string[] = [];
    const at = pointAt(route, 30);
    const ahead = pointAt(route, 40);
    const heading = Math.atan2(at.x - ahead.x, at.z - ahead.z);
    for (let i = 0; i < 40; i += 1) {
      events.push(...nav.update(0.1, { ...at, heading, speed: 6, mode: 'ride' }, goal)
        .map((e) => e.type));
    }
    expect(events.filter((e) => e === 'wrong-way')).toHaveLength(1);
  });

  it('reroutes silently when the mode changes, and routes on foot over steps', () => {
    const nav = createNavigator(buildRoadGraph(grid([street('steps', [400, 400], [400, 450])])));
    const target = { x: 400, z: 450 };
    const e1 = nav.update(0.1, { x: 0, z: 0, heading: 0, speed: 0, mode: 'foot' }, target);
    expect(e1).toEqual([{ type: 'route', reason: 'new' }]);
    expect(nav.guidance().route?.mode).toBe('foot');
    const e2 = nav.update(0.1, { x: 0, z: 0, heading: 0, speed: 0, mode: 'ride' }, target);
    expect(e2).toEqual([{ type: 'route', reason: 'mode' }]);
    expect(nav.guidance().route?.points.at(-1)).toEqual(target);
  });
});

describe('guide geometry', () => {
  const route = { points: [{ x: 0, z: 0 }, { x: 0, z: 100 }], s: [0, 100], length: 100 };

  it('lays the route line along the route, faint right ahead and fading out', () => {
    const strip = lineStrip(route, 5, 60, x => 10 + .5 * x);
    expect(strip.count).toBe(LINE_SAMPLES);
    // Both edges follow the bank across the direction of travel (+z).
    expect(strip.positions.slice(0, 6).map((v) => +v.toFixed(2))).toEqual([.42, 10.35, 5, -.42,
      9.93, 5]);
    expect(strip.alphas[0]).toBeLessThan(0.3);
    expect(Math.max(...strip.alphas)).toBe(1);
    expect(strip.alphas.at(-1)).toBeLessThan(0.1);
  });

  it('leaves the asphalt visible between successive route markings', () => {
    const texture = buildLineTexture();
    const pixels = texture.image.data!;
    const alpha = Array.from(pixels).filter((_, i) => i % 4 === 3);
    const painted = alpha.filter(a => a > 0).length / alpha.length;
    expect(painted).toBeGreaterThan(.08);
    expect(painted).toBeLessThan(.16);
    texture.dispose();
  });

  it('stops at the end of the route', () => {
    expect(lineStrip(route, 80, 140, () => 0).count).toBe(11);
  });

  it('dims the unlit guide at night', () => {
    expect(guideBrightness(0).line).toBeLessThan(guideBrightness(1).line);
    expect(guideBrightness(0).arrow).toBeGreaterThan(0.6);
  });

  it('builds the chevron flat with its tip forward (+z) and its top facing up', () => {
    const geometry = buildChevronGeometry();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.max.z).toBeGreaterThan(-box.min.z);
    expect(box.max.y - box.min.y).toBeLessThan(0.3);
    expect(geometry.getAttribute('color').count).toBe(geometry.getAttribute('position').count);
  });
});

describe('goal chip with a route', () => {
  it('shows the next manoeuvre and points the needle along the route', () => {
    const chip = goalChip({ objective: { text: 'Ride to your flat', distanceM: 2490, x: 0, z: 0,
      next: 'Left in 80 m', nextKind: 'left', aim: { x: 5, z: 5 } } }, null);
    expect(chip?.next).toBe('Left in 80 m');
    expect(chip?.target).toEqual({ x: 5, z: 5 });
    expect(chip?.distance).toBe('2.49 km');
    const plain = goalChip({ objective: { text: 'Go', distanceM: 10, x: 1, z: 2 } }, null);
    expect(plain?.next).toBeNull();
    expect(plain?.target).toEqual({ x: 1, z: 2 });
    expect(manoeuvreIcon('sharp-left')).toBe('turn-left');
    expect(manoeuvreIcon('slight-right')).toBe('turn-right');
    expect(manoeuvreIcon('arrive')).toBe('arrive');
    expect(manoeuvreIcon(null)).toBe('straight');
    expect(chipLine('arrive', 42)).toBe('Arrive in 40 m');
    expect(chipLine('slight-right', 1234)).toBe('Bear right in 1.2 km');
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'roads.json'));

describe.skipIf(!hasWorld)('routes in the baked bay', () => {
  it('rides from the airport handover to the flat along the streets', async () => {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    const t0 = performance.now();
    const graph = buildRoadGraph(world.roads);
    const built = performance.now() - t0;
    const flat = world.locations.find((l) => l.nr === 3)!;
    const t1 = performance.now();
    const route = findRoute(graph, { from: { x: 2200, z: 938 }, to: flat, mode: 'ride' });
    const searched = performance.now() - t1;
    expect(route).not.toBeNull();
    const crow = Math.hypot(flat.x - 2200, flat.z - 938);
    expect(route!.length).toBeGreaterThan(crow);
    expect(route!.length).toBeLessThan(crow * 1.8);
    const turns = route!.manoeuvres.filter((m) => m.kind !== 'arrive');
    expect(turns.length).toBeGreaterThan(2);
    expect(turns.length).toBeLessThan(40);
    // Budget on a desktop CPU; Felix's laptop is slower, but this runs once per (re)route.
    expect(built).toBeLessThan(1500);
    expect(searched).toBeLessThan(300);
  });
});
