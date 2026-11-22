/**
 * Tech and barbecue in the coworking courtyard: every item stands inside the courtyard on what
 * it says it stands on, clear of the long tables, the grill, the plants, the pergola posts and
 * the table tennis corner; the set stays within its triangle budget on every tier from every
 * point of view; the data matches the built models when public/assets/models/cowork-tech exists.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG, type Quality } from '../src/config';
import { toSeed } from '../src/util/random';
import { pointInRing } from '../src/world/footprints';
import type { Vec2, WorldData } from '../src/world/format';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { pergolaTop } from '../src/world/layers/landmarks/cowork';
import {
  chooseLevels,
  COWORK_TECH,
  footprint,
  LONG_TABLES,
  placeCoworkTech,
  specSize,
  TECH_BUDGET,
  TECH_MODELS,
  TECH_SPECS,
  techSolids,
  type TechItem,
} from '../src/world/layers/landmarks/coworkTech';
import { PAVING_LIFT_M } from '../src/world/layers/landmarks/furniture';
import { applyLandmarkSites, COWORK } from '../src/world/layers/landmarks/sites';
import { placeProps } from '../src/world/layers/props/placement';
import { occupancyOf } from '../src/world/layers/vegetation/occupancy';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const QUALITIES: Quality[] = ['low', 'medium', 'high'];
const MODELS_DIR = join(__dirname, '..', 'public', 'assets', 'models', 'cowork-tech');
const hasModels = existsSync(join(MODELS_DIR, 'manifest.json'));
const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

/** The courtyard falls to the south-west like the real one, 2 m across the pergola. */
const slope = (x: number, z: number): number =>
  59.3 - 0.16 * Math.max(0, z - 729) - 0.02 * (166 - x);

type Rect = [number, number, number, number];
type Plan = [number, number][];

/** Things already in the courtyard (cowork.ts, sites.ts), as plan rectangles x0, z0, x1, z1. */
const TAKEN: Record<string, Rect> = {
  'long table A with benches': [152, 733.6, 160, 735.6],
  'long table B with benches': [152, 737.6, 160, 739.6],
  'basalt grill': [148.4, 741.4, 150.6, 742.8],
  // Table tennis (175.0, 730.9 in the baked world), its players and the place marker ring.
  'table tennis corner': [171, 725.5, 179.5, 733.6],
};
/** Potted plants of the courtyard: x, z, size (cowork.ts). */
const PLANTS: [number, number, number][] = [
  [148.3, 730.6, 1.1],
  [148.3, 733.8, 0.9],
  [148.3, 737.2, 1.2],
  [163.2, 742.0, 1.0],
  [166.8, 742.0, 1.3],
  [169.2, 724.9, 1.2],
  [178.0, 734.6, 1.1],
];

function pergolaPosts(): Rect[] {
  const { x0, x1, z0, z1 } = COWORK.pergola;
  const xs = [x0 + 0.15, x0 + (x1 - x0) / 3, x0 + ((x1 - x0) * 2) / 3, x1 - 0.35];
  return xs.flatMap((x) => [z0 + 0.15, z1 - 0.35].map((z): Rect => [x, z, x + 0.22, z + 0.22]));
}

function bbox(points: Plan): Rect {
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

/** Separating axis test of two convex plan polygons. */
function overlaps(a: Plan, b: Plan): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i += 1) {
      const [x0, z0] = poly[i];
      const [x1, z1] = poly[(i + 1) % poly.length];
      const nx = z1 - z0;
      const nz = x0 - x1;
      const project = (p: Plan): [number, number] => {
        const d = p.map(([x, z]) => x * nx + z * nz);
        return [Math.min(...d), Math.max(...d)];
      };
      const [amin, amax] = project(a);
      const [bmin, bmax] = project(b);
      if (amax <= bmin + 1e-6 || bmax <= amin + 1e-6) return false;
    }
  }
  return true;
}

