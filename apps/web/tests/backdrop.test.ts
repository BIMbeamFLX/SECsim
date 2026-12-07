import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { createRng } from '../src/util/random';
import { terrainEdge } from '../src/world/layers/backdrop';
import { APRON_RINGS, buildApron } from '../src/world/layers/backdrop/apron';
import {
  BAY_CLEARANCE_M,
  cloudBand,
  cloudCover,
  leeCover,
  orographicCover,
  OROGRAPHY,
  placePuffs,
  PUFF_ROOM_M,
  PUFF,
  PUFF_STRIDE,
  PUFF_VARIANTS,
  type CloudParams,
} from '../src/world/layers/backdrop/cloudfield';
import { ATLAS_GRID, generatePuffAtlas } from '../src/world/layers/backdrop/cloudgen';
import { sortPuffsBackToFront } from '../src/world/layers/backdrop/clouds';
import {
  BackdropFormatError,
  decodeBackdrop,
  loadBackdrop,
  sharesOrigin,
  validateBackdropMeta,
  type BackdropGrid,
  type BackdropMeta,
} from '../src/world/layers/backdrop/format';
import {
  farFogFragment,
  HAZE,
  isStockFog,
  saturateFog,
  stockLinearFog,
} from '../src/world/layers/backdrop/haze';
import {
  createHouseGeometry,
  HOUSE,
  HOUSE_RING_M,
  HOUSE_STRIDE,
  HOUSE_TRIANGLES,
  houseChance,
  placeHouses,
  splitHousesByQuadrant,
} from '../src/world/layers/backdrop/houses';
import { glslColour } from '../src/world/layers/backdrop/material';
import {
  blurField,
  buildReliefPixels,
  COVER_BLUR,
  nodeNormal,
} from '../src/world/layers/backdrop/relief';
import {
  blendedHeight,
  distanceToBay,
  prepareSurface,
  sampleBackdrop,
  SEAM,
  type Bay,
} from '../src/world/layers/backdrop/surface';
import {
  buildTile,
  buildTiles,
  countTileCells,
  planTiles,
  renderedHeight,
  TILE_CELLS,
  tileAxis,
} from '../src/world/layers/backdrop/tiles';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const META: BackdropMeta = {
  version: 1,
  origin: { lon: -16.915, lat: 32.657 },
  grid: { cols: 3, rows: 2, cell_m: 80, x0_m: -80, z0_m: -80 },
  height: { file: 'backdrop.u16', scale_m: 0.1, offset_m: -100 },
  sea_level_m: 0,
};

/** Raster centred on the origin from a height function. */
function makeGrid(
  cols: number,
  rows: number,
  cellM: number,
  height: (x: number, z: number) => number,
): BackdropGrid {
  const x0 = -((cols - 1) * cellM) / 2;
  const z0 = -((rows - 1) * cellM) / 2;
  const heights = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      heights[row * cols + col] = height(x0 + col * cellM, z0 + row * cellM);
    }
  }
  return { cols, rows, cellM, x0, z0, heights, seaLevel: 0 };
}

/** Island: a cone 1500 m high and 12 km wide, sea around it. */
const cone = (x: number, z: number): number => Math.max(1500 - Math.hypot(x, z) * 0.25, 0);
const BAY: Bay = { halfX: 1000, halfZ: 1200, heightAt: () => 200 };

function triangleCount(indices: ArrayLike<number>): number {
  return indices.length / 3;
}

