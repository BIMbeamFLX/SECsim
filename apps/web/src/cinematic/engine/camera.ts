/** Evaluate camera tracks: Catmull-Rom splines or eased keyframes, plus optional shake. */
import { CatmullRomCurve3, MathUtils, type PerspectiveCamera, Vector3 } from 'three';
import { simplex2 } from '../../util/random';
import { clamp01, ease, lerp } from './easing';
import type { CameraKey, CameraTrack, SplineTrack, Vec3 } from './types';

/** Camera pose at one moment. */
export interface CameraPose {
  position: Vector3;
  look: Vector3;
  fov: number;
  roll: number;
}

/** Terrain height lookup for tracks with heights 'ground'. */
export type GroundAt = (x: number, z: number) => number;

/** Field of view when a track gives none, degrees. */
export const DEFAULT_FOV_DEG = 45;

/** Frequency of the handheld shake, Hz. */
const SHAKE_HZ = 1.6;

const curves = new WeakMap<readonly Vec3[], CatmullRomCurve3>();

function toVector(point: Vec3, target = new Vector3()): Vector3 {
  return target.set(point[0], point[1], point[2]);
}

/** Point on a Catmull-Rom curve through the points (centripetal, no loops); u in [0, 1]. */
export function pointOnPath(points: readonly Vec3[], u: number, target = new Vector3()): Vector3 {
  if (points.length === 0) return target.set(0, 0, 0);
  if (points.length === 1) return toVector(points[0], target);
  let curve = curves.get(points);
  if (!curve) {
    curve = new CatmullRomCurve3(
      points.map((p) => toVector(p)),
      false,
      'centripetal',
    );
    curves.set(points, curve);
  }
  return curve.getPoint(clamp01(u), target);
}

function isPointList(look: Vec3 | readonly Vec3[]): look is readonly Vec3[] {
  return Array.isArray(look[0]);
}

function evaluateSpline(track: SplineTrack, progress: number, pose: CameraPose): void {
  const u = ease(track.ease, progress);
  pointOnPath(track.path, u, pose.position);
  if (isPointList(track.look)) pointOnPath(track.look, u, pose.look);
  else toVector(track.look as Vec3, pose.look);
  pose.fov = typeof track.fov === 'number' ? track.fov : lerp(track.fov[0], track.fov[1], u);
  pose.roll = track.roll ?? 0;
}

function evaluateKeys(keys: readonly CameraKey[], localS: number, pose: CameraPose): void {
  if (keys.length === 0) return;
  const first = keys[0];
  if (keys.length === 1 || localS <= first.at) {
    toVector(first.position, pose.position);
    toVector(first.look, pose.look);
    pose.fov = first.fov ?? DEFAULT_FOV_DEG;
    pose.roll = first.roll ?? 0;
    return;
  }
  let next = 1;
  while (next < keys.length - 1 && keys[next].at < localS) next += 1;
  const a = keys[next - 1];
  const b = keys[next];
  const span = b.at - a.at;
  const t = span > 0 ? ease(b.ease, (localS - a.at) / span) : 1;
  pose.position.set(
    lerp(a.position[0], b.position[0], t),
    lerp(a.position[1], b.position[1], t),
    lerp(a.position[2], b.position[2], t),
  );
  pose.look.set(
    lerp(a.look[0], b.look[0], t),
    lerp(a.look[1], b.look[1], t),
    lerp(a.look[2], b.look[2], t),
  );
  pose.fov = lerp(a.fov ?? DEFAULT_FOV_DEG, b.fov ?? a.fov ?? DEFAULT_FOV_DEG, t);
  pose.roll = lerp(a.roll ?? 0, b.roll ?? 0, t);
}

/** Options of evaluateTrack. */
export interface EvaluateOptions {
  /** Terrain for heights 'ground'; without it those heights stay as given. */
  groundAt?: GroundAt;
  /** Drop the shake. */
  reducedMotion?: boolean;
  /** Seed of the shake noise. */
  seed?: number;
}

/** Camera pose of a track at localS seconds into a shot of durationS. */
export function evaluateTrack(
  track: CameraTrack,
  localS: number,
  durationS: number,
  options: EvaluateOptions = {},
  pose: CameraPose = { position: new Vector3(), look: new Vector3(), fov: 45, roll: 0 },
): CameraPose {
  if (track.kind === 'spline') {
    evaluateSpline(track, durationS > 0 ? localS / durationS : 1, pose);
  } else {
    evaluateKeys(track.keys, localS, pose);
  }
  if (track.heights === 'ground' && options.groundAt) {
    pose.position.y += options.groundAt(pose.position.x, pose.position.z);
    pose.look.y += options.groundAt(pose.look.x, pose.look.z);
  }
  const shake = options.reducedMotion ? 0 : (track.shake ?? 0);
  if (shake > 0) {
    const s = options.seed ?? 0;
    const t = localS * SHAKE_HZ;
    pose.position.x += shake * simplex2(t, 0.5, s);
    pose.position.y += shake * simplex2(t, 7.5, s);
    pose.position.z += shake * simplex2(t, 13.5, s);
    pose.roll += shake * 0.02 * simplex2(t, 21.5, s);
  }
  return pose;
}

/** Put a camera into a pose; updates the projection only if fov, near or far changed. */
export function applyPose(
  camera: PerspectiveCamera,
  pose: CameraPose,
  near?: number,
  far?: number,
): void {
  camera.position.copy(pose.position);
  camera.up.set(0, 1, 0);
  camera.lookAt(pose.look);
  if (pose.roll !== 0) camera.rotateZ(pose.roll);
  const fov = MathUtils.clamp(pose.fov, 1, 170);
  const nearM = near ?? camera.near;
  const farM = far ?? camera.far;
  if (camera.fov !== fov || camera.near !== nearM || camera.far !== farM) {
    camera.fov = fov;
    camera.near = nearM;
    camera.far = farM;
    camera.updateProjectionMatrix();
  }
}
