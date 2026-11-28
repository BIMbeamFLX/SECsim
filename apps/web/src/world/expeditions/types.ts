import type { Group } from 'three';

export type Week = 1 | 2 | 3 | 4 | 5 | 6;
export interface Stop {
  x: number;
  z: number;
  label: string;
  result: string;
  activate?: (world: Group) => string | void;
  ready?: (world: Group) => boolean;
  /** Other actions at this stage. The nearest physical station supplies the prompt. */
  alternatives?: readonly Stop[];
}
export interface ExpeditionSite {
  id: string;
  title: string;
  detail: string;
  sky: number;
  night?: boolean;
  spawn: readonly [number, number];
  stops: readonly Stop[];
  /** Walkable rectangle in metres: minX, maxX, minZ, maxZ. */
  bounds: readonly [number, number, number, number];
  build: (world: Group) => void;
  vehicle?: 'jetski';
  /** Continue is available immediately at an optional stop. */
  optional?: boolean;
  /** Optional quiet interval after the last action; leaving is always allowed. */
  quietSeconds?: number;
  /** Local, deterministic scene time in seconds (independent of the campaign clock). */
  update?: (world: Group, elapsed: number, reducedMotion: boolean) => void;
  /** Metres of camera displacement during a local jump or ride. */
  cameraOffset?: (
    world: Group,
    elapsed: number,
    reducedMotion: boolean,
  ) => readonly [number, number, number];
}
