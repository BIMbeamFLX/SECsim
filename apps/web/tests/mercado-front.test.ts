import { describe, expect, it } from 'vitest';
import type { Building } from '../src/world/format';
import { buildBuildingMesh, planBuilding } from '../src/world/layers/buildings/mesher';
import { Surface } from '../src/world/layers/buildings/style';

// OSM r1756819, retaining the vendor wall and three-point gate. The other
// elevations are shortened so this fixture runs without the local world bake.
const market: Building = {
  id: 'r1756819', name: 'Mercado dos Lavradores', height_m: 10, kind: 'retail',
  ring: [
    [1058, 939], [1056.5, 897.33], [1029.71, 906.64], [1029.92, 908.41],
    [1023.36, 909.34], [1025, 921.45], [1020.06, 922.05], [1020.41, 925.1],
    [1020.77, 928.07], [1025.82, 927.46], [1026.67, 934.24], [1017.28, 935.47],
  ],
};
const ground = (_x: number, z: number) => 21 + (925 - z) * 0.05;
const plan = planBuilding(market, ground, 1.5, {
  zones: {
    oldTown: [{ x: 1040, z: 920, radius: 380 }],
    centre: { x: 480, z: 900, radius: 700 },
    harbour: { x: 0, z: 0, radius: 350 },
  },
  places: [], groundAt: ground, seaLevel: 0,
}, 1234)!;

describe('Mercado street elevations', () => {
  it('keeps the raised gateway against the original wall on all street LODs', () => {
    for (const detail of [0, 1, 2] as const) {
      const { positions, styles } = buildBuildingMesh([plan], detail, ground);
      let gate = false;
      let genericWindows = false;
      for (let i = 0; i < positions.length / 3; i++) {
        const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
        if (x < 1020 && z > 921 && z < 923 && y > plan.footprint.roofY + 0.4) gate = true;
        // No generic house windows through the covered facade.
        if ((styles[i * 4] & 15) === Surface.Wall) genericWindows = true;
      }
      expect(gate).toBe(true);
      expect(genericWindows).toBe(false);
    }
  });

  it('anchors each fruit display to its own sill and preserves the upper ribbon at mid detail', () => {
    const near = buildBuildingMesh([plan], 0, ground);
    const mid = buildBuildingMesh([plan], 1, ground);
    const sills = new Set<number>();
    for (let i = 0; i < near.positions.length / 3; i++) {
      if ((near.styles[i * 4] & 15) !== Surface.MarketStall) continue;
      const floor = near.params[i * 4 + 3];
      const x = near.uvs[i * 2];
      const y = near.uvs[i * 2 + 1] - floor;
      expect(Math.min(x, Math.abs(near.params[i * 4 + 2] - x))).toBeLessThan(0.032);
      expect(y).toBeGreaterThanOrEqual(0);
      if (y === 0 && near.positions[i * 3 + 2] < 906.7) sills.add(floor);
    }
    expect(sills.size).toBeGreaterThan(1);
    const midSurfaces = mid.styles.filter((_, i) => i % 4 === 0).map(value => value & 15);
    expect(midSurfaces).toContain(Surface.MarketGlass);
    expect(midSurfaces).not.toContain(Surface.MarketStall);
  });

  it('keeps the coffee counter clear and drops small details at distance', () => {
    const near = buildBuildingMesh([plan], 0, ground);
    let clearance = Infinity;
    for (let i = 0; i < near.positions.length; i += 3) {
      const x = near.positions[i], y = near.positions[i + 1], z = near.positions[i + 2];
      if ((near.styles[(i / 3) * 4] & 15) === Surface.Awning && z < 906.7) {
        clearance = Math.min(clearance, y - ground(x, z));
      }
    }
    expect(clearance).toBeGreaterThan(2.6);
    expect(clearance).toBeLessThan(4.2);
    const mid = buildBuildingMesh([plan], 1, ground);
    expect(mid.indices.length).toBeLessThan(near.indices.length / 2);
    expect(near.indices.length / 3).toBeLessThan(2000);
  });
});
