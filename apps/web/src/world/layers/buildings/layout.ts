/**
 * Opening layout of the wall edges: how many bays a wall has, where the door and the balconies
 * are, and which walls touch a neighbour. Decided once per building so that the shader (painted
 * windows) and the mesher (balcony and awning geometry) agree. Pure and deterministic.
 */
import { hashInt, mulberry32 } from '../../../util/random';
import { pointInRing } from '../../footprints';
import type { Vec2 } from '../../format';
import { Facade, Flag, type BuildingStyle } from './style';

/** Which bays of the upper floors carry a balcony. */
export const Balcony = { None: 0, All: 1, Even: 2 } as const;

/** Openings of one wall edge. */
export interface WallLayout {
  /** Number of window bays; 0 for a blank wall. */
  bays: number;
  /** Distance from the wall ends to the first bay, metres. */
  marginM: number;
  /** Width of a window opening, metres. */
  windowM: number;
  /** One of Balcony. */
  balcony: number;
  /** Bay with the entrance door on the ground floor, -1 for none. */
  doorBay: number;
  /** The wall touches a neighbouring building. */
  shared: boolean;
  /** Visible from a principal walking route. Used by the near mesh only. */
  street?: boolean;
  /** Church portal or a traditional painted door on Rua de Santa Maria. */
  front: boolean;
}

/** Bits of the fourth layout byte. */
export const BayBits = { BalconyMask: 3, Geometry: 4, Front: 8, DoorShift: 4 } as const;

const MAX_DOOR_BAY = 14;
const BLANK: WallLayout = {
  bays: 0,
  marginM: 0,
  windowM: 0,
  balcony: Balcony.None,
  doorBay: -1,
  shared: false,
  front: false,
};

/** A wall without openings. */
export function blankWall(shared = false): WallLayout {
  return { ...BLANK, shared };
}

/** Width of one bay of a wall of the given length, metres. */
export function bayWidth(layout: WallLayout, lengthM: number): number {
  return layout.bays > 0 ? (lengthM - 2 * layout.marginM) / layout.bays : 0;
}

/**
 * Pack a layout into four bytes: bays, margin in 1/32 m, window width in 1/64 m and bits
 * (balcony mode, geometry flag, front flag, door bay + 1 in the upper four bits). `geometry`
 * tells the shader that balconies exist as meshes and must not be painted.
 */
export function packLayout(layout: WallLayout, geometry: boolean): number[] {
  const door = layout.doorBay >= 0 && layout.doorBay < MAX_DOOR_BAY ? layout.doorBay + 1 : 0;
  const bits =
    (layout.balcony & BayBits.BalconyMask) |
    (geometry ? BayBits.Geometry : 0) |
    (layout.front ? BayBits.Front : 0) |
    (door << BayBits.DoorShift);
  return [
    Math.min(255, layout.bays),
    Math.min(255, Math.round(layout.marginM * 32)),
    Math.min(255, Math.round(layout.windowM * 64)),
    bits,
  ];
}

