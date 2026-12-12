/**
 * Backdrop mesh in square tiles with a static level of detail: the player never leaves the
 * bay, so the node stride of a tile only depends on its distance to the bay.
 * Open sea is skipped, cells inside the bay are cut out. Cells are split along the north-east
 * to south-west diagonal like the detailed terrain.
 */
import type { Rect } from '../../heightfield';
import type { BackdropGrid } from './format';
import type { BackdropSurface, Bay } from './surface';

/** Edge length of one tile in cells; every stride divides it. */
export const TILE_CELLS = 64;
/** Strides the planner may assign, finest first. */
export const STRIDES = [1, 2, 4, 8, 16] as const;

/** Distances from the bay up to which a tile keeps stride 1 and stride 2, metres. */
export const LOD_RANGE = { fullM: 6000, halfM: 14000 } as const;
/**
 * Rectangles where the game plays a staged set off the bay (world/stage, the Câmara deck),
 * filled before the backdrop builds. Tiles within FOCUS_MARGIN_M of one keep stride 1 on every
 * tier, over the budget: the camera stands there at deck height, and a coarser tile would leave
 * the hillside around it see-through (spike S, row 8).
 */
export const TILE_FOCI: Rect[] = [];
/** Reach of a focus rectangle into the tiles around it, metres. */
export const FOCUS_MARGIN_M = 150;
const RANGE_SCALES = [2, 1.5, 1.25, 1, 0.8, 0.6, 0.45, 0.3, 0.15] as const;

/** Stride per tile and the triangle count that results. */
export interface TilePlan {
  tilesX: number;
  tilesZ: number;
  /** Node stride per tile, row-major. */
  strides: Uint8Array;
  triangles: number;
}

/** Plain arrays of one tile; positions are in the local frame. */
export interface TileMesh {
  tx: number;
  tz: number;
  stride: number;
  positions: Float32Array;
  indices: Uint16Array;
}

/** Node indices along one axis of a tile: multiples of stride plus the tile end. */
export function tileAxis(tile: number, stride: number, nodes: number): number[] {
  const start = tile * TILE_CELLS;
  const end = Math.min(start + TILE_CELLS, nodes - 1);
  const axis: number[] = [];
  for (let i = start; i < end; i += stride) axis.push(i);
  axis.push(end);
  return axis;
}

function keepCell(surface: BackdropSurface, a: number, b: number, c: number, d: number): boolean {
  const { land, inside } = surface;
  if (inside[a] && inside[b] && inside[c] && inside[d]) return false;
  return land[a] + land[b] + land[c] + land[d] > 0;
}

/** Number of cells a tile renders at a stride. */
export function countTileCells(
  grid: BackdropGrid,
  surface: BackdropSurface,
  tx: number,
  tz: number,
  stride: number,
): number {
  const cols = tileAxis(tx, stride, grid.cols);
  const rows = tileAxis(tz, stride, grid.rows);
  let cells = 0;
  for (let j = 0; j < rows.length - 1; j += 1) {
    const north = rows[j] * grid.cols;
    const south = rows[j + 1] * grid.cols;
    for (let i = 0; i < cols.length - 1; i += 1) {
      const west = cols[i];
      const east = cols[i + 1];
      if (keepCell(surface, north + west, north + east, south + west, south + east)) cells += 1;
    }
  }
  return cells;
}

function tileDistance(grid: BackdropGrid, bay: Bay | null, tx: number, tz: number): number {
  const span = TILE_CELLS * grid.cellM;
  const minX = grid.x0 + tx * span;
  const minZ = grid.z0 + tz * span;
  const halfX = bay?.halfX ?? 0;
  const halfZ = bay?.halfZ ?? 0;
  const dx = Math.max(minX - halfX, -halfX - (minX + span), 0);
  const dz = Math.max(minZ - halfZ, -halfZ - (minZ + span), 0);
  return Math.hypot(dx, dz);
}

/** Whether (x, z) lies within marginM of a focus rectangle. */
export function nearFocus(
  x: number,
  z: number,
  marginM: number,
  foci: readonly Rect[] = TILE_FOCI,
): boolean {
  return foci.some((r) =>
    x > r[0] - marginM && x < r[2] + marginM && z > r[1] - marginM && z < r[3] + marginM);
}

