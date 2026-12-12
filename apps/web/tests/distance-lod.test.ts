/**
 * Distance level of detail: sizes on screen, the terrain error bound in pixels, the far
 * billboards of the vegetation, the simplified level of characters and what the terrain may
 * cost far away on the baked world.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  Box3,
  BoxGeometry,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  SphereGeometry,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG, type Quality } from '../src/config';
import { addDistanceCull, cullLod, isSimpleShown } from '../src/render/distanceCull';
import {
  REFERENCE_VIEW,
  VIEW_SCALE_RANGE,
  currentDrawingHeightPx,
  distanceForPx,
  drawingHeightPx,
  projectedPx,
  setDrawingHeightPx,
  steadyViewScale,
  viewScale,
} from '../src/render/screenLod';
import {
  simplifierReady,
  simplifyGeometry,
  simplifyToError,
  triangleCount,
} from '../src/render/simplify';
import { ChunkGroup } from '../src/world/chunks';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import {
  BAY_TILE_CELLS,
  LOD_ERROR_PX,
  LOD_TARGET_ERRORS_M,
  lodMaxDistances,
  lodTolerancePx,
  lodTriangles,
  solveLodScale,
  type LodTile,
} from '../src/world/layers/terrain/lod';
import {
  FACING_HYSTERESIS,
  createImpostorGeometry,
  isFacingShown,
} from '../src/world/layers/vegetation/impostor';
import { VEGETATION_SETTINGS } from '../src/world/layers/vegetation/settings';
import { AVATAR } from '../src/player/avatar/settings';
import { loadWorld } from '../src/world/load';
import {
  adaptiveTileLevels,
  buildTerrainTileArrays,
  buildTileFromSurface,
  terrainTileError,
  terrainTileRects,
  tileCornerVertices,
  tileSurfaceError,
  type TileRect,
} from '../src/world/mesh/terrain';
import { dirFetch, makeGrid, REAL_WORLD_DIR } from './helpers';

describe('sizes on screen', () => {
  const { heightPx, fovDeg } = REFERENCE_VIEW;

  it('is 1 in the reference view and follows the viewport and the lens', () => {
    expect(viewScale(heightPx, fovDeg)).toBeCloseTo(1, 9);
    expect(viewScale(heightPx * 1.2, fovDeg)).toBeCloseTo(1.2, 9);
    expect(viewScale(heightPx / 1.5, fovDeg)).toBeCloseTo(1 / 1.5, 9);
    // A wide lens (riding) makes everything smaller, a long one larger.
    expect(viewScale(heightPx, 70)).toBeLessThan(0.7);
    expect(viewScale(heightPx, 25)).toBeGreaterThan(2);
    expect(viewScale(10, fovDeg)).toBe(VIEW_SCALE_RANGE.min);
    expect(viewScale(heightPx, 2)).toBe(VIEW_SCALE_RANGE.max);
  });

  it('turns pixels into distances and back', () => {
    const distance = distanceForPx(1.75, 90, 1299, 50);
    expect(distance).toBeGreaterThan(25);
    expect(distance).toBeLessThan(29);
    expect(projectedPx(1.75, distance, 1299, 50)).toBeCloseTo(90, 6);
    // Twice as far, half as tall; twice the viewport, twice as tall.
    expect(projectedPx(1.75, distance * 2, 1299, 50)).toBeCloseTo(45, 6);
    expect(projectedPx(1.75, distance, 2598, 50)).toBeCloseTo(180, 6);
  });

  it('holds a view scale inside the band, so an easing lens does not switch levels', () => {
    expect(steadyViewScale(0, 1.2)).toBe(1.2);
    expect(steadyViewScale(1, 1.05)).toBe(1);
    expect(steadyViewScale(1, 0.95)).toBe(1);
    expect(steadyViewScale(1, 1.2)).toBe(1.2);
    expect(steadyViewScale(1, 0.7)).toBe(0.7);
  });

  it('reads the drawing buffer and falls back to the reference height', () => {
    expect(drawingHeightPx({ domElement: { height: 1299 } })).toBe(1299);
    expect(drawingHeightPx({ domElement: { height: 1299 } }, .5)).toBe(650);
    expect(drawingHeightPx({})).toBe(heightPx);
    expect(drawingHeightPx({ domElement: { height: 0 } })).toBe(heightPx);
    const before = currentDrawingHeightPx();
    setDrawingHeightPx(777);
    expect(currentDrawingHeightPx()).toBe(777);
    setDrawingHeightPx(0);
    expect(currentDrawingHeightPx()).toBe(777);
    setDrawingHeightPx(before);
  });
});

describe('terrain error bound in pixels', () => {
  it('allows less error on the better tiers', () => {
    expect(LOD_ERROR_PX.low).toBeGreaterThan(LOD_ERROR_PX.medium);
    expect(LOD_ERROR_PX.medium).toBeGreaterThan(LOD_ERROR_PX.high);
  });

  it('is that many pixels at the switch distance in the reference view', () => {
    const tolerance = lodTolerancePx(3);
    // A level with 2 m of error gives way where 2 m are 3 px tall.
    const [switchM] = lodMaxDistances([0, 2], tolerance);
    expect(
      projectedPx(2, switchM, REFERENCE_VIEW.heightPx, REFERENCE_VIEW.fovDeg),
    ).toBeCloseTo(3, 6);
  });

  it('solves the scale up to what the view asks for, not beyond', () => {
    const tiles: LodTile[] = [50, 150, 250, 600, 900].map((distance) => ({
      distance,
      maxDistances: [100, 400, Infinity],
      triangles: [1600, 400, 100],
      active: -1,
    }));
    // Within budget: the view scale itself, smaller or larger than 1.
    expect(solveLodScale(tiles, 1e6, 0.1, undefined, undefined, 0.8)).toBe(0.8);
    expect(solveLodScale(tiles, 1e6, 0.1, undefined, undefined, 1.3)).toBe(1.3);
    // Over budget: the largest scale below it that fits.
    const scale = solveLodScale(tiles, 1200, 0.1, undefined, undefined, 1.3);
    expect(scale).toBeLessThan(1.3);
    expect(lodTriangles(tiles, scale)).toBeLessThanOrEqual(1200);
    expect(solveLodScale(tiles, 10, 0.2, undefined, undefined, 0.15)).toBe(0.15);
  });
});

describe('simplified levels of a terrain tile', () => {
  const RECT: TileRect = { col0: 0, row0: 0, cols: 32, rows: 32 };
  /** Even ground with a quay edge 6 m high across the tile, 8 m cells. */
  const quay = makeGrid(33, 33, 8, 8, (_x, _z, col) => (col < 13 ? 0 : 6));
  /** A slope with a gentle roll: no level is free of error. */
  const hill = makeGrid(33, 33, 8, 8, (x, z) => 0.2 * x + 6 * Math.sin(x / 40) * Math.cos(z / 55));

  it('measures any triangulation as the stride levels are measured', () => {
    for (const stride of [2, 4, 8]) {
      const arrays = buildTerrainTileArrays(hill, RECT, stride, 0);
      const measured = tileSurfaceError(hill, RECT, arrays.positions, arrays.indices);
      expect(measured).toBeCloseTo(terrainTileError(hill, RECT, stride), 3);
    }
    const full = buildTerrainTileArrays(hill, RECT, 1, 0);
    expect(tileSurfaceError(hill, RECT, full.positions, full.indices)).toBeCloseTo(0, 4);
    // A triangulation with a hole has no error to state.
    const holed = full.indices.subarray(0, full.indices.length - 3);
    expect(tileSurfaceError(hill, RECT, full.positions, holed)).toBe(Infinity);
  });

  it('keeps the quay edge and drops the even ground around it', async () => {
    await simplifierReady();
    const base = buildTerrainTileArrays(quay, RECT, 1, 0);
    const levels = adaptiveTileLevels(quay, RECT, base, 1, LOD_TARGET_ERRORS_M, simplifyToError);
    expect(levels[0].surface.length / 3).toBe(32 * 32 * 2);
    expect(levels[0].errorM).toBe(0);
    // The first simplified level is exact here and a small fraction of the grid, where the
    // next stride is off by half the quay and still a quarter of the grid.
    const first = levels[1];
    expect(first.errorM).toBeLessThan(0.05);
    expect(first.surface.length / 3).toBeLessThan(32 * 32 * 2 * 0.1);
    expect(terrainTileError(quay, RECT, 2)).toBeGreaterThan(2.9);
    for (let i = 1; i < levels.length; i += 1) {
      expect(levels[i].errorM).toBeGreaterThanOrEqual(levels[i - 1].errorM);
      expect(levels[i].surface.length).toBeLessThan(levels[i - 1].surface.length);
    }
  });

  it('states the measured error of every level, never the target', async () => {
    await simplifierReady();
    const base = buildTerrainTileArrays(hill, RECT, 1, 0);
    const levels = adaptiveTileLevels(hill, RECT, base, 1, LOD_TARGET_ERRORS_M, simplifyToError);
    expect(levels.length).toBeGreaterThan(2);
    for (const level of levels.slice(1)) {
      const measured = tileSurfaceError(hill, RECT, base.positions, level.surface);
      expect(level.errorM).toBeGreaterThanOrEqual(measured - 1e-9);
      // The simplifier holds its targets within a small factor on a height field.
      expect(measured).toBeLessThan(LOD_TARGET_ERRORS_M[LOD_TARGET_ERRORS_M.length - 1] * 2);
    }
  });

  it('keeps the corners and hangs the skirt from every open edge', async () => {
    await simplifierReady();
    const base = buildTerrainTileArrays(hill, RECT, 1, 0);
    const levels = adaptiveTileLevels(hill, RECT, base, 1, LOD_TARGET_ERRORS_M, simplifyToError);
    const last = levels[levels.length - 1];
    const used = new Set(last.surface);
    for (const corner of tileCornerVertices(RECT, 1)) expect(used.has(corner)).toBe(true);
    const plain = buildTileFromSurface(base, last.surface, 0);
    expect(plain.positions.length / 3).toBe(used.size);
    expect(plain.indices.length).toBe(last.surface.length);
    const skirted = buildTileFromSurface(base, last.surface, 5);
    const rimEdges = (skirted.indices.length - skirted.surfaceIndexCount) / 6;
    expect(rimEdges).toBeGreaterThanOrEqual(4);
    // The rim is one closed loop: as many vertices below as edges.
    expect(skirted.positions.length / 3 - used.size).toBe(rimEdges);
    // The surface is untouched, the skirt hangs 5 m below it and stays inside the tile.
    expect(skirted.minY).toBeCloseTo(plain.minY, 6);
    let lowest = Infinity;
    for (let i = 0; i < skirted.positions.length; i += 3) {
      lowest = Math.min(lowest, skirted.positions[i + 1]);
      expect(Math.abs(skirted.positions[i])).toBeLessThanOrEqual(hill.sizeX / 2 + 1e-3);
      expect(Math.abs(skirted.positions[i + 2])).toBeLessThanOrEqual(hill.sizeZ / 2 + 1e-3);
    }
    expect(lowest).toBeCloseTo(plain.minY - 5, 3);
  });

  it('turns an even tile into two triangles', async () => {
    await simplifierReady();
    const flat = makeGrid(33, 33, 8, 8, () => 3);
    const base = buildTerrainTileArrays(flat, RECT, 1, 0);
    const levels = adaptiveTileLevels(flat, RECT, base, 1, LOD_TARGET_ERRORS_M, simplifyToError);
    const last = levels[levels.length - 1];
    expect(last.surface.length / 3).toBe(2);
    expect(last.errorM).toBe(0);
  });
});

