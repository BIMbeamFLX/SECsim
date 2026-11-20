/**
 * airport.json, written by tools/bake/airport.py next to the contract files of the airport
 * patch (public/world-airport/). Coordinates are in the patch's own frame; `placement` maps
 * them into the frame of the bay: x_bay = scaleX * x + offsetX, z_bay = z + offsetZ.
 */
import type { Vec2 } from '../../../world/format';

/** Affine map from the airport frame into the bay frame. */
export interface AirportPlacement {
  offsetX: number;
  offsetZ: number;
  scaleX: number;
}

/** One runway threshold. */
export interface AirportThreshold {
  ref: string;
  x: number;
  z: number;
  /** Distance from the south-west end of the runway axis, metres. */
  stationM: number;
}

/** The runway: axis, width and surface profile. */
export interface AirportRunway {
  ref: string;
  widthM: number;
  lengthM: number;
  headingDeg: number;
  /** South-west and north-east end of the axis. */
  start: Vec2;
  end: Vec2;
  thresholds: AirportThreshold[];
  /** Surface heights every stepM from the start. */
  profileStepM: number;
  profile: number[];
}

/** The deck on columns. */
export interface AirportDeck {
  ring: Vec2[];
  /** Station range of the runway on the deck. */
  fromM: number;
  toM: number;
  thicknessM: number;
}

/** A column under the deck: position, foot and head height. */
export interface AirportPillar {
  x: number;
  z: number;
  bottom: number;
  top: number;
}

/** Content of airport.json. */
export interface AirportData {
  placement: AirportPlacement;
  runway: AirportRunway;
  deck: AirportDeck | null;
  pillarDiameterM: number;
  pillars: AirportPillar[];
  taxiways: { id: string; widthM: number; bridge: boolean; points: Vec2[] }[];
  aprons: { id: string; ring: Vec2[] }[];
  terminals: { id: string; name: string; ring: Vec2[]; heightM: number }[];
}

/** Raised when airport.json violates its format. */
export class AirportFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AirportFormatError';
  }
}

type Json = Record<string, unknown>;

function fail(path: string, expected: string): never {
  throw new AirportFormatError(`${path}: expected ${expected}`);
}

function obj(value: unknown, path: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'object');
  return value as Json;
}

function arr(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) fail(path, 'array');
  return value;
}

function num(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'finite number');
  return value;
}

function str(value: unknown, path: string): string {
  if (typeof value !== 'string') fail(path, 'string');
  return value;
}

function vec(value: unknown, path: string): Vec2 {
  const pair = arr(value, path);
  if (pair.length !== 2) fail(path, '[x, z]');
  return [num(pair[0], `${path}[0]`), num(pair[1], `${path}[1]`)];
}

function line(value: unknown, path: string, min: number): Vec2[] {
  const points = arr(value, path).map((p, i) => vec(p, `${path}[${i}]`));
  if (points.length < min) fail(path, `at least ${min} points`);
  return points;
}