function rectPlan([x0, z0, x1, z1]: Rect): Plan {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

const onGround = (item: TechItem): boolean => item.on === undefined;

describe('cowork tech data', () => {
  it('names known models and resolvable supports, ids once', () => {
    const ids = COWORK_TECH.flatMap((item) => (item.id ? [item.id] : []));
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of COWORK_TECH) {
      expect(TECH_MODELS).toContain(item.model);
      if (item.on === undefined || item.on === 'beam' || item.on === 'roof') continue;
      expect(item.on in LONG_TABLES || ids.includes(item.on)).toBe(true);
    }
  });

  it('keeps every footprint inside the courtyard', () => {
    const ring = COWORK.courtyard as Vec2[];
    for (const item of COWORK_TECH) {
      for (const [x, z] of footprint(item)) {
        expect(pointInRing(ring, x, z), `${item.model} at ${x}, ${z}`).toBe(true);
      }
    }
  });

  it('keeps standing things off each other and off the courtyard furniture', () => {
    const standing = COWORK_TECH.filter(onGround);
    const posts = pergolaPosts();
    for (const [i, item] of standing.entries()) {
      const plan = footprint(item);
      for (const other of standing.slice(i + 1)) {
        expect(overlaps(plan, footprint(other)), `${item.model} and ${other.model}`).toBe(false);
      }
      for (const [name, rect] of Object.entries(TAKEN)) {
        expect(overlaps(plan, rectPlan(rect)), `${item.model} and ${name}`).toBe(false);
      }
      for (const post of posts) {
        expect(overlaps(plan, rectPlan(post)), `${item.model} and a post`).toBe(false);
      }
      for (const [px, pz, size] of PLANTS) {
        const reach = 0.36 * size + 0.1;
        const [x0, z0, x1, z1] = bbox(plan);
        const gap = Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(z0 - pz, 0, pz - z1));
        expect(gap, `${item.model} and the plant at ${px}, ${pz}`).toBeGreaterThan(reach);
      }
    }
  });

  it('stands stacked things on their support, inside its top', () => {
    const placed = placeCoworkTech(slope, 'high');
    const byId = new Map(placed.filter((p) => p.item.id).map((p) => [p.item.id, p]));
    for (const p of placed) {
      const support = p.item.on ? byId.get(p.item.on) : undefined;
      if (!support) continue;
      expect(p.y).toBeCloseTo(support.y + (support.spec.top ?? support.spec.box[4]), 6);
      const dot = rectPlan([p.item.x - 0.01, p.item.z - 0.01, p.item.x + 0.01, p.item.z + 0.01]);
      expect(overlaps(dot, footprint(support.item)), p.item.model).toBe(true);
    }
  });

  it('hangs things under the beams with head room and stands roof things on the slats', () => {
    const top = pergolaTop(slope);
    for (const p of placeCoworkTech(slope, 'high')) {
      if (p.item.on === 'beam') {
        expect(p.y + p.spec.box[4]).toBeCloseTo(top - 0.32, 6);
        expect(p.y + p.spec.box[1] - slope(p.x, p.z), p.item.model).toBeGreaterThan(1.65);
      }
      if (p.item.on === 'roof') expect(p.y).toBeCloseTo(top + 0.16, 6);
      if (onGround(p.item)) {
        // On the paving at the lowest corner: no foot floats, none digs in deeper than the slope.
        const corners = footprint(p.item).map(([x, z]) => slope(x, z) + PAVING_LIFT_M);
        const lowest = Math.min(slope(p.x, p.z) + PAVING_LIFT_M, ...corners);
        expect(p.y, p.item.model).toBeCloseTo(lowest, 6);
        expect(p.y).toBeLessThanOrEqual(slope(p.x, p.z) + PAVING_LIFT_M);
      }
    }
  });

  it('puts the long table laptop on the long table', () => {
    const laptop = placeCoworkTech(slope, 'high').find((p) => p.item.on === 'longTableA');
    const table = LONG_TABLES.longTableA;
    const top = Math.max(slope(table.x0, table.z), slope(table.x1, table.z)) + 0.78;
    expect(laptop?.y).toBeCloseTo(top, 6);
  });

  it('draws the small devices from medium on and only simple levels on low', () => {
    const low = placeCoworkTech(slope, 'low');
    expect(low.some((p) => p.item.model === 'miner')).toBe(false);
    expect(low.every((p) => p.nearM === 0)).toBe(true);
    const high = placeCoworkTech(slope, 'high');
    expect(high.some((p) => p.item.model === 'miner')).toBe(true);
  });

  it.each(QUALITIES)('stays within the %s budget from every point of view', (quality) => {
    const placed = placeCoworkTech(slope, quality);
    const simple = placed.reduce((sum, p) => sum + p.spec.triangles[1], 0);
    expect(simple).toBeLessThanOrEqual(TECH_BUDGET[quality]);
    const out = new Int8Array(placed.length);
    let most = 0;
    let detailed = 0;
    for (let x = 140; x <= 185; x += 1.5) {
      for (let z = 715; z <= 750; z += 1.5) {
        for (const lift of [1.6, 4, 9]) {
          const eye = { x, y: slope(x, z) + lift, z };
          const used = chooseLevels(placed, eye, TECH_BUDGET[quality], out);
          let sum = 0;
          out.forEach((level, i) => {
            if (level >= 0) sum += placed[i].spec.triangles[level];
            if (level === 0) detailed += 1;
          });
          expect(sum).toBe(used);
          most = Math.max(most, used);
        }
      }
    }
    expect(most).toBeLessThanOrEqual(TECH_BUDGET[quality]);
    if (quality === 'low') expect(detailed).toBe(0);
    else expect(detailed).toBeGreaterThan(0);
  });

  it('turns the nearest things detailed first and hides far small ones', () => {
    const placed = placeCoworkTech(slope, 'high');
    const out = new Int8Array(placed.length);
    const desk = placed.findIndex((p) => p.item.model === 'desk');
    const miner = placed.findIndex((p) => p.item.model === 'miner');
    chooseLevels(placed, { x: 164.2, y: 61, z: 734.5 }, TECH_BUDGET.high, out);
    expect(out[desk]).toBe(0);
    chooseLevels(placed, { x: 164.2, y: 61, z: 900 }, TECH_BUDGET.high, out);
    expect(out[miner]).toBe(-1);
    expect(out[desk]).toBe(1);
  });

  it('makes the tables, the rack, the grill and the fire pit solid', () => {
    const models = new Set(COWORK_TECH.filter((item) => item.solid).map((item) => item.model));
    for (const model of ['desk', 'picnic_table', 'fire_pit', 'barrel_grill', 'server_rack']) {
      expect(models.has(model as TechItem['model']), model).toBe(true);
    }
    for (const solid of techSolids(placeCoworkTech(slope, 'high'))) {
      expect(Math.min(...solid.half)).toBeGreaterThan(0.05);
    }
  });
});

