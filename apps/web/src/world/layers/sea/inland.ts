/**
 * Water on land: swimming pools, tanks and ponds as raised basins with a flat, clear surface,
 * large water areas draped on the ground, streams and levadas as narrow dark channels.
 */
import {
  BufferAttribute,
  BufferGeometry,
  type Camera,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  ShapeUtils,
  type Texture,
  Vector2,
} from 'three';
import { cutChannel } from '../../channel-cut';
import { ChunkGroup, chunkCoord, chunkKey } from '../../chunks';
import type { WorldContext } from '../../context';
import type { Vec2 } from '../../format';
import { cleanRing, type GroundSampler } from '../../mesh/buildings';
import { tessellateRing } from '../../mesh/piers';
import { resampleLine } from '../../mesh/roads';
import { loadFeatureExtras, type Waterway } from './extras';
import { createWaterMaterial, type WaterLightState } from './ocean';

/** Still water on land. */
export interface InlandWater {
  object: Group;
  update(light: WaterLightState, camera: Camera): void;
  dispose(): void;
}

/** Positions, colours and triangles of a mesh under construction. */
export interface WaterArrays {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
}

type Rgb = readonly [number, number, number];

/** Dimensions of basins and channels, metres. */
export const INLAND = {
  /** Water level above the highest ground point of a basin. */
  basinLiftM: 0.06,
  /** Height of the coping above the water. */
  copingHeightM: 0.14,
  copingWidthM: 0.45,
  /** Water areas wider than this follow the ground instead of being a flat basin. */
  basinMaxSpanM: 70,
  drapeLiftM: 0.14,
  channelSampleM: 5,
  channelBankM: 0.45,
  bankLiftM: 0.1,
  streamLiftM: 0.17,
  streamMinWidthM: 1.6,
} as const;

const POOL: Rgb = [0.06, 0.46, 0.56];
const POND: Rgb = [0.05, 0.16, 0.14];
const STREAM: Rgb = [0.03, 0.09, 0.1];
const COPING: Rgb = [0.78, 0.76, 0.71];
const TANK: Rgb = [0.5, 0.49, 0.46];
const BANK: Rgb = [0.42, 0.41, 0.39];

/** Empty mesh arrays. */
export function emptyArrays(): WaterArrays {
  return { positions: [], normals: [], colors: [], indices: [] };
}

function push(
  out: WaterArrays,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  colour: Rgb,
  shade = 1,
): number {
  out.positions.push(x, y, z);
  out.normals.push(nx, ny, nz);
  out.colors.push(colour[0] * shade, colour[1] * shade, colour[2] * shade);
  return out.positions.length / 3 - 1;
}

/** Ring moved outwards by distance; expects a ring that is counter-clockwise seen from above. */
export function offsetRing(ring: readonly Vec2[], distance: number): Vec2[] {
  const out: Vec2[] = [];
  const count = ring.length;
  for (let i = 0; i < count; i += 1) {
    const prev = ring[(i + count - 1) % count];
    const here = ring[i];
    const next = ring[(i + 1) % count];
    const inLen = Math.hypot(here[0] - prev[0], here[1] - prev[1]) || 1;
    const outLen = Math.hypot(next[0] - here[0], next[1] - here[1]) || 1;
    const n0x = -(here[1] - prev[1]) / inLen;
    const n0z = (here[0] - prev[0]) / inLen;
    const n1x = -(next[1] - here[1]) / outLen;
    const n1z = (next[0] - here[0]) / outLen;
    let mx = n0x + n1x;
    let mz = n0z + n1z;
    const length = Math.hypot(mx, mz);
    if (length < 1e-6) {
      mx = n0x;
      mz = n0z;
    } else {
      mx /= length;
      mz /= length;
    }
    const scale = distance / Math.max(mx * n0x + mz * n0z, 0.45);
    out.push([here[0] + mx * scale, here[1] + mz * scale]);
  }
  return out;
}

/**
 * Basin for a pool, tank or pond: flat water just above the highest ground point of its
 * outline, a coping around it and walls down to the ground where it stands proud.
 * Returns the water level, or null if the ring is unusable.
 */
