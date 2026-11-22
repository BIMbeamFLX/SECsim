/**
 * The monte-mercado group of the props layer: the Funchal cable car (pylons, rope and moving
 * gondolas), market stalls in the courtyard and in front of the Mercado dos Lavradores and at
 * the other market places, the Monte basket sledges, and a kick scooter and a skateboard parked
 * at the cowork and the flat. Models: public/assets/models/monte-mercado/ (built by
 * tools/blender/asset_monte_build.py, meshopt compressed). Everything is optional: a missing
 * index, manifest or file draws nothing of that model.
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  type InterleavedBufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  Quaternion,
  Sphere,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Quality } from '../../../config';
import { batchMeshes, type MeshBatches } from '../../../render/batch';
import { RIDEABLES } from '../../../vehicles/config';
import type { WorldContext } from '../../context';
import { pointInRing } from '../../footprints';
import type { Building, Vec2, WorldLocation } from '../../format';
import { isInside, isWalkable } from '../../heightfield';
import { COWORK } from '../landmarks/sites';
import { PLACE_ANCHORS } from '../landmarks/places';
import { Occ, occupancyOf } from '../vegetation/occupancy';
import {
  pickLod,
  Scatter,
  type ScatterItems,
  type ScatterModel,
  type ScatterView,
} from '../vegetation/scatter';
import { CABLE_CAR, parseCableCarLine, planCableCar, poseAt, type CableCarPlan } from './cablecar';
import { createPostColliders, POST_GROUP_BIT } from './posts';
import { REAL_DISTANCE_SCALE } from './real';
import {
  courtyardStalls,
  distanceToRing,
  type KeepAway,
  parkingSpots,
  type PropGround,
  sledgeQueue,
  type Spot,
  stallsNear,
} from './stalls';

/** Folder of the group below the app base URL. */
export const MONTE_MERCADO_DIR = 'assets/models/monte-mercado/';
/** The collage roads with the cable car polyline, below the app base URL. */
export const CABLE_CAR_SOURCE = 'world-collage/roads.json';

/** Models of the group. */
export const MONTE_MERCADO_MODELS = [
  'gondola',
  'pylon',
  'sledge',
  'straw_hat',
  'market_stall_a',
  'market_stall_b',
  'kick_scooter',
  'skateboard',
] as const;
/** Name of a model of the group. */
export type MonteMercadoModel = (typeof MONTE_MERCADO_MODELS)[number];

/** Location numbers the group places things at. */
const MARKET_HALL_NR = 6;
const COWORK_NR = 2;
const FLAT_NR = 3;

/** Per tier: stalls in the market hall courtyard, at each market place, shadows. */
const TIER: Record<Quality, { courtyard: number; perMarket: number; shadows: boolean }> = {
  low: { courtyard: 6, perMarket: 2, shadows: false },
  medium: { courtyard: 10, perMarket: 3, shadows: true },
  high: { courtyard: 14, perMarket: 4, shadows: true },
};

/** Distances of the detail levels (medium tier; REAL_DISTANCE_SCALE for the others), metres. */
const RANGE = {
  gondola: { nearM: 90, midM: 600 },
  pylonNearM: 160,
  stall: { nearM: 24, farM: 220 },
  sledge: { nearM: 22, farM: 160 },
  hat: { nearM: 10, farM: 40 },
  rideable: { nearM: 12, farM: 70 },
} as const;