describe('far billboards of the vegetation', () => {
  it('draws two crossed quads near and one camera-facing quad far', () => {
    const crossed = createImpostorGeometry(64);
    const facing = createImpostorGeometry(64, true);
    expect(triangleCount(crossed)).toBe(4);
    expect(triangleCount(facing)).toBe(2);
    expect([...crossed.getAttribute('aFace').array]).toEqual(new Array(8).fill(0));
    expect([...facing.getAttribute('aFace').array]).toEqual(new Array(4).fill(1));
    // The far quad is the first of the crossed pair: same corners, same texture cell.
    for (const name of ['position', 'uv', 'normal']) {
      const all = [...crossed.getAttribute(name).array];
      const one = [...facing.getAttribute(name).array];
      expect(all.slice(0, one.length)).toEqual(one);
    }
    crossed.dispose();
    facing.dispose();
  });

  it('switches with hysteresis and further out on the better tiers', () => {
    expect(isFacingShown(800, 800, false)).toBe(false);
    expect(isFacingShown(800 * (1 + FACING_HYSTERESIS) + 1, 800, false)).toBe(true);
    expect(isFacingShown(800, 800, true)).toBe(true);
    expect(isFacingShown(800 * (1 - FACING_HYSTERESIS) - 1, 800, true)).toBe(false);
    expect(isFacingShown(1e6, Infinity, true)).toBe(false);
    const { low, medium, high } = VEGETATION_SETTINGS;
    expect(low.facingM).toBeLessThan(medium.facingM);
    expect(medium.facingM).toBeLessThan(high.facingM);
    // Never where the simplified meshes still show.
    for (const settings of [low, medium, high]) {
      expect(settings.facingM).toBeGreaterThan(settings.midM * 1.5);
    }
  });
});

