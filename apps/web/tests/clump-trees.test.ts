/**
 * Trees of the ground clumps on the distant island: species by cover and altitude, models with
 * trunks in a near and a far mesh, and placement that stands a tree on its foot.
 */
import { describe, expect, it } from 'vitest';
import { COVER } from '../src/world/layers/backdrop/collage';
import {
  CLUMP,
  CLUMP_BAND_M,
  CLUMP_LOOK,
  CLUMP_STRIDE,
  clumpKind,
  patchNoise,
  placeClumps,
} from '../src/world/layers/backdrop/scatter';
import {
  clumpGeometry,
  clumpIsOpen,
  clumpVariants,
} from '../src/world/layers/backdrop/trees';

const KINDS = Object.values(CLUMP);
const TREES = KINDS.filter((kind) => CLUMP_LOOK[kind].trunk);

describe('clump species by cover and altitude', () => {
  it('plants eucalyptus low and pine high, the patch deciding within the band', () => {
    const [low, high] = CLUMP_BAND_M.forest;
    expect(clumpKind(COVER.forest, 0.1, low - 50)).toBe(CLUMP.eucalyptus);
    expect(clumpKind(COVER.forest, 0.1, high + 50)).toBe(CLUMP.pine);
    const mid = (low + high) / 2;
    expect(clumpKind(COVER.forest, 0.1, mid, 0.9)).toBe(CLUMP.eucalyptus);
    expect(clumpKind(COVER.forest, 0.1, mid, 0.1)).toBe(CLUMP.pine);
  });

  it('turns laurel forest into tree heath towards the summits', () => {
    const [low, high] = CLUMP_BAND_M.laurel;
    expect(clumpKind(COVER.laurel, 0.1, low - 50)).toBe(CLUMP.laurel);
    expect(clumpKind(COVER.laurel, 0.1, high + 50)).toBe(CLUMP.heath);
  });

  it('grows stands of tree heath on open ground only above the forests', () => {
    expect(clumpKind(COVER.grass, 0.1, CLUMP_BAND_M.heath + 100, 0.9)).toBe(CLUMP.heath);
    expect(clumpKind(COVER.grass, 0.1, CLUMP_BAND_M.heath + 100, 0.2)).toBe(CLUMP.shrub);
    expect(clumpKind(COVER.grass, 0.1, CLUMP_BAND_M.heath - 100, 0.9)).toBe(CLUMP.shrub);
    expect(clumpKind(COVER.rock, 0.1, CLUMP_BAND_M.heath + 100, 0.9)).toBe(CLUMP.boulder);
  });

  it('varies the patch smoothly between 0 and 1', () => {
    let min = 1;
    let max = 0;
    for (let i = 0; i < 400; i += 1) {
      const x = i * 37.3;
      const z = i * -51.7;
      const v = patchNoise(x, z);
      min = Math.min(min, v);
      max = Math.max(max, v);
      expect(Math.abs(patchNoise(x + 1, z) - v)).toBeLessThan(0.03);
    }
    expect(min).toBeGreaterThanOrEqual(0);
    expect(max).toBeLessThanOrEqual(1);
    expect(max - min).toBeGreaterThan(0.6);
  });
});

