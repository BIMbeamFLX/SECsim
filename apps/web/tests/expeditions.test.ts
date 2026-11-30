import { Group, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { chapterSites, walk } from '../src/world/expeditions/view';
import { elevation, surface } from '../src/world/expeditions/terrain';
import type { Week } from '../src/world/expeditions/types';

describe('island visits', () => {
  it('uses the ridge material on every face of the loose summit basalt', () => {
    const site = chapterSites(6).find(s => s.id === 'pico-arieiro')!;
    const world = new Group();
    site.build(world);
    const rocks = world.getObjectByName('loose-basalt') as Mesh;
    const ground = world.getObjectByName('terrain-arieiro') as Mesh;
    expect(rocks.material).toBe(ground.material);
    expect(rocks.geometry.attributes.uv.count).toBe(rocks.geometry.attributes.position.count);
  });
  it('keeps both mast stays on their stakes through the summit deployment', () => {
    const site = chapterSites(6).find(s => s.id === 'pico-arieiro')!;
    for (const reducedMotion of [false, true]) {
      const world = new Group();
      site.build(world);
      const mast = world.getObjectByName('field-mast')!;
      site.stops[0].activate!(world);
      for (const time of [0, 0.6, 1.3]) {
        site.update!(world, time, reducedMotion);
        if (reducedMotion || time > 1.2) expect(mast.rotation.z).toBeCloseTo(0);
        else expect(mast.rotation.z).toBeCloseTo(time ? -0.74 : -1.48);
        const collar = mast.localToWorld(new Vector3(0, 4.8 * 0.72, 0));
        for (const side of [-1, 1]) {
          const stay = world.getObjectByName('mast-stay-' + side)!;
          const foot = stay.localToWorld(new Vector3(0, -0.5, 0));
          expect(foot.x).toBeCloseTo(mast.position.x + side * 1.3);
          expect(foot.z).toBeCloseTo(mast.position.z - 1.8);
          expect(foot.y).toBeCloseTo(surface('arieiro', foot.x, foot.z) + 0.11);
          expect(stay.localToWorld(new Vector3(0, 0.5, 0)).distanceTo(collar)).toBeLessThan(1e-6);
        }
      }
    }
  });
  it('lets the player surface before throwing water back and keeps a reduced-motion view', () => {
    const site = chapterSites(2).find((s) => s.id === 'lido-waterfight')!;
    const world = new Group();
    site.build(world);
    expect(site.optional).toBe(true);
    expect(site.cameraOffset!(world, 0, false)).toEqual([0, 0, 0]);
    world.userData.elapsed = 3;
    site.stops[0].activate!(world);
    expect(site.stops[1].ready!(world)).toBe(false);
    world.userData.elapsed = 5;
    expect(site.stops[1].ready!(world)).toBe(true);
    expect(site.cameraOffset!(world, 5, false)).toEqual(site.cameraOffset!(world, 5, true));
    site.stops[1].activate!(world);
    site.update!(world, 5.9, false);
    expect(world.getObjectByName('return-splash')!.visible).toBe(true);
  });
  it('lands the key beside the cat and drops the trader’s dummy into the basin', () => {
    const site = chapterSites(6).find((s) => s.id === 'balloon-landing')!;
    // Balloons are devices: the basket only comes down here, the player never boards or flies.
    const actions = site.stops.flatMap((stop) => [stop, ...(stop.alternatives ?? [])]);
    const words = [site.detail, ...actions.flatMap((stop) => [stop.label, stop.result])].join(' ');
    expect(words).not.toMatch(/\b(board|fl(y|ies|ight)|passenger|climb|launch|up\b)/i);
    expect(site.stops[0].label).toBe('Land it with your own key');
    for (const leveraged of [false, true]) {
      const world = new Group();
      site.build(world);
      world.userData.elapsed = 0;
      const desk = leveraged ? site.stops[0].alternatives![0] : site.stops[0];
      desk.activate!(world);
      expect(site.stops[1].ready!(world)).toBe(false);
      world.userData.elapsed = 6;
      site.update!(world, 6, false);
      expect(site.stops[1].ready!(world)).toBe(true);
      expect(world.getObjectByName('landing-courtyard')!.visible).toBe(!leveraged);
      expect(world.getObjectByName('basket-trader')!.visible).toBe(leveraged);
      expect(site.stops[1].activate!(world)).toContain(leveraged ? 'dummy sink' : 'cat');
    }
  });
  it('grounds every chapter entrance and action inside its movement bounds', () => {
    const ids = new Set<string>();
    for (const week of [1, 2, 3, 4, 5, 6] as Week[]) {
      for (const site of chapterSites(week)) {
        expect(ids.has(site.id)).toBe(false);
        ids.add(site.id);
        const [left, right, far, near] = site.bounds;
        const points = [site.spawn, ...site.stops.map((stop) => [stop.x, stop.z])];
        for (const [x, z] of points) {
          expect(x).toBeGreaterThanOrEqual(left);
          expect(x).toBeLessThanOrEqual(right);
          expect(z).toBeGreaterThanOrEqual(far);
          expect(z).toBeLessThanOrEqual(near);
        }
        const world = new Group();
        site.build(world);
        expect(world.children.length, site.id).toBeGreaterThan(0);
      }
    }
  });

  it('stages the submarine submerged at the end of a one-kilometre ride', () => {
    const route = chapterSites(6);
    const launch = route.findIndex((site) => site.id === 'canical');
    const passage = route[launch + 1];
    const end = passage.stops[0];
    expect(passage.vehicle).toBe('jetski');
    expect(Math.hypot(end.x - passage.spawn[0], end.z - passage.spawn[1])).toBe(1000);
    const world = new Group();
    passage.build(world);
    const sub = world.getObjectByName('submarine')!;
    expect(sub.position.y).toBeLessThan(-4);
    expect(sub.userData.surfacing).toBeUndefined();
    end.activate!(world);
    expect(sub.userData.surfacing).toBe(true);
    expect(walk(passage, 35, -1005, 0, 1, 1, 1)).toEqual([36, -1006]);
  });

  it('leaves the terrace dry until Farmer opens the fourth panel', () => {
    const site = chapterSites(2).find((s) => s.id === 'irrigation-workshop')!;
    const world = new Group();
    site.build(world);
    for (const [index, stop] of site.stops.entries()) {
      expect(world.getObjectByName('irrigated-bed')!.visible).toBe(false);
      stop.activate!(world);
      expect(world.getObjectByName('controller-panel-' + index)!.visible).toBe(false);
    }
    expect(world.getObjectByName('irrigated-bed')!.visible).toBe(true);
    expect(world.getObjectByName('farmer-seed')!.visible).toBe(true);
  });

  it('keeps the offshore route below water and the summit on measured high ground', () => {
    expect(elevation('arieiro', 0, 0)).toBeGreaterThan(1700);
    for (let z = 0; z >= -1006; z -= 10) {
      for (const x of [-36, 0, 36]) expect(surface('ponta', x, z)).toBeLessThan(0);
    }
  });

  it('fades the sinking phone before opening the replacement and revisits its mooring in W6', () => {
    const basin = chapterSites(4).find((site) => site.id === 'handset-basin')!;
    const world = new Group();
    basin.build(world);
    const glow = world.getObjectByName('submerged-glow')!;
    const contents = world.getObjectByName('case-contents')!;
    expect(contents.visible).toBe(false);
    const open = basin.stops[2];
    expect(open.ready!(world)).toBe(false);
    world.userData.elapsed = 8;
    basin.stops[1].activate!(world);
    basin.update!(world, 9.5, false);
    expect(glow.visible).toBe(true);
    basin.update!(world, 12, false);
    expect(glow.visible).toBe(false);
    world.userData.elapsed = 13;
    expect(open.ready!(world)).toBe(true);
    open.activate!(world);
    expect(contents.visible).toBe(true);
    const [summit, echo, launch] = chapterSites(6);
    expect(summit.quietSeconds).toBe(240);
    expect(echo.id).toBe('harbour-echo');
    expect(echo.optional).toBe(true);
    expect(launch.id).toBe('canical');
  });

  it('includes all 21 balls and opens the Palace door only at the threshold', () => {
    const court = chapterSites(5).find((site) => site.id === 'key-handover')!;
    const world = new Group();
    court.build(world);
    expect(world.children.filter((node) => node.name.startsWith('table-ball-'))).toHaveLength(21);
    world.clear();
    const door = chapterSites(6).at(-1)!;
    door.build(world);
    const light = world.getObjectByName('threshold-light')!;
    expect(light.visible).toBe(false);
    door.stops[0].activate!(world);
    expect(light.visible).toBe(true);
  });
});
