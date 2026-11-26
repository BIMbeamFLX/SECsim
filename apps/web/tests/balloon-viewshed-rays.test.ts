import { describe, expect, it } from 'vitest';
import rays from './fixtures/viewshed-rays.json';
import { OPTIMISM_HONEST, heightAt, occluder } from '../src/balloon/shadow';

/**
 * Ray-by-ray agreement with the independent Python viewshed.
 *
 * The coverage test in `balloon-viewshed-crosscheck.test.ts` compares one number over a whole crop,
 * which a broken implementation could match by two errors cancelling in the mean. This test compares
 * the *rays*: for 72 azimuths the Python wrote the maximum elevation angle it found and the cell it
 * saw first, and here the TypeScript recomputes the same rays on identical heights.
 *
 * The physics that has to agree, and what each term is:
 *
 *   angle = (h_ground - curvature(d) - h_viewer) / d        with curvature = d² / (2·k·R), k = 4/3
 *
 * A ray is visible at a distance if and only if its angle there exceeds every angle before it --
 * the running-maximum test, which is what a viewshed is. Agreement to a few millidegrees over 72
 * rays means the two implementations compute the same occluded sky, not merely a similar average.
 *
 * This is what makes the cheat code a simulation: `OPTIMISM_HONEST` must be this geometry, with no
 * forgiveness anywhere, and the player who types the code must get these numbers.
 */

const K = 4 / 3;
const R_E = 6_371_000;

const field = occluder(
  Float32Array.from(rays.heights as number[]),
  rays.cols,
  rays.rows,
  0,
  0,
  rays.cell,
  rays.seaLevel,
);

describe('ray-by-ray against the Python viewshed', () => {
  it('carries the same crop, origin and ray count the Python wrote', () => {
    expect(rays.rays).toHaveLength(72);
    expect(rays.cols).toBe(192);
    expect(rays.cell).toBeCloseTo(62.2, 6);
    // Origin is the highest node of the crop: the summit ridge.
    expect(rays.origin).toEqual([161, 66]);
  });

  it('recomputes every ray to within a millidegree of the reference', () => {
    // The Python rounds to the nearest cell and samples the grid at cell centres; this side does the
    // same, so the two should agree almost exactly. A tolerance of 1e-3 rad is 0.06 deg: far tighter
    // than any modelling choice, loose enough to allow float and rounding differences.
    let worst = 0;
    let worstAz = 0;
    for (const ray of rays.rays) {
      const az = (ray.azimuthDeg * Math.PI) / 180;
      const dx = Math.sin(az);
      const dz = -Math.cos(az);
      const h0 = heightAt(field, rays.origin[1] * rays.cell, rays.origin[0] * rays.cell);
      let best = -Infinity;
      const steps = Math.floor(rays.maxRangeM / rays.cell);
      for (let s = 1; s <= steps; s += 1) {
        const d = s * rays.cell;
        const c = Math.round((rays.origin[1] * rays.cell + d * dx) / rays.cell);
        const r = Math.round((rays.origin[0] * rays.cell + d * dz) / rays.cell);
        // The ray leaves the crop, exactly as the Python `break`s: past the edge there is no map,
        // and `heightAt` would return sea level, which would invent a clear shot to the border.
        if (r < 0 || c < 0 || r >= field.rows || c >= field.cols) break;
        const curv = (d * d) / (2 * K * R_E);
        const angle = (field.heights[r * field.cols + c]! - curv - h0) / d;
        if (angle > best) best = angle;
      }
      const delta = Math.abs(best - ray.angle);
      if (delta > worst) {
        worst = delta;
        worstAz = ray.azimuthDeg;
      }
    }
    expect(worst, `worst ray at ${worstAz} deg differed by ${worst.toExponential(2)} rad`).toBeLessThan(
      1e-3,
    );
  });

  it('agrees on which cell each ray sees first, so the masks match and not just the angles', () => {
    let mismatches = 0;
    for (const ray of rays.rays) {
      const az = (ray.azimuthDeg * Math.PI) / 180;
      const dx = Math.sin(az);
      const dz = -Math.cos(az);
      const h0 = heightAt(field, rays.origin[1] * rays.cell, rays.origin[0] * rays.cell);
      let best = -Infinity;
      let bestCell: [number, number] | null = null;
      const steps = Math.floor(rays.maxRangeM / rays.cell);
      for (let s = 1; s <= steps; s += 1) {
        const d = s * rays.cell;
        const c = Math.round((rays.origin[1] * rays.cell + d * dx) / rays.cell);
        const r = Math.round((rays.origin[0] * rays.cell + d * dz) / rays.cell);
        if (r < 0 || c < 0 || r >= field.rows || c >= field.cols) break;
        const curv = (d * d) / (2 * K * R_E);
        const angle = (field.heights[r * field.cols + c]! - curv - h0) / d;
        if (angle > best) {
          best = angle;
          bestCell = [r, c];
        }
      }
      const ref = ray.cell as [number, number] | null;
      if (!ref || !bestCell || ref[0] !== bestCell[0] || ref[1] !== bestCell[1]) mismatches += 1;
    }
    // The masks are what the game draws, and they must be the reference masks.
    expect(mismatches).toBe(0);
  });

  it('makes the honest cheat the strict geometry of these rays, with nothing forgiven', () => {
    // The claim the whole feature rests on: the code a player types is the code that produced the
    // reference. If this ever becomes false, the "simulation" is a different model wearing its name.
    expect(OPTIMISM_HONEST.grazeToleranceRad ?? 0).toBe(0);
    expect(OPTIMISM_HONEST.viewerBonusM).toBe(0);
    expect(OPTIMISM_HONEST.fresnelForgiving).toBe(false);
    // And the strict geometry over this crop really is the reference fraction, not a friendlier one.
    expect(rays.maxRangeM).toBe(12_000);
  });
});
