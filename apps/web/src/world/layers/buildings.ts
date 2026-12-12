import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Frustum,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  Vector3,
} from 'three';
import { CONFIG, type Quality } from '../../config';
import { dressStreetFronts } from './buildings/streets';
import {
  drawingHeightPx,
  pixelsPerMetreAt1m,
  REFERENCE_VIEW,
  steadyViewScale,
  viewScale,
} from '../../render/screenLod';
import { getTextureSet, type TextureSet } from '../../render/textures';
import { ChunkGroup, groupByChunk, type Chunk } from '../chunks';
import type { Layer, WorldContext } from '../context';
import type { Building, Vec2 } from '../format';
import { worldZones } from '../zones';
import { LANDMARK_KIND } from './landmarks/sites';
import {
  applyBuildingTextures,
  createBuildingFadeMaterials,
  createBuildingMaterial,
  type BuildingTextures,
  type BuildingUniforms,
} from './buildings/material';
import {
  buildBuildingMesh,
  buildingSizeM,
  linkNeighbours,
  planBuilding,
  type BuildingArrays,
  type BuildingPlan,
} from './buildings/mesher';
import {
  facingSectors,
  WALL_SECTORS,
  sectorIndex,
  sectorRange,
  type GroundRect,
  type SectorIndex,
} from './buildings/sectors';
import { Surface, type Zoning } from './buildings/style';

/** Time budget per frame for building detail meshes on demand, milliseconds. */
const BUILD_BUDGET_MS = 6;
/** A detail mesh is freed once its chunk is this many times its range away. */
const RELEASE_FACTOR = 2.5;
/** Chunks per side that share one far mesh: distant town costs one draw call per block. */
const BLOCK_CHUNKS = 4;
/** A block takes over once it is this many times lod.midM away, and hands back below. */
const BLOCK_ENTER = 1.25;
const BLOCK_LEAVE = 1.12;
/**
 * A block draws its far massing (mesher detail 3) beyond this distance, metres in the
 * reference view (render/screenLod), scaled with the view: a 10 m house is then 9 px wide
 * and the rise of its roof under two pixels.
 */
export const FAR_MASSING_M = 1300;
/** Relative band around FAR_MASSING_M in which a block keeps its level. */
export const FAR_MASSING_BAND = 0.07;
/** Buildings smaller than this on screen at FAR_MASSING_M are left out of the far massing. */
export const FAR_MASSING_MIN_PX = 2.5;
/** Seconds of the dithered cross-fade between the two massing levels of a block. */
export const FAR_FADE_S = 0.6;

/** Smallest building, metres, that the far massing still draws. */
export function farMassingMinSizeM(): number {
  const perMetre = pixelsPerMetreAt1m(REFERENCE_VIEW.heightPx, REFERENCE_VIEW.fovDeg);
  return (FAR_MASSING_MIN_PX * FAR_MASSING_M) / perMetre;
}

/** Whether a block at a distance draws its far massing, with hysteresis. */
export function isFarMassingShown(distance: number, farM: number, shown: boolean): boolean {
  return distance > farM * (shown ? 1 - FAR_MASSING_BAND : 1 + FAR_MASSING_BAND);
}

/** The texture sets are looked up again this often: files replace generated pixels, seconds. */
const TEXTURE_REFRESH_S = 1;
/** Below this sun height the painted window shadows are off. */
const MIN_SUN_HEIGHT = 0.03;

function textureSet(names: readonly string[], quality: Quality): TextureSet {
  for (const name of names) {
    try {
      return getTextureSet(name, quality);
    } catch {
      continue;
    }
  }
  return getTextureSet('plaster', quality);
}

/** Texture sets of the building material; names the registry does not know fall back. */
export function buildingTextures(quality: Quality): BuildingTextures {
  return {
    wall: textureSet(['plaster'], quality),
    stone: textureSet(['stone_wall', 'basalt_rock', 'cobble_basalt'], quality),
    roof: textureSet(['roof_tile'], quality),
    roofB: textureSet(['roof_tile_b', 'roof_tile'], quality),
  };
}

/** Key that is equal for two buildings drawn on the same outline (duplicates in the data). */
export function outlineKey(building: Building): string {
  const first = building.ring[0] ?? [0, 0];
  const mid = building.ring[building.ring.length >> 1] ?? first;
  return `${building.ring.length}:${first[0]},${first[1]}:${mid[0]},${mid[1]}`;
}

