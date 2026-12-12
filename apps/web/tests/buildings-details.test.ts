import { describe, expect, it } from 'vitest';
import type { Building, Vec2 } from '../src/world/format';
import { buildingGeometry, buildingTextures, outlineKey } from '../src/world/layers/buildings';
import { dressStreetFronts } from '../src/world/layers/buildings/streets';
import { findSentryBoxes, hasBalconyGeometry } from '../src/world/layers/buildings/extras';
import {
  Balcony,
  BayBits,
  bayWidth,
  findSharedWalls,
  packLayout,
  planWall,
} from '../src/world/layers/buildings/layout';
import {
  buildBuildingMesh,
  findFrontEdge,
  linkNeighbours,
  planBuilding,
  type BuildingArrays,
  type BuildingPlan,
} from '../src/world/layers/buildings/mesher';
import { orientedBox, pitchProfile, simplifyRing } from '../src/world/layers/buildings/roof';
import {
  Facade,
  Flag,
  landmarkOf,
  Surface,
  type Zoning,
} from '../src/world/layers/buildings/style';

const flat = (): number => 20;
const zoning: Zoning = {
  zones: {
    oldTown: [{ x: 4000, z: 0, radius: 380 }],
    centre: { x: 2000, z: 0, radius: 700 },
    harbour: { x: 0, z: 0, radius: 350 },
  },
  places: [],
  groundAt: flat,
  seaLevel: 0,
};
const SEED = 1234;

function rectangle(x: number, z: number, w: number, d: number): Vec2[] {
  return [[x, z], [x + w, z], [x + w, z - d], [x, z - d]];
}

function plan(building: Building): BuildingPlan {
  const result = planBuilding(building, flat, 1.5, zoning, SEED);
  if (!result) throw new Error('no plan');
  return result;
}

function house(id: string, ring: Vec2[], extra: Partial<Building> = {}): Building {
  return { id, ring, height_m: 9, levels: 3, kind: 'house', ...extra };
}

function surfaceCount(arrays: BuildingArrays, surface: number): number {
  let count = 0;
  for (let i = 0; i < arrays.indices.length; i += 3) {
    if (arrays.styles[arrays.indices[i] * 4] % 16 === surface) count += 1;
  }
  return count;
}

/** First building of a numbered series whose plan passes the test. */
function search(make: (i: number) => Building, accept: (p: BuildingPlan) => boolean): BuildingPlan {
  for (let i = 0; i < 400; i += 1) {
    const candidate = plan(make(i));
    if (accept(candidate)) return candidate;
  }
  throw new Error('no building of the wanted kind in 400 seeds');
}

describe('Madeira street fronts', () => {
  it('selects the exposed wall only, preserves party walls and skips tunnels', () => {
    const p = search(i => house('front' + i, rectangle(4000, 0, 9, 4)),
      candidate => candidate.style.facade === Facade.Traditional);
    const points: Vec2[] = [[3999, 2], [4010, 2]];
    const road = { id: 1, name: 'Rua de Santa Maria', kind: 'pedestrian', points,
      width_m: 3.2, tunnel: false, bridge: false };
    dressStreetFronts([p], [{ ...road, tunnel: true }]);
    expect(p.layouts.some(w => w.street)).toBe(false);
    const front = p.outline.findIndex((a, i) => a[1] === 0 && p.outline[(i + 1) % 4][1] === 0);
    p.layouts[front].shared = true;
    dressStreetFronts([p], [road]);
    expect(p.layouts.some(w => w.street)).toBe(false);
    p.layouts[front].shared = false;
    dressStreetFronts([p], [road]);
    expect(p.layouts.filter(w => w.street)).toHaveLength(1);
    expect(p.layouts[front].front).toBe(true);
    expect(p.layouts[front].doorBay).toBeGreaterThanOrEqual(0);
    p.layouts[front].balcony = Balcony.All;
    const near = buildBuildingMesh([p], 0, flat);
    const mid = buildBuildingMesh([p], 1, flat);
    p.layouts[front].street = false;
    const plain = buildBuildingMesh([p], 0, flat);
    expect(near.indices.length).toBeGreaterThan(plain.indices.length);
    expect(near.indices.length - plain.indices.length).toBeLessThanOrEqual(3 * 120 * 3);
    expect(buildBuildingMesh([p], 1, flat).indices.length).toBe(mid.indices.length);
  });
});

