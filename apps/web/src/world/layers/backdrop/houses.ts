/**
 * Suburb beyond the bay: simple houses with tiled hip roofs on the first stretch of backdrop
 * around the bay, so the built-up slopes do not stop at the edge of the detailed world. With a
 * settlement raster (format.ts TownGrid) they stand where buildings really are; without one a
 * noise lattice places them. Farther out the material paints houses as specks (material.ts).
 */
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type IUniform,
} from 'three';
import { extendMaterial, insertAfter, replaceChunk } from '../../../render/shader';
import { hash2i, mulberry32, type Rng } from '../../../util/random';
import type { BackdropGrid, TownGrid } from './format';
import { farFogFragment } from './haze';
import { blendedHeight, distanceToBay, smoothstep, type Bay } from './surface';

/** Distance from the bay up to which houses stand at full density, and where they end. */
export const HOUSE_RING_M = { full: 350, end: 1100 } as const;
/**
 * Buffer along the bay edge: no house closer than start, thinned up to full. The detailed town
 * ends there and the ground blends over, so a row of boxes on the seam would stand out.
 */
export const HOUSE_BUFFER_M = { start: 45, full: 260 } as const;
/** Farthest distance from the bay at which houses of the settlement raster are built. */
export const TOWN_REACH_M = 3200;
/** Floats per house in the array returned by placeHouses. */
export const HOUSE_STRIDE = 9;
/** Offsets inside one house record; tint is wall index + TINT_BASE * roof index. */
export const HOUSE = {
  x: 0,
  y: 1,
  z: 2,
  width: 3,
  depth: 4,
  height: 5,
  yaw: 6,
  tint: 7,
  shape: 8,
};
/** Roof shapes of a house record. */
export const HouseShape = { Hip: 0, Gable: 1, Flat: 2 } as const;
/** Triangles of one house. */
export const HOUSE_TRIANGLES = 14;
/** Triangles of the far house: eight wall triangles and four roof faces. */
export const FAR_HOUSE_TRIANGLES = 12;
/** Edge of the ground cells the houses are grouped into, metres: one mesh and level each. */
export const HOUSE_CELL_M = 2048;
/**
 * A cell of houses draws the far house beyond this distance, metres in the reference view
 * (render/screenLod): the same distance at which the town's blocks change to far massing.
 */
export const HOUSE_FAR_M = 1300;
/** Relative band around HOUSE_FAR_M in which a cell keeps its level. */
export const HOUSE_FAR_BAND = 0.07;
/** Radix of the tint field. */
export const TINT_BASE = 8;

type Rgb = readonly [number, number, number];

/** Wall colours, sRGB: mostly white and cream as in the detailed town, a few pastel ones. */
export const HOUSE_WALLS: readonly Rgb[] = [
  [0.93, 0.92, 0.88],
  [0.9, 0.89, 0.85],
  [0.92, 0.89, 0.81],
  [0.88, 0.84, 0.74],
  [0.84, 0.72, 0.5],
  [0.84, 0.66, 0.6],
  [0.74, 0.8, 0.84],
  [0.8, 0.8, 0.78],
];
/** Tiled roof colours, sRGB: weathered terracotta of the detailed town. */
export const HOUSE_ROOFS: readonly Rgb[] = [
  [0.6, 0.34, 0.24],
  [0.55, 0.33, 0.25],
  [0.64, 0.39, 0.28],
  [0.49, 0.31, 0.25],
  [0.58, 0.36, 0.27],
  [0.44, 0.28, 0.22],
  [0.53, 0.38, 0.3],
  [0.62, 0.4, 0.31],
];
/** Flat roof colours, sRGB: weathered concrete, bitumen and tiled roof terraces. */
export const FLAT_ROOFS: readonly Rgb[] = [
  [0.55, 0.54, 0.51],
  [0.6, 0.58, 0.54],
  [0.47, 0.46, 0.44],
  [0.38, 0.37, 0.36],
  [0.56, 0.4, 0.32],
  [0.52, 0.5, 0.47],
  [0.5, 0.37, 0.3],
  [0.44, 0.43, 0.41],
];

