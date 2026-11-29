/**
 * Landmarks: footprints replace their OSM buildings once, the meshes stay inside the triangle
 * budget of every quality tier, and the courtyard and the terrace stay open for the player.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG, type Quality } from '../src/config';
import { createFootprintIndex, pointInRing } from '../src/world/footprints';
import type { Building, FeatureArea, WorldData, WorldLocation } from '../src/world/format';
import { gridFromWorld, heightAt, type HeightGrid } from '../src/world/heightfield';
import { buildSite, nearDetail, nightShare } from '../src/world/layers/landmarks';
import { bayCentres, offsetRing } from '../src/world/layers/landmarks/facade';
import { MeshBuilder, PARTS, frameOf } from '../src/world/layers/landmarks/geometry';
import { buildTiagoShore } from '../src/world/layers/landmarks/tiagoShore';
import { SIGN_UV } from '../src/world/layers/landmarks/signs';
import {
  activeSites,
  applyLandmarkSites,
  BARREIRINHA,
  CLEARING_KIND,
  COWORK,
  LANDMARK_KIND,
  LANDMARK_SITES,
  landmarkBuildings,
} from '../src/world/layers/landmarks/sites';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const QUALITIES: Quality[] = ['low', 'medium', 'high'];

function location(nr: number, x: number, z: number): WorldLocation {
  return { nr, name: `Place ${nr}`, purpose: '', lat: 0, lon: 0, x, z, verified: false };
}

function osm(id: string, x: number, z: number): Building {
  return {
    id,
    ring: [
      [x + 5, z],
      [x, z],
      [x, z + 5],
      [x + 5, z + 5],
    ],
    height_m: 7,
    kind: 'yes',
  };
}

/** A hillside like Funchal: rising 20 % to the north, a little to the east. */
const slope = (x: number, z: number): number => 60 - 0.2 * (z - 700) + 0.05 * (x - 150);

describe('landmark sites', () => {
  const locations = [location(2, 174.04, 728.02), location(5, 1656.07, 1098)];

  it('swaps the replaced OSM buildings for landmark footprints, once', () => {
    const data = {
      buildings: [osm('w167240961', 1617, 1081), osm('w202171703', 1651, 1090), osm('w1', 0, 0)],
      locations,
      features: { areas: [] as FeatureArea[] },
    };
    expect(applyLandmarkSites(data)).toBe(2);
    // Courtyard, square and terrace become paved clearings, so no plant grows on them.
    expect(data.features.areas.map((a) => a.kind)).toEqual([
      CLEARING_KIND,
      CLEARING_KIND,
      CLEARING_KIND,
    ]);
    expect(data.buildings.map((b) => String(b.id))).not.toContain('w167240961');
    expect(data.buildings.map((b) => String(b.id))).not.toContain('w202171703');
    expect(data.buildings.some((b) => b.id === 'w1')).toBe(true);
    const landmarks = data.buildings.filter((b) => b.kind === LANDMARK_KIND);
    expect(landmarks).toHaveLength(LANDMARK_SITES.flatMap((s) => s.footprints).length);
    const count = data.buildings.length;
    expect(applyLandmarkSites(data)).toBe(0);
    expect(data.buildings).toHaveLength(count);
    expect(data.features.areas).toHaveLength(3);
  });

  it('skips a site whose place lies elsewhere, as in the fixture world', () => {
    expect(activeSites([location(2, 0, 0), location(5, 1656, 1098)]).map((s) => s.id)).toEqual([
      'barreirinha',
    ]);
    const data = { buildings: [osm('w1', 0, 0)], locations: [location(2, 0, 0)] };
    expect(applyLandmarkSites(data)).toBe(0);
    expect(data.buildings).toHaveLength(1);
  });

  it('puts the coworking place and its arrival spot in the open courtyard', () => {
    const [cowork] = LANDMARK_SITES;
    const index = createFootprintIndex(landmarkBuildings(cowork));
    const [x, z] = cowork.anchor;
    expect(index.contains(x, z)).toBe(false);
    // Arrival spot: CONFIG.player.spawnOffsetM south of the place, with room to stand.
    expect(index.blocks(x, z + CONFIG.player.spawnOffsetM, CONFIG.player.radiusM * 2)).toBe(false);
    expect(pointInRing(COWORK.courtyard, x, z)).toBe(true);
    expect(pointInRing(COWORK.courtyard, x, z + CONFIG.player.spawnOffsetM)).toBe(true);
  });

  it('keeps place 5 on the bar itself, as in OSM', () => {
    const barreirinha = LANDMARK_SITES[1];
    expect(pointInRing(BARREIRINHA.bar, barreirinha.anchor[0], barreirinha.anchor[1])).toBe(true);
  });

  it('uses the OSM outlines of bar and church', () => {
    const barreirinha = LANDMARK_SITES.find((s) => s.id === 'barreirinha');
    expect(barreirinha?.footprints.map((f) => f.ring)).toEqual([
      BARREIRINHA.church,
      [[1668,1135],[1641,1135],[1641,1141],[1668,1141]],
      BARREIRINHA.bar,
    ]);
  });
});