/**
 * Choose a stride per tile: the widest detail ranges whose triangle count fits the budget,
 * first with full detail near the bay, then with half. If even the narrowest ranges do not fit,
 * it falls back to the finest single stride that does and refines the tiles nearest the bay
 * with what is left, so the terrain degrades step by step, not all at once (refine; without
 * it the single stride stays). Tiles near a focus (TILE_FOCI) get stride 1 on top.
 */
export function planTiles(
  grid: BackdropGrid,
  surface: BackdropSurface,
  bay: Bay | null,
  budget: number,
  refine = true,
  foci: readonly Rect[] = TILE_FOCI,
): TilePlan {
  const tilesX = Math.ceil((grid.cols - 1) / TILE_CELLS);
  const tilesZ = Math.ceil((grid.rows - 1) / TILE_CELLS);
  const count = tilesX * tilesZ;
  const distances = new Float32Array(count);
  const cells = new Map<number, Int32Array>();
  for (let t = 0; t < count; t += 1) {
    distances[t] = tileDistance(grid, bay, t % tilesX, Math.floor(t / tilesX));
  }
  const cellsAt = (stride: number, t: number): number => {
    let perTile = cells.get(stride);
    if (!perTile) {
      perTile = new Int32Array(count).fill(-1);
      cells.set(stride, perTile);
    }
    if (perTile[t] < 0) {
      perTile[t] = countTileCells(grid, surface, t % tilesX, Math.floor(t / tilesX), stride);
    }
    return perTile[t];
  };
  const evaluate = (strideOf: (distance: number) => number): TilePlan => {
    const strides = new Uint8Array(count);
    let triangles = 0;
    for (let t = 0; t < count; t += 1) {
      strides[t] = strideOf(distances[t]);
      triangles += cellsAt(strides[t], t) * 2;
    }
    return { tilesX, tilesZ, strides, triangles };
  };
  const span = TILE_CELLS * grid.cellM;
  /** Stride 1 for the tiles around a focus, whatever the budget left them. */
  const focus = (plan: TilePlan): TilePlan => {
    for (let t = 0; t < count && foci.length > 0; t += 1) {
      const minX = grid.x0 + (t % tilesX) * span;
      const minZ = grid.z0 + Math.floor(t / tilesX) * span;
      const near = foci.some((r) =>
        r[0] - FOCUS_MARGIN_M < minX + span && r[2] + FOCUS_MARGIN_M > minX &&
        r[1] - FOCUS_MARGIN_M < minZ + span && r[3] + FOCUS_MARGIN_M > minZ);
      if (!near || plan.strides[t] === 1) continue;
      plan.triangles += (cellsAt(1, t) - cellsAt(plan.strides[t], t)) * 2;
      plan.strides[t] = 1;
    }
    return plan;
  };
  for (const scale of RANGE_SCALES) {
    const plan = evaluate((distance) =>
      distance < LOD_RANGE.fullM * scale ? 1 : distance < LOD_RANGE.halfM * scale ? 2 : 4,
    );
    if (plan.triangles <= budget) return focus(plan);
  }
  for (const scale of RANGE_SCALES) {
    const plan = evaluate((distance) => (distance < LOD_RANGE.fullM * scale ? 2 : 4));
    if (plan.triangles <= budget) return focus(plan);
  }
  let plan = evaluate(() => 4);
  if (plan.triangles <= budget) return focus(plan);
  for (const stride of [8, 16]) {
    plan = evaluate(() => stride);
    if (plan.triangles <= budget) break;
  }
  if (!refine) return focus(plan);
  // A coarser uniform stride leaves most of such a budget unused (a few triangles short of
  // stride 4, the terrain would drop to a quarter of them): spend the rest on the tiles
  // nearest the bay, one stride finer each, until the next one no longer fits.
  const nearest = Array.from({ length: count }, (_, t) => t)
    .sort((a, b) => distances[a] - distances[b] || a - b);
  for (const t of nearest) {
    const finer = plan.strides[t] / 2;
    if (finer < 1) break;
    const more = (cellsAt(finer, t) - cellsAt(plan.strides[t], t)) * 2;
    if (plan.triangles + more > budget) break;
    plan.strides[t] = finer;
    plan.triangles += more;
  }
  return focus(plan);
}

function strideOfTile(plan: TilePlan, tx: number, tz: number): number {
  if (tx < 0 || tz < 0 || tx >= plan.tilesX || tz >= plan.tilesZ) return 0;
  return plan.strides[tz * plan.tilesX + tx];
}

