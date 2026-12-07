/**
 * Draws the harbour and coast kit (kit.ts, placement in coast.ts): armour pieces from the rock
 * and tetrapod models in place of the stand-ins, quay props, pier-head lights, buoys riding the
 * swell, gulls, and the motor cruisers as one more BoatFleet. Each set is a pooled
 * InstancedMesh per level of detail. Each slot retains its last submitted item and transform.
 */
import {
  Color,
  DynamicDrawUsage,
  Euler,
  Frustum,
  Group,
  type IUniform,
  InstancedMesh,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  Quaternion,
  Sphere,
  Vector3,
} from 'three';
import type { Quality } from '../../../config';
import { extendMaterial, insertAfter } from '../../../render/shader';
import type { WorldContext } from '../../context';
import type { PierIndex, PierPlan } from '../../mesh/piers';
import type { QuaySolid } from '../../mesh/quay';
import { SHELTER, shelterAt } from '../sea/shelter';
import { FLOAT_WAVE_COUNT, swellAtDepth, waveHeightAt, waveSlopeAt } from '../sea/waves';
import type { ArmourSet } from './armour';
import { BOAT_SIZE, type BoatPlacement } from './boats';
import {
  ARMOUR_ROCKS,
  armourLook,
  assignLevels,
  type Buoy,
  GULLS,
  type GullPose,
  gullCells,
  gullPose,
  type HarbourLight,
  type LevelLimits,
  type Perch,
  perchTaken,
  planHarbourLights,
  planMarks,
  planMoorings,
  planPerches,
  planQuayProps,
  type QuayProp,
  roadBlocker,
} from './coast';
import { BoatFleet, extendBoatMaterial } from './fleet';
import type { Kit, KitAsset, KitName } from './kit';

/** Sets the harbour draws from the kit; the lighthouse, the large yacht and the small boats wait
 * for other places (the cape on the backdrop, quay berths), crate_wood_a for a better lod1. */
export const COAST_KIT_SETS: readonly KitName[] = [
  'rock_a',
  'rock_b',
  'rock_c',
  'rock_d',
  'tetrapod',
  'yacht_cruiser',
  'buoy_light',
  'marker_port',
  'marker_starboard',
  'mooring_buoy',
  'crate_wood_b',
  'crate_fish',
  'barrel_plastic',
  'barrel_steel',
  'lifebuoy_stand',
  'harbour_light_red',
  'harbour_light_green',
  'gull',
];

/** A stand-in armour mesh and the pieces it draws; the kit empties it when it takes over. */
export interface ArmourMesh {
  set: ArmourSet;
  mesh: InstancedMesh;
}

/** Amount and reach of the kit per quality tier; at its worst the armour stays within 40 % of
 * the harbour budget of the tier (tests/harbour-kit.test.ts). */
export const KIT_DETAIL: Record<
  Quality,
  {
    armour: LevelLimits;
    props: LevelLimits;
    marks: LevelLimits;
    gulls: number;
    perched: number;
    moorings: number;
    /** Gulls nearer than this use the detailed level, metres. */
    gullNearM: number;
  }
> = {
  low: {
    armour: { maxM: [10, 40, 150], maxCount: [4, 30, 120] },
    props: { maxM: [10, 35], maxCount: [12, 40] },
    marks: { maxM: [40, 400], maxCount: [4, 12] },
    gulls: 12,
    perched: 3,
    moorings: 4,
    gullNearM: 25,
  },
  medium: {
    armour: { maxM: [18, 70, 280], maxCount: [8, 60, 300] },
    props: { maxM: [18, 60], maxCount: [20, 90] },
    marks: { maxM: [70, 900], maxCount: [6, 20] },
    gulls: 24,
    perched: 4,
    moorings: 10,
    gullNearM: 45,
  },
  high: {
    armour: { maxM: [25, 100, 400], maxCount: [16, 100, 500] },
    props: { maxM: [30, 110], maxCount: [30, 140] },
    marks: { maxM: [120, 1500], maxCount: [8, 24] },
    gulls: 36,
    perched: 6,
    moorings: 16,
    gullNearM: 70,
  },
};

