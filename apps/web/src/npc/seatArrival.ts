import { wrapAngle } from '../player/avatar/locomotion';
import { type Seat, type SeatPoint, yawTo } from './sit';

/** A short, clear lane leading to a reserved bench seat. All distances in metres. */
export interface SeatArrival {
  from: SeatPoint;
  delayS: number;
  speed: number;
  trigger: SeatPoint;
  rangeM: number;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const unit = (t: number): number => Math.max(0, Math.min(1, t));

/** Ease in and out over the first/last fifth, keeping a constant stride in between.
 * Feed the derivative to the gait mixer so planted feet do not slide at the ends. */
export function approachPose(seat: Seat, path: SeatArrival, seconds: number) {
  const { from } = path;
  const { stand } = seat;
  const dx = stand.x - from.x;
  const dz = stand.z - from.z;
  const duration = Math.max(0.1, Math.hypot(dx, dz) / (0.8 * path.speed));
  const elapsed = seconds - path.delayS;
  const t = unit(elapsed / duration);
  const d = (t < 0.2 ? 2.5 * t * t : t > 0.8 ? 0.8 - 2.5 * (1 - t) ** 2 : t - 0.1) / 0.8;
  const heading = yawTo(from, stand);
  const turn = smooth(unit((elapsed - duration + 0.32) / 0.62));
  const sitS = elapsed - duration - 0.3;
  return {
    x: from.x + dx * d,
    z: from.z + dz * d,
    yaw: heading + wrapAngle(seat.yaw - heading) * turn,
    speed: path.speed * Math.min(1, t * 5, (1 - t) * 5),
    sitS,
    settle: smooth(unit(sitS / 0.55)),
  };
}