/** manifest.json of one model, the parts the client uses. */
export interface MonteMercadoManifest {
  name: MonteMercadoModel;
  /** Files of the detail levels, most detailed first. */
  levels: string[];
  triangles: number[];
  sizeM: { x: number; y: number; z: number };
  anchors: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Model names of the group index (manifest.json of the folder); unknown names are dropped. */
export function parseMonteMercadoIndex(raw: unknown): MonteMercadoModel[] {
  if (!isRecord(raw) || !Array.isArray(raw.models)) return [];
  const listed = raw.models as unknown[];
  return MONTE_MERCADO_MODELS.filter((name) => listed.includes(name));
}

/** Validated manifest of one model, or null. */
export function parseMonteMercadoManifest(raw: unknown): MonteMercadoManifest | null {
  if (!isRecord(raw) || typeof raw.name !== 'string') return null;
  const name = MONTE_MERCADO_MODELS.find((model) => model === raw.name);
  if (!name || !isRecord(raw.files) || !isRecord(raw.triangles) || !isRecord(raw.size_m)) {
    return null;
  }
  const levels: string[] = [];
  const triangles: number[] = [];
  for (let level = 0; level < 3; level += 1) {
    const file = `lod${level}.glb`;
    const count = raw.triangles[`lod${level}`];
    if (!(file in raw.files) || typeof count !== 'number' || !(count > 0)) break;
    levels.push(file);
    triangles.push(count);
  }
  const size = raw.size_m;
  const positive = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
  const sizeM = { x: positive(size.x), y: positive(size.y), z: positive(size.z) };
  if (levels.length === 0 || !sizeM.x || !sizeM.y || !sizeM.z) return null;
  return { name, levels, triangles, sizeM, anchors: isRecord(raw.anchors) ? raw.anchors : {} };
}

/** A number from the anchors of a manifest, or the fallback. */
export function anchorNumber(
  manifest: MonteMercadoManifest,
  key: string,
  fallback: number,
): number {
  const value = manifest.anchors[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** One primitive of a detail level. */
interface Part {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
}

/** A loaded model: its parts per detail level; level k's parts share level 0's materials. */
interface Model {
  manifest: MonteMercadoManifest;
  levels: Part[][];
}

async function fetchJson(url: string): Promise<unknown> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return JSON.parse(await response.text()) as unknown;
  } catch {
    return null;
  }
}

/** Replace quantized or interleaved attributes (meshopt, KHR_mesh_quantization) by floats. */
export function toFloatAttributes(geometry: BufferGeometry): void {
  for (const name of Object.keys(geometry.attributes)) {
    const attribute = geometry.getAttribute(name) as BufferAttribute | InterleavedBufferAttribute;
    if (attribute instanceof BufferAttribute && attribute.array instanceof Float32Array &&
      !attribute.normalized) {
      continue;
    }
    const size = attribute.itemSize;
    const out = new Float32Array(attribute.count * size);
    for (let i = 0; i < attribute.count; i += 1) {
      out[i * size] = attribute.getX(i);
      if (size > 1) out[i * size + 1] = attribute.getY(i);
      if (size > 2) out[i * size + 2] = attribute.getZ(i);
      if (size > 3) out[i * size + 3] = attribute.getW(i);
    }
    geometry.setAttribute(name, new Float32BufferAttribute(out, size));
  }
}

async function loadLevel(loader: GLTFLoader, url: string): Promise<Part[]> {
  const gltf = await loader.loadAsync(url);
  const parts: Part[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry = object.geometry as BufferGeometry;
    toFloatAttributes(geometry);
    geometry.applyMatrix4(object.matrixWorld);
    const material = object.material as MeshStandardMaterial;
    material.vertexColors = geometry.hasAttribute('color');
    parts.push({ geometry, material });
  });
  if (parts.length === 0) throw new Error(`no mesh in ${url}`);
  return parts;
}

async function loadModel(
  loader: GLTFLoader,
  folder: string,
  name: MonteMercadoModel,
  anisotropy: number,
): Promise<Model | null> {
  const manifest = parseMonteMercadoManifest(await fetchJson(`${folder}${name}/manifest.json`));
  if (!manifest) return null;
  let levels: Part[][];
  try {
    levels = await Promise.all(manifest.levels.map((file) => loadLevel(loader,
      `${folder}${name}/${file}`)));
  } catch {
    return null;
  }
  // Only level 0 carries the images: the other levels take its materials by name.
  const byName = new Map(levels[0].map((part) => [part.material.name, part.material]));
  for (const part of levels[0]) {
    for (const texture of [part.material.map, part.material.normalMap]) {
      if (texture) texture.anisotropy = anisotropy;
    }
  }
  for (const level of levels.slice(1)) {
    for (const part of level) {
      const shared = byName.get(part.material.name) ?? levels[0][0].material;
      if (shared !== part.material) part.material.dispose();
      part.material = shared;
    }
  }
  return { manifest, levels };
}

