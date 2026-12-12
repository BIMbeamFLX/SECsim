/**
 * Look of one building: city zone, colours, facade type, roof type. Pure and deterministic:
 * everything derives from the building, the ground and a seed. Start values follow
 * data/city-guide.json (zones A-F, palette); they are assumptions, not measured from photos.
 */
import { Color } from 'three';
import { hashInt, hashString, mulberry32 } from '../../../util/random';
import type { Building, Vec2 } from '../../format';
import { isCentre, isOldTown, type WorldZones } from '../../zones';

/** City zone of data/city-guide.json. */
export type Zone = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

/** What a vertex belongs to; the shader branches on it. */
export const Surface = {
  Wall: 0,
  RoofTile: 1,
  RoofFlat: 2,
  Plain: 3,
  Ridge: 4,
  /** Iron railing or pergola slats; the shader cuts the gaps out. */
  Rail: 5,
  /** Glass balustrade. */
  GlassRail: 6,
  Solar: 7,
  Awning: 8,
  /** Glazed tiles of a church spire. */
  Spire: 9,
  /** Dressed basalt: balcony slabs, cornices, merlons. */
  Stone: 10,
  /** The Mercado's upper glazing and ground-floor fruit displays. */
  MarketGlass: 11,
  MarketStall: 12,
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
  /** Second, older tile texture. */
  RoofB: 256,
  /** Facade covered in glazed tiles. */
  Azulejo: 512,
  /** Fortress wall: string course and embrasures instead of windows. */
  Fort: 1024,
  /** Socle of basalt rubble instead of dressed blocks. */
  Rubble: 2048,
  /** Stepped tile dado and glazed coping below limewashed upper walls. */
  TileDado: 4096,
} as const;

/** Named buildings that get their own treatment. */
export type Landmark = 'none' | 'cathedral' | 'market' | 'fort';
export const BANCO_DE_PORTUGAL = 'w165660978';

/** What a flat roof is used for. */
export type RoofUse = 'plain' | 'terrace' | 'solar' | 'tanks';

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
  landmark: Landmark;
  roofUse: RoofUse;
  /** Balcony slabs run along every floor (hotels and apartment blocks). */
  bands: boolean;
  /** Balustrades of glass instead of masonry. */
  glassRail: boolean;
  /** Awnings over the shop windows. */
  awnings: boolean;
  /** Moulded cornice under a flat or perimeter roof. */
  cornice: boolean;
  /** Solar collector on a pitched roof. */
  collector: boolean;
}

/** City zones, mission places and ground lookup for zoning. */
export interface Zoning {
  zones: WorldZones;
  /** Mission places: buildings close to them always show windows. */
  places: readonly Vec2[];
  groundAt(x: number, z: number): number;
  seaLevel: number;
}

/** Buildings closer than this to a mission place never get a blank facade, metres. */
export const PLACE_FACADE_RADIUS_M = 80;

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
const OCHRE: Rgb = [224, 180, 98];
const PINK: Rgb = [220, 150, 134];
const BLUE: Rgb = [172, 198, 220];
const YELLOW: Rgb = [241, 222, 150];
const BASALT_GREY: Rgb = [150, 150, 148];
const FORT_YELLOW: Rgb = [233, 184, 62];
const MARKET_CREAM: Rgb = [238, 222, 176];
const GREY: Rgb = [217, 216, 210];
const SAND: Rgb = [220, 205, 176];
const BASALT: Rgb = [84, 82, 80];

const TILE_NEW: Rgb = [168, 88, 58];
const TILE_OLD: Rgb = [124, 80, 62];
const TILE_BRIGHT: Rgb = [190, 106, 70];
const TILE_DARK: Rgb = [104, 62, 50];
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
  A: [
    [WHITE, 40], [WARM_WHITE, 8], [OCHRE, 19], [CREAM, 8], [PINK, 12], [BLUE, 8], [YELLOW, 3],
    [BASALT_GREY, 2],
  ],
  B: [
    [WHITE, 50], [WARM_WHITE, 12], [CREAM, 11], [OCHRE, 10], [PINK, 8], [BLUE, 6],
    [BASALT_GREY, 3],
  ],
  C: [[WHITE, 66], [GREY, 20], [WARM_WHITE, 10], [BLUE, 4]],
  D: [[WHITE, 72], [WARM_WHITE, 10], [CREAM, 8], [SAND, 5], [PINK, 3], [BLUE, 2]],
  E: [
    [WHITE, 50], [WARM_WHITE, 13], [CREAM, 13], [OCHRE, 7], [PINK, 7], [BLUE, 4], [YELLOW, 5],
    [BASALT_GREY, 1],
  ],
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