const LATTICE_M = 16;
const MAX_CHANCE = 0.5;
const WALL_BELOW = 0.6;
const ROOF_RISE = 0.42;
const SLOPE_PROBE_M = 12;
/** Rise over half the depth of pitched roofs. */
const ROOF_PITCH = 0.48;

/** Share of houses kept at a distance from the bay: none on the seam, all beyond the buffer. */
export function bufferShare(distanceM: number): number {
  return smoothstep(HOUSE_BUFFER_M.start, HOUSE_BUFFER_M.full, distanceM);
}

/** Chance of a house per lattice cell for a distance to the bay, ground height and flatness. */
export function houseChance(distanceM: number, groundM: number, normalY: number): number {
  if (distanceM <= 0 || groundM < 2) return 0;
  const ring = 1 - smoothstep(HOUSE_RING_M.full, HOUSE_RING_M.end, distanceM);
  const low = 1 - smoothstep(380, 780, groundM);
  return MAX_CHANCE * ring * bufferShare(distanceM) * low * smoothstep(0.84, 0.94, normalY);
}

function pickTint(r1: number, r2: number): number {
  // Squared: the first, white walls are the most common.
  const wall = Math.min(HOUSE_WALLS.length - 1, Math.floor(r1 * r1 * HOUSE_WALLS.length));
  const roof = Math.min(HOUSE_ROOFS.length - 1, Math.floor(r2 * HOUSE_ROOFS.length));
  return wall + TINT_BASE * roof;
}

function pickShape(r: number): number {
  if (r < 0.58) return HouseShape.Hip;
  return r < 0.76 ? HouseShape.Gable : HouseShape.Flat;
}

/**
 * Size of a house: width along the ridge, depth and height in metres. Mostly one to three
 * storeys; big is 0..1 for cells with many buildings, which get larger, taller blocks.
 */
export function houseSize(random: () => number, big: number): [number, number, number] {
  const storeys = 1 + Math.floor(random() * random() * 3) + Math.round(big * 2 * random());
  const width = 6.5 + 6 * random() + 6 * big * random();
  const depth = 5.5 + 4 * random() + 3 * big * random();
  return [width, Math.min(depth, width), storeys * 3 + 0.4 + 0.6 * random()];
}

/** Downhill direction as a yaw and the up component of the ground normal at (x, z). */
function slopeAt(grid: BackdropGrid, bay: Bay, x: number, z: number): [number, number] {
  const p = SLOPE_PROBE_M;
  const dhdx = (blendedHeight(grid, bay, x + p, z) - blendedHeight(grid, bay, x - p, z)) / (2 * p);
  const dhdz = (blendedHeight(grid, bay, x, z + p) - blendedHeight(grid, bay, x, z - p)) / (2 * p);
  return [Math.atan2(-dhdx, -dhdz), 1 / Math.hypot(dhdx, 1, dhdz)];
}

function thin(houses: number[], maxHouses: number): Float32Array {
  const count = houses.length / HOUSE_STRIDE;
  if (count <= maxHouses) return new Float32Array(houses);
  const thinned = new Float32Array(maxHouses * HOUSE_STRIDE);
  for (let i = 0; i < maxHouses; i += 1) {
    const source = Math.floor((i * count) / maxHouses) * HOUSE_STRIDE;
    thinned.set(houses.slice(source, source + HOUSE_STRIDE), i * HOUSE_STRIDE);
  }
  return thinned;
}

/**
 * Place the houses around the bay on a noise lattice. Returns HOUSE_STRIDE floats per house
 * (see HOUSE), at most maxHouses of them, in a fixed order for a given seed.
 */
