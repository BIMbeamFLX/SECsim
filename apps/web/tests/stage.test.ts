/**
 * The Câmara stage (docs/W1-DEMO-SPEC.md rows 11 to 13, spike S): the ground overlay that lets
 * the bay grid answer for ground it does not have, the set inside its rectangle, walkable and
 * dry, the exit and every spot reachable on foot, its colliders, the taxi lane, the barbecue
 * steps that start on it and stand the set while they run, and the backdrop kept whole around.
 */
import { readFileSync } from 'node:fs';
import { Box3, type Mesh, type MeshBasicMaterial, Scene, Vector3 } from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { OBJECTIVES } from '../src/objectives/data';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createPlayerController } from '../src/player/controller';
import { isStandable, nearestWalkable, restrictToLand } from '../src/player/shore';
import { TAXI } from '../src/taxi/data';
import { approachPath, pickupStop, refusal } from '../src/taxi/logic';
import {
  type GroundOverlay,
  heightAt,
  type HeightGrid,
  inRect,
  isWalkable,
  type Rect,
} from '../src/world/heightfield';
import { COVER } from '../src/world/layers/backdrop/collage';
import type { BackdropGrid } from '../src/world/layers/backdrop/format';
import { clumpKindAt } from '../src/world/layers/backdrop/scatter';
import { prepareSurface, SEAM, SURFACE_SINKS } from '../src/world/layers/backdrop/surface';
import { registerIslandControl, type IslandControl } from '../src/world/layers/backdrop/switch';
import { planTiles, TILE_CELLS, TILE_FOCI } from '../src/world/layers/backdrop/tiles';
import {
  STAGE,
  STAGE_BOARD,
  STAGE_PROPS,
  STAGE_SPOTS,
  stageBlocked,
} from '../src/world/stage/data';
import { installedStage, installStage } from '../src/world/stage';
import { paintGrillBoard } from '../src/world/stage/board';
import {
  buildStageSet,
  puffFade,
  puffLean,
  puffTint,
  stageBoxes,
} from '../src/world/stage/set';
import { createW1Flags } from '../src/week1/flags';
import { BBQ_LAMPS, createBbq, ON_STAGE } from '../src/week1/monday/bbq';
import type { Week1Context, Week1Cut } from '../src/week1/types';
import { makeGrid } from './helpers';

describe('ground overlay', () => {
  // A 320 m grid around the origin at 5 m, and staged ground 240 m east of its edge.
  const walk: Rect = [400, -20, 470, 15];
  const blocks: Rect[] = [[400, -20, 430, -7.5], [460, -20, 470, 0]];
  const reach: Rect = [250, -170, 620, 165];
  const overlay: GroundOverlay = {
    walk,
    blocked: blocks,
    reach,
    groundAt: (x, z) => (inRect(walk, x, z) ? 4 : 9),
  };
  const grid = { ...makeGrid(41, 41, 8, 8, () => 5), overlay };

  it('stands figures on the walk area at its height', () => {
    for (const [x, z] of [[435, 0], [401, 14], [469, 14], [445, -19]] as const) {
      expect(isWalkable(grid, x, z)).toBe(true);
      expect(isStandable(grid, x, z)).toBe(true);
      expect(heightAt(grid, x, z)).toBe(4);
      expect(nearestWalkable(grid, x, z)).toEqual({ x, z });
    }
  });

  it('keeps figures out of the blocked rectangles and finds ground beside them', () => {
    for (const block of blocks) {
      const x = (block[0] + block[2]) / 2;
      const z = (block[1] + block[3]) / 2;
      expect(isWalkable(grid, x, z)).toBe(false);
      expect(heightAt(grid, x, z)).toBe(4);
      const near = nearestWalkable(grid, x, z);
      expect(near).not.toBeNull();
      if (!near) continue;
      expect(inRect(walk, near.x, near.z)).toBe(true);
      expect(blocks.some((rect) => inRect(rect, near.x, near.z))).toBe(false);
    }
  });

  it('answers the height within reach, but nobody stands there off the grid', () => {
    expect(heightAt(grid, 300, 100)).toBe(9);
    expect(heightAt(grid, 480, 0)).toBe(9);
    expect(isWalkable(grid, 480, 0)).toBe(false);
    expect(restrictToLand(grid, 469.8, 5, 0.5, 0)).toEqual({ dx: 0, dz: 0 });
    expect(restrictToLand(grid, 469.8, 5, 0.5, 0.5)).toEqual({ dx: 0, dz: 0.5 });
  });

  it('leaves the grid alone outside reach', () => {
    expect(heightAt(grid, 700, 0)).toBe(5);
    expect(isWalkable(grid, 700, 0)).toBe(false);
    expect(heightAt(grid, 0, 0)).toBe(5);
    expect(isWalkable(grid, 0, 0)).toBe(true);
    expect(heightAt({ ...grid, overlay: undefined }, 435, 0)).toBe(5);
  });

  it('makes staged ground walkable over the sea of the grid', () => {
    const sea = { ...makeGrid(41, 41, 8, 8, () => -3), overlay: { ...overlay, walk: [0, 0, 10, 10],
      reach: [-10, -10, 20, 20], blocked: [] } as GroundOverlay };
    expect(isWalkable(sea, 5, 5)).toBe(true);
    expect(isWalkable(sea, 15, 5)).toBe(false);
    expect(isWalkable(sea, 40, 40)).toBe(false);
  });
});