/** Light colours (linear, times intensity) and flash patterns (period, lit share) of the kit. */
const FLASH: Partial<Record<KitName, { colour: Color; periodS: number; lit: number }>> = {
  harbour_light_red: { colour: new Color(3.2, 0.25, 0.15), periodS: 4, lit: 0.25 },
  harbour_light_green: { colour: new Color(0.25, 3.0, 0.6), periodS: 4, lit: 0.25 },
  buoy_light: { colour: new Color(3.0, 2.4, 0.9), periodS: 5, lit: 0.2 },
};

/** Faces marked by aGlow emit colour times the value of glow (night and flash). */
function addKitGlow(
  material: MeshStandardMaterial,
  glow: IUniform<number>,
  colour: Color,
  key: string,
): void {
  extendMaterial(material, {
    key: `harbour-kit-glow:${key}`,
    uniforms: { uSecKitGlow: glow, uSecKitGlowColour: { value: colour } },
    edit(shader) {
      shader.vertexShader = insertAfter(
        insertAfter(
          shader.vertexShader,
          'common',
          'attribute float aGlow;\nvarying float vSecKitGlow;',
        ),
        'begin_vertex',
        'vSecKitGlow = aGlow;',
      );
      shader.fragmentShader = insertAfter(
        insertAfter(
          shader.fragmentShader,
          'common',
          'uniform float uSecKitGlow;\nuniform vec3 uSecKitGlowColour;\nvarying float vSecKitGlow;',
        ),
        'emissivemap_fragment',
        'totalEmissiveRadiance += uSecKitGlowColour * (vSecKitGlow * uSecKitGlow);',
      );
    },
  });
}

/** One item of a pool: the set it draws, its matrix, tint and bounding radius. */
interface PoolItem {
  set: number;
  matrix: Matrix4;
  colour?: Color;
  radius: number;
}

/** Items of one or more kit sets, one InstancedMesh per set and level, nearest first. */
export class CoastKitPool {
  readonly object = new Group();
  triangles = 0;
  private readonly buckets: {
    mesh: InstancedMesh;
    items: Int32Array;
    revisions: Uint32Array;
    used: number;
  }[][] = [];
  private readonly matrices: Float32Array;
  private readonly colours: Float32Array | null;
  private readonly sets: Uint8Array;
  private readonly radii: Float32Array;
  private readonly distances: Float32Array;
  private readonly levels: Int8Array;
  private readonly order: Uint32Array;
  private readonly sphere = new Sphere();
  private readonly revisions: Uint32Array;
  private readonly lastCamera = new Vector3();
  private readonly lastFrustum = new Frustum();
  private changed = true;

  constructor(
    name: string,
    private readonly assets: readonly KitAsset[],
    items: readonly PoolItem[],
    private readonly limits: LevelLimits,
    shadows: boolean,
  ) {
    this.object.name = name;
    const count = items.length;
    this.matrices = new Float32Array(count * 16);
    const tinted = items.some((item) => item.colour);
    this.colours = tinted ? new Float32Array(count * 3) : null;
    this.sets = new Uint8Array(count);
    this.radii = new Float32Array(count);
    this.distances = new Float32Array(count);
    this.levels = new Int8Array(count);
    this.order = new Uint32Array(count);
    this.revisions = new Uint32Array(count);
    const perSet = assets.map(() => 0);
    items.forEach((item, i) => {
      item.matrix.toArray(this.matrices, i * 16);
      if (this.colours) (item.colour ?? new Color(1, 1, 1)).toArray(this.colours, i * 3);
      this.sets[i] = item.set;
      this.radii[i] = item.radius;
      perSet[item.set] += 1;
    });
    const white = new Color(1, 1, 1);
    assets.forEach((asset, set) => {
      const row = limits.maxM.map((_, level) => {
        const parts = asset.lods[Math.min(level, asset.lods.length - 1)];
        const capacity = Math.max(1, Math.min(perSet[set], limits.maxCount[level]));
        const mesh = new InstancedMesh(parts[0].geometry, parts[0].material, capacity);
        mesh.name = `${name}-${asset.manifest.name}-lod${level}`;
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        if (this.colours) {
          for (let i = 0; i < capacity; i += 1) mesh.setColorAt(i, white);
          mesh.instanceColor?.setUsage(DynamicDrawUsage);
        }
        mesh.frustumCulled = false;
        mesh.castShadow = shadows && level < 2;
        mesh.receiveShadow = true;
        mesh.count = 0;
        mesh.visible = false;
        this.object.add(mesh);
        return {
          mesh,
          items: new Int32Array(capacity).fill(-1),
          revisions: new Uint32Array(capacity),
          used: 0,
        };
      });
      this.buckets.push(row);
    });
  }

