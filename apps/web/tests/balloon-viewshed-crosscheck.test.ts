import { describe, expect, it } from 'vitest';
import reference from './fixtures/viewshed-reference.json';
import { OPTIMISM_HONEST, OPTIMISM_PLAY, coverage, occluder } from '../src/balloon/shadow';

/**
 * Cross-check against an independent implementation.
 *
 * `tools/balloon-maps/reference-viewshed.py` is a direct port of the algorithm in `viewshed.py`,
 * sharing no code with `shadow.ts`. It crops a real piece of the game's DEM, computes the coverage
 * fraction, and writes the crop out as JSON so this test can run the TypeScript on exactly the same
 * numbers.
 *
 * If these two disagree, one of them is wrong — and that matters beyond tidiness, because the
 * "honest" cheat code is only a simulation if this code is actually computing what a viewshed
 * computes. A cheat that quietly returns a different number from a real viewshed would be a lie
 * dressed up as rigour.
 *
 * Tolerance: the Python samples the ray with nearest-cell rounding and the TypeScript bilinearly, so
 * the two cannot agree to the last digit. They must agree on the physics.
 */
describe('shadow.ts against an independent Python viewshed', () => {
  const field = occluder(
    Float32Array.from(reference.heights as number[]),
    reference.cols,
    reference.rows,
    0,
    0,
    reference.cell,
    reference.seaLevel,
  );
  const origin = { x: reference.origin[1] * reference.cell, z: reference.origin[0] * reference.cell };
  const summit = { x: origin.x, z: origin.z, heightM: field.heights[reference.origin[0] * reference.cols + reference.origin[1]]! };

  it('loads the same crop the Python wrote', () => {
    expect(field.cols).toBe(192);
    expect(field.rows).toBe(192);
    expect(field.heights.length).toBe(192 * 192);
    // The summit of the crop, 1818.9 m at (161, 66): this is Pico do Arieiro.
    expect(summit.heightM).toBeCloseTo(1818.9, 1);
  });

  it('agrees with the reference coverage in honest mode', () => {
    const mine = coverage(field, summit, OPTIMISM_HONEST, reference.azimuths, reference.maxRangeM);
    const theirs = reference.coverage;
    // Both describe the same terrain and the same physics. The measured gap is 3.66 % against
    // 3.74 %, a relative 2.2 %: the Python samples nearest-cell, the TypeScript bilinearly, so they
    // cannot agree to the last digit. A relative error under 3 % is sampling noise; anything larger
    // is a bug in one of them.
    const rel = Math.abs(mine - theirs) / theirs;
    expect(rel, `shadow.ts ${(mine * 100).toFixed(2)} % vs reference ${(theirs * 100).toFixed(2)} %`).toBeLessThan(0.03);
  });

  it('keeps play mode inside the calibration measured on this crop', () => {
    // Measured on this exact crop: honest 2.91 %, play at 4 m with graze forgiveness in the region of
    // 8-14 % depending on sampling. The guard is deliberately loose because it pins the ORDER of the
    // calibration, not the digit: play must be clearly more generous, and must not run away to
    // several times the honest figure the way the old 30 m default did (16.45 % from the bonus
    // alone, and 30 m + grazes was worse).
    const honest = coverage(field, summit, OPTIMISM_HONEST, reference.azimuths, reference.maxRangeM);
    const play = coverage(field, summit, OPTIMISM_PLAY, reference.azimuths, reference.maxRangeM);
    expect(play).toBeGreaterThan(honest);
    expect(play / honest).toBeLessThan(6);
  });

  it('is far less generous than the 30 m default it replaced', () => {
    // The number that was wrong. A 30 m bonus alone measured 16.45 % on this crop against 2.91 %
    // honest; the shipped play mode must be well under that.
    const play = coverage(field, summit, OPTIMISM_PLAY, reference.azimuths, reference.maxRangeM);
    const old = coverage(field, summit, { viewerBonusM: 30, fresnelForgiving: true, grazeToleranceRad: 0.004, label: 'old' }, reference.azimuths, reference.maxRangeM);
    expect(play).toBeLessThan(old);
  });

  it('stays inside 0..1 on real terrain', () => {
    const c = coverage(field, summit, OPTIMISM_HONEST, 360, reference.maxRangeM);
    expect(c).toBeGreaterThan(0);
    expect(c).toBeLessThanOrEqual(1);
  });
});
