/**
 * Optional fields of features.json in one tolerant view: the kind of piers and water areas,
 * and the waterways. Older worlds lack them.
 */
import type { Vec2, WorldData } from '../../format';

/** A stream, levada or ditch as a centre line. */
export interface Waterway {
  kind: string;
  width_m: number;
  points: Vec2[];
  tunnel: boolean;
  name?: string;
}

/** Optional feature data, index-aligned with features.piers and features.water. */
export interface FeatureExtras {
  pierKinds: (string | undefined)[];
  waterKinds: (string | undefined)[];
  waterways: Waterway[];
}

type Loose = Record<string, unknown>;

function isObject(value: unknown): value is Loose {
  return typeof value === 'object' && value !== null;
}

function kindsOf(list: unknown): (string | undefined)[] {
  if (!Array.isArray(list)) return [];
  return list.map((entry) =>
    isObject(entry) && typeof entry.kind === 'string' ? entry.kind : undefined,
  );
}

function toLine(value: unknown): Vec2[] | null {
  if (!Array.isArray(value)) return null;
  const line: Vec2[] = [];
  for (const point of value) {
    if (!Array.isArray(point) || point.length < 2) return null;
    const x = Number(point[0]);
    const z = Number(point[1]);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    line.push([x, z]);
  }
  return line.length >= 2 ? line : null;
}

/** Tolerant reader for the optional parts of a features object. */
export function parseFeatureExtras(features: unknown): FeatureExtras {
  const o = isObject(features) ? features : {};
  const waterways: Waterway[] = [];
  if (Array.isArray(o.waterways)) {
    for (const entry of o.waterways) {
      if (!isObject(entry)) continue;
      const points = toLine(entry.points);
      const width = Number(entry.width_m);
      if (!points || typeof entry.kind !== 'string') continue;
      waterways.push({
        kind: entry.kind,
        width_m: Number.isFinite(width) && width > 0 ? width : 1,
        points,
        tunnel: entry.tunnel === true,
        name: typeof entry.name === 'string' ? entry.name : undefined,
      });
    }
  }
  return { pierKinds: kindsOf(o.piers), waterKinds: kindsOf(o.water), waterways };
}

/** Extras of a loaded world. */
export function loadFeatureExtras(data: WorldData): Promise<FeatureExtras> {
  return Promise.resolve(parseFeatureExtras(data.features));
}