describe('backdrop format', () => {
  it('validates the meta and rejects a broken one', () => {
    expect(validateBackdropMeta(JSON.parse(JSON.stringify(META)))).toEqual(META);
    expect(() => validateBackdropMeta({ ...META, version: 2 })).toThrow(BackdropFormatError);
    expect(() => validateBackdropMeta({ ...META, grid: { ...META.grid, cols: 1 } })).toThrow(
      'backdrop.grid.cols',
    );
  });

  it('decodes little-endian heights and checks the size', () => {
    const raw = new Uint16Array([1000, 0, 65535, 1001, 1500, 19258]);
    const grid = decodeBackdrop(raw.buffer, META);
    expect(grid.heights[0]).toBeCloseTo(0);
    expect(grid.heights[1]).toBeCloseTo(-100);
    expect(grid.heights[5]).toBeCloseTo(1825.8, 3);
    expect(grid).toMatchObject({ cols: 3, rows: 2, cellM: 80, x0: -80, z0: -80, seaLevel: 0 });
    expect(() => decodeBackdrop(new ArrayBuffer(10), META)).toThrow('12 bytes');
  });

  it('compares origins', () => {
    expect(sharesOrigin(META, { lon: -16.915, lat: 32.657 })).toBe(true);
    expect(sharesOrigin(META, { lon: -16.9, lat: 32.657 })).toBe(false);
  });

  it('returns null without a backdrop and loads a complete one', async () => {
    const html = async (): Promise<Response> => new Response('<!doctype html>');
    expect(await loadBackdrop('w/', html)).toBeNull();
    const missing = async (): Promise<Response> => new Response('', { status: 404 });
    expect(await loadBackdrop('w/', missing)).toBeNull();
    const files = async (url: string): Promise<Response> =>
      url.endsWith('.json')
        ? new Response(JSON.stringify(META))
        : new Response(new Uint16Array([1000, 1010, 1020, 1030, 1040, 1050]).buffer);
    const loaded = await loadBackdrop('w/', files);
    expect(loaded?.grid.heights[5]).toBeCloseTo(5);
  });
});

describe('backdrop surface', () => {
  const grid = makeGrid(161, 161, 80, cone);

  it('samples bilinearly and sinks the sea', () => {
    expect(sampleBackdrop(grid, 0, 0)).toBeCloseTo(1500);
    expect(sampleBackdrop(grid, 40, 0)).toBeCloseTo(1490, 0);
    expect(sampleBackdrop(grid, 6400, 6400)).toBe(-SEAM.seabedSinkM);
    expect(sampleBackdrop(grid, 1e9, 0)).toBe(-SEAM.seabedSinkM);
  });

  it('measures the distance to the bay', () => {
    expect(distanceToBay(BAY, 0, 0)).toBe(0);
    expect(distanceToBay(BAY, 1300, 0)).toBe(300);
    expect(distanceToBay(BAY, -1300, -1600)).toBe(500);
  });

  it('blends from the bay edge height into the backdrop', () => {
    expect(blendedHeight(grid, BAY, 1000, 0)).toBeCloseTo(200);
    expect(blendedHeight(grid, BAY, 1000 + SEAM.blendM, 0)).toBeCloseTo(
      sampleBackdrop(grid, 1000 + SEAM.blendM, 0),
    );
    const half = blendedHeight(grid, BAY, 1000 + SEAM.blendM / 2, 0);
    expect(half).toBeGreaterThan(200);
    expect(half).toBeLessThan(sampleBackdrop(grid, 1000 + SEAM.blendM / 2, 0));
    expect(blendedHeight(grid, null, 1000, 0)).toBe(sampleBackdrop(grid, 1000, 0));
  });

  it('sinks nodes inside the bay and dips next to it', () => {
    const surface = prepareSurface(grid, BAY);
    const node = (x: number, z: number): number =>
      Math.round((z - grid.z0) / 80) * grid.cols + Math.round((x - grid.x0) / 80);
    // Next to the edge the node sits under the bay's ground; deep inside nothing reads it.
    expect(surface.inside[node(960, 0)]).toBe(1);
    expect(surface.y[node(960, 0)]).toBeCloseTo(200 - SEAM.innerSinkM);
    expect(surface.inside[node(0, 0)]).toBe(1);
    expect(surface.y[node(0, 0)]).toBeLessThan(0);
    expect(surface.inside[node(1040, 0)]).toBe(0);
    expect(surface.y[node(1040, 0)]).toBeLessThan(blendedHeight(grid, BAY, 1040, 0) - 20);
    expect(surface.y[node(3040, 0)]).toBeCloseTo(cone(3040, 0), 3);
    expect(surface.land[node(3040, 0)]).toBe(1);
    expect(surface.land[node(6400, 6400)]).toBe(0);
    expect(surface.y[node(6400, 6400)]).toBe(-SEAM.seabedSinkM);
  });
});