describe('simplified level of characters', () => {
  it('reduces a mesh by its index only and keeps the vertex buffers', async () => {
    const full = new SphereGeometry(1, 48, 32);
    const simple = await simplifyGeometry(full, { ratio: 0.25, error: 0.05 });
    expect(simple).not.toBeNull();
    if (!simple) return;
    expect(triangleCount(simple)).toBeLessThanOrEqual(triangleCount(full) * 0.3);
    expect(triangleCount(simple)).toBeGreaterThan(triangleCount(full) * 0.1);
    for (const name of Object.keys(full.attributes)) {
      expect(simple.getAttribute(name)).toBe(full.getAttribute(name));
    }
    const index = simple.getIndex();
    const count = full.getAttribute('position').count;
    for (let i = 0; i < (index?.count ?? 0); i += 1) {
      expect(index?.getX(i)).toBeLessThan(count);
    }
    simple.dispose();
    full.dispose();
  });

  it('leaves alone what cannot be reduced', async () => {
    const box = new BoxGeometry(1, 1, 1);
    expect(await simplifyGeometry(box, { ratio: 0.25, error: 0.001 })).toBeNull();
    box.dispose();
  });

  it('can reduce a rigid prop with split vertices while keeping its paint coordinates', async () => {
    const sphere = new SphereGeometry(1, 48, 32);
    const prop = sphere.toNonIndexed();
    const reduced = await simplifyGeometry(prop, { ratio: 0.2, error: 0.008, permissive: true });
    expect(reduced).not.toBeNull();
    if (reduced) {
      expect(triangleCount(reduced)).toBeLessThan(triangleCount(prop) / 2);
      expect(reduced.getAttribute('uv')).toBe(prop.getAttribute('uv'));
      reduced.dispose();
    }
    prop.dispose();
    sphere.dispose();
  });

  it('picks the level by the height on screen, with a band', () => {
    const px = AVATAR.simple.belowPx.medium;
    expect(isSimpleShown(px * 0.5, px, false)).toBe(true);
    expect(isSimpleShown(px * 0.95, px, false)).toBe(false);
    expect(isSimpleShown(px * 1.05, px, true)).toBe(true);
    expect(isSimpleShown(px * 1.5, px, true)).toBe(false);
  });

  it('reports the size on screen to the figure when the main view projects it', () => {
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()));
    addDistanceCull(root, 250);
    const lod = cullLod(root);
    expect(lod).not.toBeNull();
    if (!lod) return;
    const seen: number[] = [];
    lod.sizeM = 1.75;
    lod.onScreenSize = (px, distanceM) => seen.push(px, distanceM);
    const before = currentDrawingHeightPx();
    setDrawingHeightPx(1299);
    const camera = new PerspectiveCamera(50, 1, 0.1, 1000);
    camera.position.set(0, 0, 27.1);
    camera.updateMatrixWorld();
    root.updateMatrixWorld(true);
    lod.update(camera);
    expect(seen[1]).toBeCloseTo(27.1, 6);
    expect(seen[0]).toBeCloseTo(projectedPx(1.75, 27.1, 1299, 50), 6);
    expect(seen[0]).toBeGreaterThan(AVATAR.simple.belowPx.medium - 2);
    expect(seen[0]).toBeLessThan(AVATAR.simple.belowPx.medium + 2);
    setDrawingHeightPx(before);
  });
});

