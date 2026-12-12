import { describe, expect, it } from 'vitest';
import { canWalkHome, createHouse } from '../src/flat/house';
import { homePath } from '../src/flat/path';

function walk(x: number, z: number, toX: number, toZ: number) {
  const path = homePath(x, z, toX, toZ);
  expect(path.length).toBeGreaterThan(0);
  for (const p of path) {
    const steps = Math.ceil(Math.hypot(p.x - x, p.z - z) / 0.01);
    for (let i = 1; i <= steps; i++) {
      const px = x + (p.x - x) * i / steps;
      const pz = z + (p.z - z) * i / steps;
      if (!canWalkHome(px, pz)) throw new Error(`Blocked at ${px}, ${pz}`);
    }
    x = p.x;
    z = p.z;
  }
  return { x, z };
}

describe('Old Town flat', () => {
  it('reveals the windowsill seedling without rebuilding the flat', () => {
    const flat = createHouse();
    try {
      const sprout = flat.object.getObjectByName('windowsill-sprout');
      expect(sprout?.visible).toBe(false);
      flat.setPlanted(true);
      expect(sprout?.visible).toBe(true);
      flat.setPlanted(false);
      expect(sprout?.visible).toBe(false);
    } finally {
      flat.dispose();
    }
  });

  it.each([
    [-3.8, -2], [3.8, -2], [-3.8, 2], [3.8, 2], [0, 1.15], [0, -2.7],
  ])('walks from the entrance to (%s, %s) and back through open doors', (x, z) => {
    expect(walk(0, 3.3, x, z)).toEqual({ x, z });
    expect(walk(x, z, 0, 3.3)).toEqual({ x: 0, z: 3.3 });
  });

  it('routes across the courtyard around the table and through both doorways', () => {
    expect(walk(-3.8, -2, 3.8, 2)).toEqual({ x: 3.8, z: 2 });
  });

  it('treats a click on dinner as a request to approach the table', () => {
    expect(canWalkHome(0, 0)).toBe(false);
    const p = walk(0, 3.3, 0, 0);
    expect(Math.hypot(p.x, p.z)).toBeLessThan(0.81);
    expect(p.z).toBeGreaterThan(0);
  });

  it('stays put at the destination or when the start is inside furniture', () => {
    expect(homePath(0, 3.3, 0, 3.3)).toEqual([]);
    expect(homePath(0, 0, 0, 3.3)).toEqual([]);
  });
});