/** The bay grid ends 1.4 km east of the deck: a grid around the origin that does not reach it. */
function bay(): HeightGrid {
  return makeGrid(41, 41, 8, 8, () => 5);
}

/** Every spot the story uses on the deck, by name. */
function spots(): [string, { x: number; z: number }][] {
  const { crew, greyWay, ...single } = STAGE_SPOTS;
  return [
    ['exit', STAGE.exit],
    ['pickup', STAGE.pickup],
    ...greyWay.map((at, i): [string, { x: number; z: number }] => [`greyWay${i}`, at]),
    ...Object.entries(single),
    ...crew.map((spot, i): [string, { x: number; z: number }] => [`crew${i}`, spot]),
  ];
}

/** Collider footprints a standing figure bumps into, widened by its radius. */
function bumps(x: number, z: number, widenM: number = CONFIG.player.radiusM): boolean {
  const feet = STAGE.deckY;
  return stageBoxes().some((b) => b.kind !== 'deck' && b.min[1] < feet + CONFIG.player.heightM &&
    b.max[1] > feet && x > b.min[0] - widenM && x < b.max[0] + widenM &&
    z > b.min[2] - widenM && z < b.max[2] + widenM);
}

/** Lattice points (0.5 m) of the deck a figure reaches on foot from start. */
function reachableFrom(grid: HeightGrid, start: { x: number; z: number }):
  (x: number, z: number) => boolean {
  const [x0, z0, x1, z1] = STAGE.rect;
  const step = 0.5;
  const cols = Math.round((x1 - x0) / step) + 1;
  const rows = Math.round((z1 - z0) / step) + 1;
  const cell = (x: number, z: number): [number, number] =>
    [Math.round((x - x0) / step), Math.round((z - z0) / step)];
  const free = (c: number, r: number): boolean => {
    const x = x0 + c * step;
    const z = z0 + r * step;
    return isWalkable(grid, x, z) && !bumps(x, z);
  };
  const seen = new Uint8Array(cols * rows);
  const [sc, sr] = cell(start.x, start.z);
  const queue: [number, number][] = free(sc, sr) ? [[sc, sr]] : [];
  if (queue.length > 0) seen[sr * cols + sc] = 1;
  while (queue.length > 0) {
    const [c, r] = queue.pop() ?? [0, 0];
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || seen[nr * cols + nc]) continue;
      if (!free(nc, nr)) continue;
      seen[nr * cols + nc] = 1;
      queue.push([nc, nr]);
    }
  }
  return (x, z) => {
    const [c, r] = cell(x, z);
    return seen[r * cols + c] === 1;
  };
}

/** A backdrop island control that only answers the collage ground. */
function collageAt(height: number): IslandControl {
  return {
    shown: 'collage',
    kinds: ['collage'],
    show: async () => true,
    select: () => true,
    release: () => {},
    groundAt: () => height,
    patchOffset: () => [0, 0],
  };
}