describe('culling by the box of a chunk', () => {
  it('hides a flat tile above the edge of the view although its sphere reaches in', () => {
    const group = new ChunkGroup({ name: 'tiles', cullMarginM: 0 });
    const bounds = new Box3(new Vector3(-500, 0, -2500), new Vector3(500, 10, -1500));
    const chunk = group.add('far', new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()), {
      bounds,
    });
    // Looking down the slope: the top edge of the view passes below the tile.
    const camera = new PerspectiveCamera(50, 16 / 9, 0.3, 40000);
    camera.position.set(0, 20, 0);
    camera.lookAt(0, 20 - Math.tan(0.6) * 100, -100);
    camera.updateMatrixWorld();
    const frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    expect(frustum.intersectsSphere(chunk.sphere)).toBe(true);
    group.update(camera.position, frustum);
    expect(chunk.active).toBe(-1);
    // Level with the horizon it is in view and shows.
    camera.lookAt(0, 20, -100);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    group.update(camera.position, frustum);
    expect(chunk.active).toBe(0);
    group.dispose();
  });

  it('keeps what the cull margin reaches, for shadows cast into the view', () => {
    const group = new ChunkGroup({ name: 'tiles', cullMarginM: 400 });
    const bounds = new Box3(new Vector3(-500, 0, -2500), new Vector3(500, 10, -1500));
    const chunk = group.add('far', new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()), {
      bounds,
    });
    const camera = new PerspectiveCamera(50, 16 / 9, 0.3, 40000);
    camera.position.set(0, 20, 0);
    camera.lookAt(0, 20 - Math.tan(0.6) * 100, -100);
    camera.updateMatrixWorld();
    const frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    group.update(camera.position, frustum);
    expect(chunk.active).toBe(0);
    group.dispose();
  });
});