/** Position of node index along a coarser neighbour's edge: [lower, upper] node of its span. */
function coarseSpan(index: number, start: number, end: number, stride: number): [number, number] {
  const lower = start + Math.floor((index - start) / stride) * stride;
  return [lower, Math.min(lower + stride, end)];
}

/**
 * Rendered height of node (col, row) in tile (tx, tz): border nodes next to a coarser tile lie
 * on that tile's edge, so the two meshes stay closed against each other.
 */
function tileNodeHeight(
  grid: BackdropGrid,
  surface: BackdropSurface,
  plan: TilePlan,
  tx: number,
  tz: number,
  col: number,
  row: number,
): number {
  const stride = strideOfTile(plan, tx, tz);
  const colStart = tx * TILE_CELLS;
  const colEnd = Math.min(colStart + TILE_CELLS, grid.cols - 1);
  const rowStart = tz * TILE_CELLS;
  const rowEnd = Math.min(rowStart + TILE_CELLS, grid.rows - 1);
  const y = surface.y;
  const west = col === colStart ? strideOfTile(plan, tx - 1, tz) : 0;
  const alongRow = col === colEnd ? strideOfTile(plan, tx + 1, tz) : west;
  if (alongRow > stride) {
    const [r0, r1] = coarseSpan(row, rowStart, rowEnd, alongRow);
    if (row !== r0 && row !== r1) {
      const t = (row - r0) / (r1 - r0);
      return y[r0 * grid.cols + col] * (1 - t) + y[r1 * grid.cols + col] * t;
    }
  }
  const north = row === rowStart ? strideOfTile(plan, tx, tz - 1) : 0;
  const alongCol = row === rowEnd ? strideOfTile(plan, tx, tz + 1) : north;
  if (alongCol > stride) {
    const [c0, c1] = coarseSpan(col, colStart, colEnd, alongCol);
    if (col !== c0 && col !== c1) {
      const t = (col - c0) / (c1 - c0);
      return y[row * grid.cols + c0] * (1 - t) + y[row * grid.cols + c1] * t;
    }
  }
  return y[row * grid.cols + col];
}

/**
 * The cell of tileAxis(tile, stride, nodes) that holds node coordinate v, as its lower and
 * upper node: the nodes a and b with a <= v < b, clamped to the last cell. Computed, not
 * searched: renderedHeight is sampled thousands of times per placement of the ground clumps.
 */
function axisSpan(tile: number, stride: number, nodes: number, v: number): [number, number] {
  const start = tile * TILE_CELLS;
  const end = Math.min(start + TILE_CELLS, nodes - 1);
  const cells = Math.max(Math.ceil((end - start) / stride), 1);
  const i = Math.min(Math.max(Math.floor((v - start) / stride), 0), cells - 1);
  return [start + i * stride, Math.min(start + (i + 1) * stride, end)];
}

/**
 * Height of the rendered backdrop mesh at (x, z): the triangles of the planned tile strides,
 * split like buildTile. Clamped to the raster. Far meshes that must not sink into the terrain
 * (roads) sample this instead of the bilinear raster, which a coarse or skewed triangle can
 * overtop by metres on a steep slope.
 */
export function renderedHeight(
  grid: BackdropGrid,
  surface: BackdropSurface,
  plan: TilePlan,
  x: number,
  z: number,
): number {
  const u = Math.min(Math.max((x - grid.x0) / grid.cellM, 0), grid.cols - 1);
  const v = Math.min(Math.max((z - grid.z0) / grid.cellM, 0), grid.rows - 1);
  const tx = Math.min(Math.floor(u / TILE_CELLS), plan.tilesX - 1);
  const tz = Math.min(Math.floor(v / TILE_CELLS), plan.tilesZ - 1);
  const stride = strideOfTile(plan, tx, tz);
  const [c0, c1] = axisSpan(tx, stride, grid.cols, u);
  const [r0, r1] = axisSpan(tz, stride, grid.rows, v);
  const fx = (u - c0) / (c1 - c0);
  const fz = (v - r0) / (r1 - r0);
  const at = (col: number, row: number): number =>
    tileNodeHeight(grid, surface, plan, tx, tz, col, row);
  // Triangles a-c-b and b-c-d with a (c0, r0), b (c1, r0), c (c0, r1), d (c1, r1).
  if (fx + fz <= 1) {
    const a = at(c0, r0);
    return a + (at(c1, r0) - a) * fx + (at(c0, r1) - a) * fz;
  }
  const d = at(c1, r1);
  return d + (at(c0, r1) - d) * (1 - fx) + (at(c1, r0) - d) * (1 - fz);
}