interface BuiltManifest {
  bounds: { min: number[]; max: number[] };
  triangles: { lod0: number; lod1: number };
  files: Record<string, unknown>;
}

describe.skipIf(!hasModels)('built cowork tech models', () => {
  it('match the sizes and triangles the set plans with', () => {
    const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf-8'));
    const index = read(join(MODELS_DIR, 'manifest.json')) as { props: string[] };
    for (const model of TECH_MODELS) {
      expect(index.props, model).toContain(model);
      const manifest = read(join(MODELS_DIR, model, 'manifest.json')) as BuiltManifest;
      const spec = TECH_SPECS[model];
      [...manifest.bounds.min, ...manifest.bounds.max].forEach((value, i) => {
        expect(Math.abs(value - spec.box[i]), `${model} box ${i}`).toBeLessThan(0.02);
      });
      expect([manifest.triangles.lod0, manifest.triangles.lod1]).toEqual([...spec.triangles]);
      expect(Object.keys(manifest.files)).toEqual(expect.arrayContaining(['lod0.glb', 'lod1.glb']));
      for (const name of Object.keys(manifest.files)) {
        expect(existsSync(join(MODELS_DIR, model, name)), `${model}/${name}`).toBe(true);
      }
      expect(specSize(spec).every((v) => v > 0)).toBe(true);
    }
  });
});

describe.skipIf(!hasWorld)('cowork tech in the baked world', () => {
  let world: WorldData;

  beforeAll(async () => {
    world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    applyLandmarkSites(world);
  });

  it('stays out of buildings and clear of the table tennis table', () => {
    const grid = gridFromWorld(world);
    const table = placeProps({
      grid,
      roads: world.roads,
      pois: world.features.pois,
      areas: world.features.areas,
      locations: world.locations,
      occupancy: occupancyOf(world),
      residentialLamps: true,
      spacingScale: 1,
      seed: toSeed(`${CONFIG.world.seed}:props`),
    }).tableTennis;
    expect(table).not.toBeNull();
    const play = table ? rectPlan([table.x - 3, table.z - 1.8, table.x + 3, table.z + 1.8]) : [];
    for (const item of COWORK_TECH) {
      const plan = footprint(item);
      if (onGround(item)) {
        expect(overlaps(plan, play), `${item.model} and the table tennis`).toBe(false);
      }
      for (const building of world.buildings) {
        const near = building.ring.some(
          ([x, z]) => Math.abs(x - item.x) < 40 && Math.abs(z - item.z) < 40,
        );
        if (!near) continue;
        for (const [x, z] of plan) {
          expect(pointInRing(building.ring, x, z), `${item.model} in ${building.id}`).toBe(false);
        }
      }
    }
    for (const p of placeCoworkTech((x, z) => heightAt(grid, x, z), 'high')) {
      if (p.item.on !== 'beam') continue;
      const clearance = p.y + p.spec.box[1] - heightAt(grid, p.x, p.z);
      expect(clearance, p.item.model).toBeGreaterThan(1.65);
    }
  });
});
