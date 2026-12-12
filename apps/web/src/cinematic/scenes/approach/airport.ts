/**
 * Airport patch for the approach: terrain, runway with markings and lights, taxiways, apron,
 * terminal and town massing from public/world-airport/ (tools/bake/airport.py), plus the deck
 * on its columns as own geometry. Everything is placed in the bay frame (format.ts toBay).
 *
 * The terrain reuses the world's terrain material and tile mesher; only the map transform is
 * shifted to the patch's own origin.
 */
import {
  BufferAttribute,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LOD,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import type { Quality } from '../../../config';
import { CONFIG } from '../../../config';
import { extendMaterial } from '../../../render/shader';
import type { TextureRegistry } from '../../../render/textures';
import type { Rng } from '../../../util/random';
import type { Vec2, WorldData } from '../../../world/format';
import { gridFromWorld, heightAt, type HeightGrid } from '../../../world/heightfield';
import {
  LOD_TOLERANCE,
  lodMaxDistances,
  lodStrides,
  skirtDepth,
  TILE_CELLS,
} from '../../../world/layers/terrain/lod';
import { buildTerrainMaps } from '../../../world/layers/terrain/maps';
import {
  createTerrainMaterial,
  type TerrainMaterial,
} from '../../../world/layers/terrain/material';
import { loadWorld } from '../../../world/load';
import { buildBuildingArrays } from '../../../world/mesh/buildings';
import {
  buildTerrainTileArrays,
  terrainTileError,
  terrainTileRects,
} from '../../../world/mesh/terrain';
import { densify, GeometryWriter } from './build';
import {
  type AirportData,
  fromBay,
  parseAirport,
  runwayHeightAt,
  runwayStation,
  toBay,
} from './format';

/** Folder of the patch below the app base. */
export const AIRPORT_DIR = 'world-airport/';
/** Road classes drawn on the patch. */
const DRAWN_ROADS = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'motorway_link',
  'trunk_link',
  'primary_link',
  'residential',
  'unclassified',
]);
/** Lights: spacing of the edge lights and their colours (scene-linear, beyond white). */
const EDGE_LIGHT_SPACING_M = 60;
const LIGHT_GAIN = 5;

/** Runway in the bay frame, for the flight path and the cameras. */
export interface RunwayFrame {
  /** South-west and north-east end of the axis, bay frame. */
  start: Vec2;
  end: Vec2;
  widthM: number;
  /** Surface heights every profileStepM from start. */
  profileStepM: number;
  profile: readonly number[];
  /** Station of the threshold of runway 23 (the north-east one), metres from start. */
  threshold23M: number;
  /** Station range of the runway on the deck on columns. */
  deckFromM: number;
  deckToM: number;
  /** Largest station the deck outline reaches (it extends past the runway end). */
  deckEndM: number;
}

/** Inputs of loadAirportPatch. */
export interface AirportPatchOptions {
  /** App base URL with a trailing slash. */
  baseUrl: string;
  signal?: AbortSignal;
  renderer: WebGLRenderer;
  textures: TextureRegistry;
  quality: Quality;
  rng: Rng;
}

/** The built patch. */
export interface AirportPatch {
  readonly object: Group;
  readonly data: AirportData;
  readonly runway: RunwayFrame;
  /** Rectangle of the patch in the bay frame: [west, north, east, south]. */
  readonly bounds: [number, number, number, number];
  /** Terrain height of the patch at a bay-frame point (the deck not included). */
  groundAt(x: number, z: number): number;
  /** Top of the deck or runway at a bay-frame point if it lies on the airfield, else null. */
  pavementAt(x: number, z: number): number | null;
  /** Columns of the deck in the bay frame: x, z, bottom, top. */
  pillars(): { x: number; z: number; bottom: number; top: number }[];
  /**
   * Draw the patch moved by (dx, dz) from its placement (the island switch), terrain maps
   * included; groundAt, pavementAt, bounds and pillars stay in the placement's frame.
   */
  place(dx: number, dz: number): void;
  /** Triangles in all meshes at their finest level. */
  triangles(): number;
  dispose(): void;
}

