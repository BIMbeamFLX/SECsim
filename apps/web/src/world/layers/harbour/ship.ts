/**
 * The three-master, the pirate ship: drawn from the real model when its prop set is present,
 * else built from code (hull, decks, masts, yards with furled sails, rigging as lines).
 * It lies alongside a quay of the harbour, or at anchor if no quay has room.
 */
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  type IUniform,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { insertAfter } from '../../../render/shader';
import { heightAt, isInside, type HeightGrid } from '../../heightfield';
import { PIER, type PierIndex, type PierKind } from '../../mesh/piers';
import type { PropAsset } from '../props/library';
import {
  type HullSpec,
  hullHalfBreadth,
  hullSheer,
  ModelBuilder,
  rgb,
  type V3,
} from './model';

/** Main dimensions of the ship, metres. */
export const SHIP = {
  lengthM: 36,
  beamM: 8.6,
  draftM: 3.2,
  /** Free water the ship needs around its centre. */
  swingRadiusM: 34,
  /** Depth needed at the anchorage. */
  minDepthM: 5,
} as const;

/** Plaque text for the mast; not drawn yet (needs a sign on the ship). */
// Name decided by Felix, 2026-11-27.
export const SHIP_PLAQUE = "ZARCO'S DRIFT · est. last Tuesday · now running web5.2";

const TAR = rgb('#2a221c');
const OAK = rgb('#6b4a2c');
const OCHRE = rgb('#b88a2e');
const COPPER = rgb('#5c4a3a');
const DECK = rgb('#7d6040');
const SPAR = rgb('#7a5a36');
const CANVAS = rgb('#d9cfb4');
const PORT_LID = rgb('#7a1f1a');
const WINDOW = rgb('#e2c36a');

const SHIP_HULL: HullSpec = {
  length: SHIP.lengthM,
  beam: SHIP.beamM,
  draft: SHIP.draftM,
  freeboard: 3.4,
  sheerBow: 1.9,
  sheerStern: 3.6,
  transom: 0.7,
  widest: 0.5,
  bowPower: 2.4,
  sternPower: 2.6,
  bowRake: 2.6,
  sternRake: 1.6,
  stations: 14,
  profile: [
    [0, 0],
    [0.5, 0.1],
    [0.9, 0.34],
    [1, 0.5],
    [1, 0.64],
    [0.97, 0.8],
    [0.92, 1],
  ],
  strips: [
    { colour: COPPER, paint: 0 },
    { colour: COPPER, paint: 0 },
    { colour: TAR, paint: 0 },
    { colour: OCHRE, paint: 0 },
    { colour: TAR, paint: 0 },
    { colour: OAK, paint: 0 },
  ],
};

interface Mast {
  /** Station along the hull, 0 = stern. */
  t: number;
  heightM: number;
  /** Half lengths of the yards from the lowest up. */
  yards: number[];
}

const MASTS: readonly Mast[] = [
  { t: 0.2, heightM: 19, yards: [5.2, 3.8] },
  { t: 0.47, heightM: 27, yards: [8, 6.2, 4.4] },
  { t: 0.73, heightM: 23.5, yards: [7, 5.4, 3.8] },
];

/** Length of the flag staff on top of the main mast, metres. */
const FLAG_STAFF_M = 3.4;

function stationZ(t: number): number {
  return (t - 0.5) * SHIP.lengthM;
}

/** Height of the deck at station t: raised at the forecastle and the quarterdeck. */
export function shipDeckHeight(t: number): number {
  const sheer = hullSheer(SHIP_HULL, t);
  return t < 0.3 || t > 0.8 ? sheer - 0.9 : sheer - 1.5;
}

/** Top of the flag staff of the procedural ship in its local frame. */
export function shipFlagAnchor(): V3 {
  const mast = MASTS[1];
  return [0, shipDeckHeight(mast.t) + mast.heightM + FLAG_STAFF_M - 0.1, stationZ(mast.t)];
}

