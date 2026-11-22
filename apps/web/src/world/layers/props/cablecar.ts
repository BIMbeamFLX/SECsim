/**
 * The Funchal cable car to Monte as a plan: stations at both ends of the collage polyline
 * (world-collage/roads.json `cable_car`), pylons at its bends and wherever a span grows too long
 * or the rope would come too close to the ground or the roofs, the closed rope loop with an up
 * and a down track and a bullwheel at each station, and the gondolas moving along it. Pure.
 */
import type { Vec2 } from '../../format';

/** Tunables of the cable car; distances in metres, speeds in m/s. */
export interface CableCarOptions {
  gaugeM: number;
  stationRopeM: number;
  pylonRopeM: number;
  maxPylonRopeM: number;
  clearanceM: number;
  maxSpanM: number;
  sagRatio: number;
  bendDeg: number;
  stationExitM: number;
  minSpanM: number;
  footSearchM: number;
  spacingM: number;
  speedMps: number;
  hangM: number;
  stepM: number;
  openHours: readonly [number, number];
}

/** The Monte line. */
export const CABLE_CAR: Readonly<CableCarOptions> = {
  /** Distance between the up and the down track, metres (pylon manifest: rope_x_m). */
  gaugeM: 5.6,
  /** Rope above the station ground, metres: cabins enter at platform height. */
  stationRopeM: 6.5,
  /** Rope above the foot of the unstretched pylon model, metres (pylon manifest: rope_y_m). */
  pylonRopeM: 16,
  /** Tallest pylon, rope above the foot, metres. */
  maxPylonRopeM: 42,
  /** Free height under the rope above ground and roofs: cabin (5.05 m) plus 5 m, metres. */
  clearanceM: 10,
  /** Longest span between two supports, metres. */
  maxSpanM: 260,
  /** Mid-span sag as a share of the span. */
  sagRatio: 0.012,
  /** A bend of the line sharper than this needs a pylon, degrees. */
  bendDeg: 0.5,
  /** The rope dips into the stations: no clearance check this close to one, metres. */
  stationExitM: 30,
  /** Closest two supports may stand, metres. */
  minSpanM: 18,
  /** How far a pylon may move along the line to find free ground, metres. */
  footSearchM: 40,
  /**
   * Gondola spacing along the rope, metres, and rope speed, m/s. The real line runs about 40
   * cabins on 3.2 km each way, one every 160 m or so.
   */
  spacingM: 160,
  speedMps: 4,
  /** Rope above the cabin floor, metres (gondola manifest: hang_m). */
  hangM: 5.05,
  /** Step of the sampled rope polyline, metres. */
  stepM: 8,
  /** Hours of operation, local time: the gondolas stand still outside them. */
  openHours: [9, 18],
};

/** Height of a point in the local frame, metres. */
export type HeightFn = (x: number, z: number) => number;

/** What the plan needs to know about the ground under the line. */
export interface CableCarGround {
  /** Terrain height. */
  ground: HeightFn;
  /** Highest obstacle: terrain or a roof. */
  top: HeightFn;
  /** Whether a pylon foot may stand here (not in a house, not in the sea). */
  free(x: number, z: number): boolean;
}

/** A station or a pylon. */
export interface CableCarSupport {
  kind: 'station' | 'pylon';
  /** Distance along the line from the valley station, metres. */
  s: number;
  x: number;
  z: number;
  /** Terrain height at the foot. */
  ground: number;
  /** Height of the rope on this support. */
  ropeY: number;
  /** Turn about the vertical that faces the model's +z up the line. */
  yaw: number;
}

/** Closed rope loop as a polyline: up track, top bullwheel, down track, bottom bullwheel. */
export interface RopeLoop {
  /** x, y, z per point; the last point connects back to the first. */
  points: Float32Array;
  /** Distance along the loop at each point, metres. */
  lengths: Float32Array;
  /** Length of the whole loop, metres. */
  total: number;
}

/** Everything that is drawn of the cable car. */
export interface CableCarPlan {
  supports: CableCarSupport[];
  loop: RopeLoop;
  /** Number of gondolas and their spacing along the loop, metres. */
  gondolas: number;
  spacingM: number;
}

