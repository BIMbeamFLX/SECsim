import { describe, expect, it } from 'vitest';
import {
  CHEATS,
  EARTH_K,
  OPTIMISM_HONEST,
  OPTIMISM_PLAY,
  coverage,
  curvatureDropM,
  flatSea,
  heightAt,
  occluder,
  resolveCheat,
  visible,
} from '../src/balloon/shadow';

/** A ridge running east-west at z = 0, 400 m tall, on a 100 m grid. */
function ridge(tallM = 400) {
  const cols = 60;
  const rows = 60;
  const h = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      h[r * cols + c] = r === 30 ? tallM : 0;
    }
  }
  // x0/z0 = -3000 so the grid spans -3000..2900 m in both axes.
  return occluder(h, cols, rows, -3000, -3000, 100, 0);
}

describe('earth curvature', () => {
  it('uses the 4/3 effective radius', () => {
    expect(EARTH_K).toBeCloseTo(4 / 3, 9);
  });

  it('drops the surface by 590 m at 100 km and 21 km at 600 km', () => {
    // The dominant effect past ~50 km. At 600 km the bulge exceeds a balloon's float altitude,
    // which is why a long link is impossible rather than merely lossy.
    expect(curvatureDropM(100_000)).toBeCloseTo(588.6, 0);
    expect(curvatureDropM(600_000)).toBeCloseTo(21_170, -2);
  });

  it('grows with the square of range', () => {
    const one = curvatureDropM(100_000);
    const two = curvatureDropM(200_000);
    expect(two / one).toBeCloseTo(4, 1);
  });
});

describe('height sampling', () => {
  it('reads the node values exactly', () => {
    const f = ridge();
    expect(heightAt(f, -3000, -3000)).toBe(0);
    // Row 30 is the ridge, at z = -3000 + 30*100 = 0.
    expect(heightAt(f, 0, 0)).toBe(400);
  });

  it('interpolates between nodes', () => {
    const f = occluder([0, 100, 0, 100], 2, 2, 0, 0, 100, 0);
    expect(heightAt(f, 50, 0)).toBeCloseTo(50, 6);
    expect(heightAt(f, 50, 50)).toBeCloseTo(50, 6);
  });

  it('returns sea level outside the grid instead of throwing', () => {
    const f = flatSea(4, 4, 25, 0);
    expect(heightAt(f, -10_000, -10_000)).toBe(0);
    expect(heightAt(f, 10_000, 10_000)).toBe(0);
  });
});

describe('occlusion', () => {
  it('blocks a low link through a ridge', () => {
    const f = ridge(400);
    const west = { x: 0, z: -2000, heightM: 50 };
    const east = { x: 0, z: 2000, heightM: 50 };
    expect(visible(f, west, east, OPTIMISM_HONEST)).toBe(false);
  });

  it('sees over the same ridge from a mast', () => {
    const f = ridge(400);
    const mast = { x: 0, z: -2000, heightM: 1400 };
    const far = { x: 0, z: 2000, heightM: 10 };
    expect(visible(f, mast, far, OPTIMISM_HONEST)).toBe(true);
  });

  it('refuses a link beyond the radio horizon no matter how tall the mast', () => {
    // The honest check. 500 km from a 1862 m mast to a 12 km balloon is inside the horizon
    // (178 + 452 = 630 km); 700 km is not.
    const f = flatSea(8, 8, 25);
    const mast = { x: 0, z: 0, heightM: 1862 };
    expect(visible(f, mast, { x: 0, z: 500_000, heightM: 12_000 }, OPTIMISM_HONEST)).toBe(true);
    expect(visible(f, mast, { x: 0, z: 700_000, heightM: 12_000 }, OPTIMISM_HONEST)).toBe(false);
  });
});