/** Hull, decks, spars and fittings as one mesh builder, plus the rigging as line points. */
export function buildShipModel(): { solid: ModelBuilder; rigging: number[] } {
  const spec = SHIP_HULL;
  const m = new ModelBuilder();
  const rigging: number[] = [];
  const line = (a: V3, b: V3): void => {
    rigging.push(a[0], a[1], a[2], b[0], b[1], b[2]);
  };
  m.hull(spec);

  const decks: [number, number, number][] = [
    [0.02, 0.3, 0.9],
    [0.3, 0.8, 1.5],
    [0.8, 0.985, 0.9],
  ];
  for (const [t0, t1, below] of decks) m.deck(spec, t0, t1, below, DECK, 0, 0.93);
  for (const t of [0.3, 0.8]) {
    const half = hullHalfBreadth(spec, t) * 0.93;
    const sheer = hullSheer(spec, t);
    const z = stationZ(t);
    m.quad(
      [-half, sheer - 1.5, z],
      [half, sheer - 1.5, z],
      [half, sheer - 0.9, z],
      [-half, sheer - 0.9, z],
      [0, 0, t < 0.5 ? 1 : -1],
      OAK,
    );
  }

  const sternZ = stationZ(0) - spec.sternRake * 0.8;
  const sternY = hullSheer(spec, 0);
  m.box(0, sternY - 2.6, sternZ - 0.1, spec.beam * 0.56, 1.1, 0.3, OCHRE);
  for (const x of [-1.6, -0.55, 0.55, 1.6]) {
    m.box(x, sternY - 2.4, sternZ - 0.28, 0.6, 0.7, 0.08, WINDOW);
  }
  m.box(0, sternY + 0.1, sternZ - 0.2, 0.3, 0.5, 0.3, WINDOW);
  m.box(0, -spec.draft * 0.5, stationZ(0) + 0.3, 0.16, spec.draft * 0.5 + 1.6, 1.3, TAR);

  for (let i = 0; i < 6; i += 1) {
    const t = 0.34 + i * 0.08;
    const half = hullHalfBreadth(spec, t);
    for (const side of [-1, 1]) {
      m.box(side * (half + 0.02), 1.6, stationZ(t), 0.08, 0.62, 0.72, PORT_LID);
    }
  }

  const bowTop: V3 = [0, hullSheer(spec, 1) - 0.4, stationZ(1) + spec.bowRake * 0.8];
  const spritTip: V3 = [0, bowTop[1] + 4.6, bowTop[2] + 10.5];
  m.tube([0, bowTop[1] - 0.3, bowTop[2] - 3], spritTip, 0.3, 0.14, 6, SPAR);

  const tops: V3[] = [];
  for (const mast of MASTS) {
    const z = stationZ(mast.t);
    const deck = shipDeckHeight(mast.t);
    const top: V3 = [0, deck + mast.heightM, z];
    tops.push(top);
    m.tube([0, deck - 1, z], [0, deck + mast.heightM * 0.5, z], 0.38, 0.3, 7, SPAR);
    m.tube([0, deck + mast.heightM * 0.5, z], top, 0.26, 0.11, 6, SPAR);
    m.tube(
      [0, deck + mast.heightM * 0.5 - 0.15, z],
      [0, deck + mast.heightM * 0.5 + 0.15, z],
      1,
      1.15,
      8,
      OAK,
    );
    mast.yards.forEach((half, i) => {
      const y = deck + mast.heightM * (0.36 + i * 0.25);
      m.tube([-half, y, z + 0.4], [half, y, z + 0.4], 0.14, 0.14, 5, SPAR);
      const bundle = half * 0.92;
      m.tube([-bundle, y + 0.26, z + 0.45], [bundle, y + 0.26, z + 0.45], 0.2, 0.2, 6, CANVAS);
      line([-half, y, z + 0.4], [0, y + mast.heightM * 0.16, z]);
      line([half, y, z + 0.4], [0, y + mast.heightM * 0.16, z]);
      line([-half, y, z + 0.4], [-hullHalfBreadth(spec, mast.t - 0.12), deck + 1, z - 5]);
      line([half, y, z + 0.4], [hullHalfBreadth(spec, mast.t - 0.12), deck + 1, z - 5]);
    });
    const half = hullHalfBreadth(spec, mast.t) * 0.98;
    const rail = hullSheer(spec, mast.t);
    const topPlatform = deck + mast.heightM * 0.5;
    for (const side of [-1, 1]) {
      const shrouds = 5;
      for (let i = 0; i < shrouds; i += 1) {
        const zOff = -0.4 - i * 0.7;
        line([side * half, rail, z + zOff], [side * 0.9, topPlatform, z - 0.2]);
      }
      for (let rung = 1; rung < 9; rung += 1) {
        const f = rung / 9;
        const yy = rail + (topPlatform - rail) * f;
        const xx = side * (half + (0.9 - half) * f);
        line([xx, yy, z - 0.4 + 0.2 * f], [xx, yy, z - 3.2 + 3 * f]);
      }
      line([side * 1.05, topPlatform, z - 0.3], [0, top[1] - 1.2, z]);
      line([side * 1.05, topPlatform, z - 0.9], [0, top[1] - 1.2, z]);
    }
  }
  const mizzen = MASTS[0];
  const mizzenZ = stationZ(mizzen.t);
  const mizzenDeck = shipDeckHeight(mizzen.t);
  const gaffTip: V3 = [0, mizzenDeck + 14.5, mizzenZ - 6.5];
  m.tube([0, mizzenDeck + 9.5, mizzenZ], gaffTip, 0.13, 0.08, 5, SPAR);
  m.tube([0, mizzenDeck + 3.2, mizzenZ], [0, mizzenDeck + 3.6, mizzenZ - 8], 0.15, 0.1, 5, SPAR);
  const furled: V3 = [0, mizzenDeck + 3.85, mizzenZ - 7.4];
  m.tube([0, mizzenDeck + 3.5, mizzenZ - 0.4], furled, 0.22, 0.18, 6, CANVAS);

  line(tops[2], spritTip);
  line([0, tops[2][1] - 9, tops[2][2]], [0, spritTip[1] - 2, spritTip[2] - 5]);
  line(tops[1], [0, shipDeckHeight(0.73) + 12, stationZ(0.73)]);
  line(tops[1], tops[2]);
  line(tops[0], [0, shipDeckHeight(0.47) + 14, stationZ(0.47)]);
  line(tops[0], tops[1]);
  line(tops[0], [0, sternY + 0.3, sternZ]);
  line(spritTip, [0, 1.2, stationZ(1) + spec.bowRake * 0.3]);

  const mainTop = tops[1];
  m.tube(mainTop, [0, mainTop[1] + FLAG_STAFF_M, mainTop[2]], 0.05, 0.03, 4, SPAR);
  return { solid: m, rigging };
}