describe('the Câmara stage', () => {
  beforeAll(async () => {
    await initRapier();
  });
  afterEach(() => installedStage()?.dispose());

  it('installs only off the grid, and gives overlay and focus back', () => {
    const grid = bay();
    const stage = installStage(grid);
    expect(stage).not.toBeNull();
    expect(installedStage()).toBe(stage);
    expect(grid.overlay?.walk).toEqual(STAGE.rect);
    expect(TILE_FOCI).toEqual([STAGE.rect]);
    expect(SURFACE_SINKS).toEqual([STAGE.basin]);
    stage?.dispose();
    expect(grid.overlay).toBeUndefined();
    expect(TILE_FOCI).toEqual([]);
    expect(SURFACE_SINKS).toEqual([]);
    expect(installedStage()).toBeNull();
    const wide = makeGrid(201, 41, 50, 50, () => 5);
    expect(installStage(wide)).toBeNull();
    expect(wide.overlay).toBeUndefined();
  });

  it('stands the exit, the pickup and every story spot on dry deck', () => {
    const grid = bay();
    installStage(grid);
    const dry = grid.seaLevel + CONFIG.shore.minLandHeightM;
    expect(STAGE.deckY).toBeGreaterThan(dry);
    for (const [name, at] of spots()) {
      expect(isWalkable(grid, at.x, at.z), name).toBe(true);
      expect(heightAt(grid, at.x, at.z), name).toBe(STAGE.deckY);
      expect(nearestWalkable(grid, at.x, at.z), name).toEqual({ x: at.x, z: at.z });
      expect(bumps(at.x, at.z), name).toBe(false);
    }
    // The tunnel cut lands the camera looking east, over the deck.
    expect(-Math.sin(STAGE.exit.yaw)).toBeCloseTo(1, 6);
  });

  it('keeps figures out of each corner block and finds deck beside it', () => {
    const grid = bay();
    installStage(grid);
    for (const block of [STAGE.blocks.northWest, STAGE.blocks.northEast]) {
      const x = (block[0] + block[2]) / 2;
      const z = (block[1] + block[3]) / 2;
      expect(isWalkable(grid, x, z)).toBe(false);
      const near = nearestWalkable(grid, x, z);
      expect(near).not.toBeNull();
      if (!near) continue;
      expect(inRect(STAGE.rect, near.x, near.z)).toBe(true);
      expect(stageBlocked().some((rect) => inRect(rect, near.x, near.z))).toBe(false);
    }
  });

  it('reaches every spot from the exit on foot, round tables and poles', () => {
    const grid = bay();
    installStage(grid);
    const reach = reachableFrom(grid, STAGE.exit);
    for (const [name, at] of spots()) expect(reach(at.x, at.z), name).toBe(true);
  });

  it('puts a collider under every blocked rectangle and none on open deck', () => {
    const boxes = stageBoxes();
    const deck = boxes.filter((b) => b.kind === 'deck');
    expect(deck).toEqual([{ kind: 'deck', min: [STAGE.rect[0], STAGE.skirtBottomY, STAGE.rect[1]],
      max: [STAGE.rect[2], STAGE.deckY, STAGE.rect[3] + STAGE.kerbM] }]);
    const covered = (x: number, z: number): boolean => bumps(x, z, 0);
    for (const rect of stageBlocked()) {
      for (let x = rect[0] + 0.05; x < rect[2]; x += 0.5) {
        for (let z = rect[1] + 0.05; z < rect[3]; z += 0.5) expect(covered(x, z)).toBe(true);
      }
    }
    const blocked = stageBlocked();
    const thin = (b: (typeof boxes)[number]): boolean => b.max[0] - b.min[0] < 0.2;
    for (const b of boxes.filter((box) => box.kind !== 'deck' && !thin(box))) {
      for (let x = b.min[0] + 0.05; x < b.max[0]; x += 0.5) {
        for (let z = b.min[2] + 0.05; z < b.max[2]; z += 0.5) {
          if (!inRect(STAGE.rect, x, z)) continue;
          expect(blocked.some((rect) => inRect(rect, x, z)), `${x}, ${z}`).toBe(true);
        }
      }
    }
    expect(STAGE_PROPS.every((prop) => blocked.includes(prop.rect))).toBe(true);
  });

  it('builds the set in six draw calls around its rectangle, with no light of its own', () => {
    const set = buildStageSet();
    try {
      expect(set.drawCalls).toBe(6);
      expect(set.drawCalls).toBeLessThanOrEqual(50);
      // One more light in the scene would make every lit program compile again.
      let lights = 0;
      set.group.traverse((object) => {
        if ((object as { isLight?: boolean }).isLight) lights += 1;
      });
      expect(lights).toBe(0);
      expect(set.group.children).toHaveLength(set.drawCalls);
      expect(set.triangles).toBeLessThan(40000);
      const bounds = (name: string): Box3 => {
        const mesh = set.group.getObjectByName(name) as Mesh | undefined;
        mesh?.geometry.computeBoundingBox();
        return mesh?.geometry.boundingBox ?? new Box3();
      };
      // Houses on the hill behind the north edge, walls, the quay down to the seabed, boats.
      const solid = bounds('stage:set');
      expect(solid.min.x).toBeGreaterThanOrEqual(-3778.5);
      expect(solid.max.x).toBeLessThanOrEqual(-3701.5);
      expect(solid.min.z).toBeGreaterThanOrEqual(805);
      // The moorings and rubble mole extend into the basin, beyond the navigable deck.
      expect(solid.max.z).toBeGreaterThan(900);
      expect(solid.max.z).toBeLessThanOrEqual(905);
      expect(stageBoxes().every((box) => box.max[2] <= STAGE.rect[3] + 1)).toBe(true);
      expect(solid.min.y).toBeCloseTo(STAGE.skirtBottomY, 3);
      expect(solid.max.y).toBeLessThan(20);
      // String lights hang over the deck, the coals lie on the grill.
      const bulbs = bounds('stage:bulbs');
      expect(inRect(STAGE.rect, bulbs.min.x, bulbs.min.z)).toBe(true);
      expect(inRect(STAGE.rect, bulbs.max.x, bulbs.max.z)).toBe(true);
      const coals = bounds('stage:coals');
      const grill = STAGE_PROPS.find((prop) => prop.id === 'grill')?.rect ?? STAGE.rect;
      expect(inRect(grill, coals.min.x, coals.min.z)).toBe(true);
      expect(inRect(grill, coals.max.x, coals.max.z)).toBe(true);
      // The glow lies just over the open deck, and only shows with the lamps.
      const glow = set.group.getObjectByName('stage:glow') as Mesh | undefined;
      const corners = glow?.geometry.getAttribute('position');
      expect(corners?.count).toBeGreaterThan(0);
      for (let i = 0; i < (corners?.count ?? 0); i += 1) {
        const [x, y, z] = [corners?.getX(i) ?? 0, corners?.getY(i) ?? 0, corners?.getZ(i) ?? 0];
        expect(inRect(STAGE.rect, x, z), `${x}, ${z}`).toBe(true);
        expect(Object.values(STAGE.blocks).some((block) => inRect(block, x, z))).toBe(false);
        expect(y).toBeGreaterThan(STAGE.deckY);
        expect(y).toBeLessThan(STAGE.deckY + 0.05);
      }
      const shown = (): boolean => set.group.getObjectByName('stage:glow')?.visible ?? false;
      // The unlit smoke greys with the evening, so it does not glow in the dark.
      const smoke = set.group.getObjectByName('stage:smoke') as Mesh | undefined;
      const grey = (): number => (smoke?.material as MeshBasicMaterial).color.g;
      expect(shown()).toBe(false);
      const day = grey();
      set.setLamps(0.4);
      expect(grey()).toBeGreaterThan(0.8 * day);
      set.setLamps(1);
      expect(shown()).toBe(true);
      expect(grey()).toBeLessThan(0.2 * day);
      set.setLamps(0);
      expect(shown()).toBe(false);
      expect(grey()).toBeCloseTo(day, 6);
      // Soft puffs: one camera-facing quad each, faded in at the coals and out at the top.
      expect(smoke?.geometry.getAttribute('position').count).toBe(4);
      const fades = smoke?.geometry.getAttribute('secFade');
      set.update(1.3);
      const shares = Array.from({ length: fades?.count ?? 0 }, (_, i) => fades?.getX(i) ?? -1);
      expect(shares.length).toBeGreaterThan(8);
      expect(shares.every((fade) => fade >= 0 && fade <= 1)).toBe(true);
      expect(Math.max(...shares)).toBeCloseTo(1, 6);
    } finally {
      set.dispose();
    }
  });

  it("stands Zé's chalkboard on the deck inside its footprint", () => {
    const set = buildStageSet();
    try {
      const board = set.group.getObjectByName('stage:grill-board') as Mesh | undefined;
      board?.geometry.computeBoundingBox();
      const box = board?.geometry.boundingBox ?? new Box3();
      const foot = STAGE_PROPS.find((prop) => prop.id === 'grill-board');
      expect(foot).toBeDefined();
      const [x0, z0, x1, z1] = foot?.rect ?? [0, 0, 0, 0];
      expect(box.min.x).toBeGreaterThanOrEqual(x0);
      expect(box.max.x).toBeLessThanOrEqual(x1);
      expect(box.min.z).toBeGreaterThanOrEqual(z0);
      expect(box.max.z).toBeLessThanOrEqual(z1);
      expect(box.min.y).toBeCloseTo(STAGE.deckY, 6);
      expect(box.max.y).toBeCloseTo(STAGE.deckY + (foot?.heightM ?? 0), 2);
      // Its front faces where the player comes from: Franchovy's table, west of it.
      const front = new Vector3(Math.sin(STAGE_BOARD.facing), 0, Math.cos(STAGE_BOARD.facing));
      expect(front.x).toBeLessThan(0);
    } finally {
      set.dispose();
    }
  });

  it("writes Zé's menu on the board in chalk, sats only", () => {
    const written: string[] = [];
    const g = {
      fillRect: () => {},
      drawImage: () => {},
      fillText: (text: string) => written.push(text),
    } as unknown as CanvasRenderingContext2D;
    paintGrillBoard(g, null);
    expect(written).toEqual([
      'ZÉ ESPETADA',
      'Espetada', '14,000',
      'Bolo do caco', '3,000',
      'Poncha', '3,000',
      'SATS ONLY', 'stories accepted',
    ]);
  });

  it('fades a smoke puff in over the coals, holds it, and fades it out at the top', () => {
    expect(puffFade(0)).toBe(0);
    expect(puffFade(0.02)).toBeGreaterThan(0);
    expect(puffFade(0.02)).toBeLessThan(1);
    expect(puffFade(0.3)).toBe(1);
    expect(puffFade(0.6)).toBe(1);
    expect(puffFade(0.9)).toBeLessThan(1);
    expect(puffFade(0.9)).toBeGreaterThan(puffFade(0.97));
    expect(puffFade(1)).toBe(0);
  });

  it('rises straight off the coals before the breeze leans the smoke', () => {
    expect(puffLean(0)).toBe(0);
    expect(puffLean(0.1)).toBe(0);
    expect(puffLean(0.3)).toBeGreaterThan(0);
    expect(puffLean(0.3)).toBeLessThan(puffLean(0.6));
    expect(puffLean(1)).toBe(1);
  });

  it('turns a puff from dark over the coals to pale and lit higher up', () => {
    expect(puffTint(0)).toBe(0);
    expect(puffTint(0.2)).toBeGreaterThan(0);
    expect(puffTint(0.2)).toBeLessThan(1);
    expect(puffTint(0.2)).toBeLessThan(puffTint(0.25));
    expect(puffTint(0.5)).toBe(1);
    expect(puffTint(1)).toBe(1);
  });

  it('mounts the deck and its colliders, and takes them out again', () => {
    const grid = bay();
    const stage = installStage(grid);
    const physics = createPhysicsWorld(grid, []);
    const scene = new Scene();
    try {
      const before = physics.world.colliders.len();
      stage?.mount(scene, physics);
      stage?.mount(scene, physics);
      expect(stage?.mounted).toBe(true);
      expect(physics.world.colliders.len()).toBe(before + stageBoxes().length);
      expect(scene.getObjectByName('stage')).toBeDefined();
      expect(physics.groundBelow(STAGE.exit.x, STAGE.exit.z, STAGE.deckY)).toBeCloseTo(4, 3);
      expect(stage?.debug.budget()?.drawCalls).toBe(6);
      const glow = (): boolean => scene.getObjectByName('stage:glow')?.visible ?? false;
      expect(glow()).toBe(false);
      stage?.setLamps(1);
      expect(glow()).toBe(true);
      stage?.unmount();
      expect(stage?.mounted).toBe(false);
      expect(physics.world.colliders.len()).toBe(before);
      expect(scene.getObjectByName('stage')).toBeUndefined();
      // The deck stays walkable ground: whoever still stands there is not dropped in the sea.
      expect(heightAt(grid, STAGE.exit.x, STAGE.exit.z)).toBe(STAGE.deckY);
      // The lamps keep their level for the next mount.
      stage?.mount(scene, physics);
      expect(glow()).toBe(true);
      expect(physics.world.colliders.len()).toBe(before + stageBoxes().length);
    } finally {
      physics.dispose();
    }
  });

  it('stops the taxi on the deck lane for a call from the deck, and nowhere else', () => {
    const grid = bay();
    const stage = installStage(grid);
    const lane = STAGE.pickup;
    for (const [, at] of spots()) expect(stage?.taxiStop(at.x, at.z)).toEqual(lane);
    expect(stage?.taxiStop(STAGE.rect[0] - 1, 832.5)).toBeNull();
    expect(stage?.taxiStop(0, 0)).toBeNull();
    // The taxi pulls up along the lane over the open deck, clear of every footprint, its nose
    // 2.5 m past the stop.
    expect(Math.hypot(lane.dx, lane.dz)).toBeCloseTo(1, 6);
    const reach = reachableFrom(grid, STAGE.exit);
    for (let along = -TAXI.approachM; along <= 2.5; along += 0.5) {
      for (const side of [-0.9, 0, 0.9]) {
        const x = lane.x + lane.dx * along - lane.dz * side;
        const z = lane.z + lane.dz * along + lane.dx * side;
        expect(bumps(x, z, 0), `${x}, ${z}`).toBe(false);
        expect(reach(x, z), `${x}, ${z}`).toBe(true);
      }
    }
    // The taxi takes the lane over any street: no "no road here" on the deck, and it comes in
    // straight down the lane, never along the bay's streets through the houses.
    const at = STAGE.exit;
    const stop = pickupStop({
      at,
      lane: stage?.taxiStop(at.x, at.z) ?? null,
      road: null,
      lastDrop: null,
      dropM: TAXI.dropPickupM,
      roadAt: () => null,
    });
    expect(stop).toEqual({ ...lane, staged: true });
    const ok = { unlocked: true, riding: false, busy: false, destinations: 2 };
    expect(refusal({ ...ok, roadNear: stop !== null })).toBeNull();
    const streets = [{ x: 0, z: 0 }, { x: -2000, z: 900 }, { x: lane.x, z: lane.z }];
    const path = stop ? approachPath(stop, streets, TAXI.approachM) : [];
    expect(path).toHaveLength(2);
    for (const p of path) expect(isWalkable(grid, p.x, p.z), `${p.x}, ${p.z}`).toBe(true);
    // The game's taxi asks the installed stage first.
    const taxi = readFileSync(new URL('../src/taxi/index.ts', import.meta.url), 'utf8');
    expect(taxi).toContain('lane: installedStage()?.taxiStop(at.x, at.z) ?? null,');
  });

  it('starts the barbecue steps on the open deck: the exit, at the grill, beside the lane', () => {
    const grid = bay();
    installStage(grid);
    const reach = reachableFrom(grid, STAGE.exit);
    const startOf = (id: string) => OBJECTIVES.find((def) => def.id === id)?.startAt;
    expect(startOf('follow-smoke')).toEqual(STAGE.exit);
    for (const id of ON_STAGE) {
      const at = startOf(id);
      expect(at, id).toBeDefined();
      if (!at) continue;
      expect(isWalkable(grid, at.x, at.z), id).toBe(true);
      expect(bumps(at.x, at.z), id).toBe(false);
      expect(reach(at.x, at.z), id).toBe(true);
    }
    // At the grill the camera looks at Zé; the taxi start keeps off the lane it pulls up on.
    const grill = startOf('pay-poncha');
    const ze = STAGE_SPOTS.ze;
    if (grill) {
      const dx = ze.x - grill.x;
      const dz = ze.z - grill.z;
      const to = Math.hypot(dx, dz);
      // Camera forward is (-sin yaw, -cos yaw).
      const ahead = -Math.sin(grill.yaw) * dx - Math.cos(grill.yaw) * dz;
      expect(ahead / to).toBeGreaterThan(0.95);
      expect(to).toBeLessThan(5);
    }
    const kerb = startOf('taxi-home');
    expect(Math.abs((kerb?.z ?? STAGE.pickup.z) - STAGE.pickup.z)).toBeGreaterThan(2);
  });

  it('stands the set while the barbecue runs: from the cut, or once a reload is there', () => {
    const grid = bay();
    const stage = installStage(grid);
    const physics = createPhysicsWorld(grid, []);
    const scene = new Scene();
    const listeners = new Set<(id: string) => void>();
    // On the Walk, by the Lido gate, when the cut to Câmara is asked.
    const player = { x: -1657.5, z: 2349.5, riding: false };
    const cuts: Week1Cut[] = [];
    const ctx = {
      scene,
      physics,
      // Nobody to stage: the cast has its own test (monday-bbq.test.ts).
      npcs: { list: () => [] },
      story: {
        objective: () => null,
        onStart(listener: (id: string) => void): () => void {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
      player: () => player,
      flags: createW1Flags(null),
      say: () => {},
      toast: () => {},
      setTime: () => {},
      cut: (shot: Week1Cut) => (cuts.push(shot), Promise.resolve()),
    } as unknown as Week1Context;
    const start = (id: string): void => {
      for (const listener of [...listeners]) listener(id);
    };
    const glow = (): number | null => {
      const mesh = scene.getObjectByName('stage:glow') as Mesh | undefined;
      const material = mesh?.material as { opacity: number } | undefined;
      return mesh?.visible && material ? material.opacity : null;
    };
    const bbq = createBbq(ctx);
    try {
      start('follow-rabbit');
      bbq.update(0.1, false);
      expect(stage?.mounted).toBe(false);
      // The cut is asked at the end of the Walk: the set goes up as the screen goes black (the
      // hub holds the parts while a cut runs), and the cut lands at the exit.
      expect(bbq.act('camara-cut')).toBe(true);
      expect(stage?.mounted).toBe(true);
      expect(glow()).toBe(BBQ_LAMPS.dusk);
      expect(cuts[0]).toMatchObject({ x: STAGE.exit.x, z: STAGE.exit.z, yaw: STAGE.exit.yaw });
      Object.assign(player, { x: STAGE.exit.x, z: STAGE.exit.z });
      for (const id of ON_STAGE) {
        start(id);
        bbq.update(0.1, false);
        expect(stage?.mounted, id).toBe(true);
      }
      expect(bbq.act('evening')).toBe(true);
      expect(glow()).toBe(BBQ_LAMPS.evening);
      // Home and in bed: the set comes down, the ground overlay stays.
      start('sleep-mon');
      bbq.update(0.1, false);
      expect(stage?.mounted).toBe(false);
      expect(scene.getObjectByName('stage')).toBeUndefined();
      expect(heightAt(grid, STAGE.exit.x, STAGE.exit.z)).toBe(STAGE.deckY);
      // A reload at the grill: the director puts the player at the step's start.
      start('pay-poncha');
      const grill = OBJECTIVES.find((def) => def.id === 'pay-poncha')?.startAt;
      Object.assign(player, { x: grill?.x, z: grill?.z });
      bbq.update(0.1, false);
      expect(stage?.mounted).toBe(true);
      expect(glow()).toBe(BBQ_LAMPS.dusk);
    } finally {
      bbq.dispose();
    }
    expect(stage?.mounted).toBe(false);
    start('follow-smoke');
    expect(listeners.size).toBe(0);
  });

  it('answers with the collage ground around the deck once mounted', () => {
    const grid = bay();
    const stage = installStage(grid);
    const physics = createPhysicsWorld(grid, []);
    const scene = new Scene();
    try {
      const west = { x: STAGE.rect[0] - 20, z: 830 };
      expect(heightAt(grid, west.x, west.z)).toBe(STAGE.deckY);
      registerIslandControl(scene, collageAt(9.5));
      stage?.mount(scene, physics);
      expect(heightAt(grid, west.x, west.z)).toBe(9.5);
      expect(heightAt(grid, STAGE.exit.x, STAGE.exit.z)).toBe(STAGE.deckY);
      expect(stage?.debug.probe(west.x, west.z)).toMatchObject({ heightAt: 9.5, walkable: false,
        collage: 9.5 });
      expect(heightAt(grid, STAGE.rect[0] - STAGE.reachM - 1, 830)).toBe(5);
    } finally {
      physics.dispose();
    }
  });

  it('walks the player over the deck and stops it at the north-west block', () => {
    const grid = bay();
    const stage = installStage(grid);
    const physics = createPhysicsWorld(grid, []);
    stage?.mount(new Scene(), physics);
    const player = createPlayerController(physics, grid, STAGE.exit.x, STAGE.exit.z);
    const dt = 1 / 60;
    try {
      for (let i = 0; i < 120; i += 1) {
        player.update(dt, { x: 1, z: 0, sprint: false });
        physics.step(dt);
      }
      expect(player.state.x).toBeGreaterThan(STAGE.exit.x + 6);
      expect(player.state.y).toBeCloseTo(STAGE.deckY, 1);
      expect(player.teleport(-3760, 831)).toBe(true);
      for (let i = 0; i < 180; i += 1) {
        player.update(dt, { x: 0, z: -1, sprint: true });
        physics.step(dt);
      }
      expect(player.state.z).toBeGreaterThan(STAGE.blocks.northWest[3]);
      expect(player.state.z).toBeLessThan(STAGE.blocks.northWest[3] + 1);
      expect(player.state.y).toBeCloseTo(STAGE.deckY, 1);
    } finally {
      player.dispose();
      physics.dispose();
    }
  });
});

describe('the backdrop around a staged set', () => {
  /** A cone island 1500 m high and 12 km wide on an 80 m raster, sea around it. */
  function island(): BackdropGrid {
    const cols = 321;
    const rows = 257;
    const cellM = 80;
    const x0 = -((cols - 1) * cellM) / 2;
    const z0 = -((rows - 1) * cellM) / 2;
    const heights = new Float32Array(cols * rows);
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const r = Math.hypot(x0 + col * cellM, z0 + row * cellM);
        heights[row * cols + col] = Math.max(1500 - r * 0.25, 0);
      }
    }
    return { cols, rows, cellM, x0, z0, heights, seaLevel: 0 };
  }
  const BAY = { halfX: 1000, halfZ: 1200, heightAt: () => 200 };

  it('gives the tiles next to a focus stride 1 on a small budget', () => {
    const grid = island();
    const surface = prepareSurface(grid, BAY);
    const focus: Rect = [-5000, -200, -4930, -165];
    const span = TILE_CELLS * grid.cellM;
    const tile = Math.floor((-5000 - grid.x0) / span) +
      Math.floor((-200 - grid.z0) / span) * Math.ceil((grid.cols - 1) / TILE_CELLS);
    const plain = planTiles(grid, surface, BAY, 1500, true, []);
    expect(plain.strides[tile]).toBeGreaterThan(1);
    const focused = planTiles(grid, surface, BAY, 1500, true, [focus]);
    expect(focused.strides[tile]).toBe(1);
    expect(focused.triangles).toBeGreaterThan(plain.triangles);
    const others = [...focused.strides].filter((_, t) => t !== tile);
    expect(others).toEqual([...plain.strides].filter((_, t) => t !== tile));
  });

  it('takes the installed stage as its focus', () => {
    const grid = island();
    const surface = prepareSurface(grid, BAY);
    const before = planTiles(grid, surface, BAY, 1500);
    installStage(bay());
    try {
      expect(planTiles(grid, surface, BAY, 1500).triangles).toBeGreaterThan(before.triangles);
    } finally {
      installedStage()?.dispose();
    }
    expect(planTiles(grid, surface, BAY, 1500).triangles).toBe(before.triangles);
  });

  it('sinks slivers of shore in a sink rectangle with the sea, and only there', () => {
    // A row of sea with two slivers 0.6 m high and one real bank 4 m high.
    const cols = 9;
    const rows = 5;
    const heights = new Float32Array(cols * rows).fill(-3);
    const node = (col: number) => 2 * cols + col;
    heights[node(1)] = 0.6;
    heights[node(4)] = 0.6;
    heights[node(6)] = 4;
    const grid: BackdropGrid = { cols, rows, cellM: 25, x0: 0, z0: 0, heights, seaLevel: 0 };
    const sink: Rect = [75, 0, 175, 100];
    const seabed = grid.seaLevel - SEAM.seabedSinkM;
    const sunk = prepareSurface(grid, null, [sink]);
    expect(sunk.y[node(4)]).toBe(seabed);
    expect(sunk.land[node(4)]).toBe(0);
    expect(sunk.y[node(6)]).toBeCloseTo(4, 6);
    expect(sunk.land[node(6)]).toBe(1);
    expect(sunk.y[node(1)]).toBeCloseTo(0.6, 6);
    expect(sunk.y[node(0)]).toBe(seabed);
    const plain = prepareSurface(grid, null, []);
    expect(plain.y[node(4)]).toBeCloseTo(0.6, 6);
    expect(plain.land[node(4)]).toBe(1);
  });

  it('sinks the basin chains of the spike but not the deck row', () => {
    for (const [x, z] of [[-3725, 875], [-3725, 925], [-3700, 1000], [-3700, 1025],
      [-3800, 1050]]) {
      expect(inRect(STAGE.basin, x, z), `${x}, ${z}`).toBe(true);
    }
    for (const [x, z] of [[-3725, 850], [-3775, 850], [-3650, 900]]) {
      expect(inRect(STAGE.basin, x, z), `${x}, ${z}`).toBe(false);
    }
  });

  it('grows no clumps on a staged set', () => {
    const cols = 200;
    const rows = 40;
    const grid: BackdropGrid = { cols, rows, cellM: 25, x0: 0, z0: -500,
      heights: new Float32Array(cols * rows).fill(300), seaLevel: 0 };
    const cover = new Uint8Array(cols * rows).fill(COVER.laurel);
    const focus: Rect = [2000, 0, 2070, 35];
    const open = clumpKindAt(grid, cover, null, { halfX: 1000, halfZ: 1000 }, 120, () => false,
      []);
    const kept = clumpKindAt(grid, cover, null, { halfX: 1000, halfZ: 1000 }, 120, () => false,
      [focus]);
    const inside = [[2035, 17], [2001, 1], [2069, 34], [1998, 17], [2072, 17]];
    expect(inside.some(([x, z]) => open(x, z) >= 0)).toBe(true);
    for (const [x, z] of inside) expect(kept(x, z)).toBe(-1);
    for (const [x, z] of [[1990, 17], [2080, 17], [2035, -10], [2035, 45]]) {
      expect(kept(x, z)).toBe(open(x, z));
    }
  });
});