describe('backdrop tiles', () => {
  const grid = makeGrid(321, 257, 80, cone);
  const surface = prepareSurface(grid, BAY);

  it('lists tile nodes for a stride, also for the clipped last tile', () => {
    expect(tileAxis(0, 16, 321)).toEqual([0, 16, 32, 48, 64]);
    expect(tileAxis(5, 32, 331)).toEqual([320, 330]);
    expect(tileAxis(1, 1, 321)).toHaveLength(TILE_CELLS + 1);
  });

  it('keeps full detail near the bay and stays within the budget', () => {
    const generous = planTiles(grid, surface, BAY, 1e9);
    const centre = Math.floor(generous.tilesZ / 2) * generous.tilesX + 2;
    expect(generous.strides[centre]).toBe(1);
    for (const budget of [60000, 20000, 6000, 1500]) {
      const plan = planTiles(grid, surface, BAY, budget);
      expect(plan.triangles).toBeLessThanOrEqual(budget);
      expect(plan.triangles).toBeLessThanOrEqual(generous.triangles);
      const built = buildTiles(grid, surface, plan);
      const total = built.reduce((sum, tile) => sum + triangleCount(tile.indices), 0);
      expect(total).toBe(plan.triangles);
    }
  });

  it('degrades step by step when the budget shrinks, not all at once', () => {
    const coarse = (stride: number): number => {
      let cells = 0;
      const tilesX = Math.ceil((grid.cols - 1) / TILE_CELLS);
      const tilesZ = Math.ceil((grid.rows - 1) / TILE_CELLS);
      for (let t = 0; t < tilesX * tilesZ; t += 1) {
        cells += countTileCells(grid, surface, t % tilesX, Math.floor(t / tilesX), stride);
      }
      return cells * 2;
    };
    // One triangle short of stride 4 everywhere: most tiles keep it, the far ones go to 8.
    const all4 = coarse(4);
    const all8 = coarse(8);
    expect(planTiles(grid, surface, BAY, all4).triangles).toBe(all4);
    const short = planTiles(grid, surface, BAY, all4 - 1);
    expect(short.triangles).toBeLessThan(all4);
    expect(short.triangles).toBeGreaterThan(all4 * 0.85);
    expect(short.triangles).toBeGreaterThan(all8 * 2);
    // The tiles nearest the bay are refined first.
    const half = planTiles(grid, surface, BAY, Math.round((all4 + all8) / 2));
    expect(half.triangles).toBeGreaterThan(all8);
    const centre = Math.floor(half.tilesZ / 2) * half.tilesX + 2;
    expect(half.strides[centre]).toBe(4);
    expect(Math.max(...half.strides)).toBe(8);
    const built = buildTiles(grid, surface, half);
    expect(built.reduce((sum, tile) => sum + triangleCount(tile.indices), 0)).toBe(half.triangles);
  });

  it('skips open sea and cuts out the bay', () => {
    const plan = planTiles(grid, surface, BAY, 1e9);
    expect(buildTile(grid, surface, plan, 0, 0)).toBeNull();
    expect(countTileCells(grid, surface, 0, 0, 1)).toBe(0);
    for (const tile of buildTiles(grid, surface, plan)) {
      for (let t = 0; t < tile.indices.length; t += 3) {
        let inside = 0;
        for (let k = 0; k < 3; k += 1) {
          const v = tile.indices[t + k] * 3;
          if (distanceToBay(BAY, tile.positions[v], tile.positions[v + 2]) === 0) inside += 1;
        }
        const cx =
          (tile.positions[tile.indices[t] * 3] +
            tile.positions[tile.indices[t + 1] * 3] +
            tile.positions[tile.indices[t + 2] * 3]) /
          3;
        const cz =
          (tile.positions[tile.indices[t] * 3 + 2] +
            tile.positions[tile.indices[t + 1] * 3 + 2] +
            tile.positions[tile.indices[t + 2] * 3 + 2]) /
          3;
        const deepInside = Math.abs(cx) < BAY.halfX - 80 && Math.abs(cz) < BAY.halfZ - 80;
        expect(inside === 3 && deepInside).toBe(false);
      }
    }
  });

  it('winds every triangle to face up', () => {
    const plan = planTiles(grid, surface, BAY, 30000);
    for (const tile of buildTiles(grid, surface, plan)) {
      const p = tile.positions;
      for (let t = 0; t < tile.indices.length; t += 3) {
        const [a, b, c] = [tile.indices[t] * 3, tile.indices[t + 1] * 3, tile.indices[t + 2] * 3];
        const up = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
        expect(up).toBeGreaterThan(0);
      }
    }
  });

  it('samples the rendered tile triangles, coarse strides and stitched borders included', () => {
    const bumpy = makeGrid(129, 65, 80, (x, z) => 300 + 80 * Math.sin(x / 130) * Math.cos(z / 90));
    const open = prepareSurface(bumpy, null);
    const plan = { tilesX: 2, tilesZ: 1, strides: new Uint8Array([1, 4]), triangles: 0 };
    for (const [tx, stride] of [[0, 1], [1, 4]] as const) {
      const tile = buildTile(bumpy, open, plan, tx, 0);
      if (!tile) throw new Error('tile missing');
      const p = tile.positions;
      for (let t = 0; t < tile.indices.length; t += 3 * 7) {
        const [a, b, c] = [tile.indices[t] * 3, tile.indices[t + 1] * 3, tile.indices[t + 2] * 3];
        // Centroid of a rendered triangle: the sampler must give its height exactly.
        const x = (p[a] + p[b] + p[c]) / 3;
        const z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3;
        const y = (p[a + 1] + p[b + 1] + p[c + 1]) / 3;
        expect(renderedHeight(bumpy, open, plan, x, z)).toBeCloseTo(y, 3);
      }
      expect(stride).toBe(tile.stride);
    }
    // A last tile clipped by the raster edge ends in a shorter cell (nodes 128, 136, 140).
    const odd = makeGrid(141, 65, 80, (x, z) => 300 + 80 * Math.sin(x / 130) * Math.cos(z / 90));
    const oddOpen = prepareSurface(odd, null);
    const oddPlan = { tilesX: 3, tilesZ: 1, strides: new Uint8Array([8, 8, 8]), triangles: 0 };
    const last = buildTile(odd, oddOpen, oddPlan, 2, 0);
    if (!last) throw new Error('tile missing');
    for (let t = 0; t < last.indices.length; t += 3) {
      const [a, b, c] = [last.indices[t] * 3, last.indices[t + 1] * 3, last.indices[t + 2] * 3];
      const q = last.positions;
      expect(renderedHeight(odd, oddOpen, oddPlan, (q[a] + q[b] + q[c]) / 3,
        (q[a + 2] + q[b + 2] + q[c + 2]) / 3)).toBeCloseTo((q[a + 1] + q[b + 1] + q[c + 1]) / 3, 3);
    }
    // A coarse cell cuts through the bilinear raster: the sampler follows the cell.
    const x = bumpy.x0 + (TILE_CELLS + 2) * 80;
    const z = bumpy.z0 + 2 * 80;
    expect(Math.abs(renderedHeight(bumpy, open, plan, x, z) - sampleBackdrop(bumpy, x, z)))
      .toBeGreaterThan(0.5);
  });

  it('puts fine border nodes onto the edge of a coarser neighbour', () => {
    const bumpy = makeGrid(129, 65, 80, (x, z) => 300 + 80 * Math.sin(x / 130) * Math.cos(z / 90));
    const open = prepareSurface(bumpy, null);
    const plan = { tilesX: 2, tilesZ: 1, strides: new Uint8Array([1, 4]), triangles: 0 };
    const fine = buildTile(bumpy, open, plan, 0, 0);
    const coarse = buildTile(bumpy, open, plan, 1, 0);
    expect(fine).not.toBeNull();
    expect(coarse).not.toBeNull();
    if (!fine || !coarse) return;
    const borderX = bumpy.x0 + TILE_CELLS * 80;
    const coarseEdge = new Map<number, number>();
    for (let v = 0; v < coarse.positions.length; v += 3) {
      if (coarse.positions[v] === borderX) {
        coarseEdge.set(coarse.positions[v + 2], coarse.positions[v + 1]);
      }
    }
    expect(coarseEdge.size).toBe(TILE_CELLS / 4 + 1);
    let checked = 0;
    for (let v = 0; v < fine.positions.length; v += 3) {
      if (fine.positions[v] !== borderX) continue;
      const z = fine.positions[v + 2];
      const z0 = bumpy.z0 + Math.floor((z - bumpy.z0) / 320) * 320;
      const lower = coarseEdge.get(z0);
      const upper = coarseEdge.get(Math.min(z0 + 320, -bumpy.z0));
      if (lower === undefined || upper === undefined) throw new Error('coarse edge node missing');
      const t = (z - z0) / 320;
      expect(fine.positions[v + 1]).toBeCloseTo(lower * (1 - t) + upper * t, 3);
      checked += 1;
    }
    expect(checked).toBe(TILE_CELLS + 1);
  });
});

