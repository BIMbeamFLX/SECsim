/** Where the table tennis table stands and whether the player can reach it. Pure. */
import { TABLE } from './pingpong/logic';

/** Pose of the table in the world: centre on the floor, long side along local x. */
export interface TablePose {
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical axis, radians. */
  rot: number;
}

/** Distance from the table edge within which E starts a match, metres. */
export const TABLE_REACH_M = 1.6;

/** Horizontal distance from (x, z) to the table top's outline; 0 over the table. */
export function distanceToTable(table: TablePose, x: number, z: number): number {
  const dx = x - table.x;
  const dz = z - table.z;
  // Into the table's own frame: three's rotation.y turns +x towards -z.
  const c = Math.cos(table.rot);
  const s = Math.sin(table.rot);
  const u = c * dx - s * dz;
  const v = s * dx + c * dz;
  const ou = Math.max(Math.abs(u) - TABLE.lengthM / 2, 0);
  const ov = Math.max(Math.abs(v) - TABLE.widthM / 2, 0);
  return Math.hypot(ou, ov);
}

/** True if a figure at (x, z) can play at this table. */
export function canReachTable(table: TablePose | null, x: number, z: number): boolean {
  return table !== null && distanceToTable(table, x, z) <= TABLE_REACH_M;
}

/** Narrow an unknown value (layer userData) to a table pose, or null. */
export function asTablePose(value: unknown): TablePose | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const keys = ['x', 'y', 'z', 'rot'] as const;
  if (!keys.every((key) => typeof record[key] === 'number' && Number.isFinite(record[key]))) {
    return null;
  }
  const [x, y, z, rot] = keys.map((key) => record[key] as number);
  return { x, y, z, rot };
}
