import { describe, expect, it } from 'vitest';
import { localToLonLat, lonLatToLocal } from '../src/world/projection';

describe('projection', () => {
  const bbox = { west: -16.94, south: 32.63, east: -16.89, north: 32.684 };
  const origin = { lon: (bbox.west + bbox.east) / 2, lat: (bbox.south + bbox.north) / 2 };

  it('maps the origin to (0, 0)', () => {
    const [x, z] = lonLatToLocal(origin, origin.lon, origin.lat);
    expect(x).toBeCloseTo(0, 9);
    expect(z).toBeCloseTo(0, 9);
  });

  it('has x pointing east and z pointing south', () => {
    expect(lonLatToLocal(origin, bbox.east, origin.lat)[0]).toBeGreaterThan(0);
    expect(lonLatToLocal(origin, origin.lon, bbox.north)[1]).toBeLessThan(0);
    expect(lonLatToLocal(origin, origin.lon, bbox.south)[1]).toBeGreaterThan(0);
  });

  it('matches the contract formula and the expected extent of the Funchal bbox', () => {
    const [xEast, zNorth] = lonLatToLocal(origin, bbox.east, bbox.north);
    const cos = Math.cos((origin.lat * Math.PI) / 180);
    expect(xEast).toBeCloseTo(0.025 * cos * 111320, 6);
    expect(zNorth).toBeCloseTo(-0.027 * 110574, 6);
    expect(xEast * 2).toBeGreaterThan(4600);
    expect(xEast * 2).toBeLessThan(4750);
    expect(-zNorth * 2).toBeGreaterThan(5900);
    expect(-zNorth * 2).toBeLessThan(6050);
  });

  it('round-trips through the inverse', () => {
    const [x, z] = lonLatToLocal(origin, -16.913, 32.6505);
    const back = localToLonLat(origin, x, z);
    expect(back.lon).toBeCloseTo(-16.913, 10);
    expect(back.lat).toBeCloseTo(32.6505, 10);
  });
});
