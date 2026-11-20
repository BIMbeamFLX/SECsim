import { describe, expect, it } from 'vitest';
import {
  decodeTown,
  loadBackdrop,
  validateBackdropMeta,
  type BackdropGrid,
  type BackdropMeta,
  type TownGrid,
} from '../src/world/layers/backdrop/format';
import {
  createHouseGeometry,
  HOUSE,
  HOUSE_ROOFS,
  HOUSE_STRIDE,
  HOUSE_TRIANGLES,
  HOUSE_WALLS,
  placeTownHouses,
  TINT_BASE,
  TOWN_REACH_M,
} from '../src/world/layers/backdrop/houses';
import {
  createBackdropUniforms,
  createReliefTexture,
  createTownTexture,
} from '../src/world/layers/backdrop/material';
import { blendedHeight, distanceToBay, type Bay } from '../src/world/layers/backdrop/surface';

const META = {
  version: 1,
  origin: { lon: -16.915, lat: 32.657 },
  grid: { cols: 3, rows: 2, cell_m: 80, x0_m: -80, z0_m: -80 },
  height: { file: 'backdrop.u16', scale_m: 0.1, offset_m: -100 },
  sea_level_m: 0,
  town: { file: 'backdrop-town.u8', cols: 4, rows: 2, cell_m: 32, x0_m: -64, z0_m: -32 },
};

function makeGrid(cols: number, rows: number, cellM: number, height: number): BackdropGrid {
  return {
    cols,
    rows,
    cellM,
    x0: -((cols - 1) * cellM) / 2,
    z0: -((rows - 1) * cellM) / 2,
    heights: new Float32Array(cols * rows).fill(height),
    seaLevel: 0,
  };
}

/** Settlement raster centred on the origin; count(col, row) gives the buildings per cell. */
function makeTown(
  size: number,
  cellM: number,
  count: (col: number, row: number) => number,
): TownGrid {
  const counts = new Uint8Array(size * size);
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) counts[row * size + col] = count(col, row);
  }
  const corner = (-size * cellM) / 2;
  return { cols: size, rows: size, cellM, x0: corner, z0: corner, counts };
}

describe('settlement raster format', () => {
  it('reads the optional town entry and rejects a broken one', () => {
    const meta = validateBackdropMeta(META);
    expect(meta.town?.cols).toBe(4);
    const { town: _town, ...plain } = META;
    expect(validateBackdropMeta(plain).town).toBeUndefined();
    expect(() => validateBackdropMeta({ ...META, town: { ...META.town, cols: 0 } })).toThrow();
    expect(() => validateBackdropMeta({ ...META, town: { ...META.town, file: 3 } })).toThrow();
  });

  it('wraps the bytes and refuses a wrong size', () => {
    const meta = validateBackdropMeta(META);
    const town = decodeTown(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]).buffer, meta);
    expect(town?.counts[5]).toBe(5);
    expect(town?.cellM).toBe(32);
    expect(town?.x0).toBe(-64);
    expect(decodeTown(new Uint8Array(7).buffer, meta)).toBeNull();
    const { town: _town, ...plain } = META;
    expect(decodeTown(new Uint8Array(8).buffer, plain as BackdropMeta)).toBeNull();
  });

  it('loads the raster with the backdrop and survives its absence', async () => {
    const heights = new Uint16Array(6).fill(1500);
    const files: Record<string, BodyInit> = {
      'w/backdrop.json': JSON.stringify(META),
      'w/backdrop.u16': heights.buffer,
      'w/backdrop-town.u8': new Uint8Array(8).fill(2).buffer,
    };
    const fetcher = async (url: string): Promise<Response> =>
      url in files ? new Response(files[url]) : new Response('', { status: 404 });
    const loaded = await loadBackdrop('w/', fetcher);
    expect(loaded?.town?.counts).toHaveLength(8);
    expect(loaded?.town?.counts[3]).toBe(2);
    delete files['w/backdrop-town.u8'];
    const without = await loadBackdrop('w/', fetcher);
    expect(without?.grid.cols).toBe(3);
    expect(without?.town).toBeNull();
  });
});