function disposeModel(model: Model): void {
  const materials = new Set<MeshStandardMaterial>();
  for (const level of model.levels) {
    for (const part of level) {
      part.geometry.dispose();
      materials.add(part.material);
    }
  }
  for (const material of materials) {
    material.map?.dispose();
    material.normalMap?.dispose();
    material.dispose();
  }
}

/** Scatter models of a loaded model: one per material, its geometry per level. */
function scatterModels(model: Model, nearM: number, farM: number): ScatterModel[] {
  return model.levels[0].map((part) => ({
    lods: model.levels.map(
      (level) =>
        level.find((other) => other.material === part.material)?.geometry ?? new BufferGeometry(),
    ),
    material: part.material,
    nearM,
    farM,
  }));
}

/** Scatter items from spots; model[i] is the scatter model index of spot i. */
function itemsOf(spots: readonly { spot: Spot; y: number; model: number }[]): ScatterItems {
  const count = spots.length;
  const items: ScatterItems = {
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count),
    model: new Uint16Array(count),
    scale: new Float32Array(count).fill(1),
    scaleY: new Float32Array(count).fill(1),
    rot: new Float32Array(count),
    tint: new Float32Array(count * 3).fill(1),
  };
  spots.forEach(({ spot, y, model }, i) => {
    items.x[i] = spot.x;
    items.y[i] = y;
    items.z[i] = spot.z;
    items.rot[i] = spot.rot;
    items.model[i] = model;
  });
  return items;
}

/** Lookups on the exact building outlines, bucketed in cells of 32 m. */
export interface BuildingIndex {
  /** Buildings whose outline contains (x, z). */
  under(x: number, z: number): Building[];
  /** Unit vector away from the nearest wall within reach of an outside point, and its distance. */
  wall(x: number, z: number, reach: number): { x: number; z: number; distance: number } | null;
}

/** Index of the building outlines for walls and roofs; reach is the farthest wall query. */
export function buildingIndex(buildings: readonly Building[], reach = 4): BuildingIndex {
  const cell = 32;
  const buckets = new Map<string, Building[]>();
  for (const building of buildings) {
    if (building.ring.length < 3) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of building.ring) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    for (let cx = Math.floor((minX - reach) / cell); cx <= Math.floor((maxX + reach) / cell);
      cx += 1) {
      for (let cz = Math.floor((minZ - reach) / cell); cz <= Math.floor((maxZ + reach) / cell);
        cz += 1) {
        const key = `${cx}:${cz}`;
        const bucket = buckets.get(key);
        if (bucket) bucket.push(building);
        else buckets.set(key, [building]);
      }
    }
  }
  const near = (x: number, z: number): Building[] =>
    buckets.get(`${Math.floor(x / cell)}:${Math.floor(z / cell)}`) ?? [];
  return {
    under: (x, z) => near(x, z).filter((b) => pointInRing(b.ring, x, z)),
    wall(x, z, wallReach) {
      let best: { x: number; z: number; distance: number } | null = null;
      for (const building of near(x, z)) {
        if (pointInRing(building.ring, x, z)) return null;
        const ring = building.ring;
        for (let i = 0; i < ring.length; i += 1) {
          const [ax, az] = ring[i];
          const [bx, bz] = ring[(i + 1) % ring.length];
          const lengthSq = (bx - ax) ** 2 + (bz - az) ** 2;
          const t = lengthSq > 0
            ? Math.min(Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / lengthSq, 0), 1)
            : 0;
          const dx = x - (ax + (bx - ax) * t);
          const dz = z - (az + (bz - az) * t);
          const distance = Math.hypot(dx, dz);
          if (distance > wallReach || distance < 1e-6) continue;
          if (!best || distance < best.distance) {
            best = { x: dx / distance, z: dz / distance, distance };
          }
        }
      }
      return best;
    },
  };
}

