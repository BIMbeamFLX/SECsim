import { describe, expect, it } from 'vitest';
import {
  GAME_SUMMITS,
  GLOBAL_RADIUS_M,
  ORIGIN,
  PATCH_OFFSETS,
  distanceM,
  frameAt,
  frameIsAltitudeBased,
  gameToLonLat,
  lonLatToGame,
  toGame,
  toLocal,
  toLonLat,

} from '../src/balloon/frames';

/** Real lat/lon of the places the balloon arc cares about. */
const FUNCHAL = { lon: -16.9082, lat: 32.6482 };
const ARIEIRO = { lon: -16.9287, lat: 32.7356 };
const RUIVO = { lon: -16.9422, lat: 32.7585 };
const AIRPORT = { lon: -16.7781, lat: 32.6947 };

describe('local projection', () => {
  it('puts the origin at zero', () => {
    const p = toLocal(ORIGIN.lon, ORIGIN.lat);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.z).toBeCloseTo(0, 6);
  });

  it('round-trips lon/lat through metres', () => {
    for (const place of [FUNCHAL, ARIEIRO, RUIVO, AIRPORT]) {
      const local = toLocal(place.lon, place.lat);
      const back = toLonLat(local.x, local.z);
      expect(back.lon).toBeCloseTo(place.lon, 9);
      expect(back.lat).toBeCloseTo(place.lat, 9);
    }
  });

  it('points x east and z south', () => {
    // The aerodrome is east of the bay, so x is positive and z is negative (north).
    const airport = toLocal(AIRPORT.lon, AIRPORT.lat);
    expect(airport.x).toBeGreaterThan(0);
    expect(airport.z).toBeLessThan(0);
    const ruivo = toLocal(RUIVO.lon, RUIVO.lat);
    expect(ruivo.x).toBeLessThan(0);
    expect(ruivo.z).toBeLessThan(0);
  });
});

describe('the collage moves the island', () => {
  it('keeps Funchal bay fixed, because it is bit-identical to real', () => {
    expect(PATCH_OFFSETS.funchal_bay).toEqual({ x: 0, z: 0 });
    const funchal = toLocal(FUNCHAL.lon, FUNCHAL.lat);
    expect(toGame(funchal, 'funchal_bay')).toEqual(funchal);
  });

  it('moves the summit patch north by 3.6 km and not east', () => {
    expect(PATCH_OFFSETS.summit.x).toBe(0);
    expect(PATCH_OFFSETS.summit.z).toBe(3600);
  });

  it('brings the summit a third closer to the city than it is in life', () => {
    // The number that makes this more than bookkeeping. Ruivo sits north-west of Funchal, so
    // moving it 3.6 km north shortens the line by a little less than 3.6 km: 3.44 km, measured.
    // (If it sat due north the shortening would be exactly the offset, which is why the test
    // asserts the range rather than the offset itself.)
    const funchal = toLocal(FUNCHAL.lon, FUNCHAL.lat);
    const summitReal = toLocal(RUIVO.lon, RUIVO.lat);
    const summitGame = toGame(summitReal, 'summit');
    const realKm = distanceM(funchal, summitReal) / 1000;
    const gameKm = distanceM(funchal, summitGame) / 1000;
    expect(realKm).toBeCloseTo(12.4, 0);
    expect(gameKm).toBeLessThan(realKm);
    const shortening = realKm - gameKm;
    expect(shortening).toBeGreaterThan(3.0);
    expect(shortening).toBeLessThanOrEqual(3.6);
  });

  it('shortens Ruivo to Funchal from 12.61 km to 9.17 km', () => {
    // From real lat/lon through the summit patch offset. This is NOT the patch-centre distance:
    // an earlier version of this test used the patch rectangles and measured 10.24 -> 6.76 km,
    // which was wrong because the patch centre is not the summit.
    const funchal = toLocal(FUNCHAL.lon, FUNCHAL.lat);
    const ruivoReal = toLocal(RUIVO.lon, RUIVO.lat);
    const ruivoGame = toGame(ruivoReal, 'summit');
    const real = distanceM(funchal, ruivoReal) / 1000;
    const game = distanceM(funchal, ruivoGame) / 1000;
    expect(real).toBeCloseTo(12.61, 1);
    expect(game).toBeCloseTo(9.17, 1);
    expect(real - game).toBeGreaterThan(3);
  });

  it('shortens Arieiro to Funchal from 9.85 km to 6.36 km', () => {
    const funchal = toLocal(FUNCHAL.lon, FUNCHAL.lat);
    const arieiroReal = toLocal(ARIEIRO.lon, ARIEIRO.lat);
    const arieiroGame = toGame(arieiroReal, 'summit');
    expect(distanceM(funchal, arieiroReal) / 1000).toBeCloseTo(9.85, 1);
    expect(distanceM(funchal, arieiroGame) / 1000).toBeCloseTo(6.36, 1);
  });

  it('moves the aerodrome 5.9 km west, so a real haversine is the wrong distance', () => {
    const airportReal = toLocal(AIRPORT.lon, AIRPORT.lat);
    const airportGame = toGame(airportReal, 'airport');
    expect(PATCH_OFFSETS.airport.x).toBe(-5875);
    expect(airportGame.x - airportReal.x).toBe(-5875);
    expect(distanceM(airportReal, airportGame)).toBeGreaterThan(5000);
  });

  it('round-trips a position through the patch offset', () => {
    const game = lonLatToGame(ARIEIRO.lon, ARIEIRO.lat, 'summit');
    const back = gameToLonLat(game, 'summit');
    expect(back.lon).toBeCloseTo(ARIEIRO.lon, 9);
    expect(back.lat).toBeCloseTo(ARIEIRO.lat, 9);
  });

  it('has an offset for every patch that has one in the bake layout', () => {
    // Funchal is the only fixed patch; everything else moved.
    for (const [name, offset] of Object.entries(PATCH_OFFSETS)) {
      if (name === 'funchal_bay') continue;
      expect(Math.hypot(offset.x, offset.z)).toBeGreaterThan(0);
    }
    expect(Object.keys(PATCH_OFFSETS)).toContain('summit');
    expect(Object.keys(PATCH_OFFSETS)).toContain('airport');
    expect(Object.keys(PATCH_OFFSETS)).toContain('paul_da_serra');
  });

  it('is not a uniform scale, so distances change and not just positions', () => {
    // Two different patches must not share an offset, or the collage would be a translation.
    const summit = PATCH_OFFSETS.summit;
    const airport = PATCH_OFFSETS.airport;
    expect(summit.x).not.toBe(airport.x);
  });
});

