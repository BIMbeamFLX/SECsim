/**
 * Look of one building: city zone, colours, facade type, roof type. Pure and deterministic:
 * everything derives from the building, the ground and a seed. Start values follow
 * data/city-guide.json (zones A-F, palette); they are assumptions, not measured from photos.
 */
import { Color } from 'three';
import { hashInt, hashString, mulberry32 } from '../../../util/random';
import type { Building, Vec2 } from '../../format';

/** City zone of data/city-guide.json. */
export type Zone = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

/** What a vertex belongs to; the shader branches on it. */
export const Surface = {
  Wall: 0,
  RoofTile: 1,
  RoofFlat: 2,
  Plain: 3,
  Ridge: 4,
} as const;

/** Facade layout of a wall. */
export const Facade = {
  Traditional: 0,
  Modern: 1,
  Hotel: 2,
  Blank: 3,
  Church: 4,
} as const;

/** Bit flags of a facade, packed into one vertex attribute component. */
export const Flag = {
  BasaltFrames: 1,
  Shutters: 2,
  Balconies: 4,
  Quoins: 8,
  BasaltSocle: 16,
  Shops: 32,
  Tower: 64,
  SolidRoof: 128,
} as const;

/** Roof construction chosen for a building. */
export type RoofKind = 'hip' | 'gable' | 'skillion' | 'perimeter' | 'flat';

/** Colour as sRGB bytes. */
export type Rgb = [number, number, number];

/** Everything the mesher and the shader need to know about one building. */
export interface BuildingStyle {
  zone: Zone;
  /** 16 bit seed for per-building variation in the shader. */
  seed: number;
  wall: Rgb;
  /** Mean colour of the roof surface. */
  roof: Rgb;
  /** Shutters and doors. */
  accent: Rgb;
  /** Eave boards, chimneys caps and other trim. */
  trim: Rgb;
  facade: number;
  flags: number;
  levels: number;
  floorHeightM: number;
  /** Weathering 0..1. */
  age: number;
  /** Roof the building wants; the mesher may fall back to flat if the outline does not allow it. */
  roofKind: RoofKind;
  /** Rise over run of pitched roofs. */
  pitchTan: number;
  overhangM: number;
  parapetM: number;
  chimney: boolean;
  /** Number of bell towers: 0, 1 or 2. */
  towers: number;
}

/** Reference points and ground lookup for zoning. */
export interface Zoning {
  harbour: Vec2 | null;
  centre: Vec2 | null;
  oldTown: Vec2 | null;
  groundAt(x: number, z: number): number;
  seaLevel: number;
}

/** Shape facts the roof choice depends on. */
export interface ShapeFacts {
  x: number;
  z: number;
  groundY: number;
  areaM2: number;
  /** Outline area over the area of its oriented bounding box, 0..1. */
  fill: number;
  hasHoles: boolean;
}

const WHITE: Rgb = [244, 241, 234];
const WARM_WHITE: Rgb = [239, 233, 218];
const CREAM: Rgb = [236, 223, 192];
const OCHRE: Rgb = [226, 190, 110];
const PINK: Rgb = [222, 160, 142];
const BLUE: Rgb = [190, 208, 222];
const YELLOW: Rgb = [241, 226, 166];
const GREY: Rgb = [217, 216, 210];
const SAND: Rgb = [220, 205, 176];
const BASALT: Rgb = [84, 82, 80];

const TILE_NEW: Rgb = [160, 86, 60];
const TILE_OLD: Rgb = [120, 76, 60];
const TILE_BRIGHT: Rgb = [178, 102, 72];
const ROOF_CONCRETE: Rgb = [176, 172, 163];
const ROOF_LIGHT: Rgb = [206, 202, 192];
const ROOF_TERRACE: Rgb = [170, 104, 76];
const ROOF_BITUMEN: Rgb = [112, 110, 108];

const SHUTTER_GREEN: Rgb = [47, 93, 58];
const SHUTTER_RED: Rgb = [122, 42, 36];
const SHUTTER_BROWN: Rgb = [78, 56, 38];
const SHUTTER_BLUE: Rgb = [47, 79, 110];
const SHUTTER_GREY: Rgb = [205, 203, 196];
const TRIM_WHITE: Rgb = [232, 229, 221];
const TRIM_WOOD: Rgb = [96, 70, 50];

