/**
 * The Câmara stage (docs/W1-DEMO-SPEC.md rows 11 to 13; spike S, option C): Monday's barbecue
 * plays on a set where the collage island draws Câmara de Lobos, 1.4 km west of the bay grid.
 *
 * installStage runs at boot, right after the grid is built and before anything copies it
 * (santa-luzia.ts excavates a copy, physics reads it): the grid overlay makes the deck walkable
 * and lets heightAt answer with the deck and, around it, with the collage ground; the tile focus
 * keeps the backdrop at full detail there. That costs a few compares per call. The set and its
 * colliders stand in the scene only while the barbecue runs: week1/monday/bbq.ts mounts and
 * unmounts them through installedStage(). The taxi stops on the deck's lane (taxiStop).
 */
import type { Scene } from 'three';
import type { PhysicsWorld } from '../../physics/world';
import {
  type GroundOverlay,
  heightAt,
  type HeightGrid,
  inRect,
  isInside,
  isWalkable,
  type Rect,
} from '../heightfield';
import { islandControl } from '../layers/backdrop/switch';
import { SURFACE_SINKS } from '../layers/backdrop/surface';
import { TILE_FOCI } from '../layers/backdrop/tiles';
import { POST_GROUP_BIT } from '../layers/props/posts';
import { STAGE, stageBlocked } from './data';
import { buildStageSet, stageBoxes, type StageSet } from './set';

export { STAGE, STAGE_SPOTS } from './data';

/** What the grid-based systems answer at one point on or around the stage. */
export interface StageProbe {
  /** Controller floor, camera floor, NPC and marker height. */
  heightAt: number;
  /** Shore lock, teleport and NPC placement. */
  walkable: boolean;
  /** physics.groundBelow from the deck top; null while the set is not mounted. */
  groundBelow: number | null;
  /** Collage ground; null before the first mount or without a collage. */
  collage: number | null;
}

/** Debug view of the stage. */
export interface StageDebug {
  readonly mounted: boolean;
  /** Answers at (x, z), by default at the exit. */
  probe(x?: number, z?: number): StageProbe;
  /** Draw calls and triangles of the set; null before the first mount. */
  budget(): { drawCalls: number; triangles: number } | null;
}

/** A taxi lane on the set: where the taxi stops and the way along the lane (unit vector), m. */
export interface TaxiLane {
  readonly x: number;
  readonly z: number;
  readonly dx: number;
  readonly dz: number;
}

/** The stage installed on a grid. */
export interface Stage {
  /** True while the set stands in a scene. */
  readonly mounted: boolean;
  /**
   * Build the set into the scene with its colliders; a second call does nothing. From now on
   * the overlay answers around the deck with the scene's collage ground.
   */
  mount(scene: Scene, physics: PhysicsWorld): void;
  /** Take the set and its colliders out again; the overlay and the focus stay. */
  unmount(): void;
  /** One frame: the smoke drifts. */
  update(dt: number): void;
  /** String lights and their glow: 0 off, 1 full (the evening). Kept across mounts. */
  setLamps(level: number): void;
  /**
   * Where a taxi called from (x, z) stops: the deck's taxi lane (STAGE.pickup) for a call from
   * the deck, else null. Mounted or not: whoever stands on the deck must get home.
   */
  taxiStop(x: number, z: number): TaxiLane | null;
  readonly debug: StageDebug;
  /** Take overlay and focus back and free the set (tests). Grid copies keep the overlay. */
  dispose(): void;
}

let current: Stage | null = null;

/** The stage on the running game's grid, or null (no game, or a grid that has the ground). */
export function installedStage(): Stage | null {
  return current;
}

/** The overlay reach: the deck plus STAGE.reachM all round. */
function reachOf(rect: Rect): Rect {
  const m = STAGE.reachM;
  return [rect[0] - m, rect[1] - m, rect[2] + m, rect[3] + m];
}

