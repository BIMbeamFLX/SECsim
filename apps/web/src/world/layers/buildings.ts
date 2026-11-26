import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Frustum,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  type MeshDepthMaterial,
  type MeshStandardMaterial,
  Vector3,
} from 'three';
import { CONFIG, type Quality } from '../../config';
import { getTextureSet, type TextureSet } from '../../render/textures';
import { ChunkGroup, groupByChunk, type Chunk } from '../chunks';
import type { Layer, WorldContext } from '../context';
import type { Building, Vec2 } from '../format';
import { worldZones } from '../zones';
import { LANDMARK_KIND } from './landmarks/sites';
import {
  applyBuildingTextures,
  createBuildingDepthMaterial,
  createBuildingMaterial,
  type BuildingTextures,
  type BuildingUniforms,
} from './buildings/material';
import {
  buildBuildingMesh,
  linkNeighbours,
  planBuilding,
  type BuildingArrays,
  type BuildingPlan,
} from './buildings/mesher';
import type { Zoning } from './buildings/style';

/** Time budget per frame for building detail meshes on demand, milliseconds. */
const BUILD_BUDGET_MS = 6;
/** A detail mesh is freed once its chunk is this many times its range away. */
const RELEASE_FACTOR = 2.5;
/** Chunks per side that share one far mesh: distant town costs one draw call per block. */
const BLOCK_CHUNKS = 4;
/** A block takes over once it is this many times lod.midM away, and hands back below. */
const BLOCK_ENTER = 1.25;
const BLOCK_LEAVE = 1.12;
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

/** Far massing of several chunks in one mesh. */
interface Block {
  mesh: Mesh;
  box: Box3;
  members: Chunk[];
  /** Beyond the hand-over distance: its chunks are hidden. */
  active: boolean;
  /** Drawn in the last frame (active and within the budget). */
  drawn: boolean;
  distance: number;
}

/** Triangles of a mesh with world-space vertices if its bounding sphere is in the frustum. */
function trianglesInView(mesh: Mesh, frustum: Frustum): number {
  const sphere = mesh.geometry.boundingSphere;
  if (sphere && !frustum.intersectsSphere(sphere)) return 0;
  return Math.floor((mesh.geometry.index?.count ?? 0) / 3);
}

interface ChunkState {
  chunk: Chunk;
  plans: BuildingPlan[];
  /** Holders of detail level 0 and 1; they show the far mesh until their own mesh exists. */
  holders: [Group, Group];
  built: [boolean, boolean];
  far: Mesh;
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
}

/** The planned town: depends on the world data only, so it survives setQuality. */
interface PlannedTown {
  buckets: PlannedChunk[];
  /** Far massing of blocks of chunks; members index into buckets. */
  blocks: { key: string; members: number[]; arrays: BuildingArrays }[];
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
  const chunks = groupByChunk(plans, (plan) => plan, CONFIG.world.chunkSizeM);
  const buckets = chunks.map((bucket) => ({
    key: bucket.key,
    plans: bucket.items,
    far: buildBuildingMesh(bucket.items, 2, ctx.heightAt),
  }));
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
  for (const [key, entry] of byBlock) {
    if (entry.members.length < 2) continue;
    blocks.push({
      key,
      members: entry.members,
      arrays: buildBuildingMesh(entry.plans, 2, ctx.heightAt),
    });
  }
  const town = { buckets, blocks };
  TOWNS.set(ctx.data, town);
  return town;
}

/**
 * Buildings: chunks of 256 m with three detail levels and one draw call each. Detail meshes
 * are built on demand, nearest first; until then a chunk shows its massing. Far away, blocks
 * of 4 x 4 chunks draw their massing in one call.
 */
export function createBuildingsLayer(): Layer {
  let group: ChunkGroup | null = null;
  let material: MeshStandardMaterial | null = null;
  let depthMaterial: MeshDepthMaterial | null = null;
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
    const mesh = new Mesh(
      buildingGeometry(buildBuildingMesh(state.plans, detail, groundAt)),
      material,
    );
    mesh.name = `buildings-${state.chunk.key}-lod${detail}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (depthMaterial) mesh.customDepthMaterial = depthMaterial;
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
  }

  return {
    name: 'buildings',
    async init(ctx: WorldContext): Promise<void> {
      const town = plannedTown(ctx);

      sets = buildingTextures(ctx.quality);
      const created = createBuildingMaterial(sets);
      material = created.material;
      depthMaterial = createBuildingDepthMaterial();
      uniforms = created.uniforms;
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
        states.push({ chunk, plans: bucket.plans, holders, built: [false, false], far });
      }
      blocks = [];
      for (const planned of town.blocks) {
        const mesh = new Mesh(buildingGeometry(planned.arrays), material);
        mesh.name = `buildings-block-${planned.key}`;
        mesh.receiveShadow = true;
        mesh.visible = false;
        group.object.add(mesh);
        const box = mesh.geometry.boundingBox?.clone() ?? new Box3();
        blocks.push({
          mesh,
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

      const wanting: Block[] = [];
      for (const block of blocks) {
        block.box.clampPoint(ctx.camera.position, closest);
        block.distance = closest.distanceTo(ctx.camera.position);
        block.active = isBlockShown(block.distance, lod.midM, farLimit, block.active);
        if (!block.active) {
          block.mesh.visible = false;
          block.drawn = false;
          continue;
        }
        for (const chunk of block.members) group.hideChunk(chunk);
        wanting.push(block);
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
        triangles: frustum.intersectsBox(block.box) ? trianglesInView(block.mesh, frustum) : 0,
        distance: block.distance,
        drawn: block.drawn,
      }));
      const fits = fitBlocksToBudget(demands, used, ctx.settings.layerTriangles.buildings);
      wanting.forEach((block, index) => {
        block.drawn = fits[index];
        block.mesh.visible = block.drawn && demands[index].triangles > 0;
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
      depthMaterial?.dispose();
      material = null;
      depthMaterial = null;
      uniforms = null;
      sets = null;
      states = [];
      blocks = [];
      groundAt = null;
    },
  };
}