/**
 * Build one tile, or null if it renders nothing. Border nodes next to a coarser tile are put
 * on that tile's edge so the two meshes stay closed against each other.
 */
export function buildTile(
  grid: BackdropGrid,
  surface: BackdropSurface,
  plan: TilePlan,
  tx: number,
  tz: number,
): TileMesh | null {
  const stride = strideOfTile(plan, tx, tz);
  const cols = tileAxis(tx, stride, grid.cols);
  const rows = tileAxis(tz, stride, grid.rows);
  const heightOf = (col: number, row: number): number =>
    tileNodeHeight(grid, surface, plan, tx, tz, col, row);

  const slot = new Int32Array(cols.length * rows.length).fill(-1);
  const positions: number[] = [];
  const indices: number[] = [];
  const vertex = (i: number, j: number): number => {
    const key = j * cols.length + i;
    if (slot[key] < 0) {
      slot[key] = positions.length / 3;
      const col = cols[i];
      const row = rows[j];
      positions.push(grid.x0 + col * grid.cellM, heightOf(col, row), grid.z0 + row * grid.cellM);
    }
    return slot[key];
  };
  for (let j = 0; j < rows.length - 1; j += 1) {
    const n = rows[j] * grid.cols;
    const s = rows[j + 1] * grid.cols;
    for (let i = 0; i < cols.length - 1; i += 1) {
      if (!keepCell(surface, n + cols[i], n + cols[i + 1], s + cols[i], s + cols[i + 1])) continue;
      const a = vertex(i, j);
      const b = vertex(i + 1, j);
      const c = vertex(i, j + 1);
      const d = vertex(i + 1, j + 1);
      indices.push(a, c, b, b, c, d);
    }
  }
  if (indices.length === 0) return null;
  return {
    tx,
    tz,
    stride,
    positions: new Float32Array(positions),
    indices: new Uint16Array(indices),
  };
}

/** Build every tile of a plan that renders something. */
export function buildTiles(
  grid: BackdropGrid,
  surface: BackdropSurface,
  plan: TilePlan,
): TileMesh[] {
  const tiles: TileMesh[] = [];
  for (let tz = 0; tz < plan.tilesZ; tz += 1) {
    for (let tx = 0; tx < plan.tilesX; tx += 1) {
      const tile = buildTile(grid, surface, plan, tx, tz);
      if (tile) tiles.push(tile);
    }
  }
  return tiles;
}

/** Tiles merged into one mesh: index of the block and plain arrays with 32-bit indices. */
export interface TileBlock {
  bx: number;
  bz: number;
  positions: Float32Array;
  indices: Uint32Array;
}

/**
 * Merge tiles into blocks of span x span tiles, so a fine raster needs few draw calls while
 * the blocks behind the camera are still culled.
 */
export function mergeTiles(tiles: readonly TileMesh[], span: number): TileBlock[] {
  const groups = new Map<string, TileMesh[]>();
  for (const tile of tiles) {
    const key = `${Math.floor(tile.tx / span)},${Math.floor(tile.tz / span)}`;
    const group = groups.get(key);
    if (group) group.push(tile);
    else groups.set(key, [tile]);
  }
  const blocks: TileBlock[] = [];
  for (const [key, group] of groups) {
    const [bx, bz] = key.split(',').map(Number);
    let vertices = 0;
    let indexCount = 0;
    for (const tile of group) {
      vertices += tile.positions.length / 3;
      indexCount += tile.indices.length;
    }
    const positions = new Float32Array(vertices * 3);
    const indices = new Uint32Array(indexCount);
    let v = 0;
    let k = 0;
    for (const tile of group) {
      positions.set(tile.positions, v * 3);
      for (let i = 0; i < tile.indices.length; i += 1) indices[k + i] = tile.indices[i] + v;
      v += tile.positions.length / 3;
      k += tile.indices.length;
    }
    blocks.push({ bx, bz, positions, indices });
  }
  return blocks.sort((a, b) => a.bz - b.bz || a.bx - b.bx);
}
