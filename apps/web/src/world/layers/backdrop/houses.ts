/**
 * Suburb beyond the bay: simple white houses with tiled hip roofs on the first stretch of
 * backdrop around the bay, so the built-up slopes do not stop at the edge of the detailed
 * world. Farther out the material paints houses as specks (see material.ts).
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { Rng } from '../../../util/random';
import type { BackdropGrid } from './format';
import { blendedHeight, distanceToBay, smoothstep, type Bay } from './surface';

/** Distance from the bay up to which houses stand at full density, and where they end. */
export const HOUSE_RING_M = { full: 350, end: 1100 } as const;
/** Floats per house in the array returned by placeHouses. */
export const HOUSE_STRIDE = 8;
/** Offsets inside one house record. */
export const HOUSE = { x: 0, y: 1, z: 2, width: 3, depth: 4, height: 5, yaw: 6, tint: 7 };
/** Triangles of one house. */
export const HOUSE_TRIANGLES = 14;

const LATTICE_M = 16;
const MAX_CHANCE = 0.5;
const WALL_BELOW = 0.6;
const ROOF_RISE = 0.42;
const ROOF_OVERHANG = 0.56;
const WALL_COLOUR = new Color().setRGB(0.93, 0.91, 0.86, SRGBColorSpace);
const ROOF_COLOUR = new Color().setRGB(0.7, 0.4, 0.27, SRGBColorSpace);
const TINTS = [
  [1, 1, 1],
  [1, 0.98, 0.93],
  [0.96, 0.94, 0.9],
  [1, 0.95, 0.84],
  [0.9, 0.9, 0.9],
] as const;

/** Chance of a house per lattice cell for a distance to the bay, ground height and flatness. */
export function houseChance(distanceM: number, groundM: number, normalY: number): number {
  if (distanceM <= 0 || groundM < 2) return 0;
  const ring = 1 - smoothstep(HOUSE_RING_M.full, HOUSE_RING_M.end, distanceM);
  const low = 1 - smoothstep(380, 780, groundM);
  return MAX_CHANCE * ring * low * smoothstep(0.84, 0.94, normalY);
}

/**
 * Place the houses around the bay. Returns HOUSE_STRIDE floats per house (see HOUSE), at most
 * maxHouses of them, in a fixed order for a given seed.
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
  const probe = 12;
  for (let lz = -reachZ; lz < reachZ; lz += LATTICE_M) {
    for (let lx = -reachX; lx < reachX; lx += LATTICE_M) {
      const x = lx + rng.range(2, LATTICE_M - 2);
      const z = lz + rng.range(2, LATTICE_M - 2);
      const keep = rng.next();
      const width = rng.range(8, 13);
      const depth = rng.range(6.5, 9);
      const height = rng.range(3.2, 7.5);
      const turn = rng.range(-0.25, 0.25) + (rng.chance(0.25) ? Math.PI / 2 : 0);
      const tint = rng.int(TINTS.length);
      const distance = distanceToBay(bay, x, z);
      if (distance <= 0 || distance >= HOUSE_RING_M.end) continue;
      const ground = blendedHeight(grid, bay, x, z);
      if (ground < 2) continue;
      const dhdx =
        (blendedHeight(grid, bay, x + probe, z) - blendedHeight(grid, bay, x - probe, z)) /
        (2 * probe);
      const dhdz =
        (blendedHeight(grid, bay, x, z + probe) - blendedHeight(grid, bay, x, z - probe)) /
        (2 * probe);
      const normalY = 1 / Math.hypot(dhdx, 1, dhdz);
      if (keep >= houseChance(distance, ground, normalY)) continue;
      const yaw = Math.atan2(-dhdx, -dhdz) + turn;
      houses.push(x, ground, z, width, depth, height, yaw, tint);
    }
  }
  const count = houses.length / HOUSE_STRIDE;
  if (count <= maxHouses) return new Float32Array(houses);
  const thinned = new Float32Array(maxHouses * HOUSE_STRIDE);
  for (let i = 0; i < maxHouses; i += 1) {
    const source = Math.floor((i * count) / maxHouses) * HOUSE_STRIDE;
    thinned.set(houses.slice(source, source + HOUSE_STRIDE), i * HOUSE_STRIDE);
  }
  return thinned;
}

type Point = readonly [number, number, number];

/**
 * Unit house: walls from -0.5 to 0.5 in x and z and up to y = 1, reaching WALL_BELOW under
 * the ground line, with a hip roof whose ridge runs along x. Flat shaded, coloured per vertex.
 */
export function createHouseGeometry(): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const centre = new Vector3(0, 0.5, 0);
  const ab = new Vector3();
  const ac = new Vector3();
  const face = (colour: Color, ...corners: Point[]): void => {
    const [a, b, c] = corners.map((p) => new Vector3(...p));
    const outward = ab.subVectors(b, a).cross(ac.subVectors(c, a)).dot(a.clone().sub(centre)) > 0;
    const ordered = outward ? corners : [...corners].reverse();
    for (let i = 1; i < ordered.length - 1; i += 1) {
      for (const p of [ordered[0], ordered[i], ordered[i + 1]]) {
        positions.push(...p);
        colours.push(colour.r, colour.g, colour.b);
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
  const eave = ring(ROOF_OVERHANG, 0.97);
  const ridgeWest: Point = [-0.2, 1 + ROOF_RISE, 0];
  const ridgeEast: Point = [0.2, 1 + ROOF_RISE, 0];
  for (let i = 0; i < 4; i += 1) {
    face(WALL_COLOUR, foot[i], foot[(i + 1) % 4], top[(i + 1) % 4], top[i]);
  }
  face(ROOF_COLOUR, eave[0], eave[1], ridgeEast, ridgeWest);
  face(ROOF_COLOUR, eave[2], eave[3], ridgeWest, ridgeEast);
  face(ROOF_COLOUR, eave[1], eave[2], ridgeEast);
  face(ROOF_COLOUR, eave[3], eave[0], ridgeWest);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
  geometry.computeVertexNormals();
  return geometry;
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

/**
 * Instanced meshes of the houses from placeHouses output, one per quadrant around the bay so
 * the houses behind the camera are culled. All share one geometry and one material.
 */
export function createHouses(houses: Float32Array): InstancedMesh[] {
  const geometry = createHouseGeometry();
  const material = new MeshLambertMaterial({ vertexColors: true });
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  const up = new Vector3(0, 1, 0);
  const tint = new Color();
  return splitHousesByQuadrant(houses).map((group, index) => {
    const count = group.length / HOUSE_STRIDE;
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.name = `backdrop-houses-${index}`;
    for (let i = 0; i < count; i += 1) {
      const o = i * HOUSE_STRIDE;
      position.set(group[o + HOUSE.x], group[o + HOUSE.y], group[o + HOUSE.z]);
      rotation.setFromAxisAngle(up, group[o + HOUSE.yaw]);
      scale.set(group[o + HOUSE.width], group[o + HOUSE.height], group[o + HOUSE.depth]);
      mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
      const [r, g, b] = TINTS[group[o + HOUSE.tint]];
      mesh.setColorAt(i, tint.setRGB(r, g, b));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  });
}