/** Runway frame from airport.json, mapped into the bay frame. */
export function runwayFrameOf(data: AirportData): RunwayFrame {
  const { runway, placement, deck } = data;
  const t23 = runway.thresholds.find((t) => t.ref === '23');
  return {
    start: toBay(placement, runway.start[0], runway.start[1]),
    end: toBay(placement, runway.end[0], runway.end[1]),
    widthM: runway.widthM,
    profileStepM: runway.profileStepM,
    profile: runway.profile,
    threshold23M: t23 ? t23.stationM : runway.lengthM - 150,
    deckFromM: deck ? deck.fromM : runway.lengthM,
    deckToM: deck ? deck.toM : runway.lengthM,
    deckEndM: deck
      ? Math.max(...deck.ring.map(([x, z]) => runwayStation(runway, x, z)[0]))
      : runway.lengthM,
  };
}

/**
 * Shift the terrain material's map transform from the grid's own centre to the bay frame.
 * Returns a setter for an extra shift of the drawn patch (the island switch).
 */
function shiftTerrainMaps(
  material: Material,
  grid: HeightGrid,
  data: AirportData,
): (dx: number, dz: number) => void {
  const { offsetX, offsetZ, scaleX } = data.placement;
  const sx = (grid.cols - 1) / grid.cols / grid.sizeX / scaleX;
  const sz = (grid.rows - 1) / grid.rows / grid.sizeZ;
  let shiftX = 0;
  let shiftZ = 0;
  let target: { value: Vector4 } | null = null;
  const apply = (): void => {
    target?.value.set(sx, sz, 0.5 - (offsetX + shiftX) * sx, 0.5 - (offsetZ + shiftZ) * sz);
  };
  extendMaterial(material, {
    key: 'airport-patch',
    edit(shader) {
      target = (shader.uniforms.secMapXform as { value: Vector4 } | undefined) ?? null;
      apply();
    },
  });
  return (dx, dz) => {
    shiftX = dx;
    shiftZ = dz;
    apply();
  };
}

function textureMaterial(
  textures: TextureRegistry,
  name: string,
  color: string,
  roughness: number,
): MeshStandardMaterial {
  const set = textures.get(name);
  return new MeshStandardMaterial({
    color,
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    roughness,
    metalness: 0,
  });
}

/** White designation number ("23"), drawn upright on a small canvas. */
function numberTexture(text: string): Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#ffffff';
  g.font = 'bold 330px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 200, 250);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Load public/world-airport/ and build the patch. */
export async function loadAirportPatch(options: AirportPatchOptions): Promise<AirportPatch> {
  const base = `${options.baseUrl}${AIRPORT_DIR}`;
  const [world, airportJson] = await Promise.all([
    loadWorld(base, url => fetch(url, { signal: options.signal })),
    fetch(`${base}airport.json`, { signal: options.signal }).then((r) => {
      if (!r.ok) throw new Error(`airport.json: HTTP ${r.status}`);
      return r.json() as Promise<unknown>;
    }),
  ]);
  options.signal?.throwIfAborted();
  return buildAirportPatch(world, parseAirport(airportJson), options);
}

