import { describe, expect, it } from 'vitest';
import { classifyZone, type Zoning } from '../src/world/layers/buildings/style';
import { roadStyle } from '../src/world/layers/roads/style';
import type { Road } from '../src/world/format';
import { lonLatToLocal } from '../src/world/projection';
import {
  inZones,
  isOldTown,
  OLD_TOWN_FEATHER_M,
  OLD_TOWN_MAX_HEIGHT_M,
  oldTownWeight,
  worldZones,
  zoneWeight,
} from '../src/world/zones';

const ORIGIN = { lon: -16.915, lat: 32.657 };
const zones = worldZones(ORIGIN);
const at = (lon: number, lat: number): [number, number] => lonLatToLocal(ORIGIN, lon, lat);

function footway(x: number, z: number): Road {
  const points: Road['points'] = [
    [x - 5, z],
    [x, z],
    [x + 5, z],
  ];
  return { id: 'f1', kind: 'footway', width_m: 2, bridge: false, tunnel: false, points };
}

describe('city zones', () => {
  it('cover the historic core and leave the harbour quay out', () => {
    const [seX, seZ] = at(-16.9085, 32.6483);
    const [marketX, marketZ] = at(-16.904, 32.6487);
    const [barX, barZ] = at(-16.89733, 32.64707);
    const [quayX, quayZ] = at(-16.9115, 32.6455);
    expect(inZones(zones.oldTown, seX, seZ)).toBe(true);
    expect(inZones(zones.oldTown, marketX, marketZ)).toBe(true);
    expect(inZones(zones.oldTown, barX, barZ)).toBe(true);
    expect(oldTownWeight(zones, barX, barZ, 10)).toBeGreaterThan(0.9);
    expect(inZones(zones.oldTown, quayX, quayZ)).toBe(false);
    expect(inZones([zones.harbour], quayX, quayZ)).toBe(true);
  });

  it('blend out over the feather and with height', () => {
    const [x, z] = [zones.oldTown[0].x, zones.oldTown[0].z];
    const radius = zones.oldTown[0].radius;
    expect(zoneWeight(zones.oldTown, x, z, OLD_TOWN_FEATHER_M)).toBe(1);
    expect(oldTownWeight(zones, x, z, 10)).toBe(1);
    expect(oldTownWeight(zones, x, z, OLD_TOWN_MAX_HEIGHT_M + 1)).toBe(0);
    let last = 1;
    for (let d = 0; d <= radius + 50; d += 10) {
      const weight = zoneWeight([zones.oldTown[0]], x, z - d, OLD_TOWN_FEATHER_M);
      expect(weight).toBeLessThanOrEqual(last);
      last = weight;
    }
    expect(zoneWeight([zones.oldTown[0]], x, z - radius - 1, OLD_TOWN_FEATHER_M)).toBe(0);
  });

  it('are the same for roads and buildings', () => {
    const zoning: Zoning = { zones, places: [], groundAt: () => 20, seaLevel: 0 };
    for (let x = -500; x <= 2500; x += 50) {
      for (let z = 600; z <= 1400; z += 50) {
        const oldTown = isOldTown(zones, x, z, 20);
        const calcada = roadStyle(footway(x, z), zones.oldTown).surface === 'calcada';
        expect(calcada).toBe(oldTown);
        const zone = classifyZone(x, z, 20, zoning);
        if (zone !== 'C') expect(zone === 'A').toBe(oldTown);
      }
    }
  });
});