export function placeHouses(
  grid: BackdropGrid,
  bay: Bay,
  rng: Rng,
  maxHouses: number,
): Float32Array {
  const houses: number[] = [];
  const reachX = bay.halfX + HOUSE_RING_M.end;
  const reachZ = bay.halfZ + HOUSE_RING_M.end;
  for (let lz = -reachZ; lz < reachZ; lz += LATTICE_M) {
    for (let lx = -reachX; lx < reachX; lx += LATTICE_M) {
      const x = lx + rng.range(2, LATTICE_M - 2);
      const z = lz + rng.range(2, LATTICE_M - 2);
      const keep = rng.next();
      const [width, depth, height] = houseSize(() => rng.next(), 0);
      const turn = rng.range(-0.25, 0.25) + (rng.chance(0.25) ? Math.PI / 2 : 0);
      const tint = pickTint(rng.next(), rng.next());
      const shape = pickShape(rng.next());
      const distance = distanceToBay(bay, x, z);
      if (distance <= 0 || distance >= HOUSE_RING_M.end) continue;
      // houseChance never exceeds this bound: skip the height lookups where keep is above it.
      const bound =
        MAX_CHANCE * (1 - smoothstep(HOUSE_RING_M.full, HOUSE_RING_M.end, distance)) *
        bufferShare(distance);
      if (keep >= bound) continue;
      const ground = blendedHeight(grid, bay, x, z);
      if (ground < 2) continue;
      const [downhill, normalY] = slopeAt(grid, bay, x, z);
      if (keep >= houseChance(distance, ground, normalY)) continue;
      houses.push(x, ground, z, width, depth, height, downhill + turn, tint, shape);
    }
  }
  return thin(houses, maxHouses);
}

/** Axis-aligned rectangle [x0, z0, x1, z1] in metres. */
export type HouseRect = readonly [number, number, number, number];

/**
 * Houses on the lattice of placeHouses, but only outside the given rectangles (the collage
 * cores, whose raster houses come from placeTownHouses): the filler between the bay and the
 * next town. Each lattice cell has its own hashed random stream, so the cheap tests run first
 * and only the kept cells look up heights. At most maxHouses, deterministic for a seed.
 */
export function placeFillerHouses(
  grid: BackdropGrid,
  bay: Bay,
  outside: readonly HouseRect[],
  seed: number,
  maxHouses: number,
): Float32Array {
  const houses: number[] = [];
  const reachX = bay.halfX + HOUSE_RING_M.end;
  const reachZ = bay.halfZ + HOUSE_RING_M.end;
  const cols = Math.ceil((2 * reachX) / LATTICE_M);
  const rows = Math.ceil((2 * reachZ) / LATTICE_M);
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const random = mulberry32(hash2i(i, j, seed));
      const x = -reachX + i * LATTICE_M + 2 + random() * (LATTICE_M - 4);
      const z = -reachZ + j * LATTICE_M + 2 + random() * (LATTICE_M - 4);
      const keep = random();
      const distance = distanceToBay(bay, x, z);
      if (distance <= 0 || distance >= HOUSE_RING_M.end) continue;
      const bound =
        MAX_CHANCE * (1 - smoothstep(HOUSE_RING_M.full, HOUSE_RING_M.end, distance)) *
        bufferShare(distance);
      if (keep >= bound) continue;
      if (outside.some((r) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3])) continue;
      const ground = blendedHeight(grid, bay, x, z);
      if (ground < 2) continue;
      const [downhill, normalY] = slopeAt(grid, bay, x, z);
      if (keep >= houseChance(distance, ground, normalY)) continue;
      const [width, depth, height] = houseSize(random, 0);
      const turn = (random() - 0.5) * 0.5 + (random() < 0.25 ? Math.PI / 2 : 0);
      const tint = pickTint(random(), random());
      const shape = pickShape(random());
      houses.push(x, ground, z, width, depth, height, downhill + turn, tint, shape);
    }
  }
  return thin(houses, maxHouses);
}

/** Houses from a settlement raster and the distance from the bay up to which they reach. */
export interface TownHouses {
  houses: Float32Array;
  /** Distance of the farthest house from the bay, metres. */
  reachM: number;
}

/**
 * Place houses in the cells of the settlement raster that hold buildings, nearest to the bay
 * first, until maxHouses are placed or TOWN_REACH_M is reached. A cell gets one to three houses
 * by its count, scattered over the whole cell; none inside HOUSE_BUFFER_M.start, thinned up to
 * HOUSE_BUFFER_M.full. Deterministic for a seed.
 */