/**
 * Whether a block of far massing shows at a camera distance: beyond the hand-over from its
 * chunks (with hysteresis) and inside farM, where the chunks themselves end.
 */
export function isBlockShown(
  distance: number,
  midM: number,
  farM: number,
  active: boolean,
): boolean {
  return distance / midM > (active ? BLOCK_LEAVE : BLOCK_ENTER) && distance < farM;
}


/** Mask of all wall sectors. */
const ALL_SECTORS = (1 << WALL_SECTORS) - 1;

/** Share of the layer budget the far blocks may fill; a shown block keeps the full budget. */
const BLOCK_BUDGET_SHARE = 0.95;

/** A far block that wants to show: its triangles in view and its distance, metres. */
export interface BlockDemand {
  triangles: number;
  distance: number;
  /** Drawn in the last frame; such a block may use the full budget (hysteresis). */
  drawn: boolean;
}

/**
 * Which far blocks to draw so that the layer stays within its triangle budget: nearest first,
 * a block is dropped once it would not fit beside what is already in view (`used`). Blocks out
 * of view (0 triangles) are always drawn. Returns one flag per block, in input order.
 */
export function fitBlocksToBudget(
  demands: readonly BlockDemand[],
  used: number,
  budget: number,
): boolean[] {
  const order = demands.map((_, index) => index);
  order.sort((a, b) => demands[a].distance - demands[b].distance);
  const drawn = demands.map(() => false);
  let total = used;
  for (const index of order) {
    const demand = demands[index];
    const limit = demand.drawn ? budget : budget * BLOCK_BUDGET_SHARE;
    if (demand.triangles > 0 && total + demand.triangles > limit) continue;
    total += demand.triangles;
    drawn[index] = true;
  }
  return drawn;
}

/** One massing level of a block: its mesh and its index sorted by wall direction. */
interface BlockLevel {
  mesh: Mesh;
  sectors: SectorIndex;
  /** Draw range per mask of facing sectors, filled on demand. */
  ranges: Map<number, { start: number; count: number }>;
}

/** Far massing of several chunks: one mesh per level, one of them drawn (two in a fade). */
interface Block {
  /** Massing (detail 2) and far massing (detail 3). */
  levels: [BlockLevel, BlockLevel];
  /** Index of the level shown. */
  level: 0 | 1;
  /** In the running cross-fade, towards `level`. */
  fading: boolean;
  rect: GroundRect;
  box: Box3;
  members: Chunk[];
  /** Beyond the hand-over distance: its chunks are hidden. */
  active: boolean;
  /** Drawn in the last frame (active and within the budget). */
  drawn: boolean;
  distance: number;
}

/** Triangles a mesh with world-space vertices draws if its bounding sphere is in the frustum. */
function trianglesInView(mesh: Mesh, frustum: Frustum): number {
  const sphere = mesh.geometry.boundingSphere;
  if (sphere && !frustum.intersectsSphere(sphere)) return 0;
  const all = mesh.geometry.index?.count ?? 0;
  return Math.floor(Math.min(all, mesh.geometry.drawRange.count) / 3);
}

interface ChunkState {
  chunk: Chunk;
  plans: BuildingPlan[];
  /** Holders of detail level 0 and 1; they show the far mesh until their own mesh exists. */
  holders: [Group, Group];
  built: [boolean, boolean];
  far: Mesh;
  /** The massing sorted by wall direction, and its draw range per mask of facing sectors. */
  sectors: SectorIndex;
  ranges: Map<number, { start: number; count: number }>;
  rect: GroundRect;
  /** The same for the simplified level (detail 1) while it is built. */
  midSectors: SectorIndex | null;
  midRanges: Map<number, { start: number; count: number }>;
}