describe('wall layout', () => {
  it('drops the vertices on straight walls and keeps the corners', () => {
    const ring: Vec2[] = [[0, 0], [5, 0.01], [10, 0], [10, -4], [10, -8], [0, -8], [0, -3]];
    const simple = simplifyRing(ring);
    expect(simple).toHaveLength(4);
    for (const corner of [[0, 0], [10, 0], [10, -8], [0, -8]]) {
      expect(simple.some(([x, z]) => x === corner[0] && z === corner[1])).toBe(true);
    }
    const bent: Vec2[] = [[0, 0], [5, 0.5], [10, 0], [10, -8], [0, -8]];
    expect(simplifyRing(bent)).toHaveLength(5);
    expect(simplifyRing(rectangle(0, 0, 4, 3))).toHaveLength(4);
  });

  it('plans bays deterministically and packs them into four bytes', () => {
    const p = plan(house('a', rectangle(0, 0, 14, 9)));
    expect(p.layouts).toHaveLength(4);
    const again = plan(house('a', rectangle(0, 0, 14, 9)));
    expect(again.layouts).toEqual(p.layouts);
    const layout = p.layouts[0];
    expect(layout.bays).toBeGreaterThanOrEqual(3);
    expect(bayWidth(layout, 14)).toBeGreaterThan(layout.windowM + 0.4);
    const packed = packLayout({ ...layout, balcony: Balcony.Even, doorBay: 2, front: true }, true);
    expect(packed[0]).toBe(layout.bays);
    expect(packed[1] / 32).toBeCloseTo(layout.marginM, 1);
    expect(packed[2] / 64).toBeCloseTo(layout.windowM, 1);
    expect(packed[3] & BayBits.BalconyMask).toBe(Balcony.Even);
    expect(packed[3] & BayBits.Geometry).toBe(BayBits.Geometry);
    expect(packed[3] & BayBits.Front).toBe(BayBits.Front);
    expect((packed[3] >> BayBits.DoorShift) - 1).toBe(2);
    expect(packed.every((byte) => byte >= 0 && byte <= 255)).toBe(true);
    expect(planWall(p.style, p.seed32, 0, 14, true).bays).toBe(0);
    expect(planWall(p.style, p.seed32, 0, 1.2, false).bays).toBe(0);
  });

  it('finds party walls between neighbours of similar height', () => {
    const left = plan(house('left', rectangle(0, 0, 10, 8)));
    const right = plan(house('right', rectangle(10, 0, 10, 8)));
    const low = plan(house('low', rectangle(20, 0, 10, 8), { height_m: 3, levels: 1 }));
    const shared = findSharedWalls([left, right, low]);
    expect(shared[0].filter((value) => value)).toHaveLength(1);
    expect(shared[1].filter((value) => value)).toHaveLength(1);
    expect(shared[2].filter((value) => value)).toHaveLength(1);
    linkNeighbours([left, right, low]);
    const blank = left.layouts.filter((layout) => layout.shared);
    expect(blank).toHaveLength(1);
    expect(blank[0].bays).toBe(0);
    expect(right.layouts.filter((layout) => layout.shared)).toHaveLength(1);
  });

  it('runs wall coordinates along the tangent the shader assumes', () => {
    const plans = [
      plan(house('a', rectangle(0, 0, 14, 9))),
      plan(house('c', rectangle(40, 0, 30, 12), { kind: 'church', height_m: 12 })),
      plan(house('h', rectangle(90, 0, 30, 16), { kind: 'hotel', levels: 6, height_m: 19 })),
    ];
    const mesh = buildBuildingMesh(plans, 0, flat);
    let walls = 0;
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [a, b, c] = [mesh.indices[t], mesh.indices[t + 1], mesh.indices[t + 2]];
      if (mesh.styles[a * 4] % 16 !== Surface.Wall) continue;
      const nx = mesh.normals[a * 3] / 127;
      const nz = mesh.normals[a * 3 + 2] / 127;
      for (const [p, q] of [[a, b], [b, c], [c, a]]) {
        const du = mesh.uvs[q * 2] - mesh.uvs[p * 2];
        if (Math.abs(du) < 1e-6) continue;
        const dx = mesh.positions[q * 3] - mesh.positions[p * 3];
        const dz = mesh.positions[q * 3 + 2] - mesh.positions[p * 3 + 2];
        expect((dx * nz - dz * nx) * du).toBeGreaterThan(0);
      }
      walls += 1;
    }
    expect(walls).toBeGreaterThan(20);
  });
});

