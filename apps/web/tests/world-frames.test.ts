/**
 * The bay frame, the collage patches and real distances (world/frames.ts). Cases from felix-bot's
 * PRs #4 and #5; the layout test parses tools/bake/collage/layout.py so the table cannot drift.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BAY_ORIGIN,
  bayFramePointFor,
  gamePointToLonLat,
  gameToReal,
  LAYOUT,
  lonLatToBay,
  patchFor,
  realDistanceKm,
  realToGame,
} from '../src/world/frames';

/** OSM summit points (tools/bake/collage/layout.py SUMMITS). */
const RUIVO = { lon: -16.94276, lat: 32.75888 };
const ARIEIRO = { lon: -16.92865, lat: 32.73557 };
/** Funchal Cathedral area, the bay frame centre of the tests of PR #4. */
const FUNCHAL = { lon: -16.9082, lat: 32.6482 };

describe('the two frames', () => {
  it('maps the bay to itself and is the identity at the origin', () => {
    expect(realToGame('funchal_bay', 0, 0)).toEqual([0, 0]);
    expect(gameToReal('funchal_bay', 1234, -567)).toEqual([1234, -567]);
    const [x, z] = lonLatToBay(BAY_ORIGIN.lon, BAY_ORIGIN.lat);
    expect(x).toBeCloseTo(0, 6);
    expect(z).toBeCloseTo(0, 6);
  });

  it('carries a landmark patch by pure translation, no scale', () => {
    const [rx, rz] = [13175 + 600, -4525 + 400];
    const [gx, gz] = realToGame('airport', rx, rz);
    expect(gx).toBeCloseTo(7300 + 600, 6);
    expect(gz).toBeCloseTo(-1300 + 400, 6);
    expect(gameToReal('airport', gx, gz)).toEqual([rx, rz]);
  });

  it('moves the summit patch 3.6 km south (z is south), towards Funchal, and not east', () => {
    const [x, z] = realToGame('summit', 0, 0);
    expect(x).toBe(0);
    expect(z).toBe(3600);
  });

  it('shortens Ruivo to Funchal from 12.6 km to 9.2 km', () => {
    // PR #4 had 12.61 / 9.17 km with an approximate summit; the OSM point gives 9.23 km.
    const funchal = lonLatToBay(FUNCHAL.lon, FUNCHAL.lat);
    const real = lonLatToBay(RUIVO.lon, RUIVO.lat);
    const game = realToGame('summit', real[0], real[1]);
    expect(Math.hypot(real[0] - funchal[0], real[1] - funchal[1]) / 1000).toBeCloseTo(12.61, 1);
    expect(Math.hypot(game[0] - funchal[0], game[1] - funchal[1]) / 1000).toBeCloseTo(9.23, 2);
  });

  it('puts the translated OSM summit within 30 m of the bake top node (-2625, -7675)', () => {
    const real = lonLatToBay(RUIVO.lon, RUIVO.lat);
    const [x, z] = realToGame('summit', real[0], real[1]);
    expect(Math.hypot(x + 2625, z + 7675)).toBeLessThan(30);
    const arieiro = lonLatToBay(ARIEIRO.lon, ARIEIRO.lat);
    expect(realToGame('summit', arieiro[0], arieiro[1])[1]).toBeGreaterThan(-5200);
  });

  it('measures a real hop in real km, unaffected by the collage', () => {
    const km = realDistanceKm([-16.9131, 32.6504], [-16.9422, 32.7585]);
    expect(km).toBeGreaterThan(12.0);
    expect(km).toBeLessThan(12.5);
    const back = gamePointToLonLat(...lonLatToBay(-16.9, 32.7));
    expect(back.lon).toBeCloseTo(-16.9, 9);
    expect(back.lat).toBeCloseTo(32.7, 9);
  });

  it('names a patch and refuses one outside the map', () => {
    expect(patchFor('airport')?.name).toBe('airport');
    expect(patchFor('nowhere')).toBeUndefined();
    expect(() => bayFramePointFor('nowhere')).toThrow();
    expect(BAY_ORIGIN).toEqual({ lon: -16.915, lat: 32.657 });
  });
});

describe('LAYOUT follows the bake layout', () => {
  it('matches every PatchSpec of tools/bake/collage/layout.py', () => {
    const layout = readFileSync(new URL('../../../tools/bake/collage/layout.py', import.meta.url), 'utf8');
    // Only the 1:1 patches; the fill donors after them are guidance, not offsets.
    const src = layout.slice(layout.indexOf('PATCHES:'), layout.indexOf('FILL_DONORS'));
    const num = String.raw`(-?[\d.]+)`;
    const target = String.raw`(?:\(${num}, ${num}\)|None)`;
    const spec = new RegExp(
      String.raw`PatchSpec\("(\w+)", \([\d, ]*\), (?:rect\(${num}, ${num}\)|\(${num}, ${num}, ${num}, ${num}\)), ${target}`,
      'g',
    );
    const found: string[] = [];
    for (const m of src.matchAll(spec)) {
      const [, name, cx, cz, x0, z0, x1, z1, gx, gz] = m;
      const real = cx !== undefined ? [Number(cx), Number(cz)] : [(Number(x0) + Number(x1)) / 2, (Number(z0) + Number(z1)) / 2];
      const patch = patchFor(name);
      expect(patch, name).toBeDefined();
      expect(patch!.realCentre, name).toEqual(real);
      expect(patch!.gameCentre, name).toEqual(gx === undefined ? null : [Number(gx), Number(gz)]);
      found.push(name);
    }
    expect(found.sort()).toEqual(LAYOUT.map((patch) => patch.name).sort());
    expect(found).toHaveLength(15);
  });
});
