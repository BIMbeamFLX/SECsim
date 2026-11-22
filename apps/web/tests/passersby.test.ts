import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import {
  clearStretch,
  createPassersby,
  PASSER_ROUTES,
  PASSERS,
  PASSERSBY,
  passersbyParam,
  routeLength,
  routePose,
} from '../src/npc/passersby';
import type { Road } from '../src/world/format';
import { REAL_WORLD_DIR } from './helpers';

const LINE = [
  [0, 0],
  [0, 10],
  [10, 10],
] as const;

describe('routePose', () => {
  it('walks along the route and turns at its corners', () => {
    expect(routeLength(LINE)).toBeCloseTo(20);
    const start = routePose(LINE, 0);
    expect(start).toMatchObject({ x: 0, z: 0 });
    expect(start.heading).toBeCloseTo(0);
    const corner = routePose(LINE, 15);
    expect(corner.x).toBeCloseTo(5);
    expect(corner.z).toBeCloseTo(10);
    expect(corner.heading).toBeCloseTo(Math.PI / 2);
  });

  it('comes back the same way, facing the other direction', () => {
    const back = routePose(LINE, 25);
    expect(back.x).toBeCloseTo(5);
    expect(back.z).toBeCloseTo(10);
    expect(back.heading).toBeCloseTo(-Math.PI / 2);
    const home = routePose(LINE, 40);
    expect(home.x).toBeCloseTo(0);
    expect(home.z).toBeCloseTo(0);
  });

  it('keeps to the right of the way it walks', () => {
    // Facing +z the right hand points to -x; walking back (-z) it points to +x.
    expect(routePose(LINE, 5, 1).x).toBeCloseTo(-1);
    expect(routePose(LINE, 35, 1).x).toBeCloseTo(1);
  });
});

describe('clearStretch', () => {
  const straight = [
    [0, 0],
    [100, 0],
  ] as const;

  it('keeps the longest free part of a way', () => {
    const blocked = (x: number): boolean => x > 30 && x < 40;
    const part = clearStretch(straight, blocked, 1, 20);
    expect(part).not.toBeNull();
    expect(part?.[0][0]).toBe(40);
    expect(routeLength(part ?? [])).toBeCloseTo(60);
  });

  it('drops a way with no free part long enough', () => {
    expect(clearStretch(straight, (x) => x % 15 < 1, 1, 20)).toBeNull();
    expect(clearStretch(straight, () => false, 1, 20)?.length).toBe(101);
  });
});

describe('passers-by', () => {
  it('walks real figures on known routes, more on higher tiers', () => {
    const routes = new Set(PASSER_ROUTES.map((r) => r.id));
    for (const passer of PASSERS) {
      expect(routes.has(passer.route), passer.route).toBe(true);
      expect(passer.start).toBeGreaterThanOrEqual(0);
      expect(passer.start).toBeLessThan(1);
      expect(passer.speedMps).toBeGreaterThan(0.5);
      expect(passer.speedMps).toBeLessThan(3.5);
    }
    const { low, medium, high } = PASSERSBY.count;
    expect(low).toBeLessThan(medium);
    expect(medium).toBeLessThan(high);
    expect(high).toBeLessThanOrEqual(PASSERS.length);
    // Even the low tier has someone at the promenade, the market and the cathedral.
    const lowRoutes = new Set(PASSERS.slice(0, low).map((p) => p.route));
    expect(lowRoutes.size).toBeGreaterThanOrEqual(3);
  });

  it('is off only for ?passersby=0', () => {
    expect(passersbyParam('?passersby=0')).toBe(false);
    expect(passersbyParam('?intro=0')).toBe(true);
  });

  it('shows as many figures as the tier allows and moves them along their way', () => {
    const roads: Road[] = PASSER_ROUTES.map((route, i) => ({
      id: route.way,
      kind: 'pedestrian',
      width_m: 4,
      bridge: false,
      tunnel: false,
      points: [
        [i * 100, 0],
        [i * 100, 60],
      ],
    }));
    const scene = new Scene();
    const layer = createPassersby({
      scene,
      baseUrl: 'missing/',
      roads,
      quality: 'low',
      groundAt: () => 2,
      isBlocked: () => false,
      onError: () => {},
    });
    expect(layer.list()).toHaveLength(PASSERS.length);
    expect(layer.list().filter((p) => p.visible)).toHaveLength(PASSERSBY.count.low);
    layer.update(0.5);
    const first = layer.list()[0];
    expect(first.y).toBe(2);
    expect(Number.isFinite(first.x)).toBe(true);
    layer.setQuality('high');
    expect(layer.list().filter((p) => p.visible)).toHaveLength(PASSERSBY.count.high);
    layer.setQuality('low');
    expect(layer.list().filter((p) => p.visible)).toHaveLength(PASSERSBY.count.low);
    layer.dispose();
    expect(layer.list()).toHaveLength(0);
  });

  it('skips routes the world data does not have', () => {
    const layer = createPassersby({
      scene: new Scene(),
      baseUrl: 'missing/',
      roads: [],
      quality: 'high',
      groundAt: () => 0,
      isBlocked: () => false,
    });
    expect(layer.list()).toHaveLength(0);
    layer.dispose();
  });

  it.runIf(existsSync(join(REAL_WORLD_DIR, 'roads.json')))(
    'finds every route in the real roads',
    () => {
      const file = JSON.parse(readFileSync(join(REAL_WORLD_DIR, 'roads.json'), 'utf8')) as {
        roads: Road[];
      };
      const ids = new Set(file.roads.map((road) => String(road.id)));
      for (const route of PASSER_ROUTES) expect(ids.has(route.way), route.id).toBe(true);
    },
  );
});