/** Colliders of the set; returns their removal. Furniture is in the post group: no camera. */
function addColliders(physics: PhysicsWorld): () => void {
  const { rapier, world } = physics;
  const removals: (() => void)[] = [];
  for (const box of stageBoxes()) {
    const half = box.max.map((v, i) => (v - box.min[i]) / 2);
    const desc = rapier.ColliderDesc.cuboid(half[0], half[1], half[2]).setTranslation(
      box.min[0] + half[0], box.min[1] + half[1], box.min[2] + half[2]);
    if (box.kind === 'deck') {
      removals.push(physics.addWalkable(desc));
      continue;
    }
    if (box.kind === 'prop') desc.setCollisionGroups((POST_GROUP_BIT << 16) | 0xffff);
    const collider = world.createCollider(desc);
    removals.push(() => world.removeCollider(collider, false));
  }
  return () => {
    for (const remove of removals) remove();
  };
}

/**
 * Install the stage on the grid: overlay and tile focus. Null if the grid already covers the
 * deck (a bake of the real patch would). Replaces an earlier installed stage.
 */
export function installStage(grid: HeightGrid): Stage | null {
  const rect = STAGE.rect;
  if (isInside(grid, (rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2)) return null;
  current?.dispose();
  let collage: ((x: number, z: number) => number | null) | null = null;
  const overlay: GroundOverlay = {
    walk: rect,
    blocked: stageBlocked(),
    reach: reachOf(rect),
    groundAt: (x, z) => (inRect(rect, x, z) ? STAGE.deckY : (collage?.(x, z) ?? STAGE.deckY)),
  };
  grid.overlay = overlay;
  const focus: Rect = [...rect];
  TILE_FOCI.push(focus);
  const basin: Rect = [...STAGE.basin];
  SURFACE_SINKS.push(basin);

  let set: StageSet | null = null;
  let physics: PhysicsWorld | null = null;
  let removeColliders: (() => void) | null = null;
  let lamps = 0;

  const stage: Stage = {
    get mounted(): boolean {
      return removeColliders !== null;
    },
    mount(scene: Scene, world: PhysicsWorld): void {
      if (removeColliders) return;
      collage = (x, z) => islandControl(scene)?.groundAt('collage', x, z) ?? null;
      set ??= buildStageSet();
      set.setLamps(lamps);
      scene.add(set.group);
      physics = world;
      removeColliders = addColliders(world);
    },
    unmount(): void {
      if (!removeColliders) return;
      removeColliders();
      removeColliders = null;
      physics = null;
      set?.group.removeFromParent();
    },
    update(dt: number): void {
      if (removeColliders) set?.update(dt);
    },
    setLamps(level: number): void {
      lamps = level;
      set?.setLamps(level);
    },
    taxiStop(x: number, z: number): TaxiLane | null {
      return inRect(rect, x, z) ? STAGE.pickup : null;
    },
    debug: {
      get mounted(): boolean {
        return stage.mounted;
      },
      probe(x: number = STAGE.exit.x, z: number = STAGE.exit.z): StageProbe {
        return {
          heightAt: heightAt(grid, x, z),
          walkable: isWalkable(grid, x, z),
          groundBelow: physics ? physics.groundBelow(x, z, STAGE.deckY) : null,
          collage: collage?.(x, z) ?? null,
        };
      },
      budget() {
        return set ? { drawCalls: set.drawCalls, triangles: set.triangles } : null;
      },
    },
    dispose(): void {
      stage.unmount();
      set?.dispose();
      set = null;
      if (grid.overlay === overlay) grid.overlay = undefined;
      const at = TILE_FOCI.indexOf(focus);
      if (at >= 0) TILE_FOCI.splice(at, 1);
      const sink = SURFACE_SINKS.indexOf(basin);
      if (sink >= 0) SURFACE_SINKS.splice(sink, 1);
      if (current === stage) current = null;
    },
  };
  current = stage;
  return stage;
}