/** Wrap mesher output into a BufferGeometry with the attributes the building shader reads. */
export function buildingGeometry(arrays: BuildingArrays): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(arrays.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(arrays.normals, 3, true));
  geometry.setAttribute('uv', new BufferAttribute(arrays.uvs, 2));
  geometry.setAttribute('aParams', new BufferAttribute(arrays.params, 4));
  geometry.setAttribute('aStyle', new BufferAttribute(arrays.styles, 4));
  geometry.setAttribute('aTint', new BufferAttribute(arrays.tints, 4, true));
  geometry.setAttribute('aAccent', new BufferAttribute(arrays.accents, 4, true));
  geometry.setAttribute('aBay', new BufferAttribute(arrays.bays, 4));
  geometry.setIndex(new BufferAttribute(arrays.indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Keep rail panels in the colour pass and draw just the solid prefix for sun shadows. */
function prepareBuildingShadows(mesh: Mesh, { indices, styles }: BuildingArrays): void {
  const railIndices: number[] = [];
  let solid = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    const surface = styles[a * 4] % 16;
    if (surface === Surface.Rail || surface === Surface.GlassRail) {
      railIndices.push(a, b, c);
    } else {
      indices[solid++] = a;
      indices[solid++] = b;
      indices[solid++] = c;
    }
  }
  if (railIndices.length === 0) return;
  indices.set(railIndices, solid);
  mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, solid);
  mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, Infinity);
}

/** Share of windows that are lit for a time of day and daylight level. */
export function litWindowShare(hours: number, daylight: number): number {
  const dark = 1 - MathUtils.smoothstep(daylight, 0.15, 0.75);
  let share = 0.42;
  if (hours < 12) {
    share = hours < 1 ? MathUtils.lerp(0.34, 0.14, hours) : 0.1;
    if (hours > 5.5) share = MathUtils.lerp(0.1, 0.28, Math.min(1, (hours - 5.5) / 1.5));
  } else if (hours > 22.5) {
    share = MathUtils.lerp(0.42, 0.34, (hours - 22.5) / 1.5);
  }
  return dark * share;
}

/** Massing of one chunk: its plans and the far mesh (detail 2). */
interface PlannedChunk {
  key: string;
  plans: BuildingPlan[];
  far: BuildingArrays;
  sectors: SectorIndex;
}

/** The planned town: depends on the world data only, so it survives setQuality. */
interface PlannedTown {
  buckets: PlannedChunk[];
  /** Massing and far massing of blocks of chunks; members index into buckets. */
  blocks: {
    key: string;
    members: number[];
    levels: [BuildingArrays, BuildingArrays];
    sectors: [SectorIndex, SectorIndex];
  }[];
}

const TOWNS = new WeakMap<object, PlannedTown>();

/** Plan all buildings and their far massing once per world; later calls reuse it. */
function plannedTown(ctx: WorldContext): PlannedTown {
  const cached = TOWNS.get(ctx.data);
  if (cached) return cached;
  const zoning: Zoning = {
    zones: worldZones(ctx.data.meta.origin),
    places: ctx.data.locations.map((location): Vec2 => [location.x, location.z]),
    groundAt: ctx.heightAt,
    seaLevel: ctx.data.meta.sea_level_m,
  };
  const worldSeed = ctx.rng('buildings').int(0x7fffffff);
  const plans: BuildingPlan[] = [];
  const seen = new Set<string>();
  for (const building of ctx.data.buildings) {
    // Landmarks draw their own buildings; their footprints only collide.
    if (building.kind === LANDMARK_KIND) continue;
    const key = outlineKey(building);
    if (seen.has(key)) continue;
    seen.add(key);
    const foundationM = CONFIG.physics.foundationM;
    const plan = planBuilding(building, ctx.heightAt, foundationM, zoning, worldSeed);
    if (plan) plans.push(plan);
  }
  linkNeighbours(plans);
  dressStreetFronts(plans, ctx.data.roads);
  const chunks = groupByChunk(plans, (plan) => plan, CONFIG.world.chunkSizeM);
  const buckets = chunks.map((bucket) => {
    const far = buildBuildingMesh(bucket.items, 2, ctx.heightAt);
    const sectors = sectorIndex(far.positions, far.indices);
    far.indices = sectors.indices;
    return { key: bucket.key, plans: bucket.items, far, sectors };
  });
  const byBlock = new Map<string, { plans: BuildingPlan[]; members: number[] }>();
  chunks.forEach((bucket, index) => {
    const bx = Math.floor(bucket.cx / BLOCK_CHUNKS);
    const key = `${bx}:${Math.floor(bucket.cz / BLOCK_CHUNKS)}`;
    let entry = byBlock.get(key);
    if (!entry) {
      entry = { plans: [], members: [] };
      byBlock.set(key, entry);
    }
    entry.plans.push(...bucket.items);
    entry.members.push(index);
  });
  const blocks: PlannedTown['blocks'] = [];
  const minSizeM = farMassingMinSizeM();
  for (const [key, entry] of byBlock) {
    if (entry.members.length < 2) continue;
    const massing = buildBuildingMesh(entry.plans, 2, ctx.heightAt);
    const far = buildBuildingMesh(
      entry.plans.filter((plan) => buildingSizeM(plan) >= minSizeM),
      3,
      ctx.heightAt,
    );
    const sectors: [SectorIndex, SectorIndex] = [
      sectorIndex(massing.positions, massing.indices),
      sectorIndex(far.positions, far.indices),
    ];
    massing.indices = sectors[0].indices;
    far.indices = sectors[1].indices;
    blocks.push({ key, members: entry.members, levels: [massing, far], sectors });
  }
  const town = { buckets, blocks };
  TOWNS.set(ctx.data, town);
  return town;
}