  /** Number of items. */
  get size(): number {
    return this.distances.length;
  }

  /** Replace the matrix of item i (floating items). */
  setMatrix(i: number, matrix: Matrix4): void {
    matrix.toArray(this.matrices, i * 16);
    this.revisions[i] += 1;
    this.changed = true;
  }

  /** Refill the instances for a view; returns the triangles submitted. */
  update(camera: Vector3, frustum: Frustum): number {
    if (
      !this.changed &&
      this.lastCamera.equals(camera) &&
      this.lastFrustum.planes.every((plane, i) => plane.equals(frustum.planes[i]))
    ) {
      return this.triangles;
    }
    this.lastCamera.copy(camera);
    this.lastFrustum.copy(frustum);
    this.changed = false;
    const { matrices, distances } = this;
    for (let i = 0; i < distances.length; i += 1) {
      const x = matrices[i * 16 + 12];
      const y = matrices[i * 16 + 13];
      const z = matrices[i * 16 + 14];
      this.sphere.center.set(x, y, z);
      this.sphere.radius = this.radii[i] + 4;
      distances[i] = frustum.intersectsSphere(this.sphere)
        ? Math.hypot(x - camera.x, y - camera.y, z - camera.z)
        : Infinity;
    }
    assignLevels(distances, this.limits, this.levels, this.order);
    for (const row of this.buckets) for (const bucket of row) bucket.used = 0;
    for (let i = 0; i < distances.length; i += 1) {
      const level = this.levels[i];
      if (level < 0) continue;
      const set = this.sets[i];
      const bucket = this.buckets[set][level];
      const mesh = bucket.mesh;
      const slot = bucket.used;
      if (slot >= mesh.instanceMatrix.count) continue;
      bucket.used += 1;
      const replaced = bucket.items[slot] !== i;
      if (!replaced && bucket.revisions[slot] === this.revisions[i]) continue;
      bucket.items[slot] = i;
      bucket.revisions[slot] = this.revisions[i];
      (mesh.instanceMatrix.array as Float32Array).set(
        matrices.subarray(i * 16, i * 16 + 16),
        slot * 16,
      );
      mesh.instanceMatrix.needsUpdate = true;
      if (replaced && this.colours && mesh.instanceColor) {
        (mesh.instanceColor.array as Float32Array).set(
          this.colours.subarray(i * 3, i * 3 + 3),
          slot * 3,
        );
        mesh.instanceColor.needsUpdate = true;
      }
    }
    this.triangles = 0;
    this.buckets.forEach((row, set) => {
      row.forEach(({ mesh, used }, level) => {
        mesh.count = used;
        mesh.visible = used > 0;
        if (used === 0) return;
        const asset = this.assets[set];
        this.triangles +=
          used * asset.manifest.levels[Math.min(level, asset.manifest.levels.length - 1)];
      });
    });
    return this.triangles;
  }

  dispose(): void {
    for (const row of this.buckets) for (const { mesh } of row) mesh.dispose();
    this.object.removeFromParent();
    this.object.clear();
  }
}

/** A buoy and how much of the swell moves it. */
interface Floating extends Buoy {
  swell: number;
}