describe('optimism is a declared parameter, not a hidden fudge', () => {
  it('is generous by default and strict on request', () => {
    expect(OPTIMISM_PLAY.viewerBonusM).toBeGreaterThan(0);
    expect(OPTIMISM_HONEST.viewerBonusM).toBe(0);
    expect(OPTIMISM_HONEST.fresnelForgiving).toBe(false);
  });

  it('a graze passes in play mode and fails in honest mode', () => {
    // The ridge sits 1 m above the sight line, which is the smallest obstacle the play mode is
    // allowed to forgive. Play mode carries a 4 m bonus AND forgives a graze, so its tolerance is
    // wider than honest mode's zero — which is what this asserts. The old version of this test used
    // a 30 m bonus and an 8 m ridge, and it started failing when the bonus was calibrated down to
    // 4 m; the test was pinned to the number, not to the behaviour.
    const cols = 80;
    const rows = 80;
    const raised = new Float32Array(cols * rows);
    // Viewer and target at 500 m, so the sight line is flat at 500 m. The ridge is 3 m above it:
    // high enough that honest mode must block, low enough that play mode's 4 m bonus clears it.
    for (let c = 0; c < cols; c += 1) raised[40 * cols + c] = 503;
    const g = occluder(raised, cols, rows, -4000, -4000, 100, 0);
    const a = { x: 0, z: -3000, heightM: 500 };
    const b = { x: 0, z: 3000, heightM: 500 };

    expect(visible(g, a, b, OPTIMISM_HONEST)).toBe(false);
    expect(visible(g, a, b, OPTIMISM_PLAY)).toBe(true);
  });

  it('does not let optimism rescue a real ridge, only a graze', () => {
    const f = ridge(400);
    const west = { x: 0, z: -2000, heightM: 50 };
    const east = { x: 0, z: 2000, heightM: 50 };
    expect(visible(f, west, east, OPTIMISM_PLAY)).toBe(false);
  });

  it('changes the coverage number, which is the point', () => {
    // A shallow valley with a second ridge grazing the sight line by 2 m. Measured on this fixture:
    // 48.7 % in play mode against 38.5 % honest, a 10.2 point gap. That gap IS the optimism, and a
    // player running the cheat code gets the right-hand number.
    const N = 140;
    const cell = 50;
    const mastRow = 10;
    const h = new Float32Array(N * N);
    for (let c = 0; c < N; c += 1) h[mastRow * N + c] = 700;
    const lineAtGraze = 700 + (0 - 700) * (2300 / 6000);
    for (let c = 0; c < N; c += 1) h[50 * N + c] = lineAtGraze + 2;
    for (let r = 51; r < 100; r += 1) for (let c = 0; c < N; c += 1) h[r * N + c] = 100;
    const f = occluder(h, N, N, -3000, -3000, cell, 0);
    const mast = { x: 0, z: -3000 + mastRow * cell, heightM: 700 };

    const play = coverage(f, mast, OPTIMISM_PLAY, 720, 6000);
    const honest = coverage(f, mast, OPTIMISM_HONEST, 720, 6000);
    expect(honest).toBeLessThan(play);
    expect((play - honest) * 100).toBeGreaterThan(5);
  });

  it('never reports more than all the land it could reach', () => {
    // A regression guard: the first version counted every land cell in the field as the
    // denominator while only casting rays to maxRange, and returned 119 %.
    const f = flatSea(200, 200, 50);
    for (let r = 90; r < 110; r += 1) for (let c = 90; c < 110; c += 1) {
      f.heights[r * 200 + c] = 500;
    }
    const cov = coverage(f, { x: 5000, z: 5000, heightM: 800 }, OPTIMISM_PLAY, 180, 3000);
    expect(cov).toBeGreaterThanOrEqual(0);
    expect(cov).toBeLessThanOrEqual(1);
  });
});

describe('cheat codes', () => {
  it('turns optimism off', () => {
    for (const name of ['straight-lines', 'no-fudge', 'show-me-the-truth', 'cypherpunk-mode']) {
      const mode = resolveCheat(name);
      expect(mode).not.toBeNull();
      expect(mode!.viewerBonusM).toBe(0);
      expect(mode!.fresnelForgiving).toBe(false);
    }
  });

  it('forgives case and spaces', () => {
    expect(resolveCheat('  STRAIGHT LINES  ')?.label).toBe('honest');
    expect(resolveCheat('Cypherpunk Mode')?.label).toBe('honest');
  });

  it('returns null for a code that does not exist', () => {
    expect(resolveCheat('give-me-a-balloon')).toBeNull();
    expect(resolveCheat('')).toBeNull();
  });

  it('can also make things more optimistic, for testing the other path', () => {
    expect(resolveCheat('dream-bigger')!.viewerBonusM).toBeGreaterThan(OPTIMISM_PLAY.viewerBonusM);
  });

  it('every cheat maps to a real Optimism, never inventing behaviour', () => {
    for (const [name, mode] of Object.entries(CHEATS)) {
      expect(name.length).toBeGreaterThan(0);
      expect(typeof mode.viewerBonusM).toBe('number');
      expect(mode.viewerBonusM).toBeGreaterThanOrEqual(0);
      expect(mode.label.length).toBeGreaterThan(0);
    }
  });
});