describe('clump placement of trees', () => {
  const slope = (kind: number): Float32Array => placeClumps(500, 500, {
    cellM: 8, radiusM: 100, max: 1000, heightAt: (x) => x, kindAt: () => kind,
  });

  it('stands a tree on the ground at its foot, and lets a lump ride up the slope', () => {
    const trees = slope(CLUMP.laurel);
    expect(trees.length).toBeGreaterThan(0);
    for (let o = 0; o < trees.length; o += CLUMP_STRIDE) {
      expect(trees[o + 1]).toBeCloseTo(trees[o], 3);
    }
    const lumps = slope(CLUMP.shrub);
    let raised = 0;
    for (let o = 0; o < lumps.length; o += CLUMP_STRIDE) {
      expect(lumps[o + 1]).toBeGreaterThanOrEqual(lumps[o] - 1e-3);
      if (lumps[o + 1] > lumps[o] + 0.05) raised += 1;
    }
    expect(raised).toBeGreaterThan(0);
  });

  it('gives every clump a variant its kind has, and uses all of them', () => {
    for (const kind of KINDS) {
      const placed = slope(kind);
      const seen = new Set<number>();
      for (let o = 0; o < placed.length; o += CLUMP_STRIDE) seen.add(placed[o + 8]);
      expect([...seen].sort()).toEqual(
        Array.from({ length: CLUMP_LOOK[kind].variants }, (_, i) => i));
    }
  });

  it('sizes the trees like the real ones', () => {
    const height = (kind: number): [number, number] => {
      const look = CLUMP_LOOK[kind];
      return [look.width[0] * look.height * 0.8, look.width[1] * look.height * 1.2];
    };
    expect(height(CLUMP.eucalyptus)[0]).toBeGreaterThan(height(CLUMP.laurel)[0]);
    expect(height(CLUMP.eucalyptus)[1]).toBeGreaterThan(height(CLUMP.pine)[1]);
    expect(height(CLUMP.pine)[1]).toBeGreaterThan(height(CLUMP.laurel)[1]);
    expect(height(CLUMP.heath)[1]).toBeLessThan(height(CLUMP.laurel)[1] * 0.6);
    expect(height(CLUMP.eucalyptus)[1]).toBeLessThan(32);
  });
});