export function placeTownHouses(
  town: TownGrid,
  grid: BackdropGrid,
  bay: Bay,
  seed: number,
  maxHouses: number,
): TownHouses {
  const cells: { index: number; distance: number }[] = [];
  for (let row = 0; row < town.rows; row += 1) {
    const z = town.z0 + (row + 0.5) * town.cellM;
    for (let col = 0; col < town.cols; col += 1) {
      const index = row * town.cols + col;
      if (town.counts[index] === 0) continue;
      const distance = distanceToBay(bay, town.x0 + (col + 0.5) * town.cellM, z);
      if (distance > 0 && distance <= TOWN_REACH_M) cells.push({ index, distance });
    }
  }
  cells.sort((a, b) => a.distance - b.distance || a.index - b.index);
  const houses: number[] = [];
  let reachM = 0;
  for (const cell of cells) {
    if (houses.length / HOUSE_STRIDE >= maxHouses) break;
    const col = cell.index % town.cols;
    const row = Math.floor(cell.index / town.cols);
    const count = town.counts[cell.index];
    const random = mulberry32(hash2i(col, row, seed));
    if (random() >= bufferShare(cell.distance)) continue;
    const copies = count >= 4 ? 3 : count >= 2 ? 2 : 1;
    const alongX = random() < 0.5;
    for (let k = 0; k < copies; k += 1) {
      // One strip of the cell per house, placed anywhere inside its strip.
      const a = (k + 0.15 + 0.7 * random()) / copies;
      const b = 0.12 + 0.76 * random();
      const x = town.x0 + (col + (alongX ? a : b)) * town.cellM;
      const z = town.z0 + (row + (alongX ? b : a)) * town.cellM;
      const big = Math.min(1, (count - 1) / 6);
      const [width, depth, height] = houseSize(random, big);
      const turn = (random() - 0.5) * 0.6 + (random() < 0.25 ? Math.PI / 2 : 0);
      const tint = pickTint(random(), random());
      const shape = pickShape(random());
      if (distanceToBay(bay, x, z) < HOUSE_BUFFER_M.start) continue;
      const ground = blendedHeight(grid, bay, x, z);
      if (ground < 2) continue;
      const [downhill] = slopeAt(grid, bay, x, z);
      houses.push(x, ground, z, width, depth, height, downhill + turn, tint, shape);
      reachM = Math.max(reachM, cell.distance);
    }
  }
  return { houses: thin(houses, maxHouses), reachM };
}

type Point = readonly [number, number, number];

/**
 * Unit house: walls from -0.5 to 0.5 in x and z and up to y = 1, reaching WALL_BELOW under
 * the ground line, with a hip roof whose ridge runs along x. Flat shaded; the attribute aPart
 * is 1 on the roof and 0 on the walls. The material moves the ridge per instance (see
 * houseRoof), which turns the same mesh into a hip, gable or flat roof. With `far` the roof is
 * four triangles meeting at the same peak height as the detailed roof.
 */