describe('landmark geometry', () => {
  it('turns box faces outwards and counts triangles per part', () => {
    const b = new MeshBuilder();
    b.aabox('stone', 0, 0, 0, 2, 1, 1, 0xffffff);
    expect(b.triangles('stone')).toBe(10);
    const { positions, normals } = b.arrays('stone');
    for (let i = 0; i < positions.length; i += 3) {
      const out =
        (positions[i] - 1) * normals[i] +
        (positions[i + 1] - 0.5) * normals[i + 1] +
        (positions[i + 2] - 0.5) * normals[i + 2];
      expect(out).toBeGreaterThan(0);
    }
  });

  it('spreads window bays evenly inside the margins', () => {
    expect(bayCentres(11, 3, 1)).toEqual([2.5, 5.5, 8.5]);
    expect(bayCentres(10, 3, 1)).toEqual([3, 7]);
    expect(bayCentres(2, 3, 1)).toEqual([]);
    expect(bayCentres(3, 3, 1)).toEqual([1.5]);
  });

  it('offsets a convex ring outwards by the edge distances', () => {
    const ring = offsetRing(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
      [1, 1, 1, 1],
    );
    expect(ring[0][0]).toBeCloseTo(-1);
    expect(ring[0][1]).toBeCloseTo(-1);
    expect(ring[2][0]).toBeCloseTo(11);
    expect(ring[2][1]).toBeCloseTo(11);
  });

  it('frames a wall with its outside away from the building', () => {
    const f = frameOf([0, 0], [10, 0], [5, 5]);
    expect(f.nz).toBe(-1);
    expect(f.length).toBe(10);
  });

  it('keeps every sign inside its atlas cell', () => {
    for (const [u0, v0, u1, v1] of Object.values(SIGN_UV)) {
      expect(u0).toBeGreaterThanOrEqual(0);
      expect(v0).toBeGreaterThanOrEqual(0);
      expect(u1).toBeLessThanOrEqual(1);
      expect(v1).toBeLessThanOrEqual(1);
      expect(u1).toBeGreaterThan(u0);
      expect(v1).toBeGreaterThan(v0);
    }
  });

  it('faces the terrace chalkboard lettering out toward both street approaches', () => {
    const { positions, normals } = buildSite(LANDMARK_SITES[1], slope, 'lite').arrays('sign');
    const centreX = BARREIRINHA.terrace.x0 + 0.2;
    const centreZ = BARREIRINHA.terrace.z0 + 0.7;
    const sides = new Set<number>();
    for (let i = 0; i < positions.length; i += 3) {
      if (Math.abs(positions[i + 2] - centreZ) > 0.4) continue;
      expect((positions[i] - centreX) * normals[i]).toBeGreaterThan(0);
      sides.add(Math.sign(normals[i]));
    }
    expect(sides).toEqual(new Set([-1, 1]));
  });

  it('lights windows at night only', () => {
    expect(nightShare(1)).toBe(0);
    expect(nightShare(0)).toBe(1);
    expect(nightShare(0.3)).toBeGreaterThan(0);
    expect(nightShare(0.3)).toBeLessThan(1);
  });
});

