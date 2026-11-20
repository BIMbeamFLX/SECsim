/** Cuts the road network into square tiles of terrain cells. Pure functions. */
import { cellColumn, cellRow, type CellRange, type DrapeGrid } from './drape';
import type { RoadPlan } from './network';

/** One tile of the roads layer with the plans that touch it. */
export interface RoadTile {
  key: string;
  range: CellRange;
  /** Indices into the plan list, ascending. */
  members: number[];
  /** Height range of everything the tile can contain, metres. */
  minY: number;
  maxY: number;
}

/** Tiles of tileCells x tileCells terrain cells that contain at least one drawable road. */
export function indexTiles(
  plans: readonly RoadPlan[],
  drape: DrapeGrid,
  tileCells: number,
): RoadTile[] {
  const tiles = new Map<string, RoadTile>();
  for (const plan of plans) {
    const tc0 = Math.floor(cellColumn(drape, plan.minX) / tileCells);
    const tc1 = Math.floor(cellColumn(drape, plan.maxX) / tileCells);
    const tr0 = Math.floor(cellRow(drape, plan.minZ) / tileCells);
    const tr1 = Math.floor(cellRow(drape, plan.maxZ) / tileCells);
    for (let tr = tr0; tr <= tr1; tr += 1) {
      for (let tc = tc0; tc <= tc1; tc += 1) {
        const key = `${tc},${tr}`;
        let tile = tiles.get(key);
        if (!tile) {
          const range: CellRange = {
            c0: tc * tileCells,
            c1: Math.min((tc + 1) * tileCells, drape.nx - 1),
            r0: tr * tileCells,
            r1: Math.min((tr + 1) * tileCells, drape.nz - 1),
          };
          let minY = Infinity;
          let maxY = -Infinity;
          for (let r = range.r0; r <= range.r1; r += 1) {
            for (let c = range.c0; c <= range.c1; c += 1) {
              const h = drape.heights[r * drape.nx + c];
              if (h < minY) minY = h;
              if (h > maxY) maxY = h;
            }
          }
          tile = { key, range, members: [], minY, maxY };
          tiles.set(key, tile);
        }
        tile.members.push(plan.index);
        if (plan.mode === 'bridge') {
          tile.maxY = Math.max(tile.maxY, plan.startY, plan.endY);
        }
      }
    }
  }
  return [...tiles.values()].sort(
    (a, b) => a.range.r0 - b.range.r0 || a.range.c0 - b.range.c0,
  );
}
