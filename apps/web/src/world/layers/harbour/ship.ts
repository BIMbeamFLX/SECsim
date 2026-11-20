/**
 * The three-master at anchor off the marina: placeholder for the pirate ship, built from code.
 * Hull, decks, masts, yards with furled sails and standing rigging as lines.
 */
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { heightAt, isInside, type HeightGrid } from '../../heightfield';
import type { PierIndex } from '../../mesh/piers';
import {
  type HullSpec,
  hullHalfBreadth,
  hullSheer,
  ModelBuilder,
  type Rgb,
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

const TAR = rgb('#2a221c');
const OAK = rgb('#6b4a2c');
const OCHRE = rgb('#b88a2e');
const COPPER = rgb('#5c4a3a');
const DECK = rgb('#7d6040');
const SPAR = rgb('#7a5a36');
const CANVAS = rgb('#d9cfb4');
const PORT_LID = rgb('#7a1f1a');
const FLAG = rgb('#121212');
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

function stationZ(t: number): number {
  return (t - 0.5) * SHIP.lengthM;
}

/** Height of the deck at station t: raised at the forecastle and the quarterdeck. */
export function shipDeckHeight(t: number): number {
  const sheer = hullSheer(SHIP_HULL, t);
  return t < 0.3 || t > 0.8 ? sheer - 0.9 : sheer - 1.5;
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
  m.tube(mainTop, [0, mainTop[1] + 2.4, mainTop[2]], 0.05, 0.03, 4, SPAR);
  const flagColour: Rgb = FLAG;
  m.quad(
    [0, mainTop[1] + 2.3, mainTop[2]],
    [0, mainTop[1] + 2.3, mainTop[2] - 2.4],
    [0.25, mainTop[1] + 1.1, mainTop[2] - 2.3],
    [0, mainTop[1] + 1.1, mainTop[2]],
    [1, 0, 0],
    flagColour,
  );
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