type Weighted = readonly (readonly [Rgb, number])[];

const WALLS: Record<Zone, Weighted> = {
  A: [[WHITE, 50], [WARM_WHITE, 10], [OCHRE, 18], [CREAM, 9], [PINK, 8], [BLUE, 5]],
  B: [[WHITE, 62], [WARM_WHITE, 12], [CREAM, 12], [OCHRE, 7], [PINK, 4], [BLUE, 3]],
  C: [[WHITE, 70], [GREY, 20], [WARM_WHITE, 10]],
  D: [[WHITE, 78], [WARM_WHITE, 10], [CREAM, 7], [SAND, 5]],
  E: [[WHITE, 52], [WARM_WHITE, 14], [CREAM, 14], [OCHRE, 6], [PINK, 6], [BLUE, 3], [YELLOW, 5]],
  F: [[PINK, 45], [OCHRE, 38], [WHITE, 17]],
};

const ACCENTS: Weighted = [
  [SHUTTER_GREEN, 52],
  [SHUTTER_RED, 14],
  [SHUTTER_BROWN, 14],
  [SHUTTER_BLUE, 8],
  [SHUTTER_GREY, 12],
];

const FLAT_ROOFS: Weighted = [
  [ROOF_CONCRETE, 40],
  [ROOF_LIGHT, 25],
  [ROOF_TERRACE, 23],
  [ROOF_BITUMEN, 12],
];

const CHURCH_KINDS = new Set(['church', 'cathedral', 'chapel', 'monastery', 'religious']);
const BLANK_KINDS = new Set([
  'roof', 'ruins', 'shed', 'garage', 'garages', 'industrial', 'warehouse', 'service', 'hut',
  'grandstand', 'construction', 'parking', 'greenhouse', 'storage_tank', 'transformer_tower',
  'carport', 'stadium', 'hangar', 'bunker', 'toilets',
]);
const MODERN_KINDS = new Set([
  'apartments', 'hotel', 'office', 'commercial', 'hospital', 'school', 'university', 'college',
  'supermarket', 'sports_centre', 'public', 'civic', 'dormitory',
]);
const PITCHED_TAGS = new Set([
  'hipped', 'pyramidal', 'mansard', 'many', 'crosspitched', 'saltbox', 'quadruple_saltbox',
  'half-hipped', 'gambrel', 'cone', 'onion', 'round', 'dome',
]);

const HEX_COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const scratch = new Color();

