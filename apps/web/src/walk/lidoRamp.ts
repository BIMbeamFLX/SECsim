/**
 * The mapped concrete switchback crosses a beach sample 12 m below the upper path.
 * Take the inside of the headland to the existing promenade junction instead. Both
 * the paved connector and the chase use the same bend and landing, in bay metres.
 */
import type { Road, Vec2, WorldMeta } from '../world/format';

export const LIDO_BEND = [-1810, 2278] as const;
export const LIDO_LANDING = [-1798.88, 2267.77] as const;
export const LIDO_EXIT = [-1807.19, 2260.62] as const;

/** Grade only the upper path, leaving the beach and the cliff below it in place. */
export function alignLidoRamp(meta: WorldMeta, roads: Road[], heights: Float32Array): void {
  const { cols, rows } = meta.grid;
  if (cols !== 587 || rows !== 747) return;
  const ramp = roads.find(road => road.id === 'w1423688027');
  const walk = roads.find(road => road.id === 'w166694551');
  if (!ramp || !walk) return;
  const matches = (p: Vec2, at: readonly [number, number]) => p[0] === at[0] && p[1] === at[1];
  if (!walk.points.some(p => matches(p, LIDO_LANDING)) || !walk.points.some(p => matches(p, LIDO_EXIT))) return;
  ramp.points = [ramp.points[0], [...LIDO_BEND], [...LIDO_LANDING]];
  // The 8 m grid holds both the asphalt and the physics ground. Rise 1.15 m
  // per row from the lower plaza to the crest. Keep the switchback level across.
  const spans = [
    [65, 66], [65, 66], [65, 67], [65, 68],
    [66, 69], [66, 69], [66, 68], [66, 68],
  ];
  spans.forEach(([left, right], row) => {
    const start = (652 + row) * cols;
    heights.fill(19.15 - row * 1.15, start + left, start + right + 1);
  });
}
