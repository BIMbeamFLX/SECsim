import { describe, expect, it } from 'vitest';
import {
  createRng,
  fbm2,
  hash2,
  hashString,
  ridged2,
  simplex2,
  valueNoise2,
} from '../src/util/random';

describe('createRng', () => {
  it('repeats the same sequence for the same seed name', () => {
    const a = createRng('vegetation:palms');
    const b = createRng('vegetation:palms');
    for (let i = 0; i < 100; i += 1) expect(a.next()).toBe(b.next());
  });

  it('gives different sequences for different seeds and forks', () => {
    const a = createRng('a');
    const b = createRng('b');
    expect(a.next()).not.toBe(b.next());
    const root = createRng(7);
    expect(root.fork('x').next()).not.toBe(root.fork('y').next());
    expect(createRng(7).fork('x').next()).toBe(createRng(7).fork('x').next());
  });

  it('stays in range and is roughly uniform', () => {
    const rng = createRng(42);
    let sum = 0;
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 20000; i += 1) {
      const value = rng.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      sum += value;
      counts[rng.int(4)] += 1;
      const ranged = rng.range(-3, 5);
      expect(ranged).toBeGreaterThanOrEqual(-3);
      expect(ranged).toBeLessThan(5);
    }
    expect(sum / 20000).toBeCloseTo(0.5, 1);
    for (const count of counts) expect(count).toBeGreaterThan(4500);
    expect(['a', 'b']).toContain(rng.pick(['a', 'b']));
  });

  it('gauss has the requested mean and deviation', () => {
    const rng = createRng('gauss');
    let sum = 0;
    let squares = 0;
    const n = 20000;
    for (let i = 0; i < n; i += 1) {
      const value = rng.gauss(10, 2);
      sum += value;
      squares += (value - 10) ** 2;
    }
    expect(sum / n).toBeCloseTo(10, 1);
    expect(Math.sqrt(squares / n)).toBeCloseTo(2, 1);
  });
});

describe('hashes and noise', () => {
  it('hashString is stable', () => {
    expect(hashString('funchal')).toBe(hashString('funchal'));
    expect(hashString('funchal')).not.toBe(hashString('funchal '));
  });

  it('hash2 is stable per cell, in range and seed dependent', () => {
    expect(hash2(12.2, -7.9)).toBe(hash2(12.8, -7.1));
    expect(hash2(12, -8)).not.toBe(hash2(13, -8));
    expect(hash2(12, -8, 1)).not.toBe(hash2(12, -8, 2));
    let sum = 0;
    for (let x = -50; x < 50; x += 1) {
      for (let z = -50; z < 50; z += 1) {
        const value = hash2(x, z);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
        sum += value;
      }
    }
    expect(sum / 10000).toBeCloseTo(0.5, 1);
  });

  it('valueNoise2 matches the lattice hash and is continuous', () => {
    expect(valueNoise2(3, 9, 5)).toBeCloseTo(hash2(3, 9, 5), 9);
    const step = 1e-4;
    for (let i = 0; i < 200; i += 1) {
      const x = i * 0.37 - 20;
      const z = i * 0.53 + 3;
      expect(Math.abs(valueNoise2(x + step, z) - valueNoise2(x, z))).toBeLessThan(1e-3);
    }
  });

  it('simplex2, fbm2 and ridged2 stay in range and vary', () => {
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 5000; i += 1) {
      const x = i * 0.173 - 400;
      const z = i * 0.291 + 17;
      const s = simplex2(x, z, 3);
      min = Math.min(min, s);
      max = Math.max(max, s);
      const f = fbm2(x, z, { octaves: 5, seed: 2 });
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
      const r = ridged2(x, z);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(1);
    }
    expect(min).toBeGreaterThanOrEqual(-1);
    expect(max).toBeLessThanOrEqual(1);
    expect(max - min).toBeGreaterThan(1.2);
    expect(simplex2(1.5, 2.5, 1)).toBe(simplex2(1.5, 2.5, 1));
  });
});