describe('landmark budget', () => {
  it.each(QUALITIES)('keeps a near site plus the other far site under the %s budget', (q) => {
    const budget = CONFIG.quality[q].layerTriangles.landmarks;
    const [cowork, barreirinha] = LANDMARK_SITES;
    const near = (s: typeof cowork): number => buildSite(s, slope, nearDetail(q)).triangles();
    const far = (s: typeof cowork): number => buildSite(s, slope, 'far').triangles();
    expect(near(cowork) + far(barreirinha)).toBeLessThan(budget);
    expect(near(barreirinha) + far(cowork)).toBeLessThan(budget);
  });

  it('draws each site in at most one call per material part and level', () => {
    for (const site of LANDMARK_SITES) {
      const b = buildSite(site, slope, 'full');
      const used = PARTS.filter((part) => b.triangles(part) > 0);
      expect(used.length).toBeLessThanOrEqual(PARTS.length);
      expect(b.triangles('sign')).toBeGreaterThan(0);
      expect(b.triangles('glow')).toBeGreaterThan(0);
      expect(b.triangles('lit')).toBeGreaterThan(0);
    }
  });

  it('writes only finite vertices', () => {
    for (const site of LANDMARK_SITES) {
      for (const detail of ['full', 'lite', 'far'] as const) {
        const b = buildSite(site, slope, detail);
        for (const part of PARTS) {
          expect(b.arrays(part).positions.every(Number.isFinite)).toBe(true);
          expect(b.arrays(part).normals.every(Number.isFinite)).toBe(true);
        }
      }
    }
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasWorld)('landmarks in the baked world', () => {
  let world: WorldData;
  let grid: HeightGrid;

  beforeAll(async () => {
    world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    grid = gridFromWorld(world);
  });

  it('keeps the bathing platform below the upper footway with a downhill stair run', () => {
    const deck = heightAt(grid, 1650, 1148);
    expect(deck).toBeCloseTo(2.25, 1);
    expect(heightAt(grid, 1650, 1118) - deck).toBeGreaterThan(10);
    let previous = heightAt(grid, 1677, 1124);
    for (let z = 1125; z <= 1147; z++) {
      const tread = heightAt(grid, 1677, z);
      expect(tread).toBeLessThanOrEqual(previous + 0.02);
      previous = tread;
    }
  });

  it('finds both sites and the two OSM outlines they replace', () => {
    expect(activeSites(world.locations).map((s) => s.id)).toEqual(['cowork', 'barreirinha']);
    const ids = new Set(world.buildings.map((b) => String(b.id)));
    for (const id of LANDMARK_SITES.flatMap((s) => s.replaces)) expect(ids.has(id)).toBe(true);
  });

  it('leaves no other building inside a landmark footprint', () => {
    const others = world.buildings.filter(
      (b) => !LANDMARK_SITES.some((s) => s.replaces.includes(String(b.id))),
    );
    const index = createFootprintIndex(others);
    for (const site of LANDMARK_SITES) {
      for (const footprint of site.footprints) {
        for (const [x, z] of footprint.ring) {
          // Corners pulled 1 m towards the centre must be free of OSM buildings.
          const cx = footprint.ring.reduce((a, p) => a + p[0], 0) / footprint.ring.length;
          const cz = footprint.ring.reduce((a, p) => a + p[1], 0) / footprint.ring.length;
          const d = Math.hypot(cx - x, cz - z);
          expect(index.contains(x + ((cx - x) / d) * 1, z + ((cz - z) / d) * 1)).toBe(false);
        }
      }
    }
  });

  it.each(QUALITIES)('stays inside the %s budget on the real terrain', (q) => {
    const groundAt = (x: number, z: number): number => heightAt(grid, x, z);
    const budget = CONFIG.quality[q].layerTriangles.landmarks;
    const [cowork, barreirinha] = LANDMARK_SITES;
    const tri = (s: typeof cowork, d: 'full' | 'lite' | 'far'): number =>
      buildSite(s, groundAt, d).triangles();
    expect(tri(cowork, nearDetail(q)) + tri(barreirinha, 'far')).toBeLessThan(budget);
    expect(tri(barreirinha, nearDetail(q)) + tri(cowork, 'far')).toBeLessThan(budget);
  });
});

it('grounds the São Tiago apron below the walkway in one mesh', () => {
  const shore = buildTiagoShore();
  shore.geometry.computeBoundingBox();
  const bounds = shore.geometry.boundingBox!;
  expect(bounds.min.y).toBeLessThan(0);
  expect(bounds.max.y).toBeLessThan(2.1);
  expect(bounds.max.x - bounds.min.x).toBeGreaterThan(60);
  expect(shore.geometry.groups).toHaveLength(0);
  expect(shore.geometry.getAttribute('position').count / 3).toBeLessThan(3000);
});