describe('clump models', () => {
  const triangles = (kind: number, variant: number, detail: 0 | 1): number => {
    const geometry = clumpGeometry(kind, variant, detail);
    const count = (geometry.getIndex()?.count ?? 0) / 3;
    geometry.dispose();
    return count;
  };

  it('has as many models as the placement has variants', () => {
    for (const kind of KINDS) expect(clumpVariants(kind)).toBe(CLUMP_LOOK[kind].variants);
  });

  it('keeps the far mesh cheap and the near mesh within its budget', () => {
    for (const kind of KINDS) {
      for (let variant = 0; variant < clumpVariants(kind); variant += 1) {
        const near = triangles(kind, variant, 1);
        const far = triangles(kind, variant, 0);
        expect(far).toBeGreaterThan(0);
        expect(far).toBeLessThanOrEqual(110);
        expect(near).toBeGreaterThan(far);
        expect(near).toBeLessThanOrEqual(480);
      }
    }
  });

  it('gives every tree a bark trunk from below the ground up into the crown', () => {
    for (const kind of TREES) {
      for (let variant = 0; variant < clumpVariants(kind); variant += 1) {
        for (const detail of [0, 1] as const) {
          const geometry = clumpGeometry(kind, variant, detail);
          const position = geometry.getAttribute('position');
          const part = geometry.getAttribute('aClumpPart');
          let barkLow = Infinity;
          let barkHigh = -Infinity;
          let leafLow = Infinity;
          let top = -Infinity;
          for (let i = 0; i < position.count; i += 1) {
            const y = position.getY(i);
            top = Math.max(top, y);
            expect(Math.hypot(position.getX(i), position.getZ(i))).toBeLessThan(0.75);
            if (part.getX(i) === 0) {
              barkLow = Math.min(barkLow, y);
              barkHigh = Math.max(barkHigh, y);
            } else {
              leafLow = Math.min(leafLow, y);
            }
          }
          expect(barkLow).toBeLessThan(-0.05);
          expect(barkHigh).toBeGreaterThan(leafLow);
          // A visible trunk: the crown starts well above the ground.
          expect(leafLow).toBeGreaterThan(0.15);
          expect(top).toBeGreaterThan(0.85);
          expect(top).toBeLessThan(1.15);
          geometry.dispose();
        }
      }
    }
  });

  it('draws eucalyptus in two variants, no more batches than the trees it replaces', () => {
    expect(clumpVariants(CLUMP.eucalyptus)).toBe(2);
    for (let variant = 0; variant < clumpVariants(CLUMP.eucalyptus); variant += 1) {
      expect(triangles(CLUMP.eucalyptus, variant, 1)).toBeLessThanOrEqual(356);
    }
  });

  it('keeps the outline of a eucalyptus crown in the far mesh', () => {
    const box = (variant: number, detail: 0 | 1): number[] => {
      const geometry = clumpGeometry(CLUMP.eucalyptus, variant, detail);
      const position = geometry.getAttribute('position');
      const part = geometry.getAttribute('aClumpPart');
      const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (let i = 0; i < position.count; i += 1) {
        if (part.getY(i) === 0) continue;
        const v = [position.getX(i), position.getY(i), position.getZ(i)];
        for (let a = 0; a < 3; a += 1) {
          b[a * 2] = Math.min(b[a * 2], v[a]);
          b[a * 2 + 1] = Math.max(b[a * 2 + 1], v[a]);
        }
      }
      geometry.dispose();
      return b;
    };
    for (let variant = 0; variant < clumpVariants(CLUMP.eucalyptus); variant += 1) {
      const near = box(variant, 1);
      const far = box(variant, 0);
      // Width in crown widths, height in tree heights: the crown changes tier within 15 %
      // of its size (the far mesh leaves two of eight clusters out).
      for (let k = 0; k < 6; k += 1) expect(Math.abs(far[k] - near[k])).toBeLessThan(0.15);
    }
  });

  it('cuts foliage and peels bark for eucalyptus only', () => {
    for (const kind of KINDS) expect(clumpIsOpen(kind)).toBe(kind === CLUMP.eucalyptus);
  });

  it('gives eucalyptus an open crown of soft hanging clusters and peeling bark', () => {
    for (let variant = 0; variant < clumpVariants(CLUMP.eucalyptus); variant += 1) {
      for (const detail of [0, 1] as const) {
        const geometry = clumpGeometry(CLUMP.eucalyptus, variant, detail);
        const position = geometry.getAttribute('position');
        const normal = geometry.getAttribute('normal');
        const part = geometry.getAttribute('aClumpPart');
        let open = 0;
        let leaves = 0;
        let lit = 0;
        let left = 0;
        let right = 0;
        for (let i = 0; i < position.count; i += 1) {
          if (part.getY(i) === 0) {
            expect(part.getZ(i)).toBe(1);
            continue;
          }
          leaves += 1;
          expect(part.getZ(i)).toBeGreaterThanOrEqual(0);
          expect(part.getZ(i)).toBeLessThanOrEqual(1);
          if (part.getZ(i) > 0) open += 1;
          // Light comes through the leaves: no cluster has a black underside.
          if (normal.getY(i) > 0) lit += 1;
          if (position.getX(i) < -0.2) left += 1;
          if (position.getX(i) > 0.2) right += 1;
        }
        // Gaps are cut in both tiers, so the crown keeps its look as it changes tier; the
        // shader closes them where a pixel is coarser than a gap.
        expect(open).toBe(leaves);
        expect(lit / leaves).toBeGreaterThan(0.9);
        // Clusters on both sides of the trunk in both tiers: the far mesh keeps the outline.
        expect(left).toBeGreaterThan(0);
        expect(right).toBeGreaterThan(0);
        geometry.dispose();
      }
    }
  });

  it('keeps the bark of the other trees plain and their foliage closed', () => {
    for (const kind of [CLUMP.laurel, CLUMP.pine, CLUMP.heath]) {
      for (let variant = 0; variant < clumpVariants(kind); variant += 1) {
        const geometry = clumpGeometry(kind, variant, 1);
        const part = geometry.getAttribute('aClumpPart');
        for (let i = 0; i < part.count; i += 1) expect(part.getZ(i)).toBe(0);
        geometry.dispose();
      }
    }
  });

  it('builds shrub and boulder without a trunk, on the ground', () => {
    for (const kind of [CLUMP.shrub, CLUMP.boulder]) {
      const geometry = clumpGeometry(kind, 0, 1);
      const position = geometry.getAttribute('position');
      const part = geometry.getAttribute('aClumpPart');
      let low = Infinity;
      for (let i = 0; i < position.count; i += 1) {
        low = Math.min(low, position.getY(i));
        expect(part.getX(i)).toBe(1);
        expect(part.getY(i)).toBe(kind === CLUMP.shrub ? 1 : 0);
      }
      expect(low).toBeCloseTo(-0.2, 5);
      geometry.dispose();
    }
  });

  it('has unit normals and a colour per vertex', () => {
    for (const kind of KINDS) {
      const geometry = clumpGeometry(kind, 0, 0);
      const normal = geometry.getAttribute('normal');
      const colour = geometry.getAttribute('color');
      expect(colour.count).toBe(normal.count);
      for (let i = 0; i < normal.count; i += 1) {
        expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1, 4);
        expect(colour.getX(i)).toBeGreaterThan(0);
      }
      geometry.dispose();
    }
  });
});
