import { describe, expect, it } from 'vitest';
import {
  BAY_ORIGIN,
  bayFramePointFor,
  gameToReal,
  patchFor,
  REAL_KM_PER_GAME_KM,
  realDistanceKm,
  realToGame,
} from '../src/world/frames';

/**
 * Two frames, and a hop that must be measured in the right one.
 *
 * The bay is 1:1 and stays where it is. Every other landmark patch of the collage is a pure
 * translation of a real 1:1 cut, so a distance across the game island is NOT a real distance: the
 * island is compressed. A balloon hop is a real distance and must be computed in real km, never in
 * game metres -- otherwise a 300 km hop would be drawn 160 km long on the island.
 */

describe('the two frames', () => {
  it('maps the bay to itself and is the identity at the origin', () => {
    expect(realToGame('funchal_bay', 0, 0)).toEqual([0, 0]);
    expect(gameToReal('funchal_bay', 1234, -567)).toEqual([1234, -567]);
  });

  it('carries a landmark patch by pure translation, no scale', () => {
    // The airport cut is 2450 m square, centred at (13175, -4525); take a point 600 m east of it.
    const [rx, rz] = [13175 + 600, -4525 + 400];
    const [gx, gz] = realToGame('airport', rx, rz);
    // The airport patch moves to (7300, -1300) as a whole; the offset inside the patch survives.
    expect(gx).toBeCloseTo(7300 + 600, 6);
    expect(gz).toBeCloseTo(-1300 + 400, 6);
    expect(gameToReal('airport', gx, gz)).toEqual([rx, rz]);
  });

  it('shows the island is compressed, so game metres are not real metres', () => {
    const [bx, bz] = realToGame('funchal_bay', 0, 0);
    const ruivo = bayFramePointFor('summit');
    const summitGame = realToGame('summit', ruivo[0], ruivo[1]);
    const gameKm = Math.hypot(summitGame[0] - bx, summitGame[1] - bz) / 1000;
    // Funchal to Pico Ruivo: 10.2 km in the real island, about 6.8 km across the game island.
    expect(gameKm).toBeGreaterThan(6.4);
    expect(gameKm).toBeLessThan(7.1);
    expect(REAL_KM_PER_GAME_KM).toBeGreaterThan(1);
  });

  it('measures a real hop in real km, unaffected by the collage', () => {
    const km = realDistanceKm([-16.9131, 32.6504], [-16.9422, 32.7585]);
    expect(km).toBeGreaterThan(12.0);
    expect(km).toBeLessThan(12.5);
  });

  it('names the patch a real place belongs to, and refuses one outside the map', () => {
    expect(patchFor('airport')?.name).toBe('airport');
    expect(patchFor('funchal_bay')?.name).toBe('funchal_bay');
    expect(patchFor('nowhere')).toBeUndefined();
    expect(BAY_ORIGIN).toEqual({ lon: -16.915, lat: 32.657 });
  });
});
