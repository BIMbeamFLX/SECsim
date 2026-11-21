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


/** Far massing of several chunks in one mesh. */
interface Block {
  mesh: Mesh;
  box: Box3;
  members: Chunk[];
  active: boolean;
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
        const plan = planBuilding(
          building,
          ctx.heightAt,
          CONFIG.physics.foundationM,
          zoning,
          worldSeed,
        );
        if (plan) plans.push(plan);
      }
      linkNeighbours(plans);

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
      const buckets = groupByChunk(plans, (plan) => plan, CONFIG.world.chunkSizeM);
      for (const bucket of buckets) {
        const far = new Mesh(
          buildingGeometry(buildBuildingMesh(bucket.items, 2, ctx.heightAt)),
          material,
        );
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
        states.push({ chunk, plans: bucket.items, holders, built: [false, false], far });
      }
      blocks = [];
      const byBlock = new Map<string, { plans: BuildingPlan[]; members: Chunk[] }>();
      buckets.forEach((bucket, i) => {
        const bx = Math.floor(bucket.cx / BLOCK_CHUNKS);
        const key = `${bx}:${Math.floor(bucket.cz / BLOCK_CHUNKS)}`;
        let entry = byBlock.get(key);
        if (!entry) {
          entry = { plans: [], members: [] };
          byBlock.set(key, entry);
        }
        entry.plans.push(...bucket.items);
        entry.members.push(states[i].chunk);
      });
      for (const [key, entry] of byBlock) {
        if (entry.members.length < 2) continue;
        const mesh = new Mesh(
          buildingGeometry(buildBuildingMesh(entry.plans, 2, ctx.heightAt)),
          material,
        );
        mesh.name = `buildings-block-${key}`;
        mesh.receiveShadow = true;
        mesh.visible = false;
        group.object.add(mesh);
        const box = mesh.geometry.boundingBox?.clone() ?? new Box3();
        blocks.push({ mesh, box, members: entry.members, active: false });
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

      for (const block of blocks) {
        block.box.clampPoint(ctx.camera.position, closest);
        const distance = closest.distanceTo(ctx.camera.position);
        block.active = isBlockShown(distance, lod.midM, farLimit, block.active);
        block.mesh.visible = block.active;
        if (!block.active) continue;
        for (const chunk of block.members) {
          if (chunk.active < 0) continue;
          chunk.levels[chunk.active].object.visible = false;
          chunk.active = -1;
        }
      }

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