/** Scene objects of the ship; the caller owns the group and disposes via disposeShip. */
export function createShip(): Group {
  const { solid, rigging } = buildShipModel();
  const group = new Group();
  group.name = 'three-master';
  const hull = new Mesh(
    solid.geometry(),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: DoubleSide }),
  );
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);
  const lines = new BufferGeometry();
  lines.setAttribute('position', new BufferAttribute(Float32Array.from(rigging), 3));
  group.add(new LineSegments(lines, new LineBasicMaterial({ color: 0x1c1a17 })));
  return group;
}

/** Footprint of a ship on the water, relative to its origin; the bow points along +z. */
export interface ShipShape {
  /** Hull ahead of and behind the origin, metres. */
  foreM: number;
  aftM: number;
  beamM: number;
}

/** Footprint of the procedural ship. */
export const PROCEDURAL_SHIP_SHAPE: ShipShape = {
  foreM: SHIP.lengthM / 2 + 0.5,
  aftM: SHIP.lengthM / 2,
  beamM: SHIP.beamM,
};

/** Footprint of the real ship: the hull without bowsprit and yards. */
export function realShipShape(asset: PropAsset): ShipShape {
  const { bounds, sizeM } = asset.manifest;
  return { foreM: bounds.max[2] * 0.86, aftM: -bounds.min[2], beamM: sizeM.x * 0.76 };
}