const BASE = 'real:/';
const ready = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

/** Follow camera 7 m behind a point, as the debug poses of round 11 stand. */
function followCamera(x: number, y: number, z: number, yaw: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(CONFIG.camera.fovDeg, 1334 / 1000, 0.3, 40000);
  const back = new Vector3(
    Math.sin(yaw) * Math.cos(0.3),
    Math.sin(0.3),
    Math.cos(yaw) * Math.cos(0.3),
  );
  camera.position.set(x, y + CONFIG.camera.targetHeightM, z).addScaledVector(back, 7);
  camera.lookAt(x, y + CONFIG.camera.targetHeightM, z);
  camera.updateMatrixWorld();
  return camera;
}

describe.skipIf(!ready)('terrain far away on the baked world', () => {
  /** Bay, Old Town and Monte: the measuring poses of round 11. */
  const POSES: [string, number, number, number][] = [
    ['bay', 440, 1230, 0],
    ['oldtown', 1600, 1060, 0],
    ['monte', 1174, -2107, Math.PI],
  ];
  /**
   * Triangles the error bound asks for on a 1299 px high canvas (Felix's window), before the
   * budget; measured 2026-11-26 with the simplified levels: low 27k to 40k, medium 39k to
   * 46k, high 64k to 92k. Levels by stride on the same tiles took 110k to 157k on medium,
   * and the old tiles of 64 cells filled the medium budget of 450k in the bay and on Monte.
   */
  const LIMIT: Record<Quality, number> = { low: 50000, medium: 60000, high: 115000 };

  it('stays far below the layer budget in the three measuring views', async () => {
    const world = await loadWorld(BASE, dirFetch(REAL_WORLD_DIR, BASE));
    const grid = gridFromWorld(world);
    await simplifierReady();
    const rects = terrainTileRects(grid, BAY_TILE_CELLS);
    const boxes = rects.map((rect) => {
      const x0 = -grid.sizeX / 2 + rect.col0 * grid.cellX;
      const z0 = -grid.sizeZ / 2 + rect.row0 * grid.cellZ;
      let low = Infinity;
      let high = -Infinity;
      for (let row = rect.row0; row <= rect.row0 + rect.rows; row += 1) {
        for (let col = rect.col0; col <= rect.col0 + rect.cols; col += 1) {
          const h = grid.heights[row * grid.cols + col];
          low = Math.min(low, h);
          high = Math.max(high, h);
        }
      }
      return new Box3(
        new Vector3(x0, low, z0),
        new Vector3(x0 + rect.cols * grid.cellX, high, z0 + rect.rows * grid.cellZ),
      );
    });
    for (const quality of ['low', 'medium', 'high'] as const) {
      const settings = CONFIG.quality[quality];
      // Level 0 is the full grid on every tier.
      const stride = 1;
      const tolerance = lodTolerancePx(LOD_ERROR_PX[quality]);
      const levels = rects.map((rect) => {
        const base = buildTerrainTileArrays(grid, rect, stride, 0);
        const tile = adaptiveTileLevels(
          grid,
          rect,
          base,
          stride,
          LOD_TARGET_ERRORS_M,
          simplifyToError,
        );
        return {
          maxDistances: lodMaxDistances(
            tile.map((level) => level.errorM),
            tolerance,
          ),
          triangles: tile.map(
            (level) => buildTileFromSurface(base, level.surface, 1).indices.length / 3,
          ),
        };
      });
      const view = viewScale(1299, CONFIG.camera.fovDeg);
      for (const [name, x, z, yaw] of POSES) {
        const camera = followCamera(x, Math.max(heightAt(grid, x, z), 0), z, yaw);
        const frustum = new Frustum().setFromProjectionMatrix(
          new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        );
        const tiles: LodTile[] = [];
        boxes.forEach((box, index) => {
          if (!frustum.intersectsBox(box)) return;
          tiles.push({
            ...levels[index],
            distance: box.distanceToPoint(camera.position),
            active: -1,
          });
        });
        const wanted = lodTriangles(tiles, view);
        expect(wanted, `${quality} ${name}`).toBeLessThanOrEqual(LIMIT[quality]);
        expect(wanted, `${quality} ${name}`).toBeLessThan(settings.layerTriangles.terrain * 0.25);
      }
    }
  }, 120000);
});