export function buildBasin(
  ringIn: readonly Vec2[],
  groundAt: GroundSampler,
  tint: Rgb,
  stone: Rgb,
  water: WaterArrays,
  solid: WaterArrays,
): number | null {
  const ring = cleanRing(ringIn, true);
  if (!ring) return null;
  let high = -Infinity;
  for (const [x, z] of ring) high = Math.max(high, groundAt(x, z));
  const level = high + INLAND.basinLiftM;
  const base = water.positions.length / 3;
  for (const [x, z] of ring) push(water, x, level, z, 0, 1, 0, tint);
  const contour = ring.map(([x, z]) => new Vector2(x, z));
  for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) {
    const [ax, az] = ring[a];
    const [bx, bz] = ring[b];
    const [cx, cz] = ring[c];
    const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 0;
    water.indices.push(base + a, base + (up ? b : c), base + (up ? c : b));
  }

  const outer = offsetRing(ring, INLAND.copingWidthM);
  const top = level + INLAND.copingHeightM;
  const count = ring.length;
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    const i0 = push(solid, ring[i][0], top, ring[i][1], 0, 1, 0, stone);
    const i1 = push(solid, ring[j][0], top, ring[j][1], 0, 1, 0, stone);
    const o0 = push(solid, outer[i][0], top, outer[i][1], 0, 1, 0, stone);
    const o1 = push(solid, outer[j][0], top, outer[j][1], 0, 1, 0, stone);
    solid.indices.push(i0, o0, i1, o0, o1, i1);

    const dx = ring[j][0] - ring[i][0];
    const dz = ring[j][1] - ring[i][1];
    const length = Math.hypot(dx, dz) || 1;
    const nx = -dz / length;
    const nz = dx / length;
    const w0 = push(solid, ring[i][0], top, ring[i][1], -nx, 0, -nz, stone, 0.8);
    const w1 = push(solid, ring[j][0], top, ring[j][1], -nx, 0, -nz, stone, 0.8);
    const w2 = push(solid, ring[i][0], level - 0.05, ring[i][1], -nx, 0, -nz, stone, 0.7);
    const w3 = push(solid, ring[j][0], level - 0.05, ring[j][1], -nx, 0, -nz, stone, 0.7);
    solid.indices.push(w0, w1, w2, w1, w3, w2);

    const g0 = groundAt(outer[i][0], outer[i][1]);
    const g1 = groundAt(outer[j][0], outer[j][1]);
    if (Math.min(g0, g1) > top - 0.05) continue;
    const s0 = push(solid, outer[i][0], top, outer[i][1], nx, 0, nz, stone, 0.92);
    const s1 = push(solid, outer[j][0], top, outer[j][1], nx, 0, nz, stone, 0.92);
    const low0 = Math.min(g0, top) - 0.4;
    const low1 = Math.min(g1, top) - 0.4;
    const s2 = push(solid, outer[i][0], low0, outer[i][1], nx, 0, nz, stone, 0.8);
    const s3 = push(solid, outer[j][0], low1, outer[j][1], nx, 0, nz, stone, 0.8);
    solid.indices.push(s0, s2, s1, s1, s2, s3);
  }
  return level;
}

/** Large water area laid on the ground, e.g. a river mouth. */
export function buildDrapedWater(
  ringIn: readonly Vec2[],
  groundAt: GroundSampler,
  tint: Rgb,
  water: WaterArrays,
): boolean {
  const ring = cleanRing(ringIn, true);
  if (!ring) return false;
  const mesh = tessellateRing(ring, 6);
  const base = water.positions.length / 3;
  for (const [x, z] of mesh.points) {
    push(water, x, groundAt(x, z) + INLAND.drapeLiftM, z, 0, 1, 0, tint);
  }
  for (const index of mesh.triangles) water.indices.push(base + index);
  return mesh.triangles.length > 0;
}

/** Channel along a line: a dark water ribbon between two narrow banks, laid on the ground. */
export function buildChannel(
  way: Pick<Waterway, 'points' | 'width_m' | 'kind'>,
  groundAt: GroundSampler,
  water: WaterArrays,
  solid: WaterArrays,
): number {
  const line = resampleLine(way.points, INLAND.channelSampleM);
  if (line.length < 2) return 0;
  const narrow = way.kind === 'drain' || way.kind === 'ditch';
  const width = narrow ? Math.max(way.width_m, 0.5) : Math.max(way.width_m, INLAND.streamMinWidthM);
  const bank = narrow ? 0.25 : INLAND.channelBankM;
  const rows: number[][] = [];
  for (let i = 0; i < line.length; i += 1) {
    const prev = line[Math.max(i - 1, 0)];
    const next = line[Math.min(i + 1, line.length - 1)];
    const length = Math.hypot(next[0] - prev[0], next[1] - prev[1]) || 1;
    const sx = -(next[1] - prev[1]) / length;
    const sz = (next[0] - prev[0]) / length;
    const row: number[] = [];
    for (const [offset, target, lift, colour] of [
      [-(width / 2 + bank), solid, INLAND.bankLiftM, BANK],
      [width / 2 + bank, solid, INLAND.bankLiftM, BANK],
      [-width / 2, water, INLAND.streamLiftM, STREAM],
      [width / 2, water, INLAND.streamLiftM, STREAM],
    ] as const) {
      const x = line[i][0] + sx * offset;
      const z = line[i][1] + sz * offset;
      row.push(push(target, x, groundAt(x, z) + lift, z, 0, 1, 0, colour));
    }
    rows.push(row);
  }
  for (let i = 1; i < rows.length; i += 1) {
    const a = rows[i - 1];
    const b = rows[i];
    solid.indices.push(a[0], a[1], b[0], b[0], a[1], b[1]);
    water.indices.push(a[2], a[3], b[2], b[2], a[3], b[3]);
  }
  return rows.length - 1;
}