/** Check and convert the parsed airport.json. */
export function parseAirport(value: unknown): AirportData {
  const root = obj(value, 'airport');
  if (root.version !== 1) fail('airport.version', '1');
  const placement = obj(root.placement, 'placement');
  const offset = obj(placement.offset_m, 'placement.offset_m');
  const runway = obj(root.runway, 'runway');
  const profile = obj(runway.profile, 'runway.profile');
  const heights = arr(profile.heights_m, 'runway.profile.heights_m').map((h, i) =>
    num(h, `runway.profile.heights_m[${i}]`),
  );
  if (heights.length < 2) fail('runway.profile.heights_m', 'at least 2 heights');
  const deck = root.deck === null || root.deck === undefined ? null : obj(root.deck, 'deck');
  const pillars = obj(root.pillars, 'pillars');
  return {
    placement: {
      offsetX: num(offset.x, 'placement.offset_m.x'),
      offsetZ: num(offset.z, 'placement.offset_m.z'),
      scaleX: num(placement.scale_x, 'placement.scale_x'),
    },
    runway: {
      ref: str(runway.ref, 'runway.ref'),
      widthM: num(runway.width_m, 'runway.width_m'),
      lengthM: num(runway.length_m, 'runway.length_m'),
      headingDeg: num(runway.heading_deg, 'runway.heading_deg'),
      start: vec(runway.start, 'runway.start'),
      end: vec(runway.end, 'runway.end'),
      thresholds: arr(runway.thresholds, 'runway.thresholds').map((t, i) => {
        const item = obj(t, `runway.thresholds[${i}]`);
        return {
          ref: str(item.ref, `runway.thresholds[${i}].ref`),
          x: num(item.x, `runway.thresholds[${i}].x`),
          z: num(item.z, `runway.thresholds[${i}].z`),
          stationM: num(item.station_m, `runway.thresholds[${i}].station_m`),
        };
      }),
      profileStepM: num(profile.step_m, 'runway.profile.step_m'),
      profile: heights,
    },
    deck: deck && {
      ring: line(deck.ring, 'deck.ring', 3),
      fromM: num(deck.from_m, 'deck.from_m'),
      toM: num(deck.to_m, 'deck.to_m'),
      thicknessM: num(deck.thickness_m, 'deck.thickness_m'),
    },
    pillarDiameterM: num(pillars.diameter_m, 'pillars.diameter_m'),
    pillars: arr(pillars.items, 'pillars.items').map((p, i) => {
      const v = arr(p, `pillars.items[${i}]`).map((n, k) => num(n, `pillars.items[${i}][${k}]`));
      if (v.length !== 4) fail(`pillars.items[${i}]`, '[x, z, bottom, top]');
      return { x: v[0], z: v[1], bottom: v[2], top: v[3] };
    }),
    taxiways: arr(root.taxiways, 'taxiways').map((t, i) => {
      const item = obj(t, `taxiways[${i}]`);
      return {
        id: str(item.id, `taxiways[${i}].id`),
        widthM: num(item.width_m, `taxiways[${i}].width_m`),
        bridge: item.bridge === true,
        points: line(item.points, `taxiways[${i}].points`, 2),
      };
    }),
    aprons: arr(root.aprons, 'aprons').map((a, i) => {
      const item = obj(a, `aprons[${i}]`);
      return { id: str(item.id, `aprons[${i}].id`), ring: line(item.ring, `aprons[${i}]`, 3) };
    }),
    terminals: arr(root.terminals, 'terminals').map((t, i) => {
      const item = obj(t, `terminals[${i}]`);
      return {
        id: str(item.id, `terminals[${i}].id`),
        name: str(item.name, `terminals[${i}].name`),
        ring: line(item.ring, `terminals[${i}].ring`, 3),
        heightM: num(item.height_m, `terminals[${i}].height_m`),
      };
    }),
  };
}

/** Map a point of the airport frame into the bay frame. */
export function toBay(placement: AirportPlacement, x: number, z: number): Vec2 {
  return [placement.scaleX * x + placement.offsetX, z + placement.offsetZ];
}

/** Map a point of the bay frame into the airport frame. */
export function fromBay(placement: AirportPlacement, x: number, z: number): Vec2 {
  return [(x - placement.offsetX) / placement.scaleX, z - placement.offsetZ];
}

/** Runway surface height at a station (clamped to the runway). */
export function runwayHeightAt(runway: AirportRunway, stationM: number): number {
  const f = Math.min(Math.max(stationM / runway.profileStepM, 0), runway.profile.length - 1);
  const i = Math.min(Math.floor(f), runway.profile.length - 2);
  const t = f - i;
  return runway.profile[i] * (1 - t) + runway.profile[i + 1] * t;
}

/** Station and left offset of a point (airport frame) relative to the runway axis. */
export function runwayStation(runway: AirportRunway, x: number, z: number): [number, number] {
  const dx = runway.end[0] - runway.start[0];
  const dz = runway.end[1] - runway.start[1];
  const length = Math.hypot(dx, dz);
  const ux = dx / length;
  const uz = dz / length;
  const rx = x - runway.start[0];
  const rz = z - runway.start[1];
  return [rx * ux + rz * uz, rx * uz - rz * ux];
}