describe('backdrop apron', () => {
  const grid = makeGrid(161, 161, 80, cone);
  const bay: Bay = {
    halfX: 1000,
    halfZ: 1200,
    heightAt: (x, z) => 180 + 0.05 * Math.min(Math.max(x, -1000), 1000) + 0.01 * z,
  };
  const edgeX = terrainEdge(251, 8, 2000, 1);
  const edgeZ = terrainEdge(301, 8, 2400, 1);
  const apron = buildApron(grid, bay, edgeX, edgeZ);

  it('lists the terrain vertices along an edge for a stride', () => {
    expect(terrainEdge(6, 10, 50, 1)).toEqual([-25, -15, -5, 5, 15, 25]);
    expect(terrainEdge(6, 10, 50, 2)).toEqual([-25, -5, 15, 25]);
  });

  it('starts exactly on the terrain edge vertices', () => {
    const p = apron.positions;
    for (let i = 0; i < edgeX.length - 1; i += 1) {
      expect(p[i * 3]).toBe(edgeX[i]);
      expect(p[i * 3 + 2]).toBe(-1200);
      expect(p[i * 3 + 1]).toBeCloseTo(bay.heightAt(edgeX[i], -1200), 4);
    }
  });

  it('reaches out to the last ring and ends below the backdrop there', () => {
    const p = apron.positions;
    const reach = APRON_RINGS[APRON_RINGS.length - 1].distanceM;
    let farthest = 0;
    for (let v = 0; v < p.length; v += 3) {
      const distance = distanceToBay(bay, p[v], p[v + 2]);
      farthest = Math.max(farthest, distance);
      if (distance > reach - 1) {
        expect(p[v + 1]).toBeLessThan(blendedHeight(grid, bay, p[v], p[v + 2]) - 5);
      }
    }
    expect(farthest).toBeCloseTo(reach, 3);
  });

  it('is closed, faces up and has no degenerate triangles', () => {
    const p = apron.positions;
    const edges = new Map<string, number>();
    for (let t = 0; t < apron.indices.length; t += 3) {
      const tri = [apron.indices[t], apron.indices[t + 1], apron.indices[t + 2]];
      const [a, b, c] = tri.map((i) => i * 3);
      const up = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
      expect(up).toBeGreaterThan(0);
      for (let k = 0; k < 3; k += 1) {
        const i = tri[k];
        const j = tri[(k + 1) % 3];
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    const counts = [...edges.values()];
    expect(Math.max(...counts)).toBe(2);
    const open = counts.filter((count) => count === 1).length;
    const innerRing = 2 * (edgeX.length - 1 + edgeZ.length - 1);
    expect(open).toBeGreaterThan(innerRing);
    expect(open).toBeLessThan(innerRing * 1.4);
    expect(triangleCount(apron.indices)).toBeLessThan(6000);
  });
});

describe('backdrop relief', () => {
  it('encodes normals, cover and valley shade', () => {
    const slope = makeGrid(9, 9, 80, (x) => 500 + x);
    const [nx, ny, nz] = nodeNormal(slope, 4, 4);
    expect(nx).toBeCloseTo(-Math.SQRT1_2);
    expect(ny).toBeCloseTo(Math.SQRT1_2);
    expect(nz).toBeCloseTo(0);
    const pixels = buildReliefPixels(slope, (x) => (x > 0 ? 1 : 0), 0);
    const centre = (4 * 9 + 4) * 4;
    expect(pixels[centre]).toBe(Math.round(-Math.SQRT1_2 * 127.5 + 127.5));
    expect(pixels[centre + 2]).toBe(128);
    expect(pixels[centre + 1]).toBe(0);
    expect(pixels[centre + 4 + 1]).toBe(64);
    expect(pixels[centre + 16 + 1]).toBe(255);
    expect(pixels[centre + 3]).toBe(255);

    const valley = makeGrid(21, 21, 80, (x) => Math.min(Math.abs(x), 400));
    const shaded = buildReliefPixels(valley);
    const floor = (10 * 21 + 10) * 4;
    const plateau = (10 * 21 + 18) * 4;
    expect(shaded[floor + 3]).toBeLessThan(120);
    expect(shaded[plateau + 3]).toBe(255);
  });

  it('blurs the cover so ridges and gullies do not comb the mist into streaks', () => {
    // A comb of cover: every other sample column full, the rest empty.
    const comb = new Float32Array(12 * 6).map((_, i) => (i % 2 === 0 ? 1 : 0));
    const smooth = blurField(comb, 12, 6, COVER_BLUR);
    const mean = (a: Float32Array): number => a.reduce((sum, v) => sum + v, 0) / a.length;
    expect(mean(smooth)).toBeCloseTo(mean(comb), 1);
    for (let i = 2; i < 10; i += 1) expect(Math.abs(smooth[3 * 12 + i] - 0.5)).toBeLessThan(0.15);
    expect(blurField(comb, 12, 6, 0)).toEqual(comb);
    // Applied in the bake: the comb on a grid comes out flat away from the border.
    const flat = makeGrid(41, 41, 25, () => 900);
    const baked = buildReliefPixels(flat, (x) => (Math.round(x / 100) % 2 === 0 ? 1 : 0));
    const row = 20 * 41;
    const greens = [16, 18, 20, 22, 24].map((c) => baked[(row + c) * 4 + 1]);
    expect(Math.max(...greens) - Math.min(...greens)).toBeLessThan(60);
  });
});

describe('backdrop haze', () => {
  it('follows the stock fog up to the knee and never turns opaque', () => {
    expect(saturateFog(0, 0)).toBe(0);
    expect(saturateFog(0.3, 0)).toBe(0.3);
    expect(saturateFog(HAZE.knee, 0)).toBe(HAZE.knee);
    expect(saturateFog(1, 0)).toBeLessThan(HAZE.cap);
    expect(saturateFog(1, 0)).toBeGreaterThan(0.7);
    expect(saturateFog(1, 1e7)).toBeCloseTo(HAZE.max, 5);
    let previous = 0;
    for (let depth = 0; depth <= 60000; depth += 500) {
      const amount = saturateFog(stockLinearFog(depth, 1080, 9000), depth - 9000);
      expect(amount).toBeGreaterThanOrEqual(previous);
      expect(amount).toBeLessThan(HAZE.max);
      previous = amount;
    }
    expect(stockLinearFog(1080, 1080, 9000)).toBe(0);
    expect(stockLinearFog(9000, 1080, 9000)).toBe(1);
  });

  it('replaces only the stock fog chunk', () => {
    expect(isStockFog(ShaderChunk.fog_fragment)).toBe(true);
    expect(farFogFragment(ShaderChunk.fog_fragment)).toContain('bdBeyond');
    expect(farFogFragment('// custom aerial perspective')).toBe('#include <fog_fragment>');
  });

  it('writes sRGB colours as linear GLSL literals', () => {
    expect(glslColour([0, 1, 0.5])).toBe('vec3(0.0000, 1.0000, 0.2140)');
  });
});

describe('backdrop clouds', () => {
  const wide = (x: number, z: number): number => Math.max(1500 - Math.hypot(x, z) * 0.1, 0);
  const grid = makeGrid(321, 321, 80, wide);
  const params: CloudParams = {
    baseM: 900,
    topM: 1380,
    cover: 0.4,
    wind: { x: -0.64, z: 0.77 },
    seed: 7,
  };

  it('limits the cloud bank to its height band', () => {
    expect(cloudBand(300, params)).toBe(0);
    expect(cloudBand(1100, params)).toBe(1);
    expect(cloudBand(1700, params)).toBe(0);
    const cover = cloudCover(grid, 2000, -1500, params);
    expect(cover).toBeGreaterThanOrEqual(0);
    expect(cover).toBeLessThanOrEqual(1);
    expect(cloudCover(grid, 2000, -1500, params)).toBe(cover);
  });

  it('tears the bank open over crests and fills hollows and north slopes', () => {
    // An east-west ridge 1200 m high at z = 0 with a valley north of it at z = -2000.
    const ridge = (_x: number, z: number): number =>
      900 + 300 * Math.exp(-((z / 500) ** 2)) - 250 * Math.exp(-(((z + 2000) / 500) ** 2));
    const g = makeGrid(161, 161, 50, ridge);
    expect(orographicCover(g, 0, 0)).toBeLessThan(-OROGRAPHY.crestThin * 0.8);
    expect(orographicCover(g, 0, -2000)).toBeGreaterThan(OROGRAPHY.hollowFill * 0.5);
    // The north face of the ridge (ground rising to the south) beats its south face.
    expect(orographicCover(g, 0, -600)).toBeGreaterThan(orographicCover(g, 0, 600));
    const flat = makeGrid(41, 41, 50, () => 1000);
    expect(orographicCover(flat, 0, 0)).toBe(0);
  });

  it('hangs a spill belt on lee slopes inside the band only', () => {
    // A slope that falls to the south (z grows): 1600 m at z = -2000, 400 m at z = 2000.
    const lee = makeGrid(161, 161, 50, (_x, z) => 1000 - z * 0.3);
    expect(leeCover(lee, 0, -400, 800)).toBeGreaterThan(OROGRAPHY.leeFill * 0.8);
    // Below the base and above the top of the belt it is gone.
    expect(leeCover(lee, 0, 1500, 800)).toBe(0);
    expect(leeCover(lee, 0, -2100, 800)).toBe(0);
    // The same slope facing north carries no spill belt.
    const windward = makeGrid(161, 161, 50, (_x, z) => 1000 + z * 0.3);
    expect(leeCover(windward, 0, 400, 800)).toBe(0);
  });

  it('places puffs deterministically, on the slopes and clear of the bay', () => {
    const puffs = placePuffs(grid, BAY, params, createRng('test:puffs'), 5000);
    const again = placePuffs(grid, BAY, params, createRng('test:puffs'), 5000);
    expect(again).toEqual(puffs);
    const count = puffs.length / PUFF_STRIDE;
    expect(count).toBeGreaterThan(10);
    for (let o = 0; o < puffs.length; o += PUFF_STRIDE) {
      const ground = wide(puffs[o + PUFF.x], puffs[o + PUFF.z]);
      expect(ground).toBeGreaterThan(params.baseM - 260);
      expect(ground).toBeLessThan(params.topM + 220);
      expect(puffs[o + PUFF.y]).toBeGreaterThan(params.baseM);
      // Never sunk into the slope it stands on.
      expect(puffs[o + PUFF.y]).toBeGreaterThan(ground + puffs[o + PUFF.height] * 0.2);
      expect(puffs[o + PUFF.y]).toBeLessThanOrEqual(params.topM + 120);
      // No puff is squeezed under the top of the bank: only a lens of it would show.
      expect((params.topM - ground) / 0.55).toBeGreaterThanOrEqual(PUFF_ROOM_M.none);
      expect(distanceToBay(BAY, puffs[o + PUFF.x], puffs[o + PUFF.z])).toBeGreaterThanOrEqual(
        BAY_CLEARANCE_M,
      );
      expect(Math.floor(puffs[o + PUFF.variant])).toBeLessThan(PUFF_VARIANTS);
      expect(puffs[o + PUFF.alpha]).toBeGreaterThan(0);
      expect(puffs[o + PUFF.alpha]).toBeLessThanOrEqual(1);
    }
    const capped = placePuffs(grid, BAY, params, createRng('test:puffs'), 7);
    expect(capped.length).toBe(7 * PUFF_STRIDE);
    expect(placePuffs(grid, BAY, { ...params, cover: 0 }, createRng('a'), 5000).length).toBe(0);
  });

  it('sorts puffs from far to near', () => {
    const puffs = new Float32Array(3 * PUFF_STRIDE);
    puffs.set([100, 0, 0], 0);
    puffs.set([5000, 0, 0], PUFF_STRIDE);
    puffs.set([0, 0, -900], 2 * PUFF_STRIDE);
    expect([...sortPuffsBackToFront(puffs, 0, 0)]).toEqual([1, 2, 0]);
  });

  it('generates a puff atlas with soft, closed sprites', () => {
    expect(ATLAS_GRID * ATLAS_GRID).toBe(PUFF_VARIANTS);
    const size = 64;
    const atlas = generatePuffAtlas(size, 'test');
    expect(atlas).toEqual(generatePuffAtlas(size, 'test'));
    expect(atlas).not.toEqual(generatePuffAtlas(size, 'other'));
    const tile = size / ATLAS_GRID;
    for (let variant = 0; variant < PUFF_VARIANTS; variant += 1) {
      const ox = (variant % ATLAS_GRID) * tile;
      const oy = Math.floor(variant / ATLAS_GRID) * tile;
      let opaque = 0;
      for (let j = 0; j < tile; j += 1) {
        for (let i = 0; i < tile; i += 1) {
          const alpha = atlas[((oy + j) * size + ox + i) * 4 + 3];
          const onEdge = i === 0 || j === 0 || i === tile - 1 || j === tile - 1;
          if (onEdge) expect(alpha).toBeLessThan(40);
          if (alpha > 200) opaque += 1;
        }
      }
      expect(opaque).toBeGreaterThan(tile * tile * 0.08);
      expect(opaque).toBeLessThan(tile * tile * 0.75);
    }
    expect(() => generatePuffAtlas(65, 'test')).toThrow();
  });
});

describe('backdrop houses', () => {
  const grid = makeGrid(161, 161, 80, (x, z) => Math.max(600 - Math.hypot(x, z) * 0.1, 0));
  const bay: Bay = { halfX: 1000, halfZ: 1200, heightAt: (x, z) => 600 - Math.hypot(x, z) * 0.1 };

  it('only builds on flat, low ground in the ring around the bay', () => {
    expect(houseChance(0, 100, 1)).toBe(0);
    expect(houseChance(200, 100, 1)).toBeGreaterThan(0.3);
    expect(houseChance(200, 100, 0.8)).toBe(0);
    expect(houseChance(200, 900, 1)).toBe(0);
    expect(houseChance(200, 1, 1)).toBe(0);
    expect(houseChance(HOUSE_RING_M.end, 100, 1)).toBe(0);
  });

  it('places houses deterministically and thins them to the limit', () => {
    const houses = placeHouses(grid, bay, createRng('test:houses'), 1e6);
    expect(placeHouses(grid, bay, createRng('test:houses'), 1e6)).toEqual(houses);
    const count = houses.length / HOUSE_STRIDE;
    expect(count).toBeGreaterThan(1000);
    for (let o = 0; o < houses.length; o += HOUSE_STRIDE) {
      const distance = distanceToBay(bay, houses[o + HOUSE.x], houses[o + HOUSE.z]);
      expect(distance).toBeGreaterThan(0);
      expect(distance).toBeLessThan(HOUSE_RING_M.end);
      expect(houses[o + HOUSE.y]).toBeCloseTo(
        blendedHeight(grid, bay, houses[o + HOUSE.x], houses[o + HOUSE.z]),
        3,
      );
      expect(houses[o + HOUSE.height]).toBeGreaterThan(3);
    }
    const capped = placeHouses(grid, bay, createRng('test:houses'), 300);
    expect(capped.length).toBe(300 * HOUSE_STRIDE);
    const groups = splitHousesByQuadrant(capped);
    expect(groups).toHaveLength(4);
    expect(groups.reduce((sum, group) => sum + group.length, 0)).toBe(capped.length);
    expect(groups[0][HOUSE.x]).toBeLessThan(0);
    expect(groups[0][HOUSE.z]).toBeLessThan(0);
  });

  it('builds a closed house shell with outward faces', () => {
    const geometry = createHouseGeometry();
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    expect(position.count).toBe(HOUSE_TRIANGLES * 3);
    const roofCorners = new Set<string>();
    for (let i = 0; i < position.count; i += 1) {
      if (geometry.getAttribute('aPart').getX(i) && position.getY(i) === 1) {
        roofCorners.add([position.getX(i), position.getZ(i)].join(','));
      }
      const outward =
        position.getX(i) * normal.getX(i) +
        (position.getY(i) - 0.5) * normal.getY(i) +
        position.getZ(i) * normal.getZ(i);
      expect(outward).toBeGreaterThan(0);
    }
    expect(roofCorners).toEqual(new Set(['-0.5,-0.5', '-0.5,0.5', '0.5,-0.5', '0.5,0.5']));
    geometry.dispose();
  });
});

const hasBackdrop = existsSync(join(REAL_WORLD_DIR, 'backdrop.json'));

describe.skipIf(!hasBackdrop)('baked backdrop', () => {
  it('covers Madeira up to Pico Ruivo and fits every budget', async () => {
    const loaded = await loadBackdrop('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    if (!loaded) throw new Error('backdrop missing');
    const { grid } = loaded;
    let highest = 0;
    let land = 0;
    for (const h of grid.heights) {
      highest = Math.max(highest, h);
      if (h > 0) land += 1;
    }
    expect(highest).toBeGreaterThan(1800);
    expect(highest).toBeLessThan(1870);
    const landKm2 = (land * grid.cellM * grid.cellM) / 1e6;
    expect(landKm2).toBeGreaterThan(700);
    expect(landKm2).toBeLessThan(820);
    expect(grid.x0).toBeLessThan(-35000);
    expect(grid.x0 + (grid.cols - 1) * grid.cellM).toBeGreaterThan(43000);

    const bay: Bay = { halfX: 2343, halfZ: 2985, heightAt: () => 100 };
    const surface = prepareSurface(grid, bay);
    for (const tier of ['low', 'medium', 'high'] as const) {
      const budget = CONFIG.quality[tier].layerTriangles.backdrop;
      const plan = planTiles(grid, surface, bay, budget);
      expect(plan.triangles).toBeLessThanOrEqual(budget);
      expect(plan.triangles).toBeGreaterThan(budget * 0.2);
    }
  });
});
