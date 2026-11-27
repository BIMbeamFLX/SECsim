/** World data contract, version 1. Mirrors the files written by the bake tool. */

/** Point in the local frame: [x east, z south], metres. */
export type Vec2 = [number, number];

/** Geographic bounding box, degrees. */
export interface WorldBBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** Attribution record of one data source. */
export interface WorldSource {
  name: string;
  license: string;
  attribution: string;
  url: string;
}

/** Numeric land cover ids as listed in meta.landcover.classes. */
export const Landcover = {
  Unknown: 0,
  Sea: 1,
  Urban: 2,
  Forest: 3,
  Farmland: 4,
  Grass: 5,
  Sand: 6,
  Rock: 7,
  Scrub: 8,
} as const;

/** meta.json */
export interface WorldMeta {
  version: 1;
  bbox: WorldBBox;
  origin: { lon: number; lat: number };
  size_m: { x: number; z: number };
  grid: { cols: number; rows: number; cell_x_m: number; cell_z_m: number };
  height: { file: string; scale_m: number; offset_m: number };
  landcover: { file: string; classes: Record<string, string> };
  /** Format revision inside version 1; 2 adds graded heights and the road mask. */
  revision?: number;
  /** Weight of the road grading per node, value * scale = 0..1; absent before revision 2. */
  roadmask?: { file: string; scale: number };
  sea_level_m: number;
  generated_at: string;
  sources: WorldSource[];
}

/** One entry of buildings.json */
export interface Building {
  id: string | number;
  /** Outer ring, counter-clockwise seen from above, not closed. */
  ring: Vec2[];
  holes?: Vec2[][];
  height_m: number;
  levels?: number;
  roof_shape?: string;
  colour?: string;
  roof_colour?: string;
  kind: string;
  name?: string;
}

/** buildings.json */
export interface BuildingsFile {
  buildings: Building[];
}

/** One entry of roads.json */
export interface Road {
  id: string | number;
  /** OSM highway value. */
  kind: string;
  name?: string;
  width_m: number;
  surface?: string;
  bridge: boolean;
  /** A modelled channel below the road is deeper than the source height raster. */
  channelBridge?: boolean;
  tunnel: boolean;
  points: Vec2[];
  /** 1: drive only along the points, -1: only against them; absent: both ways. */
  oneway?: number;
}

/** roads.json */
export interface RoadsFile {
  roads: Road[];
}

/** Area polygon of features.json */
export interface FeatureArea {
  kind: string;
  ring: Vec2[];
}

/** Pier of features.json, either a polygon or a centre line. */
export interface FeaturePier {
  ring?: Vec2[];
  line?: Vec2[];
  width_m?: number;
  /** OSM man_made value: pier, breakwater or groyne. */
  kind?: string;
}

/** Water area of features.json, e.g. a pool or a river mouth. */
export interface FeatureWater {
  ring: Vec2[];
  kind?: string;
}

/** Stream, levada or ditch of features.json as a centre line. */
export interface FeatureWaterway {
  kind: string;
  width_m: number;
  points: Vec2[];
  tunnel: boolean;
  name?: string;
}

/** Point of interest of features.json */
export interface FeaturePoi {
  name: string;
  kind: string;
  x: number;
  z: number;
}

/** features.json */
export interface FeaturesFile {
  trees: Vec2[];
  areas: FeatureArea[];
  piers: FeaturePier[];
  water: FeatureWater[];
  pois: FeaturePoi[];
  /** Missing in worlds baked before waterways were written. */
  waterways?: FeatureWaterway[];
}

/** One entry of locations.json */
export interface WorldLocation {
  nr: number;
  name: string;
  purpose: string;
  lat: number;
  lon: number;
  x: number;
  z: number;
  verified: boolean;
}

/** locations.json */
export interface LocationsFile {
  locations: WorldLocation[];
}

/** Everything the client needs, decoded and validated. */
export interface WorldData {
  meta: WorldMeta;
  /** Node heights in metres, row-major, row 0 = north edge, column 0 = west edge. */
  heights: Float32Array;
  /** Land cover class id per node, same layout as heights. */
  landcover: Uint8Array;
  /** Road grading weight per node, 0 (natural ground) .. 255 (carriageway); zeros if absent. */
  roadmask: Uint8Array;
  buildings: Building[];
  roads: Road[];
  features: FeaturesFile;
  locations: WorldLocation[];
}