describe('building decoration', () => {
  it('builds iron balconies only at full detail', () => {
    const p = search(
      (i) => house(`b${i}`, rectangle(0, 0, 14, 9)),
      (candidate) =>
        candidate.style.facade === Facade.Traditional &&
        (candidate.style.flags & Flag.Balconies) !== 0 &&
        candidate.roofKind !== 'flat',
    );
    expect(hasBalconyGeometry(p, 0, 0)).toBe(true);
    expect(hasBalconyGeometry(p, 0, 1)).toBe(false);
    const near = buildBuildingMesh([p], 0, flat);
    expect(surfaceCount(near, Surface.Rail)).toBeGreaterThan(0);
    expect(surfaceCount(near, Surface.Stone)).toBeGreaterThan(0);
    expect(surfaceCount(buildBuildingMesh([p], 1, flat), Surface.Rail)).toBe(0);
    let top = -Infinity;
    for (let i = 0; i < near.positions.length / 3; i += 1) {
      if (near.styles[i * 4] % 16 === Surface.Rail) top = Math.max(top, near.positions[i * 3 + 1]);
    }
    expect(top).toBeLessThan(p.footprint.roofY);
    expect(top).toBeGreaterThan(p.footprint.roofY - 2 * p.style.floorHeightM - 0.1);
  });

  it('runs balcony bands along hotels down to the middle detail', () => {
    const hotel = plan(
      house('hotel', rectangle(0, 0, 40, 18), { kind: 'hotel', levels: 8, height_m: 26 }),
    );
    expect(hotel.style.facade).toBe(Facade.Hotel);
    expect(hotel.style.bands).toBe(true);
    const count = (detail: 0 | 1 | 2): number =>
      buildBuildingMesh([hotel], detail, flat).indices.length;
    expect(count(0)).toBeGreaterThan(count(1));
    expect(count(1)).toBeGreaterThan(count(2) + 6 * 4 * 3 * 4);
    expect(hasBalconyGeometry(hotel, 0, 1)).toBe(true);
    expect(hasBalconyGeometry(hotel, 0, 2)).toBe(false);
  });

  it('puts collectors, tanks or pergolas on some flat roofs', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 80; i += 1) {
      const p = plan(house(`r${i}`, rectangle(0, 0, 16, 12), { roof_shape: 'flat' }));
      seen.add(p.style.roofUse);
      const mesh = buildBuildingMesh([p], 0, flat);
      if (p.style.roofUse === 'solar') expect(surfaceCount(mesh, Surface.Solar)).toBeGreaterThan(0);
    }
    expect([...seen].sort()).toEqual(['plain', 'solar', 'tanks', 'terrace']);
  });

  it('keeps the profile helper in step with the roof', () => {
    const box = orientedBox(rectangle(0, 0, 12, 8));
    const profile = pitchProfile(box, 0.5, 0.3, false, 10);
    expect(profile.f).toBeCloseTo(4.3, 5);
    expect(profile.e).toBeCloseTo(6.3, 5);
    expect(profile.r).toBeCloseTo(2, 5);
    expect(profile.ye).toBeCloseTo(9.85, 5);
    expect(profile.yr).toBeCloseTo(12, 5);
  });
});