/** Gulls: two InstancedMeshes (near and far) with per-instance morph weights. */
class Flock {
  readonly object = new Group();
  private readonly meshes: InstancedMesh[];
  private readonly dummies: Mesh[];
  private readonly pose: GullPose = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, up: 0, down: 0 };
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly one = new Vector3(1, 1, 1);

  constructor(
    asset: KitAsset,
    private readonly capacity: number,
    private readonly nearM: number,
    private readonly perches: readonly Perch[],
    private readonly perched: number,
  ) {
    this.object.name = 'harbour-gulls';
    this.meshes = asset.lods.slice(0, 2).map((parts, level) => {
      const mesh = new InstancedMesh(parts[0].geometry, parts[0].material, capacity);
      mesh.name = `harbour-gulls-lod${level}`;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = level === 0;
      this.object.add(mesh);
      return mesh;
    });
    this.dummies = this.meshes.map((mesh) => new Mesh(mesh.geometry));
    this.meshes.forEach((mesh, level) => {
      const dummy = this.dummies[level];
      for (let i = 0; i < capacity; i += 1) mesh.setMorphAt(i, dummy);
      mesh.count = 0;
    });
  }

  private put(level: number, slot: number, up: number, down: number, sit: number): void {
    const mesh = this.meshes[level];
    const dummy = this.dummies[level];
    const weights = dummy.morphTargetInfluences;
    if (weights && weights.length >= 3) {
      weights[0] = up;
      weights[1] = down;
      weights[2] = sit;
    }
    mesh.setMatrixAt(slot, this.matrix);
    mesh.setMorphAt(slot, dummy);
  }

  update(
    camera: Vector3,
    t: number,
    seaY: number,
    daylight: number,
    isSea: (x: number, z: number) => boolean,
  ): void {
    const used = [0, 0];
    if (daylight >= GULLS.minDaylight) {
      let flying = 0;
      for (const cell of gullCells(camera.x, camera.z, isSea)) {
        for (const key of cell.keys) {
          if (flying >= this.capacity - this.perched) break;
          const pose = gullPose(key, cell.cx, cell.cz, seaY, t, this.pose);
          const level =
            Math.hypot(pose.x - camera.x, pose.y - camera.y, pose.z - camera.z) < this.nearM
              ? 0
              : 1;
          this.position.set(pose.x, pose.y, pose.z);
          this.rotation.setFromEuler(this.euler.set(0, pose.yaw, pose.roll, 'YXZ'));
          this.matrix.compose(this.position, this.rotation, this.one);
          this.put(level, used[level], pose.up, pose.down, 0);
          used[level] += 1;
          flying += 1;
        }
      }
      let sitting = 0;
      for (let i = 0; i < this.perches.length && sitting < this.perched; i += 1) {
        const perch = this.perches[i];
        if (!perchTaken(i)) continue;
        if (Math.hypot(perch.x - camera.x, perch.z - camera.z) > 90) continue;
        this.position.set(perch.x, perch.y, perch.z);
        this.rotation.setFromEuler(this.euler.set(0, perch.yaw + ((i % 5) - 2) * 0.35, 0, 'YXZ'));
        this.matrix.compose(this.position, this.rotation, this.one);
        this.put(0, used[0], 0, 0, 1);
        used[0] += 1;
        sitting += 1;
      }
    }
    this.meshes.forEach((mesh, level) => {
      mesh.count = used[level];
      mesh.visible = used[level] > 0;
      if (used[level] === 0) return;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.morphTexture) mesh.morphTexture.needsUpdate = true;
    });
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose();
    this.object.removeFromParent();
    this.object.clear();
  }
}

/** What the coast kit needs from the harbour layer. */
export interface CoastKitInput {
  plans: readonly PierPlan[];
  index: PierIndex;
  quays: QuaySolid | null;
  /** Shelter of the marina water (layers/sea/shelter.ts). */
  shelter: Float32Array;
  armour: readonly ArmourMesh[];
  /** All boats in the water, cruisers included: buoys keep clear of them. */
  boats: readonly BoatPlacement[];
  /** Sailing berths that hold a motor cruiser (coast.ts pickYachts). */
  yachts: readonly BoatPlacement[];
  keepClear: readonly { x: number; z: number; radius: number }[];
  time: IUniform<number>;
  /** Distances and count of detailed boats, as for the other fleets. */
  boatNearM: number;
  fineBoats: number;
}