describe('houses of the settlement raster', () => {
  const grid = makeGrid(201, 201, 80, 120);
  const bay: Bay = { halfX: 1000, halfZ: 1200, heightAt: () => 120 };
  const town = makeTown(300, 32, (col, row) =>
    (col * 7 + row * 13) % 5 === 0 ? 1 + (col % 4) : 0,
  );

  it('stands where buildings are, nearest to the bay first', () => {
    const placed = placeTownHouses(town, grid, bay, 77, 1e6);
    expect(placeTownHouses(town, grid, bay, 77, 1e6)).toEqual(placed);
    const count = placed.houses.length / HOUSE_STRIDE;
    expect(count).toBeGreaterThan(2000);
    expect(placed.reachM).toBeGreaterThan(TOWN_REACH_M - 100);
    expect(placed.reachM).toBeLessThanOrEqual(TOWN_REACH_M);
    for (let o = 0; o < placed.houses.length; o += HOUSE_STRIDE) {
      const x = placed.houses[o + HOUSE.x];
      const z = placed.houses[o + HOUSE.z];
      expect(distanceToBay(bay, x, z)).toBeGreaterThan(0);
      const col = Math.floor((x - town.x0) / town.cellM);
      const row = Math.floor((z - town.z0) / town.cellM);
      expect(town.counts[row * town.cols + col]).toBeGreaterThan(0);
      expect(placed.houses[o + HOUSE.y]).toBeCloseTo(blendedHeight(grid, bay, x, z), 3);
      const tint = placed.houses[o + HOUSE.tint];
      expect(tint % TINT_BASE).toBeLessThan(HOUSE_WALLS.length);
      expect(Math.floor(tint / TINT_BASE)).toBeLessThan(HOUSE_ROOFS.length);
    }
    const capped = placeTownHouses(town, grid, bay, 77, 400);
    expect(capped.houses.length).toBe(400 * HOUSE_STRIDE);
    expect(capped.reachM).toBeLessThan(placed.reachM);
    expect(capped.reachM).toBeGreaterThan(0);
  });

  it('builds nothing from an empty raster or on the sea', () => {
    const empty = makeTown(300, 32, () => 0);
    expect(placeTownHouses(empty, grid, bay, 1, 100).houses).toHaveLength(0);
    const sea = makeGrid(201, 201, 80, 0);
    const wet: Bay = { ...bay, heightAt: () => 0 };
    expect(placeTownHouses(town, sea, wet, 1, 100).houses).toHaveLength(0);
  });

  it('marks roof and wall vertices of the house', () => {
    const geometry = createHouseGeometry();
    const part = geometry.getAttribute('aPart');
    const position = geometry.getAttribute('position');
    expect(part.count).toBe(HOUSE_TRIANGLES * 3);
    let roof = 0;
    for (let i = 0; i < part.count; i += 1) {
      if (part.getX(i) > 0.5) {
        roof += 1;
        expect(position.getY(i)).toBeGreaterThan(0.9);
      }
    }
    expect(roof).toBe(6 * 3);
    geometry.dispose();
  });

  it('hands the raster to the material', () => {
    const relief = createReliefTexture(new Uint8Array(grid.cols * grid.rows * 4), grid);
    const map = createTownTexture(town);
    const uniforms = createBackdropUniforms(relief, grid, map, town);
    expect(uniforms.uBdTownMap.value.image.width).toBe(300);
    expect(uniforms.uBdTown.value.x).toBe(town.x0);
    expect(uniforms.uBdTown.value.z).toBeCloseTo(1 / (300 * 32), 9);
    const none = createTownTexture(null);
    expect(createBackdropUniforms(relief, grid, none).uBdTown.value.z).toBe(0);
    relief.dispose();
    map.dispose();
    none.dispose();
  });
});