/** Build the patch from loaded data. */
export function buildAirportPatch(
  world: WorldData,
  data: AirportData,
  options: AirportPatchOptions,
): AirportPatch {
  const root = new Group();
  root.name = 'approach-airport';
  const grid = gridFromWorld(world);
  const { placement, runway } = data;
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(item: T): T => {
    owned.push(item);
    return item;
  };
  const local = (x: number, z: number): Vec2 => fromBay(placement, x, z);
  const groundAt = (x: number, z: number): number => {
    const [lx, lz] = local(x, z);
    return heightAt(grid, lx, lz);
  };
  const surfaceLocal = (x: number, z: number): number =>
    runwayHeightAt(runway, runwayStation(runway, x, z)[0]);
  const surfaceAt = (x: number, z: number): number => {
    const [lx, lz] = local(x, z);
    return surfaceLocal(lx, lz);
  };
  const frame = runwayFrameOf(data);
  const ux = (frame.end[0] - frame.start[0]) / Math.hypot(frame.end[0] - frame.start[0],
    frame.end[1] - frame.start[1]);
  const uz = (frame.end[1] - frame.start[1]) / Math.hypot(frame.end[0] - frame.start[0],
    frame.end[1] - frame.start[1]);
  /** Point on the runway: station s from the south-west end, d metres to the left. */
  const at = (s: number, d: number, lift: number): Vector3 => {
    const x = frame.start[0] + ux * s + uz * d;
    const z = frame.start[1] + uz * s - ux * d;
    return new Vector3(x, surfaceAt(x, z) + lift, z);
  };
  const mapRing = (ring: readonly Vec2[]): Vec2[] => ring.map(([x, z]) => toBay(placement, x, z));
  let triangleCount = 0;
  const addMesh = (writer: GeometryWriter, material: Material, name: string): Mesh | null => {
    const geometry = writer.build();
    if (!geometry) return null;
    own(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    triangleCount += (geometry.index?.count ?? 0) / 3;
    root.add(mesh);
    return mesh;
  };

  // Terrain: the world's tile mesher and material, tiles in the bay frame, LOD per tile.
  const maps = buildTerrainMaps(grid, world.buildings);
  const settings = CONFIG.quality[options.quality];
  const terrain: TerrainMaterial = createTerrainMaterial(
    grid,
    maps,
    options.textures,
    options.quality,
    settings.textureSize,
    Math.min(settings.anisotropy, options.renderer.capabilities.getMaxAnisotropy()),
  );
  owned.push(terrain);
  // At the low approach camera, repeated 2.8 m terrace risers read as contour lines.
  terrain.material.defines = { ...terrain.material.defines, SEC_AIRPORT_COAST: 1 };
  const shiftMaps = shiftTerrainMaps(terrain.material, grid, data);
  const strides = lodStrides(settings.terrainStride);
  for (const rect of terrainTileRects(grid, TILE_CELLS)) {
    const fine = buildTerrainTileArrays(grid, rect, 1, 0);
    if (fine.maxY < -2) continue;
    const errors = strides.map((stride) => terrainTileError(grid, rect, stride));
    const distances = lodMaxDistances(errors, LOD_TOLERANCE[options.quality]);
    const skirt = skirtDepth(errors[errors.length - 1]);
    const lod = new LOD();
    const cx = -grid.sizeX / 2 + (rect.col0 + rect.cols / 2) * grid.cellX;
    const cz = -grid.sizeZ / 2 + (rect.row0 + rect.rows / 2) * grid.cellZ;
    const [bx, bz] = toBay(placement, cx, cz);
    lod.position.set(bx, 0, bz);
    strides.forEach((stride, level) => {
      const arrays = buildTerrainTileArrays(grid, rect, stride, skirt);
      const p = arrays.positions;
      for (let i = 0; i < p.length; i += 3) {
        p[i] = placement.scaleX * p[i] + placement.offsetX - bx;
        p[i + 2] = p[i + 2] + placement.offsetZ - bz;
      }
      const tile = tileGeometry(p, arrays.normals, arrays.indices);
      own(tile);
      const mesh = new Mesh(tile, terrain.material);
      mesh.name = `airport-terrain ${rect.col0},${rect.row0} /${stride}`;
      mesh.receiveShadow = true;
      if (level === 0) triangleCount += arrays.indices.length / 3;
      lod.addLevel(mesh, level === 0 ? 0 : distances[level - 1]);
    });
    root.add(lod);
  }

  // Materials of the airfield.
  const asphalt = own(textureMaterial(options.textures, 'asphalt', '#5f6266', 0.9));
  const concrete = own(textureMaterial(options.textures, 'concrete', '#c9c6bf', 0.85));
  const deckConcrete = own(textureMaterial(options.textures, 'concrete', '#c4c6c8', 0.9));
  // The underside sees mostly the warm ground bounce; a cooler tint keeps it concrete grey.
  const deckUnderside = own(
    new MeshStandardMaterial({ color: '#a7b2bc', roughness: 0.95, metalness: 0 }),
  );
  const columnConcrete = own(
    new MeshStandardMaterial({ color: '#b9b5ae', roughness: 0.92, metalness: 0 }),
  );
  const paint = own(
    new MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.7, polygonOffset: true,
      polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  const yellow = own(
    new MeshStandardMaterial({ color: '#e8b628', roughness: 0.7, polygonOffset: true,
      polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  const rubber = own(
    new MeshStandardMaterial({ color: '#141414', roughness: 0.95, transparent: true,
      opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
      polygonOffsetUnits: -1 }),
  );
  for (const material of [asphalt, concrete, deckConcrete]) {
    for (const texture of [material.map, material.normalMap, material.roughnessMap]) {
      if (texture) texture.wrapS = texture.wrapT = RepeatWrapping;
    }
  }
  const asphaltRepeat = options.textures.get('asphalt').repeatMeters;
  const concreteRepeat = options.textures.get('concrete').repeatMeters;

  // Runway with shoulders, taxiways and apron.
  const length = runway.lengthM;
  const pavement = new GeometryWriter();
  const halfWidth = runway.widthM / 2 + 7.5;
  for (let s = 0; s < length; s += 10) {
    const s1 = Math.min(s + 10, length);
    pavement.quad(
      at(s, -halfWidth, 0.06),
      at(s1, -halfWidth, 0.06),
      at(s1, halfWidth, 0.06),
      at(s, halfWidth, 0.06),
      [-halfWidth / asphaltRepeat, s / asphaltRepeat, halfWidth / asphaltRepeat,
        s1 / asphaltRepeat],
    );
  }
  for (const taxiway of data.taxiways) {
    pavement.ribbon(mapRing(taxiway.points), taxiway.widthM + 4, surfaceAt, 0.04,
      asphaltRepeat, 6);
  }
  addMesh(pavement, asphalt, 'airport-pavement');
  const apron = new GeometryWriter();
  const apronTop = (x: number, z: number): number => surfaceAt(x, z) + 0.035;
  for (const item of data.aprons) apron.polygon(mapRing(item.ring), apronTop, concreteRepeat);
  addMesh(apron, concrete, 'airport-apron');

  // Markings: centre line, edges, thresholds, touchdown zones, aiming points, numbers.
  const marks = new GeometryWriter();
  const stripe = (s0: number, s1: number, d0: number, d1: number): void => {
    marks.quad(at(s0, d0, 0.09), at(s1, d0, 0.09), at(s1, d1, 0.09), at(s0, d1, 0.09));
  };
  const half = runway.widthM / 2;
  stripe(0, length, half - 0.9, half);
  stripe(0, length, -half, -half + 0.9);
  const thresholds = runway.thresholds.map((t) => ({ ref: t.ref, s: t.stationM,
    sign: t.stationM < length / 2 ? 1 : -1 }));
  for (const { s, sign } of thresholds) {
    // Threshold bar, then 12 piano keys of 30 m (runway 45 m wide).
    stripe(s, s + sign * 1.8, -half, half);
    for (let k = 0; k < 12; k += 1) {
      const d = -half + 3 + k * 3.45 + (k >= 6 ? 3.6 : 0) - 1.8;
      stripe(s + sign * 6, s + sign * 36, d, d + 1.8);
    }
    // Touchdown zone pairs at 150 .. 900 m and the aiming point at 400 m.
    const tdz: [number, number][] = [[150, 3], [300, 3], [600, 2], [750, 2], [900, 1]];
    for (const [distance, count] of tdz) {
      for (const side of [1, -1]) {
        for (let k = 0; k < count; k += 1) {
          const d0 = side * (9 + k * 3.3);
          stripe(s + sign * distance, s + sign * (distance + 22.5), d0, d0 + side * 1.8);
        }
      }
    }
    for (const side of [1, -1]) {
      stripe(s + sign * 400, s + sign * 460, side * 9, side * 19);
    }
  }
  const dashFrom = Math.min(...thresholds.map((t) => t.s)) + 60;
  const dashTo = Math.max(...thresholds.map((t) => t.s)) - 60;
  for (let s = dashFrom; s + 30 < dashTo; s += 50) stripe(s, s + 30, -0.45, 0.45);
  addMesh(marks, paint, 'airport-markings');
  for (const { ref, s, sign } of thresholds) {
    const texture = numberTexture(ref);
    if (!texture) continue;
    own(texture);
    const material = own(new MeshBasicMaterial({ map: texture, transparent: true,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      color: '#d9d9d4' }));
    const number = new GeometryWriter();
    const s0 = s + sign * 48;
    const s1 = s0 + sign * 13.5;
    number.quad(at(s0, -4.5 * sign, 0.1), at(s0, 4.5 * sign, 0.1), at(s1, 4.5 * sign, 0.1),
      at(s1, -4.5 * sign, 0.1), [1, 0, 0, 1]);
    const mesh = addMesh(number, material, `airport-number-${ref}`);
    if (mesh) mesh.receiveShadow = false;
  }
  const yellowLines = new GeometryWriter();
  for (const taxiway of data.taxiways) {
    for (const part of offRunway(taxiway.points, runway, half + 2)) {
      yellowLines.ribbon(mapRing(part), 0.3, surfaceAt, 0.08, 1, 4);
    }
  }
  addMesh(yellowLines, yellow, 'airport-taxi-lines');
  const tyres = new GeometryWriter();
  for (const { s, sign } of thresholds) {
    for (let k = 0; k < 40; k += 1) {
      const from = s + sign * (260 + options.rng.range(0, 650));
      const offset = options.rng.range(-5, 5);
      const len = options.rng.range(15, 60);
      const w = options.rng.range(0.6, 2.2);
      for (const side of [1, -1]) {
        const d = side * 3.6 + offset * 0.4;
        tyres.quad(at(from, d - w / 2, 0.085), at(from + sign * len, d - w / 2, 0.085),
          at(from + sign * len, d + w / 2, 0.085), at(from, d + w / 2, 0.085));
      }
    }
  }
  const tyreMesh = addMesh(tyres, rubber, 'airport-tyre-marks');
  if (tyreMesh) tyreMesh.renderOrder = 2;

  // Deck: slab, edge, beams under it and the columns.
  if (data.deck) {
    const ring = mapRing(data.deck.ring);
    const top = (x: number, z: number): number => surfaceAt(x, z) + 0.02;
    const slab = new GeometryWriter();
    slab.polygon(ring, top, concreteRepeat);
    const thickness = data.deck.thicknessM;
    for (let i = 0; i < ring.length; i += 1) {
      const [ax, az] = ring[i];
      const [bx, bz] = ring[(i + 1) % ring.length];
      const ay = top(ax, az);
      const by = top(bx, bz);
      const a = new Vector3(ax, ay, az);
      const b = new Vector3(bx, by, bz);
      const c = new Vector3(bx, by - thickness, bz);
      const d = new Vector3(ax, ay - thickness, az);
      // The ring is clockwise from above (format), so outward faces wind a-d-c-b.
      slab.quad(a, d, c, b, [0, 0, Math.hypot(bx - ax, bz - az) / concreteRepeat, 1]);
    }
    const slabMesh = addMesh(slab, deckConcrete, 'airport-deck');
    const underside = new GeometryWriter();
    underside.polygon(ring, (x, z) => top(x, z) - thickness, concreteRepeat, undefined, true);
    addMesh(underside, deckUnderside, 'airport-deck-underside');
    if (slabMesh) slabMesh.castShadow = true;
    const beams = new GeometryWriter();
    const columns = data.pillars.map((p) => {
      const [x, z] = toBay(placement, p.x, p.z);
      const [s, d] = runwayStation(runway, p.x, p.z);
      return { x, z, s, d, top: p.top };
    });
    const rows = new Map<number, typeof columns>();
    for (const c of columns) {
      const key = Math.round(c.d / 5);
      rows.set(key, [...(rows.get(key) ?? []), c]);
    }
    const along = new Vector3(ux, 0, uz);
    const across = new Vector3(uz, 0, -ux);
    for (const row of rows.values()) {
      row.sort((a, b) => a.s - b.s);
      for (let i = 0; i < row.length - 1; i += 1) {
        const a = row[i];
        const b = row[i + 1];
        if (b.s - a.s > 60) continue;
        const centre = new Vector3((a.x + b.x) / 2, (a.top + b.top) / 2 - 1.1, (a.z + b.z) / 2);
        beams.box(
          centre,
          along.clone().multiplyScalar((b.s - a.s) / 2),
          new Vector3(0, 1.1, 0),
          across.clone().multiplyScalar(0.9),
        );
      }
    }
    const beamMesh = addMesh(beams, deckConcrete, 'airport-deck-beams');
    if (beamMesh) beamMesh.castShadow = true;

    const radius = data.pillarDiameterM / 2;
    const column = own(new CylinderGeometry(radius, radius * 1.08, 1, 20, 1, false));
    column.translate(0, 0.5, 0);
    // Pier cap: a block under the beams, as wide as the beam grid allows.
    const head = own(new BoxGeometry(radius * 3, 1.8, radius * 3));
    head.translate(0, -0.9, 0);
    const pillars = new InstancedMesh(column, columnConcrete, columns.length);
    const heads = new InstancedMesh(head, columnConcrete, columns.length);
    const matrix = new Matrix4();
    const q = new Quaternion();
    columns.forEach((c, i) => {
      const bottom = data.pillars[i].bottom - 1;
      matrix.compose(new Vector3(c.x, bottom, c.z), q, new Vector3(1, c.top - bottom, 1));
      pillars.setMatrixAt(i, matrix);
      matrix.compose(new Vector3(c.x, c.top, c.z), q, new Vector3(1, 1, 1));
      heads.setMatrixAt(i, matrix);
    });
    for (const mesh of [pillars, heads]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      root.add(mesh);
    }
    pillars.name = 'airport-columns';
    heads.name = 'airport-column-heads';
    triangleCount += columns.length * 80;
  }

  // Buildings of the patch (the terminal included), as plain massing.
  const arrays = buildBuildingArrays(world.buildings, (x, z) => heightAt(grid, x, z), 1.5);
  if (arrays.indices.length > 0) {
    const p = arrays.positions;
    for (let i = 0; i < p.length; i += 3) {
      p[i] = placement.scaleX * p[i] + placement.offsetX;
      p[i + 2] += placement.offsetZ;
    }
    const geometry = own(tileGeometry(p, arrays.normals, arrays.indices, arrays.colors));
    const material = own(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    const mesh = new Mesh(geometry, material);
    mesh.name = 'airport-buildings';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    triangleCount += arrays.indices.length / 3;
  }

  // Roads of the patch: draped ribbons.
  const roads = new GeometryWriter();
  const terrainLift = (x: number, z: number): number => groundAt(x, z);
  for (const road of world.roads) {
    if (!DRAWN_ROADS.has(road.kind) || road.tunnel || road.bridge) continue;
    roads.ribbon(mapRing(road.points), road.width_m, terrainLift, 0.25, asphaltRepeat, 6);
  }
  const roadMaterial = own(asphalt.clone());
  roadMaterial.polygonOffset = true;
  roadMaterial.polygonOffsetFactor = -1;
  roadMaterial.polygonOffsetUnits = -4;
  roadMaterial.color.set('#55585c');
  addMesh(roads, roadMaterial, 'airport-roads');

  // Lights: edges, thresholds, runway ends, PAPI of runway 23.
  const lightSpots: { p: Vector3; color: string }[] = [];
  for (let s = 0; s <= length; s += EDGE_LIGHT_SPACING_M) {
    for (const side of [1, -1]) lightSpots.push({ p: at(s, side * (half + 1.5), 0.35),
      color: '#fff3d6' });
  }
  for (const { s, sign } of thresholds) {
    for (let d = -half; d <= half + 0.01; d += 3) {
      lightSpots.push({ p: at(s - sign * 0.5, d, 0.3), color: '#3dff7a' });
    }
  }
  for (const s of [0.5, length - 0.5]) {
    for (let d = -half; d <= half + 0.01; d += 3) {
      lightSpots.push({ p: at(s, d, 0.3), color: '#ff3a24' });
    }
  }
  for (let s = 0; s <= length; s += 30) lightSpots.push({ p: at(s, 0, 0.12), color: '#f4f0e6' });
  const t23 = thresholds.find((t) => t.ref === '23');
  if (t23) {
    for (let k = 0; k < 4; k += 1) {
      const p = at(t23.s - 320, -(half + 15 + k * 9), 0.9);
      lightSpots.push({ p, color: k < 2 ? '#ff2a1a' : '#ffffff' });
    }
  }
  const lampGeometry = own(new CylinderGeometry(0.22, 0.22, 0.35, 6));
  const byColor = new Map<string, Vector3[]>();
  for (const spot of lightSpots) byColor.set(spot.color, [...(byColor.get(spot.color) ?? []),
    spot.p]);
  for (const [color, spots] of byColor) {
    const material = own(new MeshBasicMaterial({ color }));
    material.color.multiplyScalar(LIGHT_GAIN);
    material.toneMapped = false;
    const lamps = new InstancedMesh(lampGeometry, material, spots.length);
    const matrix = new Matrix4();
    spots.forEach((p, i) => lamps.setMatrixAt(i, matrix.makeTranslation(p.x, p.y, p.z)));
    lamps.computeBoundingSphere();
    lamps.name = 'airport-lights';
    root.add(lamps);
  }

  const corners = [
    toBay(placement, -grid.sizeX / 2, -grid.sizeZ / 2),
    toBay(placement, grid.sizeX / 2, grid.sizeZ / 2),
  ];
  const bounds: [number, number, number, number] = [
    corners[0][0],
    corners[0][1],
    corners[1][0],
    corners[1][1],
  ];
  root.updateMatrixWorld(true);
  return {
    object: root,
    data,
    runway: frame,
    bounds,
    groundAt,
    pavementAt(x: number, z: number): number | null {
      const [lx, lz] = local(x, z);
      const [s, d] = runwayStation(runway, lx, lz);
      if (s < 0 || s > runway.lengthM || Math.abs(d) > halfWidth) return null;
      return surfaceLocal(lx, lz) + 0.06;
    },
    place(dx: number, dz: number): void {
      root.position.set(dx, 0, dz);
      root.updateMatrixWorld(true);
      shiftMaps(dx, dz);
    },
    pillars() {
      return data.pillars.map((p) => {
        const [x, z] = toBay(placement, p.x, p.z);
        return { x, z, bottom: p.bottom, top: p.top };
      });
    },
    triangles: () => Math.round(triangleCount),
    dispose(): void {
      root.removeFromParent();
      root.traverse((child: Object3D) => {
        if (child instanceof InstancedMesh) child.dispose();
      });
      for (const item of owned) item.dispose();
      owned.length = 0;
    },
  };
}

/** Pieces of a polyline (airport frame) that lie outside the runway strip of halfWidth. */
export function offRunway(
  points: readonly Vec2[],
  runway: AirportData['runway'],
  halfWidth: number,
): Vec2[][] {
  const parts: Vec2[][] = [];
  let current: Vec2[] = [];
  for (const point of densify(points, 2)) {
    const [s, d] = runwayStation(runway, point[0], point[1]);
    const on = s >= 0 && s <= runway.lengthM && Math.abs(d) <= halfWidth;
    if (on) {
      if (current.length > 1) parts.push(current);
      current = [];
    } else current.push(point);
  }
  if (current.length > 1) parts.push(current);
  return parts;
}

/** Indexed geometry from the plain arrays of the world meshers. */
function tileGeometry(
  positions: Float32Array,
  normals: Float32Array,
  indices: Uint16Array | Uint32Array,
  colors?: Float32Array,
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  if (colors) geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}