/** Layout of one wall edge of a building. */
export function planWall(
  style: BuildingStyle,
  seed32: number,
  edge: number,
  lengthM: number,
  shared: boolean,
): WallLayout {
  if (shared) return blankWall(true);
  const facade = style.facade;
  if (facade === Facade.Blank || lengthM < 1.6) return blankWall();
  const building = mulberry32(seed32 ^ 0x6c0b);
  const [r1, r2, r3, r4] = [building(), building(), building(), building()];
  const local = mulberry32(hashInt(seed32 ^ Math.imul(edge + 1, 0x9e3779b1)));

  if (facade === Facade.Church) {
    const bays = Math.floor((lengthM - 3) / 4.6 + 0.5);
    if (bays < 1) return blankWall();
    return { ...BLANK, bays, marginM: 1.5, windowM: 1 };
  }
  if (facade === Facade.Modern || facade === Facade.Hotel) {
    const marginM = 0.25;
    const spacing = facade === Facade.Hotel ? 3.2 + 0.7 * r1 : 2.7 + 0.8 * r1;
    const bays = Math.min(255, Math.floor((lengthM - 2 * marginM) / spacing + 0.5));
    if (bays < 1) return blankWall();
    const width = (lengthM - 2 * marginM) / bays;
    const doorBay = lengthM > 6 && local() < 0.5 ? Math.floor(local() * bays) : -1;
    return {
      ...BLANK,
      bays,
      marginM,
      windowM: Math.min(3.9, width - 0.2),
      balcony: style.bands && lengthM >= 4 ? Balcony.All : Balcony.None,
      doorBay,
    };
  }
  const wide = style.landmark === 'market';
  const marginM = wide ? 1.2 : 0.5 + 0.25 * r2;
  const spacing = wide ? 4.2 : 2.2 + 0.8 * r1;
  const usable = lengthM - 2 * marginM;
  const bays = Math.min(255, Math.floor(usable / spacing + 0.4));
  if (bays < 1) return blankWall();
  const width = usable / bays;
  const windowM = Math.max(0.5, Math.min(wide ? 1.7 : 0.95 + 0.3 * r3, width - 0.9));
  let balcony: number = Balcony.None;
  if ((style.flags & Flag.Balconies) !== 0) balcony = r4 < 0.5 ? Balcony.All : Balcony.Even;
  const doorBay = lengthM > 3 && local() < 0.75 ? Math.floor(local() * bays) : -1;
  return { ...BLANK, bays, marginM, windowM, balcony, doorBay };
}

/** Outline with what the neighbour test needs. */
export interface SharedSubject {
  /** Ring whose edges are tested. */
  outline: Vec2[];
  footprint: { outer: Vec2[]; roofY: number; baseY: number };
}

const SHARED_CELL_M = 32;
const SHARED_PROBE_M = 0.45;

/**
 * For every building, tell per outline edge whether the wall touches a neighbour: at least two of
 * three points just outside the edge lie inside another outline that reaches up to the upper
 * half of the wall.
 */
export function findSharedWalls(subjects: readonly SharedSubject[]): boolean[][] {
  const buckets = new Map<string, number[]>();
  subjects.forEach((subject, index) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of subject.footprint.outer) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const cx1 = Math.floor(maxX / SHARED_CELL_M);
    const cz1 = Math.floor(maxZ / SHARED_CELL_M);
    for (let cx = Math.floor(minX / SHARED_CELL_M); cx <= cx1; cx += 1) {
      for (let cz = Math.floor(minZ / SHARED_CELL_M); cz <= cz1; cz += 1) {
        const key = `${cx}:${cz}`;
        const bucket = buckets.get(key);
        if (bucket) bucket.push(index);
        else buckets.set(key, [index]);
      }
    }
  });

  const covered = (self: number, x: number, z: number, minTopY: number): boolean => {
    const key = `${Math.floor(x / SHARED_CELL_M)}:${Math.floor(z / SHARED_CELL_M)}`;
    const bucket = buckets.get(key);
    if (!bucket) return false;
    for (const other of bucket) {
      if (other === self) continue;
      const footprint = subjects[other].footprint;
      if (footprint.roofY < minTopY) continue;
      if (pointInRing(footprint.outer, x, z)) return true;
    }
    return false;
  };

  return subjects.map((subject, index) => {
    const { roofY, baseY } = subject.footprint;
    const outline = subject.outline;
    const minTopY = baseY + (roofY - baseY) * 0.6;
    return outline.map((a, i) => {
      const b = outline[(i + 1) % outline.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      if (length < 1e-6) return false;
      const nx = (-dz / length) * SHARED_PROBE_M;
      const nz = (dx / length) * SHARED_PROBE_M;
      let hits = 0;
      for (const t of [0.2, 0.5, 0.8]) {
        if (covered(index, a[0] + dx * t + nx, a[1] + dz * t + nz, minTopY)) hits += 1;
      }
      return hits >= 2;
    });
  });
}