function toGeometry(arrays: WaterArrays): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(arrays.positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(arrays.normals), 3));
  geometry.setAttribute('color', new BufferAttribute(Float32Array.from(arrays.colors), 3));
  geometry.setIndex(arrays.indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function ringSpan(ring: readonly Vec2[]): { x: number; z: number; span: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of ring) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  return {
    x: (minX + maxX) / 2,
    z: (minZ + maxZ) / 2,
    span: Math.hypot(maxX - minX, maxZ - minZ),
  };
}

const CHANNEL_KINDS = new Set(['stream', 'river', 'canal', 'drain', 'ditch']);

/** Build all still water of the world, cut into chunks. */
export async function createInlandWater(
  ctx: WorldContext,
  ripples: Texture,
): Promise<InlandWater> {
  const extras = await loadFeatureExtras(ctx.data);
  const buckets = new Map<string, { water: WaterArrays; solid: WaterArrays }>();
  const bucketAt = (x: number, z: number): { water: WaterArrays; solid: WaterArrays } => {
    const { cx, cz } = chunkCoord(x, z);
    const key = chunkKey(cx, cz);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { water: emptyArrays(), solid: emptyArrays() };
      buckets.set(key, bucket);
    }
    return bucket;
  };

  ctx.data.features.water.forEach((area, i) => {
    const kind = (area as { kind?: string }).kind ?? extras.waterKinds[i];
    const { x, z, span } = ringSpan(area.ring);
    if (ctx.heightAt(x, z) <= ctx.grid.seaLevel) return;
    const bucket = bucketAt(x, z);
    const pool = kind === undefined || kind === 'swimming_pool';
    const flowing = kind === 'stream' || kind === 'river';
    if (flowing || span > INLAND.basinMaxSpanM) {
      buildDrapedWater(area.ring, ctx.heightAt, flowing ? STREAM : POND, bucket.water);
      return;
    }
    buildBasin(
      area.ring,
      ctx.heightAt,
      pool ? POOL : POND,
      pool ? COPING : TANK,
      bucket.water,
      bucket.solid,
    );
  });

  for (const way of extras.waterways) {
    if (way.tunnel || !CHANNEL_KINDS.has(way.kind)) continue;
    const middle = way.points[Math.floor(way.points.length / 2)];
    const bucket = bucketAt(middle[0], middle[1]);
    buildChannel(way, ctx.heightAt, bucket.water, bucket.solid);
  }

  const object = new Group();
  object.name = 'inland-water';
  const chunks = new ChunkGroup({ name: 'inland-water-chunks', cullMarginM: 20 });
  object.add(chunks.object);
  const still = createWaterMaterial({ mode: 'still', normalMap: ripples });
  const stone = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  for (const [key, bucket] of buckets) {
    if (bucket.water.indices.length > 0) {
      const mesh = new Mesh(cutChannel(toGeometry(bucket.water), ctx.grid.channelCuts), still.material);
      mesh.renderOrder = 2;
      chunks.add(`water:${key}`, mesh, { maxDistance: ctx.settings.lod.midM * 2.5 });
    }
    if (bucket.solid.indices.length > 0) {
      const mesh = new Mesh(cutChannel(toGeometry(bucket.solid), ctx.grid.channelCuts), stone);
      mesh.receiveShadow = true;
      chunks.add(`stone:${key}`, mesh, { maxDistance: ctx.settings.lod.midM * 1.5 });
    }
  }

  // Basin rims and channel banks share one opaque material. Keep the transparent
  // sheets independent so they still sort against route lines and place markers.
  chunks.batch(mesh => mesh.material === stone);

  const frustum = new Frustum();
  const projection = new Matrix4();
  return {
    object,
    update(light: WaterLightState, camera: Camera): void {
      still.update(light);
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      chunks.update(camera.position, frustum);
    },
    dispose(): void {
      chunks.dispose();
      still.material.dispose();
      stone.dispose();
      object.removeFromParent();
    },
  };
}