/**
 * Buildings: chunks of 256 m with three detail levels and one draw call each. Detail meshes
 * are built on demand, nearest first; until then a chunk shows its massing. Far away, blocks
 * of 4 x 4 chunks draw their massing in one call, further out a far massing (cross-faded by
 * dither), and of either only the walls that can face the camera.
 */
export function createBuildingsLayer(): Layer {
  let group: ChunkGroup | null = null;
  let material: MeshStandardMaterial | null = null;
  let fade: ReturnType<typeof createBuildingFadeMaterials> | null = null;
  /** Progress of the running cross-fade of block levels, -1 when none runs. */
  let fadeProgress = -1;
  /** Factor of the view on FAR_MASSING_M, 1 in the reference view. */
  let view = 0;
  let uniforms: BuildingUniforms | null = null;
  let sets: BuildingTextures | null = null;
  let sinceRefresh = 0;
  let states: ChunkState[] = [];
  let blocks: Block[] = [];
  /** Farthest distance at which chunks and blocks draw, metres. */
  let farLimit = Infinity;
  const closest = new Vector3();
  let groundAt: ((x: number, z: number) => number) | null = null;
  const frustum = new Frustum();
  const projection = new Matrix4();

  function buildDetail(state: ChunkState, detail: 0 | 1): void {
    if (!material || !groundAt) return;
    const arrays = buildBuildingMesh(state.plans, detail, groundAt);
    // The simplified level starts beyond the shadow range (lod.nearM is larger on every
    // tier): it casts no shadow, so it too can leave out the walls that face away.
    if (detail === 1) {
      state.midSectors = sectorIndex(arrays.positions, arrays.indices);
      arrays.indices = state.midSectors.indices;
      state.midRanges.clear();
    }
    const mesh = new Mesh(buildingGeometry(arrays), material);
    mesh.name = `buildings-${state.chunk.key}-lod${detail}`;
    mesh.castShadow = detail === 0;
    mesh.receiveShadow = true;
    if (mesh.castShadow) prepareBuildingShadows(mesh, arrays);
    const holder = state.holders[detail];
    holder.clear();
    holder.add(mesh);
    state.built[detail] = true;
  }

  /** Free a detail mesh that is far out of range; its holder shows the massing again. */
  function releaseDetail(state: ChunkState, detail: 0 | 1): void {
    const holder = state.holders[detail];
    for (const child of holder.children) (child as Mesh).geometry.dispose();
    holder.clear();
    const proxy = new Mesh(state.far.geometry, state.far.material);
    proxy.receiveShadow = true;
    holder.add(proxy);
    state.built[detail] = false;
    if (detail === 1) state.midSectors = null;
  }

  return {
    name: 'buildings',
    async init(ctx: WorldContext): Promise<void> {
      const town = plannedTown(ctx);

      sets = buildingTextures(ctx.quality);
      const created = createBuildingMaterial(sets, ctx.quality === 'low');
      material = created.material;
      uniforms = created.uniforms;
      const entrance = ctx.scene.getObjectByName('flat-door');
      if (entrance) entrance.getWorldPosition(uniforms.uFlatEntrance.value);
      fade = createBuildingFadeMaterials(material);
      fadeProgress = -1;
      view = 0;
      groundAt = ctx.heightAt;

      group = new ChunkGroup({ name: 'buildings', cullMarginM: 120 });
      const lod = ctx.settings.lod;
      farLimit = ctx.quality === 'low' ? lod.farM * 2.5 : Infinity;
      states = [];
      for (const bucket of town.buckets) {
        const far = new Mesh(buildingGeometry(bucket.far), material);
        far.name = `buildings-${bucket.key}-lod2`;
        far.receiveShadow = true;
        const holders: [Group, Group] = [new Group(), new Group()];
        for (const holder of holders) {
          const proxy = new Mesh(far.geometry, material);
          proxy.receiveShadow = true;
          holder.add(proxy);
        }
        const chunk = group.add(
          bucket.key,
          [
            { object: holders[0], maxDistance: lod.nearM },
            { object: holders[1], maxDistance: lod.midM },
            { object: far, maxDistance: farLimit },
          ],
          { bounds: far.geometry.boundingBox ?? undefined },
        );
        const box = far.geometry.boundingBox ?? new Box3();
        states.push({
          chunk,
          plans: bucket.plans,
          holders,
          built: [false, false],
          far,
          sectors: bucket.sectors,
          ranges: new Map(),
          rect: { minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z },
          midSectors: null,
          midRanges: new Map(),
        });
      }
      blocks = [];
      for (const planned of town.blocks) {
        const levels = planned.levels.map((arrays, index): BlockLevel => {
          const mesh = new Mesh(buildingGeometry(arrays), material ?? undefined);
          mesh.name = `buildings-block-${planned.key}${index === 1 ? '-far' : ''}`;
          mesh.receiveShadow = true;
          mesh.visible = false;
          group?.object.add(mesh);
          return { mesh, sectors: planned.sectors[index], ranges: new Map() };
        }) as [BlockLevel, BlockLevel];
        const box = levels[0].mesh.geometry.boundingBox?.clone() ?? new Box3();
        blocks.push({
          levels,
          level: 0,
          fading: false,
          rect: { minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z },
          box,
          members: planned.members.map((index) => states[index].chunk),
          active: false,
          drawn: false,
          distance: Infinity,
        });
      }
      ctx.scene.add(group.object);
    },
    update(dt: number, ctx: WorldContext): void {
      if (!group || !uniforms || !material) return;
      sinceRefresh += dt;
      if (sets && sinceRefresh > TEXTURE_REFRESH_S) {
        sinceRefresh = 0;
        sets = buildingTextures(ctx.quality);
        applyBuildingTextures(material, uniforms, sets);
        if (fade) {
          applyBuildingTextures(fade.appear, uniforms, sets);
          applyBuildingTextures(fade.leave, uniforms, sets);
        }
      }
      ctx.camera.updateMatrixWorld();
      projection.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      group.update(ctx.camera.position, frustum);

      const pending = states
        .filter((state) => {
          const level = state.chunk.active;
          return (level === 0 || level === 1) && !state.built[level];
        })
        .sort((a, b) => a.chunk.distance - b.chunk.distance);
      const start = performance.now();
      for (const state of pending) {
        buildDetail(state, state.chunk.active as 0 | 1);
        if (performance.now() - start > BUILD_BUDGET_MS) break;
      }

      const lod = ctx.settings.lod;
      for (const state of states) {
        const { active, distance } = state.chunk;
        if (state.built[0] && active !== 0 && distance > lod.nearM * RELEASE_FACTOR) {
          releaseDetail(state, 0);
        }
        if (state.built[1] && active !== 1 && distance > lod.midM * RELEASE_FACTOR) {
          releaseDetail(state, 1);
        }
      }

      view = steadyViewScale(view, viewScale(drawingHeightPx(ctx.renderer, ctx.renderScale), ctx.camera.fov));
      if (fadeProgress >= 0) fadeProgress += dt / FAR_FADE_S;
      const fadeDone = fadeProgress >= 1;
      const eye = ctx.camera.position;
      // A chunk that shows its massing draws only the walls that can face the camera; while
      // the massing stands in for a detail mesh nearby, all of it.
      for (const state of states) {
        if (state.chunk.active < 0) continue;
        const mask = state.chunk.active === 2 ? facingSectors(state.rect, eye.x, eye.z) : ALL_SECTORS;
        let range = state.ranges.get(mask);
        if (!range) {
          range = sectorRange(state.sectors, mask);
          state.ranges.set(mask, range);
        }
        state.far.geometry.setDrawRange(range.start, range.count);
        const mid = state.holders[1].children[0] as Mesh | undefined;
        if (state.chunk.active !== 1 || !state.built[1] || !state.midSectors || !mid) continue;
        const facing = facingSectors(state.rect, eye.x, eye.z);
        let midRange = state.midRanges.get(facing);
        if (!midRange) {
          midRange = sectorRange(state.midSectors, facing);
          state.midRanges.set(facing, midRange);
        }
        mid.geometry.setDrawRange(midRange.start, midRange.count);
      }
      const wanting: Block[] = [];
      /** Blocks in view that want the other level; they fade together once no fade runs. */
      const turning: Block[] = [];
      for (const block of blocks) {
        block.box.clampPoint(eye, closest);
        block.distance = closest.distanceTo(eye);
        block.active = isBlockShown(block.distance, lod.midM, farLimit, block.active);
        if (fadeDone) block.fading = false;
        if (!block.active) {
          for (const level of block.levels) level.mesh.visible = false;
          block.drawn = false;
          block.fading = false;
          continue;
        }
        for (const chunk of block.members) group.hideChunk(chunk);
        const far = isFarMassingShown(block.distance, FAR_MASSING_M * view, block.level === 1);
        if (far !== (block.level === 1) && !block.fading) {
          // Out of view or not drawn yet: nothing to fade, the level just changes.
          if (block.drawn && frustum.intersectsBox(block.box)) turning.push(block);
          else block.level = far ? 1 : 0;
        }
        wanting.push(block);
      }
      if (fadeDone) fadeProgress = -1;
      if (fadeProgress < 0 && turning.length > 0) {
        fadeProgress = 0;
        for (const block of turning) {
          block.level = block.level === 1 ? 0 : 1;
          block.fading = true;
        }
      }
      fade?.set(Math.min(Math.max(fadeProgress, 0), 1));
      // Only the walls that can face the camera are in the draw range.
      for (const block of wanting) {
        const mask = facingSectors(block.rect, eye.x, eye.z);
        for (const level of block.levels) {
          let range = level.ranges.get(mask);
          if (!range) {
            range = sectorRange(level.sectors, mask);
            level.ranges.set(mask, range);
          }
          level.mesh.geometry.setDrawRange(range.start, range.count);
        }
      }
      // The far blocks fill what the chunks leave of the budget, nearest first.
      let used = 0;
      for (const state of states) {
        const { active } = state.chunk;
        if (active < 0) continue;
        state.chunk.levels[active].object.traverse((node) => {
          if ((node as Mesh).isMesh && node.visible) used += trianglesInView(node as Mesh, frustum);
        });
      }
      // A block is a kilometre wide: the sphere around it reaches far past the edge of the
      // view, its box does not. Blocks cast no shadows, so a box out of view draws nothing.
      const demands = wanting.map((block) => ({
        triangles: frustum.intersectsBox(block.box)
          ? trianglesInView(block.levels[block.level].mesh, frustum)
          : 0,
        distance: block.distance,
        drawn: block.drawn,
      }));
      const fits = fitBlocksToBudget(demands, used, ctx.settings.layerTriangles.buildings);
      wanting.forEach((block, index) => {
        block.drawn = fits[index];
        const visible = block.drawn && demands[index].triangles > 0;
        block.levels.forEach((level, which) => {
          const shown = which === block.level;
          level.mesh.visible = visible && (shown || block.fading);
          if (!fade || !material) return;
          level.mesh.material = block.fading ? (shown ? fade.appear : fade.leave) : material;
        });
      });

      uniforms.uLit.value = litWindowShare(ctx.time.hours, ctx.env.daylight);
      uniforms.uSky.value
        .copy(ctx.env.horizonColor)
        .multiplyScalar(0.15 + 1.25 * ctx.env.daylight);
      const sun = ctx.env.sunDirection;
      if (sun.y > MIN_SUN_HEIGHT) uniforms.uSunDir.value.copy(sun).normalize();
      else uniforms.uSunDir.value.set(0, 1, 0);
    },
    dispose(): void {
      group?.dispose();
      group = null;
      material?.dispose();
      fade?.appear.dispose();
      fade?.leave.dispose();
      fade = null;
      material = null;
      uniforms = null;
      sets = null;
      states = [];
      blocks = [];
      groundAt = null;
    },
  };
}
