/**
 * Which island the backdrop shows. The game plays on the compact collage island; the intro
 * flies over the real island and switches to the collage in the banking turn on final
 * (Felix 2026-11-20). The backdrop layer registers one control per scene; the intro finds it
 * through the scene it draws, like any other world object, and never imports the layer.
 */
import type { Scene } from 'three';
import type { IslandKind } from './island';

/** Handle on the backdrop's islands. */
export interface IslandControl {
  /** The island on screen. */
  readonly shown: IslandKind;
  /** Islands this world can show: 'collage' only if it was baked. */
  readonly kinds: readonly IslandKind[];
  /** Show an island; builds it on first use. Resolves false if this world has none of it. */
  show(kind: IslandKind): Promise<boolean>;
  /** Show an island right now if it is built (for a cut in the same frame); false otherwise. */
  select(kind: IslandKind): boolean;
  /** Free an island that is not shown (the real one once the intro is over). */
  release(kind: IslandKind): void;
  /** Ground of an island at (x, z), the sea sunk below 0; null if it is not built. */
  groundAt(kind: IslandKind, x: number, z: number): number | null;
  /**
   * Move from the real frame into the collage frame for a named 1:1 patch (patches.json
   * offset, e.g. 'airport'); (0, 0) without a collage.
   */
  patchOffset(name: string): [number, number];
}

const controls = new WeakMap<Scene, IslandControl>();

/** Register the control of a scene's backdrop; null removes it. */
export function registerIslandControl(scene: Scene, control: IslandControl | null): void {
  if (control) controls.set(scene, control);
  else controls.delete(scene);
}

/** The backdrop's island control of a scene, or null without a backdrop layer. */
export function islandControl(scene: Scene): IslandControl | null {
  return controls.get(scene) ?? null;
}