/** Points of the line without steps shorter than minStep; both ends are kept. */
export function cleanLine(line: readonly Vec2[], minStep = 5): Vec2[] {
  const out: Vec2[] = [];
  for (const [x, z] of line) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(x - last[0], z - last[1]) >= minStep) out.push([x, z]);
  }
  const end = line[line.length - 1];
  if (out.length > 1 && end) out[out.length - 1] = [end[0], end[1]];
  return out;
}

/** Chainage of a polyline: distance from its start at every point. */
function chainage(line: readonly Vec2[]): number[] {
  const out = [0];
  for (let i = 1; i < line.length; i += 1) {
    out.push(out[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  }
  return out;
}

/** Point and unit direction of a polyline at chainage s. */
function along(line: readonly Vec2[], chain: readonly number[], s: number): [Vec2, Vec2] {
  let i = 1;
  while (i < line.length - 1 && chain[i] < s) i += 1;
  const [ax, az] = line[i - 1];
  const [bx, bz] = line[i];
  const length = Math.max(chain[i] - chain[i - 1], 1e-9);
  const t = Math.min(Math.max((s - chain[i - 1]) / length, 0), 1);
  return [
    [ax + (bx - ax) * t, az + (bz - az) * t],
    [(bx - ax) / length, (bz - az) / length],
  ];
}

/** Heading of the line at a vertex or chainage: mean of the directions before and after. */
function headingAt(line: readonly Vec2[], chain: readonly number[], s: number): Vec2 {
  const [, before] = along(line, chain, Math.max(s - 0.5, 0));
  const [, after] = along(line, chain, Math.min(s + 0.5, chain[chain.length - 1]));
  const x = before[0] + after[0];
  const z = before[1] + after[1];
  const length = Math.hypot(x, z) || 1;
  return [x / length, z / length];
}

/** Height of the rope between two supports at share t of the span, with parabolic sag. */
export function ropeHeight(
  a: number,
  b: number,
  spanM: number,
  t: number,
  sagRatio: number,
): number {
  return a + (b - a) * t - 4 * sagRatio * spanM * t * (1 - t);
}

/**
 * Supports of a cable car along a line: stations at both ends, pylons at the bends, more where
 * a span would be longer than maxSpanM, and more or taller ones wherever the rope would pass
 * less than clearanceM over the ground or a roof. Null for a line shorter than two spans.
 */
export function planSupports(
  rawLine: readonly Vec2[],
  ground: CableCarGround,
  options: CableCarOptions = CABLE_CAR,
): CableCarSupport[] | null {
  const line = cleanLine(rawLine);
  if (line.length < 2) return null;
  const chain = chainage(line);
  const total = chain[chain.length - 1];
  if (total < options.minSpanM * 2) return null;
  const pointAt = (s: number): Vec2 => along(line, chain, s)[0];
  const make = (kind: CableCarSupport['kind'], s: number): CableCarSupport => {
    const [x, z] = pointAt(s);
    const g = ground.ground(x, z);
    const rope = kind === 'station' ? options.stationRopeM : options.pylonRopeM;
    return { kind, s, x, z, ground: g, ropeY: g + rope, yaw: 0 };
  };
  /** Nearest chainage to s within reach, between lo and hi, where a pylon foot fits. */
  const freeFoot = (
    s: number,
    lo: number,
    hi: number,
    reach = options.footSearchM,
  ): number | null => {
    for (let shift = 0; shift <= reach; shift += 2) {
      for (const sign of shift === 0 ? [1] : [1, -1]) {
        const at = s + sign * shift;
        if (at - lo < options.minSpanM || hi - at < options.minSpanM) continue;
        const [x, z] = pointAt(at);
        if (ground.free(x, z)) return at;
      }
    }
    return null;
  };
  const supports: CableCarSupport[] = [make('station', 0)];
  const bend = Math.cos((options.bendDeg * Math.PI) / 180);
  for (let i = 1; i < line.length - 1; i += 1) {
    const [, before] = along(line, chain, chain[i] - 0.01);
    const [, after] = along(line, chain, chain[i] + 0.01);
    const turn = before[0] * after[0] + before[1] * after[1];
    const last = supports[supports.length - 1];
    const room = chain[i] - last.s >= options.minSpanM && total - chain[i] >= options.minSpanM;
    if (turn < bend && room) {
      // A bend pylon may step a little off the bend to find free ground.
      supports.push(make('pylon', freeFoot(chain[i], last.s, total, 16) ?? chain[i]));
    }
  }
  supports.push(make('station', total));
  // Split long spans evenly, each new pylon moved to the nearest free ground.
  for (let i = 0; i + 1 < supports.length; i += 1) {
    const end = supports[i + 1].s;
    const span = end - supports[i].s;
    const parts = Math.ceil(span / options.maxSpanM);
    if (parts < 2) continue;
    const extra: CableCarSupport[] = [];
    let last = supports[i].s;
    for (let k = 1; k < parts; k += 1) {
      const wanted = supports[i].s + (span * k) / parts;
      const s = freeFoot(wanted, last, end) ?? wanted;
      extra.push(make('pylon', s));
      last = s;
    }
    supports.splice(i + 1, 0, ...extra);
    i += extra.length;
  }
  // Raise pylons or add new ones until the rope clears the ground and the roofs.
  for (let round = 0; round < 120; round += 1) {
    let worst: { gap: number; s: number; t: number; deficit: number } | null = null;
    for (let i = 0; i + 1 < supports.length; i += 1) {
      const a = supports[i];
      const b = supports[i + 1];
      const span = b.s - a.s;
      const steps = Math.max(2, Math.ceil(span / 2.5));
      for (let k = 1; k < steps; k += 1) {
        const t = k / steps;
        const s = a.s + span * t;
        if (s < options.stationExitM || s > total - options.stationExitM) continue;
        const [x, z] = pointAt(s);
        const rope = ropeHeight(a.ropeY, b.ropeY, span, t, options.sagRatio);
        const deficit = ground.top(x, z) + options.clearanceM - rope;
        if (deficit > 0.05 && (!worst || deficit > worst.deficit)) {
          worst = { gap: i, s, t, deficit };
        }
      }
    }
    if (!worst) break;
    const a = supports[worst.gap];
    const b = supports[worst.gap + 1];
    const end = worst.t < 0.5 ? a : b;
    const weight = worst.t < 0.5 ? 1 - worst.t : worst.t;
    const lift = worst.deficit / weight + 0.1;
    const room = options.maxPylonRopeM - (end.ropeY - end.ground);
    if (end.kind === 'pylon' && weight >= 0.7 && lift <= room) {
      end.ropeY += lift;
      continue;
    }
    // A new pylon at the worst point, moved along the line to free ground.
    let placed: CableCarSupport | null = null;
    const foot = freeFoot(worst.s, a.s, b.s);
    if (foot !== null) {
      placed = make('pylon', foot);
      const needed = ground.top(placed.x, placed.z) + options.clearanceM + 1 - placed.ground;
      placed.ropeY = placed.ground + Math.min(options.maxPylonRopeM,
        Math.max(options.pylonRopeM, needed));
    }
    if (!placed) {
      // No free foot: raise whichever end still has room, or give up on this gap.
      const other = end === a ? b : a;
      const target = [end, other].find(
        (s) => s.kind === 'pylon' && options.maxPylonRopeM - (s.ropeY - s.ground) > 0.5,
      );
      if (!target) break;
      target.ropeY = Math.min(target.ground + options.maxPylonRopeM, target.ropeY + lift);
      continue;
    }
    supports.splice(worst.gap + 1, 0, placed);
  }
  for (const support of supports) {
    const [dx, dz] = headingAt(line, chain, support.s);
    support.yaw = Math.atan2(dx, dz);
  }
  return supports;
}

/** Rope point of one track on a support: offset sideways, a mitre at bends. */
function trackPoint(support: CableCarSupport, side: number, halfGauge: number): [number, number] {
  const dx = Math.sin(support.yaw);
  const dz = Math.cos(support.yaw);
  // Right of the travel direction in the x east, z south frame.
  return [support.x - dz * side * halfGauge, support.z + dx * side * halfGauge];
}

/** Closed rope loop over the supports, sampled about every stepM metres. */
export function ropeLoop(
  supports: readonly CableCarSupport[],
  options: CableCarOptions = CABLE_CAR,
): RopeLoop {
  const half = options.gaugeM / 2;
  const points: number[] = [];
  const push = (x: number, y: number, z: number): void => {
    points.push(x, y, z);
  };
  const track = (list: readonly CableCarSupport[], side: number): void => {
    for (let i = 0; i + 1 < list.length; i += 1) {
      const a = list[i];
      const b = list[i + 1];
      const [ax, az] = trackPoint(a, side, half);
      const [bx, bz] = trackPoint(b, side, half);
      const span = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(span / options.stepM));
      for (let k = 0; k < steps; k += 1) {
        const t = k / steps;
        push(ax + (bx - ax) * t, ropeHeight(a.ropeY, b.ropeY, span, t, options.sagRatio),
          az + (bz - az) * t);
      }
    }
  };
  const wheel = (station: CableCarSupport, side: number, forward: number, last: number): void => {
    const dx = Math.sin(station.yaw) * forward;
    const dz = Math.cos(station.yaw) * forward;
    const rx = -Math.cos(station.yaw) * side;
    const rz = Math.sin(station.yaw) * side;
    for (let k = 0; k <= last; k += 1) {
      const phi = (k / 12) * Math.PI;
      push(station.x + (rx * Math.cos(phi) + dx * Math.sin(phi)) * half, station.ropeY,
        station.z + (rz * Math.cos(phi) + dz * Math.sin(phi)) * half);
    }
  };
  const top = supports[supports.length - 1];
  const bottom = supports[0];
  track(supports, 1);
  wheel(top, 1, 1, 12);
  track([...supports].reverse(), -1);
  // The last half turn ends where the up track starts: its end point is the loop's first.
  wheel(bottom, -1, -1, 11);
  const count = points.length / 3;
  const lengths = new Float32Array(count);
  let total = 0;
  for (let i = 1; i < count; i += 1) {
    total += Math.hypot(
      points[i * 3] - points[i * 3 - 3],
      points[i * 3 + 1] - points[i * 3 - 2],
      points[i * 3 + 2] - points[i * 3 - 1],
    );
    lengths[i] = total;
  }
  total += Math.hypot(
    points[0] - points[count * 3 - 3],
    points[1] - points[count * 3 - 2],
    points[2] - points[count * 3 - 1],
  );
  return { points: new Float32Array(points), lengths, total };
}

/** Position of a grip on the rope and the heading of the rope there. */
export interface RopePose {
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical that faces a model's +z along the direction of travel. */
  yaw: number;
}

/** Pose at distance s along the loop (wraps around). */
export function poseAt(loop: RopeLoop, s: number, out: RopePose): RopePose {
  const count = loop.lengths.length;
  const d = ((s % loop.total) + loop.total) % loop.total;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (loop.lengths[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  const next = lo + 1 < count ? lo + 1 : 0;
  const start = loop.lengths[lo];
  const end = lo + 1 < count ? loop.lengths[lo + 1] : loop.total;
  const t = end > start ? (d - start) / (end - start) : 0;
  const p = loop.points;
  const dx = p[next * 3] - p[lo * 3];
  const dz = p[next * 3 + 2] - p[lo * 3 + 2];
  out.x = p[lo * 3] + dx * t;
  out.y = p[lo * 3 + 1] + (p[next * 3 + 1] - p[lo * 3 + 1]) * t;
  out.z = p[lo * 3 + 2] + dz * t;
  if (dx !== 0 || dz !== 0) out.yaw = Math.atan2(dx, dz);
  return out;
}

/** Plan of the cable car along a line, or null if the line is too short. */
export function planCableCar(
  line: readonly Vec2[],
  ground: CableCarGround,
  options: CableCarOptions = CABLE_CAR,
): CableCarPlan | null {
  const supports = planSupports(line, ground, options);
  if (!supports) return null;
  const loop = ropeLoop(supports, options);
  const gondolas = Math.max(1, Math.round(loop.total / options.spacingM));
  return { supports, loop, gondolas, spacingM: loop.total / gondolas };
}

/** Polyline `cable_car` of world-collage/roads.json, or null if absent or malformed. */
export function parseCableCarLine(raw: unknown): Vec2[] | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const line = (raw as { cable_car?: unknown }).cable_car;
  if (!Array.isArray(line)) return null;
  const out: Vec2[] = [];
  for (const point of line) {
    if (!Array.isArray(point) || point.length < 2) return null;
    const [x, z] = point as unknown[];
    if (typeof x !== 'number' || typeof z !== 'number') return null;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    out.push([x, z]);
  }
  return out.length >= 2 ? out : null;
}