/** The building around a location (the market hall), or undefined. */
function buildingAt(buildings: readonly Building[], location: WorldLocation): Building | undefined {
  return buildings.find((b) => pointInRing(b.ring, location.x, location.z));
}

/** Marker spot of a place, as the markers layer puts it for places with a hand-picked one. */
function markerOf(location: WorldLocation): Vec2 {
  const anchor = PLACE_ANCHORS[location.nr];
  return anchor
    ? [location.x + anchor.marker[0], location.z + anchor.marker[1]]
    : [location.x, location.z];
}

/** The group as the props layer drives it. */
export interface MonteMercado {
  object: Group;
  /** Gondolas on the move, detail levels by distance. */
  update(dt: number, view: ScatterView, ctx: WorldContext): void;
  /** What was placed where (x, z per model), for layerInfo('props') and the debug statistics. */
  counts: Record<string, number>;
  at: Record<string, [number, number][]>;
  dispose(): void;
}

/** Moving gondolas: one instanced mesh per detail level and part. */
interface GondolaPool {
  mesh: InstancedMesh;
  level: number;
}

/** Load the group and place it; null if its index is missing. */
export async function createMonteMercado(ctx: WorldContext): Promise<MonteMercado | null> {
  const folder = `${ctx.assetBaseUrl}${MONTE_MERCADO_DIR}`;
  const names = parseMonteMercadoIndex(await fetchJson(`${folder}manifest.json`));
  if (names.length === 0) return null;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const loaded = await Promise.all(names.map((name) =>
    loadModel(loader, folder, name, ctx.settings.anisotropy)));
  const models = new Map<MonteMercadoModel, Model>();
  names.forEach((name, i) => {
    const model = loaded[i];
    if (model) models.set(name, model);
  });
  const tier = TIER[ctx.quality];
  const reach = REAL_DISTANCE_SCALE[ctx.quality];
  const root = new Group();
  root.name = 'props-monte-mercado';
  const counts: Record<string, number> = {};
  const at: Record<string, [number, number][]> = {};
  const occupancy = occupancyOf(ctx.data);
  const outlines = buildingIndex(ctx.data.buildings);
  const ground: PropGround = {
    free: (x, z, radius) =>
      isWalkable(ctx.grid, x, z) && !occupancy.blocked(x, z, Occ.Building | Occ.Road, radius),
    wall: (x, z, wallReach) => outlines.wall(x, z, wallReach),
    height: (x, z) => ctx.heightAt(x, z),
  };
  /** Rideables are small: the exact outlines decide, not the 2 m occupancy raster. */
  const curb: PropGround = {
    free: (x, z, radius) =>
      isWalkable(ctx.grid, x, z) && outlines.under(x, z).length === 0 &&
      !outlines.wall(x, z, radius) && !occupancy.blocked(x, z, Occ.Road, radius),
    wall: ground.wall,
    height: ground.height,
  };
  const { rapier, world } = ctx.physics;
  const colliders: RAPIER.Collider[] = [];
  const solid = (spot: Spot, y: number, half: [number, number, number], offset: Vec2): void => {
    const c = Math.cos(spot.rot);
    const s = Math.sin(spot.rot);
    const desc = rapier.ColliderDesc.cuboid(half[0], half[1], half[2])
      .setTranslation(spot.x + offset[0] * c + offset[1] * s, y + half[1],
        spot.z - offset[0] * s + offset[1] * c)
      .setRotation({ x: 0, y: Math.sin(spot.rot / 2), z: 0, w: Math.cos(spot.rot / 2) })
      .setCollisionGroups((POST_GROUP_BIT << 16) | 0xffff);
    colliders.push(world.createCollider(desc));
  };

  // Static props: stalls, sledges with a hat, parked rideables; one scatter for all.
  const scatterModelsList: ScatterModel[] = [];
  const placed: { spot: Spot; y: number; model: number }[] = [];
  /** First scatter model and number of parts of each registered model. */
  const registered = new Map<string, { first: number; parts: number }>();
  /** Geometries made here (the leaning kick scooter), freed on dispose. */
  const ownGeometries: BufferGeometry[] = [];
  const register = (key: string, list: ScatterModel[]): void => {
    registered.set(key, { first: scatterModelsList.length, parts: list.length });
    scatterModelsList.push(...list);
  };
  const put = (key: string, spot: Spot, y: number): void => {
    const entry = registered.get(key);
    if (!entry) return;
    for (let part = 0; part < entry.parts; part += 1) {
      placed.push({ spot, y, model: entry.first + part });
    }
    counts[key] = (counts[key] ?? 0) + 1;
    (at[key] ??= []).push([Math.round(spot.x * 10) / 10, Math.round(spot.z * 10) / 10]);
  };
  for (const name of ['market_stall_a', 'market_stall_b'] as const) {
    const model = models.get(name);
    if (model) {
      register(name, scatterModels(model, RANGE.stall.nearM * reach, RANGE.stall.farM * reach));
    }
  }
  const stallSpots: Spot[] = [];
  const hall = ctx.data.locations.find((l) => l.nr === MARKET_HALL_NR);
  if (hall) {
    // Rows in the open courtyard of the hall, a few more outside along its walls, nearest
    // to the place marker first, so the label has stalls in front of it.
    const building = buildingAt(ctx.data.buildings, hall);
    const court = building?.holes?.[0];
    if (court) stallSpots.push(...courtyardStalls(court, { pitchM: 3.3, marginM: 0.6,
      max: tier.courtyard }));
    const [mx, mz] = markerOf(hall);
    stallSpots.push(...stallsNear([mx, mz], ground, { count: 4, minM: 4, maxM: 45,
      wallReachM: 3, spacingM: 3.4, keepAway: [{ x: mx, z: mz, r: 4.5 }],
      within: building ? (x, z) => distanceToRing(building.ring, x, z) < 7 : undefined }));
  }
  for (const poi of ctx.data.features.pois) {
    if (poi.kind !== 'marketplace') continue;
    if (hall && Math.hypot(poi.x - hall.x, poi.z - hall.z) < 80) continue;
    stallSpots.push(...stallsNear([poi.x, poi.z], ground, { count: tier.perMarket, minM: 0,
      maxM: 30, wallReachM: 4, spacingM: 3.4, keepAway: [] }));
  }
  stallSpots.forEach((spot) => {
    const y = ctx.heightAt(spot.x, spot.z);
    // Checkerboard on the ground, so rows and columns both mix the two awnings.
    const odd = (Math.round(spot.x / 3.3) + Math.round(spot.z / 3.3)) & 1;
    put(odd ? 'market_stall_b' : 'market_stall_a', spot, y);
    solid(spot, y, [1.3, 0.55, 0.75], [0.2, 0.1]);
  });

  const sledge = models.get('sledge');
  const hat = models.get('straw_hat');
  if (sledge) {
    register('sledge', scatterModels(sledge, RANGE.sledge.nearM * reach,
      RANGE.sledge.farM * reach));
  }
  if (hat) {
    register('straw_hat', scatterModels(hat, RANGE.hat.nearM * reach, RANGE.hat.farM * reach));
  }
  const start = ctx.data.features.pois
    .filter((p) => /carros de cesto/i.test(p.name))
    .sort((a, b) => ctx.heightAt(b.x, b.z) - ctx.heightAt(a.x, a.z))[0];
  if (start && sledge) {
    const queue = sledgeQueue([start.x, start.z], ctx.data.roads, ctx.heightAt,
      { count: 3, spacingM: 2.4, maxDistanceM: 40, edgeM: 0.8 });
    queue.forEach((spot, i) => {
      const y = ctx.heightAt(spot.x, spot.z);
      put('sledge', spot, y);
      solid(spot, y, [0.5, 0.5, 0.9], [0, 0]);
      if (i === 0 && hat) {
        // A driver's boater left on the seat of the first sledge.
        const seat = sledge.manifest.anchors.seats;
        const [sx, sy, sz] = Array.isArray(seat) && Array.isArray(seat[0])
          ? (seat[0] as number[]) : [-0.2, 0.52, -0.3];
        const c = Math.cos(spot.rot);
        const s = Math.sin(spot.rot);
        put('straw_hat', { x: spot.x + sx * c + sz * s, z: spot.z - sx * s + sz * c,
          rot: spot.rot + 0.6 }, y + sy);
      }
    });
  }

  const lean = new Matrix4();
  for (const kind of [RIDEABLES.kickScooter, RIDEABLES.skateboard]) {
    const model = models.get(kind.model);
    if (!model) continue;
    const list = scatterModels(model, RANGE.rideable.nearM * reach, RANGE.rideable.farM * reach);
    if (kind === RIDEABLES.kickScooter) {
      // Parked on its kickstand: leaning towards the stand (+x).
      const degrees = anchorNumber(model.manifest, 'parked_lean_deg', 8);
      lean.makeRotationZ((-degrees * Math.PI) / 180);
      for (const entry of list) {
        entry.lods = entry.lods.map((g) => g.clone().applyMatrix4(lean));
        ownGeometries.push(...entry.lods);
      }
    }
    register(kind.model, list);
  }
  const parkingAt: { anchor: Vec2; keepAway: KeepAway[] }[] = [];
  const cowork = ctx.data.locations.find((l) => l.nr === COWORK_NR);
  if (cowork && Math.hypot(cowork.x - 174.04, cowork.z - 728.02) < 30) {
    const gateX = (COWORK.houseWest.x1 + COWORK.houseEast.x0) / 2;
    const gateZ = COWORK.houseWest.z0 - 1.5;
    // Keep the gate and the passage through the house free.
    const passageZ = (COWORK.houseWest.z0 + COWORK.houseWest.z1) / 2;
    parkingAt.push({ anchor: [gateX, gateZ], keepAway: [{ x: gateX, z: gateZ, r: 2.2 },
      { x: gateX, z: passageZ, r: 6.5 }] });
  }
  const flat = ctx.data.locations.find((l) => l.nr === FLAT_NR);
  if (flat) {
    const [fx, fz] = markerOf(flat);
    parkingAt.push({ anchor: [flat.x, flat.z], keepAway: [{ x: fx, z: fz, r: 2.6 },
      { x: flat.x, z: flat.z, r: 1.6 }] });
  }
  for (const { anchor, keepAway } of parkingAt) {
    const spots = parkingSpots(anchor, curb, { count: 2, minM: 1.5, maxM: 12, wallReachM: 0.7,
      spacingM: 1.3, keepAway });
    const kinds = [RIDEABLES.kickScooter.model, RIDEABLES.skateboard.model];
    spots.forEach((spot, i) => put(kinds[i % 2], spot, ctx.heightAt(spot.x, spot.z)));
  }

  let scatter: Scatter | null = null;
  const fallback = scatterModelsList[0]?.material;
  if (placed.length > 0 && fallback) {
    scatter = new Scatter(itemsOf(placed), scatterModelsList, fallback, {
      name: 'props-monte-mercado-items',
      cellSize: 64,
      capacity: [64, 256],
      castShadow: tier.shadows,
      marginM: 3,
    });
    root.add(scatter.object);
  }

  // Cable car: pylons batched with a level each, the rope as lines, gondolas instanced.
  let plan: CableCarPlan | null = null;
  const line = parseCableCarLine(await fetchJson(`${ctx.assetBaseUrl}${CABLE_CAR_SOURCE}`));
  const pylonModel = models.get('pylon');
  const gondolaModel = models.get('gondola');
  // The polyline is in the bay frame: other worlds (the fixture) do not get the cable car.
  if (line && line.every(([x, z]) => isInside(ctx.grid, x, z))) {
    plan = planCableCar(line, {
      ground: ctx.heightAt,
      top: (x, z) =>
        ctx.heightAt(x, z) + Math.max(0, ...outlines.under(x, z).map((b) => b.height_m)),
      free: (x, z) => isWalkable(ctx.grid, x, z) && outlines.under(x, z).length === 0 &&
        !occupancy.blocked(x, z, Occ.Road, 1),
    });
  }
  const pylonMeshes: { x: number; z: number; levels: Mesh[] }[] = [];
  let pylonBatches: MeshBatches | null = null;
  let rope: LineSegments | null = null;
  const gondolaPools: GondolaPool[] = [];
  if (plan) {
    const loop = plan.loop;
    const positions = new Float32Array(loop.points.length * 2);
    const count = loop.points.length / 3;
    for (let i = 0; i < count; i += 1) {
      const j = (i + 1) % count;
      positions.set(loop.points.subarray(i * 3, i * 3 + 3), i * 6);
      positions.set(loop.points.subarray(j * 3, j * 3 + 3), i * 6 + 3);
    }
    const ropeGeometry = new BufferGeometry();
    ropeGeometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    rope = new LineSegments(ropeGeometry, new LineBasicMaterial({ color: 0x1c1d1f }));
    rope.name = 'props-cable-car-rope';
    root.add(rope);
    counts.pylons = plan.supports.filter((s) => s.kind === 'pylon').length;
    counts.gondolas = gondolaModel ? plan.gondolas : 0;
  }
  if (plan && pylonModel) {
    const ropeModel = anchorNumber(pylonModel.manifest, 'rope_y_m', CABLE_CAR.pylonRopeM);
    const from = anchorNumber(pylonModel.manifest, 'stretch_from_y_m', 1);
    const pylonGroup = new Group();
    pylonGroup.name = 'props-cable-car-pylons';
    root.add(pylonGroup);
    const posts = [];
    for (const support of plan.supports) {
      if (support.kind !== 'pylon') continue;
      // Stand on the lowest corner of the plinth, so it never floats on a slope.
      let foot = support.ground;
      for (const [dx, dz] of [[-0.75, -0.75], [0.75, -0.75], [0.75, 0.75], [-0.75, 0.75]]) {
        foot = Math.min(foot, ctx.heightAt(support.x + dx, support.z + dz));
      }
      const extra = support.ropeY - foot - ropeModel;
      const levels = pylonModel.levels.map((level) => {
        const part = level[0];
        const geometry = part.geometry.clone();
        const position = geometry.getAttribute('position') as BufferAttribute;
        for (let i = 0; i < position.count; i += 1) {
          // 5 cm above the cut: quantisation leaves the foot ring a hair below or above it.
          if (position.getY(i) > from + 0.05) position.setY(i, position.getY(i) + extra);
        }
        geometry.computeBoundingSphere();
        const mesh = new Mesh(geometry, part.material);
        mesh.position.set(support.x, foot, support.z);
        mesh.rotation.y = support.yaw;
        mesh.castShadow = tier.shadows;
        mesh.receiveShadow = true;
        pylonGroup.add(mesh);
        return mesh;
      });
      pylonMeshes.push({ x: support.x, z: support.z, levels });
      posts.push({ x: support.x, y: foot, z: support.z, radiusM: 0.75, heightM: 3 });
    }
    colliders.push(...createPostColliders(rapier, world, posts));
    pylonBatches = batchMeshes(pylonMeshes.flatMap((p) => p.levels), pylonGroup,
      'props-cable-car-pylons');
  }
  if (plan && gondolaModel) {
    gondolaModel.levels.forEach((level, index) => {
      for (const part of level) {
        const mesh = new InstancedMesh(part.geometry, part.material, plan.gondolas);
        mesh.name = `props-gondola-lod${index}`;
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.castShadow = tier.shadows && index === 0;
        mesh.receiveShadow = true;
        mesh.count = 0;
        root.add(mesh);
        gondolaPools.push({ mesh, level: index });
      }
    });
  }

  const pose = { x: 0, y: 0, z: 0, yaw: 0 };
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const position = new Vector3();
  const unit = new Vector3(1, 1, 1);
  const sphere = new Sphere();
  const used = new Uint32Array(3);
  const hang = gondolaModel ? anchorNumber(gondolaModel.manifest, 'hang_m', CABLE_CAR.hangM) : 0;
  const far = ctx.settings.lod.farM;
  let phase = 0;
  let speed = 0;

  return {
    object: root,
    counts,
    at,
    update(dt: number, view: ScatterView, context: WorldContext): void {
      scatter?.update(view);
      if (!plan) return;
      const camera = view.camera;
      if (pylonBatches) {
        const nearM = RANGE.pylonNearM * reach;
        for (const pylon of pylonMeshes) {
          const d = Math.hypot(pylon.x - camera.x, pylon.z - camera.z);
          const level = d < nearM ? 0 : d < far ? 1 : -1;
          pylon.levels.forEach((mesh, k) => {
            pylonBatches?.setVisible(mesh, k === Math.min(level, pylon.levels.length - 1) &&
              level >= 0);
          });
        }
      }
      if (gondolaPools.length === 0) return;
      const [open, close] = CABLE_CAR.openHours;
      const hours = context.time.hours;
      const target = hours >= open && hours < close ? CABLE_CAR.speedMps : 0;
      speed += (target - speed) * Math.min(1, dt * 0.4);
      phase = (phase + speed * dt) % plan.loop.total;
      used.fill(0);
      const nearM = RANGE.gondola.nearM * reach;
      const midM = RANGE.gondola.midM * reach;
      const levels = gondolaPools.reduce((n, pool) => Math.max(n, pool.level + 1), 0);
      for (let i = 0; i < plan.gondolas; i += 1) {
        poseAt(plan.loop, phase + i * plan.spacingM, pose);
        const dx = pose.x - camera.x;
        const dy = pose.y - camera.y;
        const dz = pose.z - camera.z;
        const level = pickLod(dx * dx + dy * dy + dz * dz, nearM, far, levels, midM);
        if (level < 0) continue;
        sphere.center.set(pose.x, pose.y - hang / 2, pose.z);
        sphere.radius = hang;
        if (!view.frustum.intersectsSphere(sphere)) continue;
        rotation.setFromAxisAngle(up, pose.yaw);
        position.set(pose.x, pose.y - hang, pose.z);
        matrix.compose(position, rotation, unit);
        for (const pool of gondolaPools) {
          if (pool.level !== level) continue;
          pool.mesh.setMatrixAt(used[level], matrix);
        }
        used[level] += 1;
      }
      for (const pool of gondolaPools) {
        pool.mesh.count = used[pool.level];
        pool.mesh.visible = used[pool.level] > 0;
        pool.mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose(): void {
      for (const collider of colliders) world.removeCollider(collider, false);
      colliders.length = 0;
      scatter?.dispose();
      pylonBatches?.dispose();
      for (const pylon of pylonMeshes) for (const mesh of pylon.levels) mesh.geometry.dispose();
      if (rope) {
        rope.geometry.dispose();
        (rope.material as LineBasicMaterial).dispose();
      }
      for (const pool of gondolaPools) pool.mesh.dispose();
      for (const geometry of ownGeometries) geometry.dispose();
      for (const model of models.values()) disposeModel(model);
      root.removeFromParent();
    },
  };
}