/**
 * The real ship: a group with the children "fine" and "coarse", one of them visible.
 * Geometries and materials stay with the asset.
 */
export function createRealShip(asset: PropAsset, time: IUniform<number>, windSpeed: IUniform<number>): Group {
  const group = new Group();
  group.name = 'three-master';
  asset.lods.forEach((parts, lod) => {
    const level = new Group();
    level.name = lod === 0 ? 'fine' : 'coarse';
    level.visible = lod === 1;
    for (const part of parts) {
      // Both sail LODs share this material. Broad folds catch the light across the black
      // panels; the orange paint follows the same folds with a gentler change in value.
      if (part.material.name === 'Black sailcloth with Bitcoin orange') {
        part.material.onBeforeCompile = (shader) => {
          shader.uniforms.uSailTime = time;
          shader.uniforms.uWindRate = windSpeed;
          shader.vertexShader = insertAfter(shader.vertexShader, 'common',
            'uniform float uSailTime; uniform float uWindRate;');
          // The two yards are at different heights; leave their top edge and the clews tied.
          shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', `
            float fore = step(4.0, position.z);
            float drop = clamp((mix(22.3, 18.8, fore) - position.y) / mix(12.0, 9.1, fore), 0.0, 1.0);
            float slack = smoothstep(0.0, 0.42, drop)
              * (1.0 - smoothstep(0.68, 1.0, abs(position.x) / mix(7.2, 5.7, fore)));
            transformed.z += 0.24 * slack * sin(uSailTime * uWindRate * 0.19
              + position.x * 0.43 + drop * 2.8 + fore);
          `);
          shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `
            #include <color_vertex>
            #ifdef USE_COLOR
              float fold = cos(position.x * 2.05 + 0.019 * position.x * position.y
                + 0.75 * sin(position.y * 0.4 + position.z * 0.17)
                + 0.36 * sin(uSailTime * uWindRate * 0.19 + position.y * 0.33));
              float crest = smoothstep(-0.7, 0.95, fold);
              float paint = smoothstep(0.15, 0.65, vColor.r);
              vColor.rgb *= mix(0.70 + 2.5 * crest, 0.83 + 0.17 * crest, paint);
            #endif
          `);
        };
      }
      if (part.material.name === 'Tar, oak and painted linen') {
        part.material.onBeforeCompile = (shader) => {
          shader.vertexShader = insertAfter(shader.vertexShader, 'common', 'varying vec3 deckBoard;');
          shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', `
            float deckHeight = min(abs(position.y - 3.6),
              min(abs(position.y - 7.0), abs(position.y - 9.1)));
            deckBoard = vec3(position.xz, float(normal.y > 0.98 && deckHeight < 0.012));
          `);
          shader.fragmentShader = insertAfter(shader.fragmentShader, 'common', 'varying vec3 deckBoard;');
          shader.fragmentShader = insertAfter(shader.fragmentShader, 'color_fragment', `
            vec2 board = deckBoard.xy / vec2(0.32, 3.75);
            vec2 footprint = max(fwidth(board), vec2(0.001));
            float row = floor(board.x);
            board.y += fract(row * 0.382) + 0.17;
            vec2 edge = 0.5 - abs(fract(board) - 0.5);
            vec2 seam = 1.0 - smoothstep(vec2(0.0), vec2(0.023, 0.002) + footprint, edge);
            float visible = 1.0 - smoothstep(0.10, 0.6, footprint.x);
            float tone = fract(0.613 * row + 0.417 * floor(board.y));
            vec3 oak = diffuseColor.rgb * (1.15 + tone * 0.45) + vec3(0.035, 0.019, 0.008);
            oak *= 1.0 - 0.44 * max(seam.x, seam.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, oak, deckBoard.z * visible);
          `);
        };
      }
      const mesh = new Mesh(part.geometry, part.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      level.add(mesh);
    }
    group.add(level);
  });
  return group;
}

/** Where a ship lies: origin and heading (bow towards sin(yaw), cos(yaw)). */
export interface ShipBerth {
  x: number;
  z: number;
  yaw: number;
}

/** Water needed under a berth, metres; the keel may sit deeper than the charted ground. */
const BERTH_MIN_DEPTH_M = 1.2;
/** Gap between hull and quay wall, metres. */
const BERTH_GAP_M = 1.3;

/** Which structures a berth search accepts and how far it looks. */
export interface BerthSearch {
  kinds: readonly PierKind[];
  /** Water between hull and the outline of the structure, metres. */
  gapM: number;
  maxRadiusM: number;
}

/** Searches in order of preference: a quay close by, the mole close by, any quay. */
export const BERTH_SEARCHES: readonly BerthSearch[] = [
  { kinds: ['deck', 'jetty'], gapM: BERTH_GAP_M, maxRadiusM: 170 },
  { kinds: ['breakwater'], gapM: PIER.rubbleSlopeM + 1, maxRadiusM: 170 },
  { kinds: ['deck', 'jetty'], gapM: BERTH_GAP_M, maxRadiusM: 700 },
];

/**
 * Berth alongside a structure nearest to (x, z): the whole hull over water and off all
 * structures, the structure beside most of its length. Null if none in the search has room.
 */
export function findQuayBerth(
  grid: HeightGrid,
  piers: PierIndex,
  x: number,
  z: number,
  shape: ShipShape,
  search: BerthSearch = BERTH_SEARCHES[2],
): ShipBerth | null {
  const { maxRadiusM } = search;
  const length = shape.foreM + shape.aftM;
  const reach = shape.beamM / 2 + search.gapM;
  let best: ShipBerth | null = null;
  let bestDistance = maxRadiusM;
  const afloat = (cx: number, cz: number, fx: number, fz: number): boolean => {
    for (let i = 0; i <= 8; i += 1) {
      const along = (i / 8 - 0.5) * length;
      for (const across of [-0.5, 0, 0.5]) {
        const px = cx + fx * along - fz * across * shape.beamM;
        const pz = cz + fz * along + fx * across * shape.beamM;
        if (!isInside(grid, px, pz, 6) || piers.contains(px, pz)) return false;
        if (grid.seaLevel - heightAt(grid, px, pz) < BERTH_MIN_DEPTH_M) return false;
      }
    }
    return true;
  };
  for (const plan of piers.plans) {
    if (!search.kinds.includes(plan.kind)) continue;
    if (x < plan.minX - maxRadiusM || x > plan.maxX + maxRadiusM) continue;
    if (z < plan.minZ - maxRadiusM || z > plan.maxZ + maxRadiusM) continue;
    for (let i = 0; i < plan.ring.length; i += 1) {
      const [ax, az] = plan.ring[i];
      const [bx, bz] = plan.ring[(i + 1) % plan.ring.length];
      const edge = Math.hypot(bx - ax, bz - az);
      if (edge < 1e-3) continue;
      const tx = (bx - ax) / edge;
      const tz = (bz - az) / edge;
      for (let s = 0; s < edge; s += 5) {
        for (const side of [1, -1]) {
          const nx = -tz * side;
          const nz = tx * side;
          const cx = ax + tx * s + nx * reach;
          const cz = az + tz * s + nz * reach;
          const distance = Math.hypot(cx - x, cz - z);
          if (distance >= bestDistance) continue;
          let quay = 0;
          for (const along of [-0.3, 0, 0.3]) {
            const qx = cx + tx * along * length - nx * (reach + 1);
            const qz = cz + tz * along * length - nz * (reach + 1);
            if (piers.contains(qx, qz)) quay += 1;
          }
          if (quay < 3 || !afloat(cx, cz, tx, tz)) continue;
          const sign = tz >= 0 ? 1 : -1;
          const fx = tx * sign;
          const fz = tz * sign;
          const shift = (shape.foreM - shape.aftM) / 2;
          best = { x: cx - fx * shift, z: cz - fz * shift, yaw: Math.atan2(fx, fz) };
          bestDistance = distance;
        }
      }
    }
  }
  return best;
}

/** Circles covering the hull of a berthed ship, for keeping other boats away. */
export function berthDiscs(
  berth: ShipBerth,
  shape: ShipShape,
  marginM = 2,
): { x: number; z: number; radius: number }[] {
  const fx = Math.sin(berth.yaw);
  const fz = Math.cos(berth.yaw);
  const discs: { x: number; z: number; radius: number }[] = [];
  const radius = shape.beamM / 2 + marginM;
  for (let along = -shape.aftM; along <= shape.foreM + 1e-6; along += shape.beamM / 2) {
    discs.push({ x: berth.x + fx * along, z: berth.z + fz * along, radius });
  }
  return discs;
}

/** Height of the bulwark above the waterline used for the hull collider, metres. */
const HULL_TOP_M = 4.6;

/** Hull corner points in ship space (x across, y up, z to the bow) for a convex collider. */
export function shipHullPoints(shape: ShipShape, draftM: number = SHIP.draftM): Float32Array {
  const half = shape.beamM / 2;
  const stations: [number, number][] = [
    [-shape.aftM, 0.78],
    [-shape.aftM * 0.5, 1],
    [shape.foreM * 0.35, 1],
    [shape.foreM * 0.75, 0.62],
    [shape.foreM, 0.08],
  ];
  const points: number[] = [];
  for (const [z, width] of stations) {
    for (const side of [-1, 1]) {
      points.push(side * half * width, HULL_TOP_M, z);
      points.push(side * half * width * 0.55, -draftM, z * 0.94);
    }
  }
  return Float32Array.from(points);
}

/** Free the geometries and materials of a ship group. */
export function disposeShip(group: Group): void {
  group.traverse((node) => {
    const mesh = node as Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) for (const one of material) one.dispose();
    else material?.dispose();
  });
  group.removeFromParent();
}

/**
 * Anchorage nearest to (x, z): deep enough, inside the world and clear of all harbour
 * structures within the swing radius. Null if none is found within maxRadiusM.
 */
export function findAnchorage(
  grid: HeightGrid,
  piers: PierIndex,
  x: number,
  z: number,
  maxRadiusM = 900,
): { x: number; z: number } | null {
  const clear = (px: number, pz: number): boolean => {
    if (!isInside(grid, px, pz, SHIP.swingRadiusM + 10)) return false;
    if (grid.seaLevel - heightAt(grid, px, pz) < SHIP.minDepthM) return false;
    for (const radius of [SHIP.swingRadiusM * 0.5, SHIP.swingRadiusM]) {
      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * Math.PI * 2;
        const qx = px + Math.cos(angle) * radius;
        const qz = pz + Math.sin(angle) * radius;
        if (piers.contains(qx, qz)) return false;
        if (grid.seaLevel - heightAt(grid, qx, qz) < SHIP.draftM + 0.5) return false;
      }
    }
    return true;
  };
  for (let radius = 0; radius <= maxRadiusM; radius += 12) {
    const samples = Math.max(1, Math.ceil((2 * Math.PI * radius) / 12));
    for (let i = 0; i < samples; i += 1) {
      const angle = (i / samples) * Math.PI * 2 + Math.PI / 2;
      const px = x + Math.cos(angle) * radius;
      const pz = z + Math.sin(angle) * radius;
      if (clear(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}