/** Parse an OSM colour tag (hex or CSS name) to sRGB bytes; null if it is not a colour. */
export function parseColourTag(value: string | undefined): Rgb | null {
  const text = value?.trim().toLowerCase().replace(/[\s_-]/g, '') ?? '';
  if (!HEX_COLOUR.test(text) && !(text in Color.NAMES)) return null;
  scratch.setStyle(text);
  const hex = scratch.getHex('srgb');
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function pick(table: Weighted, r: number): Rgb {
  let total = 0;
  for (const [, weight] of table) total += weight;
  let at = r * total;
  for (const [colour, weight] of table) {
    at -= weight;
    if (at < 0) return colour;
  }
  return table[table.length - 1][0];
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function scale(a: Rgb, k: number): Rgb {
  return [
    Math.min(255, Math.round(a[0] * k)),
    Math.min(255, Math.round(a[1] * k)),
    Math.min(255, Math.round(a[2] * k)),
  ];
}

function isReddish([r, g, b]: Rgb): boolean {
  return r > 110 && r > g * 1.25 && r > b * 1.4;
}

function nearSea(zoning: Zoning, x: number, z: number, radiusM: number): boolean {
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const ground = zoning.groundAt(x + Math.cos(angle) * radiusM, z + Math.sin(angle) * radiusM);
    if (ground <= zoning.seaLevel + 0.1) return true;
  }
  return false;
}

function distance(point: Vec2 | null, x: number, z: number): number {
  return point ? Math.hypot(point[0] - x, point[1] - z) : Infinity;
}

/** City zone A-E of a point (F is assigned per building in styleBuilding). */
export function classifyZone(x: number, z: number, groundY: number, zoning: Zoning): Zone {
  const height = groundY - zoning.seaLevel;
  if (height < 12 && nearSea(zoning, x, z, 60)) return 'C';
  if (distance(zoning.oldTown, x, z) < 380 && height < 45) return 'A';
  if (distance(zoning.centre, x, z) < 700 && height < 90) return 'B';
  if (
    zoning.centre &&
    x < zoning.centre[0] - 700 &&
    height > 6 &&
    height < 110 &&
    (nearSea(zoning, x, z, 220) || nearSea(zoning, x, z, 450))
  ) {
    return 'D';
  }
  return 'E';
}

/** Stable 32 bit seed of a building. */
export function buildingSeed(id: string | number, worldSeed: number): number {
  return hashInt(hashString(String(id)) ^ worldSeed);
}

function chooseFacade(kind: string, levels: number, zone: Zone, r: number): number {
  if (CHURCH_KINDS.has(kind)) return Facade.Church;
  if (BLANK_KINDS.has(kind)) return Facade.Blank;
  if (kind === 'hotel') return levels >= 3 ? Facade.Hotel : Facade.Traditional;
  if (kind === 'apartments') {
    if (levels >= 5) return r < 0.5 ? Facade.Hotel : Facade.Modern;
    if (levels >= 4) return r < 0.6 ? Facade.Modern : Facade.Traditional;
    return Facade.Traditional;
  }
  if (MODERN_KINDS.has(kind)) return levels >= 3 ? Facade.Modern : Facade.Traditional;
  if (levels >= 6) return zone === 'D' || r < 0.45 ? Facade.Hotel : Facade.Modern;
  if (levels >= 4 && zone === 'D') return Facade.Hotel;
  if (levels >= 5 && zone !== 'A' && zone !== 'B') return Facade.Modern;
  return Facade.Traditional;
}

function chooseRoof(
  building: Building,
  facade: number,
  zone: Zone,
  levels: number,
  shape: ShapeFacts,
  r: number,
): RoofKind {
  const tag = building.roof_shape;
  const kind = building.kind;
  if (kind === 'roof' || kind === 'ruins' || kind === 'construction') return 'flat';
  if (tag === 'flat') return 'flat';
  if (shape.hasHoles) return 'flat';
  if (tag === 'gabled' || tag === 'gabled_height_moved') return 'gable';
  if (tag === 'skillion') return 'skillion';
  if (tag && PITCHED_TAGS.has(tag)) return 'hip';
  if (facade === Facade.Church) return 'gable';
  if (facade === Facade.Hotel || facade === Facade.Modern) return 'flat';
  if (facade === Facade.Blank) return shape.areaM2 < 60 && r < 0.5 ? 'skillion' : 'flat';
  const old = zone === 'A' || zone === 'B' || zone === 'F';
  if (levels >= 6 || building.height_m >= 19) return 'flat';
  if (shape.areaM2 > 900) return old && levels <= 4 ? 'perimeter' : 'flat';
  if (shape.areaM2 < 14) return 'flat';
  if (zone === 'C') return r < 0.7 ? 'flat' : 'hip';
  if (!old && r < 0.14) return 'flat';
  if (shape.areaM2 < 30) return r < 0.6 ? 'skillion' : 'hip';
  return r > 0.86 ? 'gable' : 'hip';
}

/** Derive the full style of a building. */
export function styleBuilding(
  building: Building,
  shape: ShapeFacts,
  zoning: Zoning,
  worldSeed: number,
): BuildingStyle {
  const seed32 = buildingSeed(building.id, worldSeed);
  const random = mulberry32(seed32);
  const r = (): number => random();
  const kind = building.kind;

  let levels = building.levels && building.levels > 0 ? Math.round(building.levels) : 0;
  if (levels === 0 || building.height_m / levels < 2.4 || building.height_m / levels > 5) {
    levels = Math.max(1, Math.round(building.height_m / 3.1));
  }
  levels = Math.min(levels, 60);
  const floorHeightM = building.height_m / levels;

  let zone = classifyZone(shape.x, shape.z, shape.groundY, zoning);
  const facade = chooseFacade(kind, levels, zone, r());
  const quinta =
    zone === 'E' && facade === Facade.Traditional && shape.areaM2 > 200 && levels <= 3;
  if (quinta && r() < 0.06) zone = 'F';

  let wall = pick(WALLS[zone], r());
  wall = mix(wall, WHITE, wall === WHITE ? 0 : r() * 0.45);
  wall = scale(wall, 0.94 + 0.06 * r());
  if (facade === Facade.Hotel || facade === Facade.Modern) wall = mix(wall, WHITE, 0.6);
  if (facade === Facade.Church) wall = WHITE;
  if (kind === 'ruins') wall = mix(BASALT, SAND, 0.25);
  if (kind === 'construction' || kind === 'grandstand' || kind === 'parking') wall = ROOF_LIGHT;
  const wallTag = parseColourTag(building.colour);
  if (wallTag) wall = wallTag;

  const roofKind = chooseRoof(building, facade, zone, levels, shape, r());
  const tiled = roofKind !== 'flat';
  const ageBase = { A: 0.55, B: 0.35, C: 0.25, D: 0.1, E: 0.2, F: 0.4 }[zone];
  const age = kind === 'ruins' ? 1 : Math.min(1, ageBase + r() * 0.45);

  let flags = 0;
  let roof: Rgb;
  if (tiled) {
    const oldness = Math.min(1, Math.max(0, age * 0.9 + (r() - 0.5) * 0.5));
    roof = mix(TILE_NEW, TILE_OLD, oldness);
    if (r() < 0.18) roof = mix(roof, TILE_BRIGHT, 0.6);
    roof = scale(roof, 0.72 + 0.3 * r());
  } else {
    roof = pick(FLAT_ROOFS, r());
    if (facade === Facade.Hotel || facade === Facade.Modern) roof = mix(roof, ROOF_LIGHT, 0.5);
    if (kind === 'ruins') roof = scale(BASALT, 0.8);
    roof = scale(roof, 0.9 + 0.2 * r());
  }
  const roofTag = parseColourTag(building.roof_colour);
  if (roofTag) {
    if (!tiled) roof = roofTag;
    else if (!isReddish(roofTag)) {
      roof = roofTag;
      flags |= Flag.SolidRoof;
    }
  }

  const chance = {
    A: { frames: 0.8, shutters: 0.5, balconies: 0.35, quoins: 0.35, socle: 0.7, shops: 0.6 },
    B: { frames: 0.85, shutters: 0.3, balconies: 0.55, quoins: 0.6, socle: 0.85, shops: 0.6 },
    C: { frames: 0.2, shutters: 0.1, balconies: 0.1, quoins: 0, socle: 0.2, shops: 0.2 },
    D: { frames: 0.15, shutters: 0.2, balconies: 0.4, quoins: 0, socle: 0.15, shops: 0 },
    E: { frames: 0.35, shutters: 0.45, balconies: 0.2, quoins: 0.08, socle: 0.3, shops: 0 },
    F: { frames: 0.4, shutters: 0.95, balconies: 0.3, quoins: 0.35, socle: 0.6, shops: 0 },
  }[zone];
  if (r() < chance.frames) flags |= Flag.BasaltFrames;
  if (r() < chance.shutters) flags |= Flag.Shutters;
  if (r() < chance.balconies && levels >= 2) flags |= Flag.Balconies;
  if (r() < chance.quoins) flags |= Flag.Quoins;
  if (r() < chance.socle) flags |= Flag.BasaltSocle;
  if (r() < chance.shops && levels >= 2) flags |= Flag.Shops;
  if (facade === Facade.Church) flags |= Flag.Quoins | Flag.BasaltFrames | Flag.BasaltSocle;

  const accent = zone === 'F' && r() < 0.8 ? SHUTTER_GREEN : pick(ACCENTS, r());
  const trim = r() < 0.7 ? TRIM_WHITE : TRIM_WOOD;

  let towers = 0;
  if (facade === Facade.Church && shape.areaM2 > 45) {
    towers = /monte/i.test(building.name ?? '') && shape.areaM2 > 250 ? 2 : 1;
  }
  const tall = facade === Facade.Hotel || facade === Facade.Modern;
  return {
    zone,
    seed: seed32 & 0xffff,
    wall,
    roof,
    accent,
    trim,
    facade,
    flags,
    levels,
    floorHeightM,
    age,
    roofKind,
    pitchTan: facade === Facade.Church ? 0.62 : 0.4 + 0.16 * r(),
    overhangM: zone === 'A' ? 0.12 + 0.1 * r() : 0.25 + 0.3 * r(),
    parapetM: tall ? 1 : kind === 'roof' ? 0.25 : 0.3 + 0.6 * r(),
    chimney: tiled && facade === Facade.Traditional && r() < 0.4,
    towers,
  };
}