export function createHouseGeometry(far = false): BufferGeometry {
  const positions: number[] = [];
  const parts: number[] = [];
  const centre = new Vector3(0, 0.5, 0);
  const ab = new Vector3();
  const ac = new Vector3();
  const face = (part: number, ...corners: Point[]): void => {
    const [a, b, c] = corners.map((p) => new Vector3(...p));
    const outward = ab.subVectors(b, a).cross(ac.subVectors(c, a)).dot(a.clone().sub(centre)) > 0;
    const ordered = outward ? corners : [...corners].reverse();
    for (let i = 1; i < ordered.length - 1; i += 1) {
      for (const p of [ordered[0], ordered[i], ordered[i + 1]]) {
        positions.push(...p);
        parts.push(part);
      }
    }
  };
  const ring = (half: number, y: number): Point[] => [
    [-half, y, -half],
    [half, y, -half],
    [half, y, half],
    [-half, y, half],
  ];
  const foot = ring(0.5, -WALL_BELOW);
  const top = ring(0.5, 1);
  const eave = top;
  const ridgeWest: Point = [-0.2, 1 + ROOF_RISE, 0];
  const ridgeEast: Point = [0.2, 1 + ROOF_RISE, 0];
  for (let i = 0; i < 4; i += 1) {
    face(0, foot[i], foot[(i + 1) % 4], top[(i + 1) % 4], top[i]);
  }
  if (far) {
    const peak: Point = [0, 1 + ROOF_RISE, 0];
    for (let i = 0; i < 4; i += 1) face(1, eave[i], eave[(i + 1) % 4], peak);
  } else {
    face(1, eave[0], eave[1], ridgeEast, ridgeWest);
    face(1, eave[2], eave[3], ridgeWest, ridgeEast);
    face(1, eave[1], eave[2], ridgeEast);
    face(1, eave[3], eave[0], ridgeWest);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('aPart', new BufferAttribute(new Float32Array(parts), 1));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Roof of one house in unit space: half length of the ridge, rise of the ridge above the wall
 * top, and the half extent of the eaves. The rise follows the real size and the eaves
 * meet the wall corners at both detail levels.
 */
export function houseRoof(
  shape: number,
  width: number,
  depth: number,
  height: number,
): [number, number, number] {
  if (shape === HouseShape.Flat) return [0.5, 0.025, 0.5];
  const rise = Math.min((ROOF_PITCH * depth) / 2 / height, ROOF_RISE);
  const eave = 0.5;
  const ridge = shape === HouseShape.Gable ? eave : Math.max(0.5 - depth / 2 / width, 0.06);
  return [ridge, rise, eave];
}

/** Split placeHouses output into the four quadrants around the origin, empty ones left out. */
export function splitHousesByQuadrant(houses: Float32Array): Float32Array[] {
  const groups: number[][] = [[], [], [], []];
  for (let o = 0; o < houses.length; o += HOUSE_STRIDE) {
    const quadrant = (houses[o + HOUSE.x] < 0 ? 0 : 1) + (houses[o + HOUSE.z] < 0 ? 0 : 2);
    for (let k = 0; k < HOUSE_STRIDE; k += 1) groups[quadrant].push(houses[o + k]);
  }
  return groups.filter((group) => group.length > 0).map((group) => new Float32Array(group));
}

/** Split placeHouses output into square ground cells, in a stable order. */
export function splitHousesByCell(houses: Float32Array, cellM = HOUSE_CELL_M): Float32Array[] {
  const groups = new Map<string, number[]>();
  for (let o = 0; o < houses.length; o += HOUSE_STRIDE) {
    const key = `${Math.floor(houses[o + HOUSE.z] / cellM)},${Math.floor(houses[o + HOUSE.x] / cellM)}`;
    let group = groups.get(key);
    if (!group) {
      group = [];
      groups.set(key, group);
    }
    for (let k = 0; k < HOUSE_STRIDE; k += 1) group.push(houses[o + k]);
  }
  return [...groups.keys()].sort().map((key) => new Float32Array(groups.get(key) ?? []));
}

/** Whether a cell of houses at a distance draws the far house, with hysteresis. */
export function isFarHouseShown(distance: number, farM: number, shown: boolean): boolean {
  return distance > farM * (shown ? 1 - HOUSE_FAR_BAND : 1 + HOUSE_FAR_BAND);
}

/** What updateHouseLevels needs of a house mesh; createHouses stores it in userData.levels. */
export interface HouseLevels {
  full: BufferGeometry;
  far: BufferGeometry;
  box: Box3;
  shown: boolean;
}

const closest = new Vector3();

/** Give every cell of houses the full or the far house for the camera at eye. */
export function updateHouseLevels(meshes: readonly InstancedMesh[], eye: Vector3, farM: number): void {
  for (const mesh of meshes) {
    const levels = mesh.userData.levels as HouseLevels | undefined;
    if (!levels) continue;
    const distance = levels.box.clampPoint(eye, closest).distanceTo(eye);
    const far = isFarHouseShown(distance, farM, levels.shown);
    if (far === levels.shown) continue;
    levels.shown = far;
    mesh.geometry = far ? levels.far : levels.full;
  }
}

/**
 * Material of the houses: wall colour per instance, roof colour from the attribute aRoof.
 * lit is the share of houses with lit windows, shared with the island material.
 */
export function createHouseMaterial(lit: IUniform<number>, farM = { value: HOUSE_FAR_M }): MeshLambertMaterial {
  // Flat shading takes the normals from the moved faces, not from the unit mesh.
  const material = new MeshLambertMaterial({ flatShading: true });
  const fog = farFogFragment();
  return extendMaterial(material, {
    key: 'backdrop-houses-10',
    uniforms: { uBdLit: lit, uBdHouseFarM: farM },
    edit(shader) {
      shader.vertexShader = insertAfter(
        shader.vertexShader,
        'common',
        'attribute float aPart;\nattribute vec3 aRoof;\nattribute vec3 aShape;\n' +
          'uniform float uBdLit;\nuniform float uBdHouseFarM;\nvarying vec3 vBdHouse;\nvarying vec4 vBdFacade;',
      );
      shader.vertexShader = insertAfter(
        shader.vertexShader,
        'begin_vertex',
        /* glsl */ `
if (position.y > 1.1) {
  transformed.x = sign(position.x) * aShape.x;
  #ifdef USE_INSTANCING
    if (position.x != 0.0) {
      // Match the far peak before the cell can switch in either direction.
      vec3 offset = (modelMatrix * instanceMatrix)[3].xyz - cameraPosition;
      float range = uBdHouseFarM * uBdHouseFarM;
      transformed.x *= 1.0 - smoothstep(0.49 * range, ${((1 - HOUSE_FAR_BAND) ** 2).toFixed(6)} * range, dot(offset, offset));
    }
  #endif
  transformed.y = 1.0 + aShape.y;
}
`,
      );
      shader.vertexShader = insertAfter(
        shader.vertexShader,
        'color_vertex',
        /* glsl */ `
vBdHouse = vec3(1.0);
#ifdef USE_INSTANCING_COLOR
  vBdHouse = instanceColor.rgb;
#endif
if (aPart > 0.5) vBdHouse = aRoof;
vec2 bdSeed = modelMatrix[3].xz;
vec2 bays = vec2(3.0, 1.0);
#ifdef USE_INSTANCING
  bdSeed = (modelMatrix * instanceMatrix)[3].xz;
  float span = abs(normal.x) > 0.5 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
  bays = max(vec2(1.0), floor(vec2(span / 3.4, length(instanceMatrix[1].xyz) / 3.0) + 0.5));
#endif
float bdPick = fract(sin(dot(bdSeed, vec2(12.9898, 78.233))) * 43758.5453);
vBdFacade = vec4(vec2(position.x + position.z, position.y) * bays,
  (1.0 - aPart) * position.y, uBdLit > 0.0 ? step(bdPick, uBdLit * 1.6) : 0.0);
`,
      );
      let fragment = insertAfter(
        shader.fragmentShader,
        'common',
        'varying vec3 vBdHouse;\nvarying vec4 vBdFacade;',
      );
      fragment = insertAfter(fragment, 'color_fragment', /* glsl */ `
vec2 pixel = fwidth(vBdFacade.xy);
vec2 edge = clamp(pixel * 0.5, 0.001, 0.2);
vec2 withinBay = fract(vBdFacade.xy);
vec2 dist = abs(withinBay - vec2(0.5, 0.54));
vec2 pane = 1.0 - smoothstep(vec2(0.19, 0.22) - edge, vec2(0.19, 0.22) + edge, dist);
float wall = step(0.001, vBdFacade.z);
float skyReflection = smoothstep(0.38 - edge.y, 0.66 + edge.y, withinBay.y);
// As each bay axis becomes subpixel, retain its mean glazed fraction.
vec2 unresolved = smoothstep(vec2(0.22), vec2(0.8), pixel);
vec2 coverage = mix(pane, vec2(0.38, 0.44), unresolved);
skyReflection = mix(skyReflection, 0.5, unresolved.y);
vec3 glass = mix(vec3(0.065, 0.082, 0.087), vec3(0.15, 0.20, 0.22), skyReflection);
diffuseColor.rgb = mix(vBdHouse, glass, 0.84 * wall * coverage.x * coverage.y);
// The downhill side exposes the basalt footing below the plastered ground floor.
float footing = 1.0 - smoothstep(-0.08, -0.01, vBdFacade.z);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.13, 0.12) * vBdHouse, footing);
`);
      fragment = insertAfter(
        fragment,
        'emissivemap_fragment',
        /* glsl */ `
float room = fract(dot(floor(vBdFacade.xy), vec2(0.38197, 0.61803)) + vBdHouse.r * 3.17);
// Integrating the room brightness from 0.29 to 1 gives 0.401 per bay at a distance.
float roomGlow = mix((0.32 + 0.38 * room) * step(0.29, room), 0.401,
  max(unresolved.x, unresolved.y));
totalEmissiveRadiance += vec3(1.0, 0.62, 0.3) * roomGlow
  * coverage.x * coverage.y * wall * vBdFacade.w;
`,
      );
      shader.fragmentShader = replaceChunk(fragment, 'fog_fragment', fog);
    },
  });
}

/**
 * Instanced meshes of the houses from placeHouses output, one per ground cell, so the houses
 * out of view are culled and far cells draw the far house (updateHouseLevels). All share one
 * material; the two geometries of a cell share its instance attributes.
 */
export function createHouses(
  houses: Float32Array,
  lit: IUniform<number>,
  farM?: IUniform<number>,
): InstancedMesh[] {
  const geometry = createHouseGeometry();
  const farGeometry = createHouseGeometry(true);
  const material = createHouseMaterial(lit, farM);
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  const up = new Vector3(0, 1, 0);
  const tint = new Color();
  return splitHousesByCell(houses).map((group, index) => {
    const count = group.length / HOUSE_STRIDE;
    const own = geometry.clone();
    const roofs = new Float32Array(count * 3);
    const shapes = new Float32Array(count * 3);
    const mesh = new InstancedMesh(own, material, count);
    mesh.name = `backdrop-houses-${index}`;
    for (let i = 0; i < count; i += 1) {
      const o = i * HOUSE_STRIDE;
      position.set(group[o + HOUSE.x], group[o + HOUSE.y], group[o + HOUSE.z]);
      rotation.setFromAxisAngle(up, group[o + HOUSE.yaw]);
      scale.set(group[o + HOUSE.width], group[o + HOUSE.height], group[o + HOUSE.depth]);
      mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
      const packed = Math.round(group[o + HOUSE.tint]);
      const shape = Math.round(group[o + HOUSE.shape]);
      const wall = HOUSE_WALLS[packed % TINT_BASE] ?? HOUSE_WALLS[0];
      const palette = shape === HouseShape.Flat ? FLAT_ROOFS : HOUSE_ROOFS;
      const roof = palette[Math.floor(packed / TINT_BASE)] ?? palette[0];
      shapes.set(
        houseRoof(shape, group[o + HOUSE.width], group[o + HOUSE.depth], group[o + HOUSE.height]),
        i * 3,
      );
      mesh.setColorAt(i, tint.setRGB(wall[0], wall[1], wall[2], SRGBColorSpace));
      tint.setRGB(roof[0], roof[1], roof[2], SRGBColorSpace);
      roofs.set([tint.r, tint.g, tint.b], i * 3);
    }
    const far = farGeometry.clone();
    for (const target of [own, far]) {
      target.setAttribute('aRoof', new InstancedBufferAttribute(roofs, 3));
      target.setAttribute('aShape', new InstancedBufferAttribute(shapes, 3));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
    const levels: HouseLevels = {
      full: own,
      far,
      box: mesh.boundingBox?.clone() ?? new Box3(),
      shown: false,
    };
    mesh.userData.levels = levels;
    return mesh;
  });
}