/** Kinds OSM uses for the buildings of cable car, bus and ferry stations. */
const STATION_KINDS = new Set(['service', 'transportation', 'train_station']);

/** Named service buildings that are plant, not stations (electrical substations). */
const PLANT_NAME = /subesta|substation/i;

/**
 * Whether a building is a public station: a named service building. The valley and summit
 * stations of the cable cars are mapped this way; unnamed ones and plant stay sheds.
 */
export function isStation(building: Building): boolean {
  const name = building.name?.trim();
  return STATION_KINDS.has(building.kind) && Boolean(name) && !PLANT_NAME.test(name ?? '');
}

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

/** Whether a point is closer than PLACE_FACADE_RADIUS_M to a mission place. */
export function nearPlace(zoning: Zoning, x: number, z: number): boolean {
  return zoning.places.some(
    ([px, pz]) => Math.hypot(px - x, pz - z) < PLACE_FACADE_RADIUS_M,
  );
}

/** City zone A-E of a point (F is assigned per building in styleBuilding). */
export function classifyZone(x: number, z: number, groundY: number, zoning: Zoning): Zone {
  const height = groundY - zoning.seaLevel;
  const { zones } = zoning;
  if (height < 12 && nearSea(zoning, x, z, 60)) return 'C';
  if (isOldTown(zones, x, z, height)) return 'A';
  if (isCentre(zones, x, z, height)) return 'B';
  if (
    x < zones.centre.x - zones.centre.radius &&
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

/** Landmark a building is, by its tags. */
export function landmarkOf(building: Building): Landmark {
  const name = building.name ?? '';
  if (building.kind === 'cathedral') return 'cathedral';
  if (/^Mercado dos Lavradores/i.test(name)) return 'market';
  if (/^(Forte|Fortaleza|Fortim)\b/i.test(name)) return 'fort';
  return 'none';
}

function chooseFacade(
  kind: string,
  levels: number,
  zone: Zone,
  landmark: Landmark,
  r: number,
  station = false,
): number {
  if (landmark === 'cathedral') return Facade.Church;
  if (landmark === 'fort') return Facade.Blank;
  if (landmark === 'market') return Facade.Traditional;
  if (CHURCH_KINDS.has(kind)) return Facade.Church;
  // A station is a glazed hall and a car park shows its open decks: neither is a blank box.
  if (station || (kind === 'parking' && levels >= 2)) return Facade.Modern;
  if (BLANK_KINDS.has(kind)) return Facade.Blank;
  if (kind === 'hotel') return levels >= 3 ? Facade.Hotel : Facade.Traditional;
  if (kind === 'apartments') {
    if (levels >= 5) return r < 0.6 ? Facade.Hotel : Facade.Modern;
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
  landmark: Landmark,
  r: number,
): RoofKind {
  const tag = building.roof_shape;
  const kind = building.kind;
  if (landmark === 'fort') return 'flat';
  if (landmark === 'market') return 'perimeter';
  if (kind === 'roof' || kind === 'ruins' || kind === 'construction') return 'flat';
  if (tag === 'flat') return 'flat';
  const old = zone === 'A' || zone === 'B' || zone === 'F';
  if (shape.hasHoles) {
    return old && facade === Facade.Traditional && levels <= 4 ? 'perimeter' : 'flat';
  }
  if (tag === 'gabled' || tag === 'gabled_height_moved') return 'gable';
  if (tag === 'skillion') return 'skillion';
  if (tag && PITCHED_TAGS.has(tag)) return 'hip';
  if (facade === Facade.Church) return 'gable';
  if (facade === Facade.Hotel || facade === Facade.Modern) return 'flat';
  if (facade === Facade.Blank) return shape.areaM2 < 60 && r < 0.5 ? 'skillion' : 'flat';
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
  const landmark = landmarkOf(building);

  let levels = building.levels && building.levels > 0 ? Math.round(building.levels) : 0;
  if (levels === 0 || building.height_m / levels < 2.4 || building.height_m / levels > 5) {
    levels = Math.max(1, Math.round(building.height_m / 3.1));
  }
  if (landmark === 'market') levels = 2;
  levels = Math.min(levels, 60);
  const floorHeightM = building.height_m / levels;

  let zone = classifyZone(shape.x, shape.z, shape.groundY, zoning);
  const station = isStation(building);
  let facade = chooseFacade(kind, levels, zone, landmark, r(), station);
  // Sheds and service blocks read as placeholders where the player stands: give them windows.
  if (facade === Facade.Blank && landmark === 'none' && nearPlace(zoning, shape.x, shape.z)) {
    facade = Facade.Traditional;
  }
  const quinta =
    zone === 'E' && facade === Facade.Traditional && shape.areaM2 > 200 && levels <= 3;
  if (quinta && r() < 0.06) zone = 'F';

  const tall = facade === Facade.Hotel || facade === Facade.Modern;
  let wall = pick(WALLS[zone], r());
  const coloured = wall !== WHITE;
  wall = mix(wall, WHITE, coloured ? r() * 0.3 : 0);
  wall = scale(wall, 0.94 + 0.06 * r());
  if (tall) wall = mix(wall, WHITE, 0.6);
  if (facade === Facade.Church) wall = WHITE;
  if (kind === 'ruins') wall = mix(BASALT, SAND, 0.25);
  if (kind === 'construction' || kind === 'grandstand' || kind === 'parking') wall = ROOF_LIGHT;
  if (station) wall = mix(GREY, WHITE, 0.55);
  if (landmark === 'market') wall = MARKET_CREAM;
  if (landmark === 'fort') wall = building.id === 'w165551867' ? [67, 65, 66] :
    /Tiago/i.test(building.name ?? '') ? FORT_YELLOW : SAND;
  const wallTag = parseColourTag(building.colour);
  if (wallTag && landmark === 'none') wall = wallTag;

  const roofKind = chooseRoof(building, facade, zone, levels, shape, landmark, r());
  const tiled = roofKind !== 'flat';
  const ageBase = { A: 0.55, B: 0.35, C: 0.25, D: 0.1, E: 0.2, F: 0.4 }[zone];
  const age = kind === 'ruins' ? 1 : Math.min(1, ageBase + r() * 0.45);

  let flags = 0;
  let roof: Rgb;
  let roofUse: RoofUse = 'plain';
  if (tiled) {
    const oldness = Math.min(1, Math.max(0, age * 0.9 + (r() - 0.5) * 0.5));
    roof = mix(TILE_NEW, TILE_OLD, oldness);
    const variant = r();
    if (variant < 0.2) roof = mix(roof, TILE_BRIGHT, 0.65);
    else if (variant > 0.88) roof = mix(roof, TILE_DARK, 0.6);
    roof = scale(roof, 0.74 + 0.3 * r());
    if (r() < (zone === 'A' || zone === 'F' ? 0.45 : 0.16) * (0.4 + age)) flags |= Flag.RoofB;
  } else {
    roof = pick(FLAT_ROOFS, r());
    if (tall) roof = mix(roof, ROOF_LIGHT, 0.5);
    if (kind === 'ruins') roof = scale(BASALT, 0.8);
    roof = scale(roof, 0.9 + 0.2 * r());
    const use = r();
    const plainKind = kind === 'roof' || kind === 'ruins' || facade === Facade.Blank;
    if (!plainKind && shape.areaM2 > 40) {
      if (use < 0.22) roofUse = 'solar';
      else if (use < 0.4) roofUse = 'tanks';
      else if (use < 0.62 && !tall) roofUse = 'terrace';
    }
    if (roofUse === 'terrace') roof = scale(ROOF_TERRACE, 0.9 + 0.2 * r());
    if (landmark === 'fort') {
      roof = mix(ROOF_TERRACE, SAND, 0.5);
      roofUse = 'plain';
    }
  }
  const roofTag = parseColourTag(building.roof_colour);
  if (roofTag && landmark === 'none') {
    if (!tiled) roof = roofTag;
    else if (!isReddish(roofTag)) {
      roof = roofTag;
      flags |= Flag.SolidRoof;
    }
  }

  const chance = {
    A: { frames: 0.8, shutters: 0.55, balconies: 0.4, quoins: 0.35, socle: 0.7, shops: 0.6 },
    B: { frames: 0.85, shutters: 0.35, balconies: 0.6, quoins: 0.6, socle: 0.85, shops: 0.7 },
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
  const pitchTan = facade === Facade.Church ? 0.62 : 0.4 + 0.16 * r();
  const overhangM = zone === 'A' ? 0.12 + 0.1 * r() : 0.25 + 0.3 * r();
  const parapetM = tall ? 1 : kind === 'roof' ? 0.25 : 0.3 + 0.6 * r();
  const chimney = tiled && facade === Facade.Traditional && r() < 0.4;

  const extra = mulberry32(seed32 ^ 0x2f6e2b1);
  const x = (): number => extra();
  const traditional = facade === Facade.Traditional;
  if (traditional && (zone === 'A' || zone === 'B') && x() < 0.035) flags |= Flag.Azulejo;
  if (traditional && (zone === 'E' || zone === 'F') && x() < 0.3) flags |= Flag.Rubble;
  const decks = kind === 'parking' && tall;
  const bands = decks || (tall && levels >= 3 && (facade === Facade.Hotel || x() < 0.45));
  const glassRail = x() < (zone === 'D' ? 0.55 : 0.3);
  const awnings = (flags & Flag.Shops) !== 0 && x() < 0.55;
  const cornice = traditional && (zone === 'A' || zone === 'B' || zone === 'F') && x() < 0.8;
  const collector = tiled && traditional && zone !== 'A' && zone !== 'B' && x() < 0.1;

  const style: BuildingStyle = {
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
    pitchTan,
    overhangM,
    parapetM,
    chimney,
    towers,
    landmark,
    roofUse,
    bands,
    glassRail,
    awnings,
    cornice,
    collector,
  };
  if (landmark === 'market') {
    style.flags = Flag.BasaltFrames | Flag.BasaltSocle | Flag.Quoins;
    style.accent = SHUTTER_GREEN;
    style.trim = TRIM_WHITE;
    style.roof = TILE_NEW;
    style.age = 0.3;
    style.cornice = true;
    style.awnings = false;
    style.chimney = false;
  } else if (landmark === 'fort') {
    style.flags = Flag.Fort;
    style.parapetM = 1.3;
    style.age = 0.55;
    style.cornice = false;
  } else if (landmark === 'cathedral') {
    style.towers = 1;
    style.age = 0.35;
    style.roof = TILE_NEW;
    style.flags &= ~Flag.RoofB;
  }
  if (building.id === 'w1034547117') {
    // Long frontage at the Rua da Carreira turn: one tiled base unifies its stepped bays.
    style.wall = [232, 218, 188];
    style.accent = SHUTTER_GREEN;
    style.flags &= ~(Flag.Shops | Flag.Azulejo);
    style.flags |= Flag.TileDado | Flag.Shutters | Flag.BasaltSocle;
    style.awnings = false;
    style.cornice = true;
  }
  if (building.id === BANCO_DE_PORTUGAL) {
    style.wall = [225, 219, 207];
    style.flags = Flag.BasaltFrames | Flag.BasaltSocle | Flag.Quoins;
    style.trim = [103, 95, 89];
    style.age = .08;
    style.cornice = true;
    style.awnings = false;
    style.chimney = false;
  }
  if (building.id === 'w1493919683') {
    // Flush window bays keep the narrow downhill turn clear of projecting balcony bands.
    style.bands = false;
    style.awnings = false;
    style.wall = [219, 208, 187];
    style.trim = TRIM_WHITE;
  }
  return style;
}