describe('landmarks', () => {
  it('recognises the cathedral, the market hall and the fortresses', () => {
    const ring = rectangle(0, 0, 40, 20);
    expect(landmarkOf(house('se', ring, { kind: 'cathedral', name: 'Sé do Funchal' }))).toBe(
      'cathedral',
    );
    expect(landmarkOf(house('m', ring, { name: 'Mercado dos Lavradores' }))).toBe('market');
    expect(landmarkOf(house('f', ring, { name: 'Fortaleza de São Tiago' }))).toBe('fort');
    expect(landmarkOf(house('x', ring, { name: 'Catedral' }))).toBe('none');
  });

  it('paints São Tiago yellow and gives it sentry boxes', () => {
    const outline: Vec2[] = [[0, 0], [30, 0]];
    for (let k = 0; k <= 10; k += 1) {
      const angle = -Math.PI / 2 + (k / 10) * Math.PI * 1.5;
      outline.push([30 + 0.9 * Math.cos(angle), -1 + 0.9 * Math.sin(angle)]);
    }
    outline.push([30, -25], [0, -25]);
    const boxes = findSentryBoxes(outline);
    expect(boxes).toHaveLength(1);
    expect(boxes[0].x).toBeGreaterThan(29);
    expect(boxes[0].r).toBeLessThan(1.2);
    expect(findSentryBoxes(rectangle(0, 0, 10, 10))).toEqual([]);

    const fort = plan(house('fort', outline, { name: 'Fortaleza de São Tiago', height_m: 12 }));
    expect(fort.style.landmark).toBe('fort');
    expect(fort.style.facade).toBe(Facade.Blank);
    expect(fort.style.flags & Flag.Fort).toBe(Flag.Fort);
    const [r, g, b] = fort.style.wall;
    expect(r).toBeGreaterThan(200);
    expect(g).toBeGreaterThan(150);
    expect(b).toBeLessThan(110);
    const plain = plan(house('plain', rectangle(100, 0, 30, 25), { height_m: 12 }));
    const withBoxes = buildBuildingMesh([fort], 1, flat).indices.length;
    expect(withBoxes).toBeGreaterThan(buildBuildingMesh([plain], 1, flat).indices.length + 60);
  });

  it('gives the cathedral a tall tower with a tiled spire and a front', () => {
    const body: Vec2[] = [
      [0, 0], [50, 0], [50, -6], [56, -6], [56, -16], [50, -16], [50, -22], [0, -22],
    ];
    const se = plan(house('se', body, { kind: 'cathedral', height_m: 22, levels: undefined }));
    expect(se.style.landmark).toBe('cathedral');
    expect(se.front).toBeGreaterThanOrEqual(0);
    expect(se.layouts[se.front].front).toBe(true);
    const mesh = buildBuildingMesh([se], 0, flat);
    expect(surfaceCount(mesh, Surface.Spire)).toBe(4);
    let top = -Infinity;
    for (let i = 0; i < mesh.positions.length / 3; i += 1) {
      top = Math.max(top, mesh.positions[i * 3 + 1]);
    }
    expect(top).toBeGreaterThan(se.footprint.roofY + 20);
    const apse: Vec2[] = [[0, 0], [30, 0], [33, -3], [34, -6], [33, -9], [30, -12], [0, -12]];
    const front = findFrontEdge(apse, orientedBox(apse));
    expect(apse[front]).toEqual([0, -12]);
  });

  it('keeps the Banco de Portugal corner pavilion in the distant skyline', () => {
    const bank = plan(house('w165660978', rectangle(449, 1002, 35, 35),
      { kind: 'public', height_m: 7, levels: 2 }));
    expect(bank.style.flags & (Flag.Shops | Flag.Balconies)).toBe(0);
    for (const level of [0, 1, 2, 3] as const) {
      const mesh = buildBuildingMesh([bank], level, flat);
      let peak = -Infinity;
      for (let i = 0; i < mesh.positions.length; i += 3) {
        if (Math.hypot(mesh.positions[i] - 478.8, mesh.positions[i + 2] - 993.28) < .5)
          peak = Math.max(peak, mesh.positions[i + 1]);
      }
      expect(peak).toBeGreaterThan(bank.footprint.roofY + 10);
    }
  });

  it('roofs the market hall around its courtyard', () => {
    const market = plan(
      house('market', rectangle(0, 0, 60, 50), {
        name: 'Mercado dos Lavradores',
        kind: 'retail',
        height_m: 10,
        holes: [[[20, -15], [40, -15], [40, -35], [20, -35]]],
      }),
    );
    expect(market.roofKind).toBe('perimeter');
    expect(market.style.levels).toBe(2);
    const mesh = buildBuildingMesh([market], 0, flat);
    expect(surfaceCount(mesh, Surface.RoofTile)).toBeGreaterThan(8);
    for (let i = 0; i < mesh.positions.length / 3; i += 1) {
      if (mesh.styles[i * 4] % 16 !== Surface.RoofTile) continue;
      const x = mesh.positions[i * 3];
      const z = mesh.positions[i * 3 + 2];
      expect(x > 20.01 && x < 39.99 && z < -15.01 && z > -34.99).toBe(false);
    }
  });
});

describe('building layer helpers', () => {
  it('wraps the layout bytes into the geometry', () => {
    const p = plan(house('a', rectangle(0, 0, 14, 9)));
    const arrays = buildBuildingMesh([p], 0, flat);
    expect(arrays.bays.length).toBe((arrays.positions.length / 3) * 4);
    const geometry = buildingGeometry(arrays);
    expect(geometry.getAttribute('aBay').count).toBe(geometry.getAttribute('position').count);
    geometry.dispose();
  });

  it('tells duplicated outlines apart from different ones', () => {
    const a = house('a', rectangle(0, 0, 14, 9));
    expect(outlineKey(a)).toBe(outlineKey(house('b', rectangle(0, 0, 14, 9))));
    expect(outlineKey(a)).not.toBe(outlineKey(house('c', rectangle(0, 0, 14, 10))));
  });

  it('falls back to known texture sets for unknown names', () => {
    const sets = buildingTextures('low');
    expect(sets.wall.name).toBe('plaster');
    expect(sets.roof.name).toBe('roof_tile');
    expect(sets.stone.repeatMeters).toBeGreaterThan(0);
    expect(sets.roofB.repeatMeters).toBeGreaterThan(0);
  });
});

it('retains the upper storeys where two shells face outwards on the same edge', () => {
  const small = plan(house('lower', rectangle(0, 0, 12, 8), { height_m: 5 }));
  const tall = plan(house('upper', rectangle(0, 0, 12, 14), { height_m: 15 }));
  linkNeighbours([small, tall]);
  expect([...tall.facedTo!.values()]).toEqual([small.footprint.roofY]);
  expect(tall.footprint.roofY).toBeGreaterThan(small.footprint.roofY);
  expect(small.facedTo).toBeUndefined();
});