/** The drawn kit. Add object to the scene and the yacht fleet (if any) to the boat fleets. */
export interface CoastKit {
  readonly object: Group;
  /** Motor cruisers at marina berths; updated and disposed with the other boat fleets. */
  readonly yachts: BoatFleet | null;
  /** Triangles submitted by the last update. */
  readonly triangles: number;
  /** What the kit draws, for layerInfo('harbour'): sets loaded and items per group. */
  readonly info: Record<string, number>;
  update(view: WorldContext, frustum: Frustum): void;
  dispose(): void;
}

function itemMatrix(x: number, y: number, z: number, yaw: number, scale = 1): Matrix4 {
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw),
    new Vector3(scale, scale, scale),
  );
}

function radiusOf(asset: KitAsset): number {
  const size = asset.manifest.sizeM;
  return Math.max(size.x, size.y, size.z) / 2;
}

/** Build the kit's drawing from the loaded sets; sets that are missing are left out. */
export function createCoastKit(ctx: WorldContext, kit: Kit, input: CoastKitInput): CoastKit {
  const object = new Group();
  object.name = 'harbour-kit';
  const detail = KIT_DETAIL[ctx.quality];
  const seaY = ctx.data.meta.sea_level_m;
  const pools: CoastKitPool[] = [];
  const glows: { glow: IUniform<number>; periodS: number; lit: number; offset: number }[] = [];
  let triangles = 0;

  // Armour: the rocks and the tetrapod take over the pieces of the stand-ins.
  const rocks = ARMOUR_ROCKS.flatMap((name) => kit.get(name) ?? []);
  const tetrapod = kit.get('tetrapod');
  const armourAssets: KitAsset[] = [...rocks, ...(tetrapod ? [tetrapod] : [])];
  const armourItems: PoolItem[] = [];
  const axis = new Vector3();
  for (const entry of input.armour) {
    const unit = entry.set.unit;
    if (unit ? !tetrapod : rocks.length === 0) continue;
    entry.mesh.count = 0;
    for (const piece of entry.set.pieces) {
      const look = armourLook(piece, unit);
      const set = unit ? rocks.length : look.variant % rocks.length;
      const matrix = new Matrix4().compose(
        new Vector3(piece.x, piece.y, piece.z),
        new Quaternion().setFromAxisAngle(axis.set(...piece.axis).normalize(), piece.angle),
        new Vector3(look.scale, look.scale, look.scale),
      );
      const colour = new Color().setScalar(piece.shade);
      armourItems.push({ set, matrix, colour, radius: radiusOf(armourAssets[set]) * look.scale });
    }
  }
  if (armourItems.length > 0)
    pools.push(new CoastKitPool('harbour-kit-armour', armourAssets, armourItems, detail.armour, true));

  // Quay props: crates, drums and lifebuoys every 25 m of harbour quay, off roads.
  const faces = input.quays?.faces ?? [];
  if (faces.length > 0) {
    const bounds = {
      minX: Math.min(...faces.map((face) => Math.min(face.ax, face.bx))) - 10,
      maxX: Math.max(...faces.map((face) => Math.max(face.ax, face.bx))) + 10,
      minZ: Math.min(...faces.map((face) => Math.min(face.az, face.bz))) - 10,
      maxZ: Math.max(...faces.map((face) => Math.max(face.az, face.bz))) + 10,
    };
    const onRoad = roadBlocker(ctx.data.roads, bounds, 0.8);
    const props = planQuayProps(
      faces,
      seaY,
      ctx.rng('harbour:kit:quay'),
      (x, z) => onRoad(x, z) || input.index.contains(x, z),
    ).filter((prop) => kit.has(prop.kind));
    const names = [...new Set(props.map((prop) => prop.kind))];
    const assets = names.map((name) => kit.get(name) as KitAsset);
    const items = props.map((prop: QuayProp) => {
      const set = names.indexOf(prop.kind);
      return {
        set,
        matrix: itemMatrix(prop.x, prop.y, prop.z, prop.yaw),
        radius: radiusOf(assets[set]),
      };
    });
    if (items.length > 0)
      pools.push(new CoastKitPool('harbour-kit-quay', assets, items, detail.props, true));
  }

  // Pier-head lights.
  const lights: HarbourLight[] = planHarbourLights(input.plans, ctx.heightAt).filter((light) =>
    kit.has(light.kind),
  );
  if (lights.length > 0) {
    const names = [...new Set(lights.map((light) => light.kind))];
    const assets = names.map((name) => kit.get(name) as KitAsset);
    const items = lights.map((light) => {
      const set = names.indexOf(light.kind);
      const yaw = Math.atan2(light.outX, light.outZ);
      return {
        set,
        matrix: itemMatrix(light.x, light.y, light.z, yaw),
        radius: radiusOf(assets[set]),
      };
    });
    pools.push(new CoastKitPool('harbour-kit-lights', assets, items, detail.marks, true));
  }

  // Buoys: lateral marks off the lit heads, a light buoy, mooring buoys on calm marina water.
  const swellAt = (x: number, z: number): number =>
    swellAtDepth(seaY - ctx.heightAt(x, z)) *
    (1 - SHELTER.swellCut * shelterAt(ctx.grid, input.shelter, x, z));
  const clear = [
    ...input.keepClear,
    ...input.boats.map((boat) => ({
      x: boat.x,
      z: boat.z,
      radius: (BOAT_SIZE[boat.type].length * boat.scale) / 2 + 2,
    })),
  ];
  const water = (x: number, z: number, radiusM: number): boolean => {
    if (seaY - ctx.heightAt(x, z) < 2.5) return false;
    for (const [dx, dz] of [
      [0, 0],
      [radiusM, 0],
      [-radiusM, 0],
      [0, radiusM],
      [0, -radiusM],
    ]) {
      if (input.index.contains(x + dx, z + dz) || seaY - ctx.heightAt(x + dx, z + dz) < 1)
        return false;
    }
    return clear.every((disc) => Math.hypot(disc.x - x, disc.z - z) > disc.radius + radiusM);
  };
  const buoys: Floating[] = [
    ...planMarks(lights, water),
    ...planMoorings(
      input.plans,
      (x, z) => shelterAt(ctx.grid, input.shelter, x, z),
      water,
      ctx.rng('harbour:kit:moorings'),
      detail.moorings,
    ),
  ]
    .filter((buoy) => kit.has(buoy.kind))
    .map((buoy) => ({ ...buoy, swell: swellAt(buoy.x, buoy.z) }));
  let buoyPool: CoastKitPool | null = null;
  const tints = [new Color(1, 1, 1), new Color(1, 0.42, 0.12), new Color(1, 0.8, 0.15)];
  if (buoys.length > 0) {
    const names = [...new Set(buoys.map((buoy) => buoy.kind))];
    const assets = names.map((name) => kit.get(name) as KitAsset);
    const items = buoys.map((buoy, i) => {
      const set = names.indexOf(buoy.kind);
      const colour = buoy.kind === 'mooring_buoy' ? tints[i % tints.length] : undefined;
      return {
        set,
        matrix: itemMatrix(buoy.x, seaY, buoy.z, buoy.yaw),
        colour,
        radius: radiusOf(assets[set]),
      };
    });
    buoyPool = new CoastKitPool('harbour-kit-buoys', assets, items, detail.marks, true);
    pools.push(buoyPool);
  }

  // Night lights of the lights and the light buoy, each set with its own flash.
  for (const name of ['harbour_light_red', 'harbour_light_green', 'buoy_light'] as const) {
    const asset = kit.get(name);
    const flash = FLASH[name];
    if (!asset || !flash || !asset.lods[0][0].geometry.getAttribute('aGlow')) continue;
    const glow: IUniform<number> = { value: 0 };
    const done = new Set<MeshStandardMaterial>();
    for (const parts of asset.lods) {
      const material = parts[0].material;
      if (done.has(material)) continue;
      done.add(material);
      addKitGlow(material, glow, flash.colour, name);
    }
    glows.push({ glow, periodS: flash.periodS, lit: flash.lit, offset: glows.length * 1.3 });
  }

  for (const pool of pools) object.add(pool.object);

  // Gulls over the sea around the camera and on the quay copings.
  const gull = kit.get('gull');
  const flock =
    gull && gull.manifest.morphTargets.length >= 3
      ? new Flock(gull, detail.gulls, detail.gullNearM, planPerches(faces, seaY), detail.perched)
      : null;
  if (flock) object.add(flock.object);

  // Motor cruisers through the boat fleet: same berths, rocking and hull paint.
  let yachts: BoatFleet | null = null;
  const cruiser = kit.get('yacht_cruiser');
  if (cruiser && input.yachts.length > 0) {
    const extended = new Map<MeshStandardMaterial, MeshStandardMaterial>();
    const luminance = cruiser.manifest.paintLuminance ?? 1;
    const levels = cruiser.lods.slice(0, 2).map((parts, lod) => {
      const base = parts[0].material;
      let material = extended.get(base);
      if (!material) {
        material = extendBoatMaterial(base, input.time, luminance);
        extended.set(base, material);
      }
      return { geometry: parts[0].geometry, material, triangles: cruiser.manifest.levels[lod] };
    });
    const phases = ctx.rng('harbour:kit:yacht-motion');
    const offsets = input.yachts.map(() => phases.next());
    yachts = new BoatFleet(input.yachts, [levels[0], levels[1]], seaY, (i) => offsets[i], {
      name: 'boats-yacht',
      nearM: input.boatNearM,
      farM: ctx.settings.lod.farM,
      radiusM: cruiser.manifest.sizeM.y,
      maxFine: input.fineBoats,
    });
  }

  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const euler = new Euler(0, 0, 0, 'YXZ');
  const one = new Vector3(1, 1, 1);
  const isSea = (x: number, z: number): boolean => ctx.heightAt(x, z) < seaY - 1;

  const info: Record<string, number> = {
    sets: kit.size,
    armour: armourItems.length,
    buoys: buoys.length,
    lights: lights.length,
    gulls: flock ? detail.gulls : 0,
    yachts: input.yachts.length,
  };
  for (const pool of pools) info[pool.object.name.replace('harbour-kit-', '')] ??= pool.size;
  let lastBuoyTime = NaN;

  return {
    object,
    yachts,
    info,
    get triangles(): number {
      return triangles;
    },
    update(view: WorldContext, frustum: Frustum): void {
      const t = view.time.elapsed;
      if (buoyPool && t !== lastBuoyTime) {
        lastBuoyTime = t;
        buoys.forEach((buoy, i) => {
          const gain = buoy.swell;
          const slope = waveSlopeAt(buoy.x, buoy.z, t, FLOAT_WAVE_COUNT);
          position.set(
            buoy.x,
            seaY + waveHeightAt(buoy.x, buoy.z, t, FLOAT_WAVE_COUNT) * gain,
            buoy.z,
          );
          euler.set(-slope.z * gain, buoy.yaw, slope.x * gain, 'YXZ');
          rotation.setFromEuler(euler);
          buoyPool?.setMatrix(i, matrix.compose(position, rotation, one));
        });
      }
      const night = Math.min(1, Math.max(0, 1 - view.env.daylight * 2.5));
      for (const light of glows) {
        const phase = ((t + light.offset) % light.periodS) / light.periodS;
        light.glow.value = phase < light.lit ? night : 0;
      }
      triangles = 0;
      for (const pool of pools) triangles += pool.update(view.camera.position, frustum);
      flock?.update(view.camera.position, t, seaY, view.env.daylight, isSea);
    },
    dispose(): void {
      for (const pool of pools) pool.dispose();
      flock?.dispose();
      object.removeFromParent();
      object.clear();
      for (const asset of kit.values()) asset.dispose();
    },
  };
}
