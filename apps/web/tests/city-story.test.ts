import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Box3, Mesh, Triangle, Vector3 } from 'three';
import { RENTAL_ROW } from '../src/walk/walk.data';
import { rentalCounter } from '../src/walk/rental';
import { beforeAll, describe, expect, it } from 'vitest';
import { pointInRing } from '../src/world/footprints';
import type { WorldData } from '../src/world/format';
import { gridFromWorld, heightAt, isWalkable } from '../src/world/heightfield';
import {
  CITY_APPROACHES,
  CITY_PROPS,
  cityFurnitureClearance,
  createCityStory,
  hasCityStory,
} from '../src/world/layers/props/cityStory';
import { loadWorld } from '../src/world/load';
import { CONFIG } from '../src/config';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

describe.skipIf(!existsSync(join(REAL_WORLD_DIR, 'meta.json')))('Funchal story furniture', () => {
  let data: WorldData;
  beforeAll(async () => {
    data = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
  });
  it('changes the bank at chapter boundaries and saves the silent sign for week six', () => {
    let chapter = 1;
    const ctx = {
      data,
      heightAt: () => 0,
      time: { hours: 13, elapsed: 0 },
      focus: new Vector3(CITY_APPROACHES.bank.x, 0, CITY_APPROACHES.bank.z),
      chapter: () => chapter,
    };
    const city = createCityStory(ctx);
    const lido = city.root.getObjectByName('lido-board');
    expect(city.root.getObjectByName('sicher')).toBeDefined();
    expect(city.root.getObjectByName('released-pen')).toBeDefined();
    chapter = 2;
    city.update();
    expect(city.root.getObjectByName('relay-operator')).toBeDefined();
    expect(city.root.getObjectByName('relay-operators-mother')).toBeDefined();
    chapter = 3;
    city.update();
    expect(city.root.getObjectByName('relay-operator')).toBeUndefined();
    expect(city.root.getObjectByName('sicher')).toBeDefined();
    ctx.time.elapsed = 1;
    city.update();
    expect(city.root.getObjectByName('atm-printed-slip')?.scale.y).toBe(1);
    expect(city.root.getObjectByName('alley-light-pool')?.visible).toBe(false);
    ctx.focus.set(CITY_APPROACHES.bankAlley.x, 0, CITY_APPROACHES.bankAlley.z);
    city.update();
    expect(city.root.getObjectByName('alley-light-pool')?.visible).toBe(true);
    expect(city.root.getObjectByName('alley-light-pool')?.children).toHaveLength(2);
    const bank = city.root.getObjectByName('fiat-lux');
    expect(city.root.getObjectByName('timechain-jar')).toBeDefined();
    city.update();
    expect(city.root.getObjectByName('fiat-lux')).toBe(bank);
    chapter = 4;
    city.update();
    const men = city.root.getObjectByName('moonlit-bank-clerks')!;
    expect(men.visible).toBe(false);
    ctx.time.hours = 22;
    city.update();
    expect(men.visible).toBe(true);
    chapter = 5;
    city.update();
    expect(city.root.getObjectByName('moonlit-bank-clerks')).toBeUndefined();
    expect(city.root.getObjectByName('sicher')).toBeUndefined();
    expect(city.root.getObjectByName('alley-light-pool')?.children).toHaveLength(1);
    chapter = 6;
    city.update();
    expect(city.root.getObjectByName('cardboard-job-sign')).toBeDefined();
    expect(city.root.getObjectByName('sicher')).toBeDefined();
    expect(city.root.getObjectByName('lido-board')).toBe(lido);
    city.dispose();
  });
  it('grounds every arrival outside the water, walls and rotated prop solids', () => {
    const grid = gridFromWorld(data);
    const ctx = {
      data,
      focus: new Vector3(CITY_APPROACHES.bank.x, 0, CITY_APPROACHES.bank.z),
      time: { hours: 13, elapsed: 0 },
      heightAt: (x: number, z: number) => heightAt(grid, x, z),
    };
    const scene = createCityStory(ctx);
    expect(hasCityStory(data.locations)).toBe(true);
    expect(hasCityStory([])).toBe(false);
    const reserved = cityFurnitureClearance(data.locations)!;
    expect(reserved(316.5, 1272.5, 0.4)).toBe(true);
    const harbour = CITY_APPROACHES.harbourBar;
    expect(reserved(harbour.x, harbour.z, 0.4)).toBe(true);
    expect(reserved(800, 1600, 0.4)).toBe(false);
    expect(cityFurnitureClearance([])).toBeUndefined();
    expect(scene.root.children.map((o) => o.name)).toEqual([
      ...CITY_PROPS.map((p) => p.id),
      'lido-terrace-and-landing',
    ]);
    expect(scene.solids).toHaveLength(CITY_PROPS.length);
    const monument = scene.root.getObjectByName('zarco-monument')!;
    expect(monument.position.x).toBeCloseTo(494.24);
    expect(monument.position.z).toBeCloseTo(1007.51);
    expect(scene.steps.map(step => step.radiusM)).toEqual([2.35, 2.06, 1.68]);
    expect(scene.steps.every(step => step.x === monument.position.x && step.z === monument.position.z)).toBe(true);
    for (const { x, z } of Object.values(CITY_APPROACHES)) {
      expect(isWalkable(grid, x, z)).toBe(true);
      expect(data.buildings.some((b) => pointInRing(b.ring, x, z))).toBe(false);
      expect(data.features.water.some((w) => pointInRing(w.ring, x, z))).toBe(false);
      for (const s of scene.solids) {
        const dx = x - s.x,
          dz = z - s.z,
          c = Math.cos(s.rot),
          t = Math.sin(s.rot);
        expect(
          Math.abs(c * dx - t * dz) < s.half[0] + 0.4 &&
            Math.abs(t * dx + c * dz) < s.half[2] + 0.4,
        ).toBe(false);
      }
    }
    const lido = scene.root.getObjectByName('lido-terrace-and-landing') as Mesh;
    scene.update();
    expect(lido.visible).toBe(false);
    const { x, z } = RENTAL_ROW.stand;
    const y = ctx.heightAt(x, z);
    ctx.focus.set(x, y, z);
    scene.update();
    expect(lido.visible).toBe(true);
    // The canopy may bridge the passage only above the price plate. Check entire faces.
    const clearance = new Box3(
      new Vector3(x - 1, y + 0.35, rentalCounter().z - 0.5),
      new Vector3(x + 1, y + 2.92, z + 0.6),
    );
    const vertices = lido.geometry.attributes.position;
    expect(vertices.count / 3).toBeLessThan(5500);
    const face = new Triangle();
    let blocked = false;
    for (let i = 0; i < vertices.count && !blocked; i += 3) {
      face.a.fromBufferAttribute(vertices, i);
      face.b.fromBufferAttribute(vertices, i + 1);
      face.c.fromBufferAttribute(vertices, i + 2);
      blocked = clearance.intersectsTriangle(face);
    }
    expect(blocked).toBe(false);
    let triangles = 0;
    scene.root.traverse((o) => {
      if (o instanceof Mesh && o !== lido) triangles += o.geometry.attributes.position.count / 3;
    });
    expect(triangles).toBeGreaterThan(500);
    expect(triangles).toBeLessThan(5000);
    expect(triangles + vertices.count / 3).toBeLessThan(5000 + 4200);
    scene.dispose();
  });
  it('stands the week-six manager on the ground on every tier', () => {
    const grid = gridFromWorld(data);
    const ctx = {
      data,
      grid,
      settings: CONFIG.quality.low,
      time: { hours: 13, elapsed: 0 },
      heightAt: (x: number, z: number) => heightAt(grid, x, z),
      chapter: () => 6,
    };
    const scene = createCityStory(ctx);
    scene.root.updateMatrixWorld(true);
    const feet = scene.root.getObjectByName('sicher')!.getWorldPosition(new Vector3());
    // The drawn ground is the full grid on every tier, the one the colliders use.
    expect(feet.y).toBeCloseTo(heightAt(grid, feet.x, feet.z), 3);
    const sign = scene.root.getObjectByName('cardboard-job-sign')!.getWorldPosition(new Vector3());
    expect(sign.y).toBeCloseTo(feet.y, 3);
    scene.dispose();
  });
});