describe('measured game-frame summits', () => {
  it('carries the heights the bake actually produces, not the OSM ones', () => {
    // From the composed heightfield after fix_summits. Within a metre of OSM, and deliberately not
    // rounded to it: 1861.3 is what the game has, 1862 is what the mountain is.
    expect(GAME_SUMMITS.ruivo.heightM).toBeCloseTo(1861.3, 1);
    expect(GAME_SUMMITS.arieiro.heightM).toBeCloseTo(1815.9, 1);
    expect(GAME_SUMMITS.ruivo.heightM).toBeLessThan(1862);
    expect(GAME_SUMMITS.arieiro.heightM).toBeLessThan(1818);
  });

  it('puts the summits where the patch offset alone would miss by ~85 m', () => {
    // Translating the real lat/lon through the summit patch offset lands near the peak but not on
    // it: on a 1:1 ridge that is the difference between the top and a slope.
    const ruivoReal = toLocal(RUIVO.lon, RUIVO.lat);
    const ruivoViaOffset = toGame(ruivoReal, 'summit');
    const miss = distanceM(ruivoViaOffset, GAME_SUMMITS.ruivo);
    expect(miss).toBeGreaterThan(50);
    expect(miss).toBeLessThan(250);
  });

  it('keeps the two summits apart by the ridge length, not by the real one', () => {
    const ridge = distanceM(GAME_SUMMITS.ruivo, GAME_SUMMITS.arieiro) / 1000;
    // The PR1 ridge is about 5.3 km in reality; the game compresses the island, so this is shorter.
    expect(ridge).toBeGreaterThan(2);
    expect(ridge).toBeLessThan(4);
  });
});

describe('which frame a balloon belongs to', () => {
  it('switches on distance, not altitude', () => {
    expect(frameIsAltitudeBased()).toBe(false);
    // Directly above Funchal at 12 km: still the player's island.
    expect(frameAt(0)).toBe('game');
    expect(frameAt(5_000)).toBe('game');
    // 200 km out over the Atlantic: only real coordinates mean anything.
    expect(frameAt(200_000)).toBe('global');
  });

  it('puts the switch where the collage stops existing', () => {
    // The collage is about 174 km squared, so nothing of it is 30 km from the bay.
    expect(GLOBAL_RADIUS_M).toBe(30_000);
    expect(frameAt(GLOBAL_RADIUS_M - 1)).toBe('game');
    expect(frameAt(GLOBAL_RADIUS_M + 1)).toBe('global');
  });

  it('keeps every hop to the near islands in the game frame or on the boundary', () => {
    // Porto Santo 66 km and the Desertas 49 km are beyond the collage but visible from it, so they
    // are the awkward middle. They are global-frame, which is why the hop map draws them on Natural
    // Earth rather than on the island mesh.
    expect(frameAt(49_000)).toBe('global');
    expect(frameAt(66_000)).toBe('global');
  });
});
